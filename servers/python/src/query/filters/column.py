"""
ColumnFilterMixin - 컬럼 필터링 관련 메서드

QueryBuilder에서 컬럼별 필터를 추가하고 적용하는 기능을 담당합니다.
Linear 필터의 특별 처리, 타입별 필터 디스패치를 포함합니다.
"""

from __future__ import annotations

import logging
import math
from typing import TYPE_CHECKING, Any, cast

from koko_table_server.errors import HTTPException
from koko_table_server.query.scope import PathInfo
from sqlalchemy import not_, or_
from sqlmodel.sql._expression_select_cls import SelectOfScalar

from ...request import (
    FILTER_OPERATOR,
    LIST_OPERATORS,
    BooleanOperator,
    DateOperator,
    FilterFns,
    FilterStage,
    ListOperator,
    NumberOperator,
    RelationOperator,
    TableRequest,
    TextLogicError,
    TextOperator,
)

#: 한 칸이 여러 컬럼을 보는 필터의 경로 구분자 — `sender_name|primary_contact|address`.
#: 컬럼명·관계 경로에 쓸 수 없는 글자라 기존 경로와 섞이지 않는다.
ANY_OF_SEPARATOR = "|"

if TYPE_CHECKING:
    from ..builder import QueryBuilder


def _text_logic_rejection(path: str, error: TextLogicError) -> HTTPException:
    """텍스트 논리식 문법 위반의 400 — "해석할 수 없는 컬럼 경로" 가 아니다. 경로는 맞고 **값**이 틀렸다.

    문구는 프론트 클라이언트 모드의 `FilterValueError` 와 같다 (`{경로}: 텍스트 논리식이 올바르지 않습니다 — {사유}`).
    """
    return HTTPException(status_code=400, detail=f"{path}: 텍스트 논리식이 올바르지 않습니다 — {error}")


logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)


def _coerce_enum_filter_value(column: Any, value: Any) -> Any:
    """Enum 컬럼 필터 값을 '저장형'으로 정규화한다.

    응답과 필터가 비대칭이라 생기는 함정을 막는다 — API 는 Enum 필드를 **값**으로
    직렬화하지만(OrderStatus.DONE → '완료'), SQLAlchemy Enum 컬럼은 기본적으로
    **이름**을 저장한다('DONE'). 그래서 응답에서 받은 값을 그대로 필터에 넣으면
    한 건도 매칭되지 않고 조용히 빈 결과가 나온다.

    저장 규약은 컬럼마다 다를 수 있으므로(values_callable 로 값을 저장하기도 한다)
    실제 허용 라벨(column.type.enums)을 기준으로 판단한다. 이미 저장형이면 그대로 두고,
    반대편 표기면 저장형으로 바꾸고, 어느 쪽도 아니면 손대지 않는다.
    """
    col_type = getattr(column, "type", None)
    enum_class = getattr(col_type, "enum_class", None)
    labels = set(getattr(col_type, "enums", None) or ())
    if enum_class is None or not labels:
        return value

    def convert(v: Any) -> Any:
        if not isinstance(v, str) or v in labels:
            return v
        for member in enum_class:
            if member.value == v and member.name in labels:
                return member.name
            if member.name == v and member.value in labels:
                return member.value
        return v

    if isinstance(value, (list, tuple, set)):
        return type(value)(convert(v) for v in value)
    return convert(value)


#: ListFilter 가 "NULL/빈 값" 으로 따로 해석하는 sentinel — enum 멤버가 아니어도 정상이다.
_ENUM_SENTINELS = {"", "EMPTY"}

#: 값 **전체**를 enum 과 맞대는 연산자. 부분일치(contains/fuzzy/startsWith 등)는 조각이
#: 정상 입력이라 검사 대상이 아니다.
_ENUM_WHOLE_VALUE_OPERATORS = frozenset(LIST_OPERATORS) | {"equals", "notEquals"}


def _reject_unknown_enum_value(column: Any, filter_fn: Any, value: Any) -> None:
    """enum 컬럼에 어느 표기로도 안 읽히는 값이 오면 ValueError — 400 으로 떨어뜨린다.

    `_coerce_enum_filter_value` 가 저장형으로 바꾸고 **남은 것**이 대상이다. 리스트
    연산자는 캐스팅 없이 `IN` 으로 내려가므로 psycopg2 가 InvalidTextRepresentation 을
    던지고 500 이 된다. 숫자 컬럼의 `_reject_uncastable_value` 와 같은 이유다.

    부분일치 연산자는 보지 않는다 — 넓히려다 정상 요청을 막는 쪽이 더 나쁘다.
    """
    col_type = getattr(column, "type", None)
    enum_class = getattr(col_type, "enum_class", None)
    labels = set(getattr(col_type, "enums", None) or ())
    if enum_class is None or not labels or filter_fn not in _ENUM_WHOLE_VALUE_OPERATORS:
        return

    def check(v: Any) -> None:
        # 비-str(enum 멤버·정수 enum)은 SQLAlchemy 가 그대로 바인딩한다.
        if not isinstance(v, str) or v in labels or v in _ENUM_SENTINELS:
            return
        allowed = [str(member.value) for member in enum_class]
        shown = ", ".join(allowed[:10]) + (" …" if len(allowed) > 10 else "")
        raise ValueError(f"'{v}' 는 {enum_class.__name__} 의 값이 아니다 (가능: {shown})")

    if isinstance(value, (list, tuple, set)):
        for v in value:
            check(v)
    elif isinstance(value, dict):
        return  # relation/linear 값 — 각자 검증 경로가 있다
    else:
        check(value)


def _reject_non_scalar_value(value: Any) -> None:
    """스칼라 연산자(텍스트·숫자·날짜·목록)의 값은 스칼라이거나 스칼라의 목록이다.

    dict 나 중첩 목록이 그대로 바인딩되면 드라이버가 터져 500 이었다 (`Error binding
    parameter`). 관계·선형 필터의 dict 값은 이 검사 앞에서 각자 처리된다.
    """
    items = value if isinstance(value, list) else [value]
    if isinstance(value, dict) or any(isinstance(item, (dict, list, tuple, set)) for item in items):
        raise ValueError("필터 값 형식이 올바르지 않다 (스칼라 또는 스칼라 목록이어야 한다)")


def _reject_uncastable_value(column: Any, filter_fn: Any, value: Any) -> None:
    """숫자 컬럼에 캐스팅 불가능한 값이 오면 ValueError — 400 으로 떨어뜨린다.

    이 검사가 없으면 DB 까지 내려가 psycopg2 가 InvalidTextRepresentation 을 던지고,
    잡히지 않은 채 500 이 된다.

    **틀린 요청은 서버 오류가 아니다.** 미해석 컬럼 경로를 400 으로 돌려주기로 한 것과
    같은 이유다 — 보낸 쪽이 고쳐야 하는 문제이고, 500 은 그 사실을 감춘다.

    숫자 컬럼만 본다. 날짜·문자열은 관대한 파싱 경로가 따로 있고, enum 은 위의
    `_coerce_enum_filter_value` 가 맡는다. 넓히려다 정상 요청을 막는 쪽이 더 나쁘다.
    """
    if filter_fn == "isEmpty":
        return  # 값과 견주지 않는다 — JSON false 만 방향을 뒤집는다
    col_type = getattr(column, "type", None)
    if col_type is None or getattr(col_type, "enum_class", None) is not None:
        return
    try:
        python_type = col_type.python_type
    except (NotImplementedError, AttributeError):
        return
    if python_type not in (int, float):
        return

    def check(v: Any) -> None:
        if v is None or isinstance(v, (int, float, bool)):
            return
        if isinstance(v, str):
            text = v.strip()
            # 목록 연산자의 "(비어 있음)" 선택지 — 숫자로 바꾸지 않는다 (ListFilter 가 NULL 로 푼다)
            if text == "" or (v == "EMPTY" and filter_fn in LIST_OPERATORS):
                return
            try:
                number = float(text)
            except ValueError:
                number = math.nan
            # 'NaN' · 'Infinity' 는 float 이 읽지만 숫자 칸의 값이 아니다
            if not math.isfinite(number):
                raise ValueError(f"숫자 컬럼에 '{v}' 를 넣을 수 없다 (코드 컬럼이면 라벨이 아니라 idx 를 보내야 한다)")
            return
        raise ValueError(f"숫자 컬럼에 넣을 수 없는 값 타입: {type(v).__name__}")

    if isinstance(value, (list, tuple, set)):
        for v in value:
            check(v)
    elif isinstance(value, dict):
        return  # relation/linear 값 — 각자 검증 경로가 있다
    else:
        check(value)


# 값을 읽지 않는 연산자 — 프론트 `VALUELESS_OPERATORS` 와 같다
FILTER_VALUELESS_OPERATORS = ("empty", "notEmpty", "isEmpty", "hasChild", "hasNotChild")


def _is_unset_filter_value(value: Any) -> bool:
    """필터 값이 비었나 — None · "" · 빈 칸(None · "")뿐인 배열. 프론트 `isUnsetFilterValue` 와 같다."""
    if value is None or value == "":
        return True
    if isinstance(value, list):
        return not any(item is not None and item != "" for item in value)
    return False


class ColumnFilterMixin:
    """컬럼 필터 관련 메서드"""

    def apply_column_filter(self: "QueryBuilder") -> "QueryBuilder":
        # 서버 조건이 먼저다 — 그 시점의 쿼리가 `server_query` 로 남는다 (builder.apply_server_conditions)
        self.apply_server_conditions()
        self._apply_filter_batch(self.request, server=False)
        for stage in self.request.filterStages:
            self._apply_filter_batch(stage, server=False)
        return self

    def _apply_filter_batch(self: "QueryBuilder", batch: TableRequest | FilterStage, *, server: bool) -> None:
        """`server` 가 참이면 서버가 건 조건(`add_column_filter`)만, 거짓이면 요청의 조건만 건다."""
        # 요청 객체의 사전을 직접 수정한 경우에도 연산자를 확인한다.
        for operator in batch.columnFilterFns.values():
            FILTER_OPERATOR.validate_python(operator)
        for column_filter in batch.columnFilters:
            filter_fn = batch.columnFilterFns.get(column_filter.id)
            if filter_fn is None:
                logger.debug(f"  ✗ 필터 함수 찾을 수 없음: {column_filter.id} - fuzzy 적용")
                filter_fn = "fuzzy"
            value = column_filter.value
            # "_ALL_SELECTED" sentinel: 전체 선택 시 필터 skip.
            # 프론트 select 필터의 "전체" 옵션 값이다(`packages/table/types/table.ts` 의
            # ALL_FILTER_VALUE) — MRT 가 "전체"를 표현할 빈 값을 못 써서 보내는 UI 사정이다.
            if value == "_ALL_SELECTED" or (isinstance(value, list) and "_ALL_SELECTED" in value):
                continue
            # 값 없음: 필터를 걸지 않는다. **위와 성격이 다르다** — 저건 UI sentinel 이고
            # 이건 "조건이 없다"다.
            #
            # 안 거르면 None 이 타입·연산자별로 셋으로 갈린다(2026-08-11 실측):
            #   텍스트 contains/fuzzy/startsWith → LIKE '%%' (필터가 없는 것처럼 전량)
            #   숫자·날짜 equals → IS NULL (0건에 가깝다)
            #   enum inArray / 숫자 greaterThan → TypeError·ArgumentError 로 500
            # 한 값이 세 뜻이 되므로 optional 파라미터를 그대로 실은 호출부가 조용히 틀린다.
            #
            # "NULL 인 행을 찾는다"는 여기로 오지 않는다 — `EMPTY` sentinel 이 그 몫이다
            # (`filters/test_list_filter.py`). 그래서 날것 None 에 남는 뜻은 하나뿐이다.
            # 값을 읽지 않는 연산자(empty · hasChild …)는 값이 비어도 건다 — 값은 `true` 로 본다.
            # 그 밖은 값이 비면(None · "" · [] · 빈 칸뿐인 배열) 조건 없음 — 클라이언트 모드
            # (`isUnsetFilterValue`)와 같은 규칙. "" 를 걸면 `contains ""` 가 NULL 행만 떨군다.
            if filter_fn in FILTER_VALUELESS_OPERATORS:
                if value is None:
                    value = True
            elif _is_unset_filter_value(value):
                continue
            trusted = any(column_filter is server_filter for server_filter in self._trusted_filters)
            if trusted != server or any(column_filter is done for done in self._applied_trusted):
                continue
            self._apply_filter(column_filter.id, filter_fn, value, trusted=trusted)

    def _ensure_filters(self: "QueryBuilder"):  # pyright: ignore[reportGeneralTypeIssues]
        """Filter 인스턴스 lazy 초기화"""
        if hasattr(self, "_filters_ready"):
            return
        from koko_table_server.query.filters import (
            BooleanFilter,
            DateFilter,
            LinearFilter,
            ListFilter,
            NumberFilter,
            RelationFilter,
            TextFilter,
        )

        self._text_filter = TextFilter()
        self._number_filter = NumberFilter()
        self._date_filter = DateFilter()
        self._boolean_filter = BooleanFilter()
        self._list_filter = ListFilter()
        self._relation_filter = RelationFilter(self.model)
        self._linear_filter = LinearFilter(self.model)
        self._filters_ready = True

    def add_column_filter(
        self: QueryBuilder,
        path: str,
        filter_fn: FilterFns,
        value: Any,  # pyright: ignore[reportGeneralTypeIssues]
    ) -> QueryBuilder:
        """TableRequest에 컬럼 필터 추가 (중복 가능)

        **서버 코드의 조건이다** — 클라이언트 경로 정책(`authorize_path`)을 거치지 않는다.
        soft delete·테넌트처럼 응답에 없는 컬럼으로 거는 조건이 여기로 온다.
        """
        from ...request import ColumnFilter

        FILTER_OPERATOR.validate_python(filter_fn)
        if self.group_expansion_query is not None:
            # 그룹 쿼리는 이미 만들어져 조건이 들어갈 자리가 없다. 조용히 두면 거르지 않은 그룹이 나간다
            raise RuntimeError("그룹 쿼리를 만든 뒤에는 조건을 더할 수 없다 — builder(where=...) 로 넘긴다")
        server_filter = ColumnFilter(id=path, value=value)
        self.request.columnFilters.append(server_filter)
        self.request.columnFilterFns[path] = filter_fn
        self._trusted_filters.append(server_filter)
        logger.debug(f"컬럼 필터 추가: {path} {filter_fn} {value}")
        return self

    def _apply_filter(
        self: QueryBuilder,
        path: str,
        filter_fn: FilterFns,
        value: Any,  # pyright: ignore[reportGeneralTypeIssues]
        trusted: bool = False,
    ) -> QueryBuilder:
        """Query에 필터를 직접 적용 (내부용)

        `trusted` 는 서버가 `add_column_filter` 로 건 조건이다. 그 밖의 경로는 **해석 전에**
        `authorize_path` 를 지난다 — 선형·관계 필터가 값 안에 실어 오는 경로까지.
        """
        self._ensure_filters()
        # custom 은 앱이 화면에서 직접 거르는 칸이다 — 서버는 조건을 걸지 않고 값도 보지 않는다(여러 열 id 포함)
        if filter_fn == "custom":
            return self
        # 한 칸이 여러 컬럼을 보는 필터 — id 에 `|` 로 경로를 잇는다 (`sender_name|address`).
        # 컬럼명에 쓰일 수 없는 글자라 기존 경로와 섞이지 않는다.
        if ANY_OF_SEPARATOR in path:
            paths = [part.strip() for part in path.split(ANY_OF_SEPARATOR) if part.strip()]
            if len(paths) > 1:
                return self._apply_any_of(paths, filter_fn, value, trusted=trusted)
        is_linear = filter_fn in ["linearExact", "linearContains", "linearExists"]
        if not trusted:
            if is_linear:
                if isinstance(value, dict):
                    for linear_path in self._linear_filter.referenced_paths(value):
                        self._authorize(linear_path, "columnFilters")
            else:
                self._authorize(path, "columnFilters")
        try:
            # Linear Filter 특별 처리 (가상 경로 지원)
            if filter_fn in ["linearExact", "linearContains", "linearExists"]:
                logger.debug(f"[QueryBuilder] Linear 필터 감지 (filterFn): {path} {filter_fn}")
                if isinstance(value, dict) and "relation" not in value and isinstance(value.get("terms"), list):
                    # relation 만 빠진 값은 조건 없이 지나간다(demo-site/docs/client-server-parity.md)
                    logger.debug(f"  Linear 필터에 relation 이 없음: {value}")
                    return self
                from ...request import LinearOperator

                filter_fn_typed = cast(LinearOperator, filter_fn)
                self.query = self._linear_filter.apply(
                    None, filter_fn_typed, value, self.query, live=self._live_criteria
                )
                return self

            # 1. 경로 분석
            path_info = self.column_inspector.analyze_path(path)
            if path_info.column_type != "relation" and path_info.crosses_to_many and filter_fn != "custom":
                condition = self._scalar_path_condition(path_info, filter_fn, value)
                self.query = self.query.where(condition)
                return self

            # 2. SQLAlchemy 컬럼 해결 — 서버 조건(soft delete 등)은 매핑된 열 그 자체에 건다.
            # 이름으로 해석하면 같은 이름의 가상 열이 열을 가릴 수 있다.
            if trusted and path in self.column_inspector.columns:
                column, aliases_needed = self.column_inspector.columns[path], []
            else:
                column, aliases_needed = self.path_resolver.resolve_nested_path(path)

            logger.debug("필터 적용:")
            logger.debug(f"  경로: {path}")
            logger.debug(f"  타입: {path_info.column_type}")
            logger.debug(f"  연산자: {filter_fn}")
            logger.debug(f"  값: {value}")

            # 2.5. JOIN 추가 (중첩된 경로인 경우) — 1:N 대상은 살아있는 행만 (`_join_aliases`)
            self._join_aliases(aliases_needed)

            # 2.7. 값이 컬럼 타입에 들어갈 수 있는지 — 못 들어가면 400 (DB 까지 보내지 않는다)
            _reject_uncastable_value(column, filter_fn, value)

            # 3. Query에 필터 적용
            self.query = self._apply_filter_by_type(
                column=column,
                path_info=path_info,
                filter_fn=filter_fn,
                value=value,
                path=path,
                trusted=trusted,
            )

        except TextLogicError as e:
            raise _text_logic_rejection(path, e) from e

        except ValueError as e:
            error_msg = f"{path}: {str(e)}"
            self.invalid_paths.append(error_msg)
            logger.debug(f"  ✗ 경로 오류: {str(e)}")

        except Exception as e:
            error_msg = f"{path}: 예상치 못한 오류 - {str(e)}"
            self.invalid_paths.append(error_msg)
            logger.debug(f"  ✗ 예상치 못한 오류: {str(e)}")
            raise e
        return self

    def _scalar_condition(
        self: "QueryBuilder",
        column,
        column_type: str,
        filter_fn: FilterFns,
        value: Any,  # pyright: ignore[reportGeneralTypeIssues]
    ):
        """스칼라 계열 필터의 **조건**. query 에 붙이지 않는다 — 여러 경로를 OR 로 묶는 쪽이 쓴다.

        관계·선형은 여기 없다: 그쪽은 EXISTS·서브쿼리라 query 를 직접 조립한다.
        """
        if filter_fn == "isEmpty":
            # 타입과 상관없이 NULL 인가 — 값 false 는 "비어 있지 않음" (빈 글자 · 공백은 값이다)
            return column.isnot(None) if value is False else column.is_(None)
        if column_type == "number" and self._number_filter.supports_operator(filter_fn):
            return self._number_filter.apply(column, cast(NumberOperator, filter_fn), value)
        if column_type == "date" and self._date_filter.supports_operator(filter_fn):
            return self._date_filter.apply(column, cast(DateOperator, filter_fn), value)
        if column_type == "boolean" and self._boolean_filter.supports_operator(filter_fn):
            return self._boolean_filter.apply(column, cast(BooleanOperator, filter_fn), value)
        if column_type == "boolean" and filter_fn == "notEquals":
            # 글자 비교로 떨어지면 저장 꼴(1 · true)과 견줘 값이 있는 행이 모두 남았다 — NULL 은 어느 쪽에도 걸리지 않는다
            return not_(self._boolean_filter.apply(column, "equals", value))
        if self._list_filter.supports_operator(filter_fn):
            return self._list_filter.apply(column, cast(ListOperator, filter_fn), value)
        if self._text_filter.supports_operator(filter_fn):
            return self._text_filter.apply(column, cast(TextOperator, filter_fn), value)
        # 전부 미해당이면 텍스트 fuzzy 로 떨어뜨린다 (구 동작 유지)
        return self._text_filter.apply(column, cast(TextOperator, "fuzzy"), value)

    def _scalar_path_condition(self: "QueryBuilder", info: PathInfo, filter_fn: FilterFns, value: Any):
        def condition(column):
            _reject_non_scalar_value(value)
            coerced = _coerce_enum_filter_value(column, value)
            _reject_unknown_enum_value(column, filter_fn, coerced)
            _reject_uncastable_value(column, filter_fn, coerced)
            return self._scalar_condition(column, info.column_type, filter_fn, coerced)

        if info.crosses_to_many:
            exists = self._to_many_exists_condition(
                info.path,
                lambda col: [condition(col)],
                expanded=(*self.request.grouping, *self._declared_paths, *self._pivot_paths),
            )
            if exists is not None:
                return exists
        column, aliases_needed = self.path_resolver.resolve_nested_path(info.path)
        self._join_aliases(aliases_needed)
        return condition(column)

    def _apply_any_of(
        self: "QueryBuilder",
        paths: list[str],
        filter_fn: FilterFns,
        value: Any,  # pyright: ignore[reportGeneralTypeIssues]
        trusted: bool = False,
    ) -> QueryBuilder:
        """한 칸이 여러 컬럼을 본다 — 같은 조건을 각 경로에 걸어 OR 로 묶는다.

        화면의 한 칸이 여러 값을 **함께 보여줄 때**(발송처 = 업체명·연락처·주소) 그 칸의
        검색도 셋 다 봐야 한다. 경로 하나짜리 필터를 여러 개 보내면 AND 라 뜻이 달라진다.

        경로 하나라도 해석되지 않으면 `invalid_paths` 에 쌓여 400 이다(단일 경로와 같은 규약) —
        조용히 일부만 걸리면 "걸렀다고 믿고 전량을 보는" 그 사고가 다시 난다.
        """
        self._ensure_filters()
        if not trusted:
            for path in paths:
                self._authorize(path, "columnFilters")
        conditions = []
        for path in paths:
            try:
                path_info = self.column_inspector.analyze_path(path)
                if path_info.column_type == "relation":
                    raise ValueError("관계 경로는 여러 컬럼 필터(`a|b`)에 쓸 수 없다")
                conditions.append(self._scalar_path_condition(path_info, filter_fn, value))
            except TextLogicError as e:
                raise _text_logic_rejection(path, e) from e
            except ValueError as e:
                self.invalid_paths.append(f"{path}: {str(e)}")
        if conditions:
            self.query = self.query.where(or_(*conditions) if len(conditions) > 1 else conditions[0])
        return self

    def _apply_filter_by_type(
        self: "QueryBuilder",
        column,
        path_info: PathInfo,
        filter_fn: FilterFns,
        value: Any,
        path: str,  # pyright: ignore[reportGeneralTypeIssues]
        trusted: bool = False,
    ) -> SelectOfScalar:
        """타입에 따른 필터 적용"""
        try:
            column_type = path_info.column_type
            logger.debug("column_type: " + column_type)
            logger.debug("filter_fn: " + filter_fn)
            logger.debug("value: " + str(value))
            logger.debug("path: " + path)
            # 관계 필터 (우선순위 최고) - 모든 관계 연산자 지원 확인
            if filter_fn == "custom":
                return self.query

            # Enum 컬럼은 응답 직렬화형(값)과 저장형(이름)이 달라 그대로 비교하면 0건이 된다.
            value = _coerce_enum_filter_value(column, value)
            # 그러고도 안 읽히는 값은 DB 로 보내지 않는다 (IN 으로 내려가면 500 이 된다).
            _reject_unknown_enum_value(column, filter_fn, value)

            # Linear Filter 폴백 처리 (_apply_filter()에서 먼저 처리되지만 폴백용)
            if self._linear_filter.supports_operator(filter_fn):
                logger.debug(f"Linear 필터 적용 (폴백): {column} {filter_fn} {value}")
                from ...request import LinearOperator

                filter_fn_typed = cast(LinearOperator, filter_fn)
                return self._linear_filter.apply(column, filter_fn_typed, value, self.query, live=self._live_criteria)

            # Relation Filter
            if column_type == "relation" and self._relation_filter.supports_operator(filter_fn):
                logger.debug(f"관계 필터 적용: {column} {filter_fn} {value}")
                if path_info.is_nested and path_info.crosses_to_many:
                    # 앞의 목록을 조인하면 부모 행이 겹친다 — 그 목록에 걸고 나머지를 조건의 경로로 적는다
                    raise ValueError("목록 뒤의 관계에는 관계 필터를 걸 수 없다")
                filter_fn = cast(RelationOperator, filter_fn)
                # 조건의 column 은 관계 대상 기준 경로다 — `items` + `sku` = `items.sku`
                if not trusted and isinstance(value, dict):
                    for condition_column in self._relation_filter.condition_columns(value):
                        self._authorize(f"{path}.{condition_column}", "columnFilters")
                # EXISTS 도 1:N 의 삭제된 자식을 세지 않는다 — 응답의 자식 목록과 같은 기준
                prop = getattr(column, "property", None)
                target = getattr(getattr(prop, "mapper", None), "class_", None)
                live = self._live_criteria(prop, target, path) if target is not None else None
                return self._relation_filter.apply(
                    column,
                    filter_fn,
                    value,
                    self.query,
                    live=live,
                    nested_live=lambda prop, target, sub: self._live_criteria(prop, target, f"{path}.{sub}"),
                )
            if column_type == "relation":
                # 관계 자체에 스칼라 연산자(contains 등)를 걸면 관계 속성이 CAST 로 내려가 500 이었다
                raise ValueError(
                    f"관계 경로에는 관계 연산자(hasAny/hasAll/hasChild/hasNotChild)만 쓸 수 있다 ({filter_fn})"
                )

            # 스칼라 계열(숫자·날짜·불린·리스트·텍스트) — 조건 하나로 접힌다
            _reject_non_scalar_value(value)
            return self.query.where(self._scalar_condition(column, column_type, filter_fn, value))

        except Exception as e:
            logger.debug(f"    필터 적용 중 오류: {e}")
            raise e
