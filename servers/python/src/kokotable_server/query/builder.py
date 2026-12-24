from datetime import date, datetime, time
from decimal import Decimal
from typing import Any, Dict, FrozenSet, Iterable, List, Mapping, Optional, Sequence, Tuple, Union

from kokotable_server.errors import HTTPException
from kokotable_server.tree import Node, as_conditions, hide_deleted, loads, tree
from sqlalchemy import BigInteger, ColumnElement, Integer, Label, Select, SelectBase, UnaryExpression, and_, cast, func, tuple_
from sqlalchemy import inspect as sa_inspect
from sqlalchemy.orm import aliased
from sqlalchemy.sql import visitors
from sqlalchemy.sql.expression import ColumnClause
from sqlalchemy.sql.selectable import Subquery
from sqlmodel import Session, SQLModel, select

from ..limits import DEFAULT_LIMITS, TableLimits, enforce_request_limits
from ..request import GroupState, QueryResult, SourceRequest, TableRequest
from .expression import Written
from .filters.coerce import is_number_type, python_type
from .filters.column import ANY_OF_SEPARATOR, ColumnFilterMixin
from .filters.global_search import GlobalFilterMixin
from .grouping import GroupMixin
from .grouping.aggregate import ADDED, AGGREGATION_SKIPPED_KEYS, ROW_KEY, GroupAggregation, inside
from .grouping.group import is_relationship
from .pagination import PaginationMixin
from .scope import (
    ColumnInspector,
    Join,
    PathPolicy,
    PathResolver,
    attribute_kind,
    has_private_segment,
    is_selectable,
    primary_key,
    reduced,
    response_field_names,
)
from .sorting import SortingMixin


def read_select(statement: SelectBase) -> Tuple[Select, Any, Dict[str, ColumnElement]]:
    """앱이 쓴 `select` → (바탕 문장, 표의 모델, 라벨 붙은 열).

    모델 하나를 통째로 고른 `select` 는 조건을 그 문장에 바로 붙인다. 그 밖(집계 · 열만 고른 것 · union)은
    서브쿼리로 감싸고 그 결과 열을 표의 열로 본다.
    """
    chosen = statement.column_descriptions if isinstance(statement, Select) else []
    models = [item["expr"] for item in chosen if item["expr"] is item.get("entity")]
    if len(models) != 1 or not isinstance(models[0], type):  # 별칭(`aliased(Order)`)은 타입이 아니다
        source = statement.subquery()
        return Select(*source.c), source, {}  # sqlmodel 의 select 는 열이 하나면 행이 아니라 값을 준다
    model = models[0]
    cut = (statement._limit_clause, statement._offset_clause, statement._fetch_clause)
    if any(clause is not None for clause in cut) or statement._distinct or statement._group_by_clauses:
        raise ValueError(
            f"{model.__name__} 을 통째로 고른 select 에는 limit · offset · distinct · group_by 를 쓸 수 없다 — "
            "쪽은 요청이 정하고, 집계는 열만 골라 적는다"
        )
    labels: Dict[str, ColumnElement] = {}
    for item in chosen:
        name, expr = item["name"], item["expr"]
        if expr is model:
            continue
        if not name or name.startswith("_") or name in labels or attribute_kind(model, name) is not None:
            raise ValueError(f"select 에 더한 열의 이름이 없거나 {model.__name__} 의 열과 겹친다 — label() 로 다른 이름을 준다: {name}")
        labels[name] = expr.element if isinstance(expr, Label) else expr
    return statement.with_only_columns(model), model, labels


def _shown(path: str) -> str:
    """오류 메시지에 되돌려 줄 경로 — 클라이언트가 보낸 값이지만 길이는 자른다."""
    return path if len(path) <= 80 else path[:77] + "..."


class QueryBuilder(
    ColumnFilterMixin,
    GlobalFilterMixin,
    SortingMixin,
    PaginationMixin,
    GroupMixin,
):
    """QueryBuilder - Mixin 기반 오케스트레이터"""

    request: TableRequest

    def __init__(
        self,
        statement: SelectBase,
        *,
        policy: PathPolicy,
        request: Optional[SourceRequest] = None,
        session: Optional[Session] = None,
        with_deleted: Union[bool, Iterable[type]] = False,
        limits: Optional[TableLimits] = None,
        where: Any = None,
        pivot_paths: Sequence[str] = (),
    ):
        """
        Args:
            statement: 표의 바탕. 모델의 표시(`Deleted`)가 삭제를 정한다.
            policy: 클라이언트가 이름 댈 수 있는 컬럼 경로.
            with_deleted: True 는 지운 행을 모두, 모델의 목록은 그 모델의 지운 행만 함께 읽는다.
            limits: 요청 크기 상한 (`TableLimits`). None 이면 기본값.
            where: **모든** 생성 쿼리(목록·count·그룹 노드·집계·피벗 소스)에 걸리는 서버 조건 —
                테넌트·권한 스코프. 클라이언트 요청과 무관하게 항상 AND 로 걸린다.

        **요청은 복사해서 쓴다.** 빌더가 집계 키를 펼치는 등 요청을 고치는데, 호출자의 객체를 그대로
        고치면 같은 요청을 두 번 쓰는 호출자가 앞 호출의 흔적을 클라이언트 입력으로 다시 보낸다.
        """
        self.with_deleted: Union[bool, FrozenSet[type]] = (
            with_deleted if isinstance(with_deleted, bool) else frozenset(with_deleted)
        )
        conditions = as_conditions(where)
        self.base, model, labels = read_select(statement)
        self._root: Optional[Node] = None  # 모델을 통째로 고른 표 — 삭제 · 미리 읽기 · 기본 정렬을 모델의 표시가 정한다
        if not is_selectable(model):
            self._root = root = tree(model)

            def live(clause: Any) -> Any:
                return hide_deleted(clause, root, self._shows_deleted)

            self.base_order = [live(item) for item in self.base._order_by_clauses]  # 요청의 정렬 뒤에 붙는다
            self.base = live(self.base.order_by(None))
            labels = {name: live(expr) for name, expr in labels.items()}
            conditions = [live(condition) for condition in conditions]
            if not self._shows_deleted(model):
                conditions.extend(root.live(model))
        self.model = model
        self.session = session
        self.group_aggregations: Mapping[str, GroupAggregation] = {}

        # 요청을 읽어 모으는 것 — 행 · 건수 · 그룹 · 피벗의 문장은 모두 여기서 마지막에 만든다 (`_statement`)
        self.conditions: List[ColumnElement] = conditions
        self.joins: Dict[str, Join] = {}  # {관계 경로: 조인}
        self.order: List[UnaryExpression] = []
        self.page: Optional[Tuple[int, int]] = None  # (offset, limit)
        self.labels = labels  # 앱이 모델 옆에 더 고른 열
        self.extras: Dict[str, ColumnElement] = dict(labels)  # 그룹과 피벗의 원본에 싣는 식 — computed_field · 투영 · 가상 열도

        self.limits = limits or DEFAULT_LIMITS
        self.policy = policy
        self._policy_response_model: Optional[type] = None
        # 피벗의 축이 펼치는 목록만 구분한다. 권한 검사 전이므로 서버가 신뢰하는 경로와 섞지 않는다.
        self._expanded_paths = tuple(pivot_paths)
        self._line_conditions: Dict[str, List[ColumnElement]] = {}  # {값을 더할 목록: 그 목록에 건 필터} — 맞는 줄의 값만 더한다
        # 경로 검사를 마친 집계 키 — computed_field 전개가 만든 키(`x__0`)까지 (register_columns)
        self._aggregation_keys_checked: set = set()
        # 컴포넌트 초기화
        self.column_inspector = ColumnInspector(model)
        self.column_inspector.add_sql_columns(labels)
        self.path_resolver = PathResolver(model, self.column_inspector)

        # 상태 추적
        self.invalid_paths = []
        # 총 개수를 세는 문장을 앱이 바꿀 자리 — None 이면 이 빌더의 조건으로 센다 (`count`)
        self.row_count_query: Optional[Select] = None
        # 요청에 `globalFilterFields` 가 있을 때 전역 검색이 실제로 본 열 — 응답 `meta.globalFilterFields`
        self.global_filter_searched: Optional[List[str]] = None
        self._virtual_agg_map: dict = {}  # tuple computed_field collapse 맵
        # 그룹 모드 상태 — 정렬 · 쪽 · 그룹 문장이 읽는다 (Mixin 끼리 암묵 통신하지 않는다)
        self._group_state: Optional["GroupState"] = None
        # 요청 데이터 파싱 — 내부는 **항상 전체 모양**이다. 좁은 계약(SourceRequest)이
        # 들어오면 표 전용 필드를 기본값으로 채워 넓힌다. 그래야 조립 파이프라인이
        # 요청 종류를 되묻지 않고, 호출부 59곳도 그대로 돈다.
        if isinstance(request, TableRequest):
            self.request = request.model_copy(deep=True)
        elif request is not None:
            self.request = TableRequest(**request.model_dump())
        else:
            self.request = TableRequest()
        enforce_request_limits(self.request, self.limits)

    # ===== 오케스트레이션 =====
    def apply_global_filter(self, columns: Optional[List[str]] = None) -> "QueryBuilder":
        """TableRequest의 전역 필터를 Query에 적용

        Args:
            columns: 검색 대상 컬럼 경로 목록. None이면 자동탐색.
                     예: ["name", "code", "supplier.name"]
        """
        condition = self._search_condition(self.request.globalFilter, columns)
        if condition is not None:
            self.conditions.append(condition)
        return self

    # apply_sorting()은 SortingMixin에서 정의 (_group_state 참조)
    # apply_pagination()은 PaginationMixin에서 정의 (_group_state 참조)

    def _project(self, paths: Iterable[str]) -> None:
        """요청이 참조할 **관계 경유 컬럼**을 서브쿼리에 싣는다. 라벨은 경로 그대로다 (`item.code AS "item.code"`).

        물리 컬럼(점 없는 이름)은 조용히 건너뛴다 — 바탕이 이미 그 이름으로 싣고 있어서 다시 얹으면 라벨
        충돌(InvalidRequestError)이 난다. 점 없는 이름이 Tier1 hybrid_property(관계 집계 등)면 물리 컬럼이
        아니므로 그 `.expression` 을 얹는다 — 안 그러면 피벗의 값 소스에 실리지 않아 "없는 컬럼" 취급된다.

        **조인은 LEFT 다**(1:N 도). 부모가 없으면 값이 NULL 이어야지 행이 사라지면 안 된다.
        """
        for path in paths:
            if "." not in path:
                if path in self.column_inspector._hybrid_properties:
                    self.extras[path] = getattr(self.model, path)
                elif path in self.column_inspector._prebuilt_sql:
                    # SQL 로 번역된 computed_field — 피벗 축 · 값으로 쓰면 서브쿼리에 실려야 한다
                    # (클라이언트 모드는 계산 열 값으로 피벗한다)
                    self.extras[path] = self.column_inspector._prebuilt_sql[path]
                continue
            column = self.resolve_column(path)
            if column is None:
                # 해석 실패를 None 으로 담으면 서브쿼리 조립의 `.label` 에서
                # AttributeError(500)가 된다 — invalid_paths 로 보내 400 계약을 따른다.
                self.invalid_paths.append(path)
                continue
            self.extras[path] = column

    def resolve_column(self, path: str):
        """경로 -> 컬럼. 필요한 조인을 **LEFT 로** 걸고 돌려준다 (중복 조인 없음).

        가상 컬럼 수식이 `item.code` 같은 단일 값 경로를 참조할 때도 이 함수를 쓴다.
        해석 실패는 None 이다: 호출자가 "물리 컬럼인가 / 응답 전용 필드인가"를
        마저 판단해야 해서 여기서 예외로 끊지 않는다.
        """
        try:
            column = self._column(path, isouter=True)
        except ValueError:
            return None
        return None if is_relationship(column) else column

    def _resolve_virtual_column(self, path: str):
        # 가상 열은 부모마다 값 하나다. 자식마다 펼치는 그룹·피벗의 투영과 다르다.
        if self.column_inspector.analyze_path(path).crosses_to_many:
            return None
        return self.resolve_column(path)

    # ===== 경로 허용 — 클라이언트 경로가 SQL 로 내려가는 유일한 관문 =====

    def _is_client_alias(self, path: str) -> bool:
        """요청이 등록한 가상 컬럼 alias 인가 — 모델 속성과 겹치면 alias 로 치지 않는다.

        겹치는 alias 를 허용 이름으로 치면 `{"password_hash": {"expr": "{name}"}}` 로
        등록한 뒤 집계 키 `password_hash` 가 서브쿼리의 **물리 컬럼**을 집는다(서브쿼리는
        물리 컬럼을 먼저 싣는다). 겹치면 그 이름은 정책이 판정한다.
        """
        if "." in path or path.startswith("_"):
            return False
        if path not in self.column_inspector._virtual_columns:
            return False
        return attribute_kind(self.model, path) is None

    def authorize_path(self, path: str, origin: str = "path") -> None:
        """클라이언트가 보낸 컬럼 경로 하나를 허용 정책에 대어 본다 — 아니면 HTTPException(400).

        **해석보다 먼저 부른다.** 없는 경로와 금지된 경로가 같은 응답(같은 문구)을 받아야
        "그 컬럼이 있는가" 가 새지 않는다. 문구에 물리 컬럼 목록을 싣지 않는다.

        허용되는 것: 정책(`PathPolicy.allows`) · 요청이 등록한 가상 컬럼 alias · 허용된 목록의 열을 줄인 열(`lines.qty:sum`).
        줄인 열은 여기서 식을 만들어 표의 열처럼 등록한다 — 모든 자리가 이 검사를 먼저 지난다.
        """
        if not isinstance(path, str) or not path:
            raise HTTPException(status_code=400, detail=f"{origin}: 컬럼 경로가 비어 있다")
        policy = self.policy
        if self._is_client_alias(path) or policy.allows(path):
            return
        reduction = reduced(path)
        if reduction and policy.allows(reduction[0]):
            if path not in self.column_inspector._prebuilt_sql:
                expr = self._reduce(*reduction)
                if expr is None:
                    raise HTTPException(status_code=400, detail=f"{origin}: 하나로 줄일 수 없는 열 — '{_shown(path)}'")
                self.column_inspector.add_sql_columns({path: expr})
            return
        if not has_private_segment(path) and policy.too_deep(path):
            raise HTTPException(
                status_code=400,
                detail=f"{origin}: 컬럼 경로가 너무 깊다 — '{_shown(path)}' (최대 {policy.max_depth} 단계)",
            )
        raise HTTPException(status_code=400, detail=f"{origin}: 허용되지 않은 컬럼 경로 — '{_shown(path)}'")

    def _reduce(self, path: str, how: str) -> Optional[ColumnElement]:
        """목록을 지나는 열을 표의 행마다 값 하나로 — 조인 없이 상관 서브쿼리로 읽는다. 줄일 수 없는 열이면 None.

        빈 값은 건너뛰고, 값이 하나도 없으면 sum · count 는 0, max · min 은 빈 값이다. 받은 행으로 셈하는 화면과 같다.
        """
        *steps, name = path.split(".")
        entity, model, joined, many = self.model, self.model, [], False
        for step in steps:
            link = getattr(entity, step)
            model = link.property.mapper.class_
            entity = aliased(model)
            live = self._live_criteria(link.property, entity)
            joined += [link.of_type(entity)] if live is None else [link.of_type(entity), live]
            many = many or link.property.uselist
        if not many or attribute_kind(model, name) not in ("column", "hybrid"):
            return None
        column = getattr(entity, name)
        kind = python_type(column)
        if how == "count":
            value = func.count(column)
        elif how == "sum":
            if not is_number_type(kind):
                return None
            total = func.coalesce(func.sum(column), 0)
            # PostgreSQL 은 bigint 의 합계를 numeric 으로 준다 — 정수로 두지 않으면 그룹 값이 글자로 나간다
            value = cast(total, BigInteger) if kind is int else Written(total)
        elif kind is bool:
            value = getattr(func, how)(cast(column, Integer)) == 1  # PostgreSQL 에는 참거짓의 max 가 없다
        elif kind in (int, float, Decimal, str, date, datetime, time) or getattr(column.type, "enums", None):
            value = getattr(func, how)(column)
        else:
            return None  # JSON · UUID 처럼 크기를 견줄 수 없는 값 — PostgreSQL 이 500 을 낸다
        return select(value).where(*joined).correlate(self.model).scalar_subquery()

    # 짧은 이름 — Mixin 들이 쓴다
    _authorize = authorize_path

    def _authorize_vc_identifier(self, name: str) -> None:
        """가상 컬럼 수식 안의 식별자. 경로 정책에 더해 **응답 모델 전용 필드**(모델 속성이
        아닌 DTO 필드)도 허용한다 — 그 값은 이미 응답에 실리고, 파이썬 폴백으로만 계산된다."""
        if (
            "." not in name
            and not name.startswith("_")
            and name in response_field_names(self._policy_response_model)
            and attribute_kind(self.model, name) is None
        ):
            return
        self.authorize_path(name, "virtualColumns")

    def _shows_deleted(self, model: type) -> bool:
        return self.with_deleted if isinstance(self.with_deleted, bool) else model in self.with_deleted

    def _live_criteria(self, prop, target_entity):
        """1:N hop 의 대상이 soft delete 면 "살아있는 행만" 조건 — 아니면 None.

        필터·정렬·그룹 경로의 JOIN, 관계 필터의 EXISTS 가 쓴다. 1:N 만 건다:

        - 1:N 은 응답의 자식 목록도 삭제분을 거르고 읽는다. 경로가 삭제된 자식을 지나가면 응답에 없는
          행으로 필터가 걸리고 값이 샌다.
        - N:1(`item.code`)은 걸지 않는다. 살아 있는 행이 삭제된 대상을 가리키는 것은 정상
          데이터이고 응답(관계 로드)도 그 대상을 그대로 보여 준다 — 거르면 "보이는 값으로
          검색이 안 되는" 행이 생기고, INNER 조인 경로에서는 부모 행이 사라진다.
        """
        if prop is None or not getattr(prop, "uselist", False) or self._shows_deleted(prop.mapper.class_):
            return None
        column_name = tree(prop.mapper.class_).deleted
        if not column_name:
            return None
        return getattr(target_entity, column_name) == False  # noqa: E712  SQL 표현식

    def _column(self, path: str, *, isouter: bool = False):
        """경로 -> 컬럼. 지나는 관계의 조인을 적어 둔다 — **모든 경로 조인의 유일한 입구.** 못 풀면 ValueError 다.

        N:1 은 늘 LEFT 다. INNER 면 고객이 없는 주문이 고객 열로 정렬 · 그룹 · 필터하는 순간 사라진다
        (클라이언트 모드와 나머지 세 백엔드는 남긴다). 1:N 은 자식마다 한 줄로 펼치는 그룹이라 INNER 고,
        투영(`resolve_column`)만 `isouter` 로 부모를 남긴다. 1:N 대상이 soft delete 면 ON 절에 "살아있는 행만" 을 붙인다 (`_live_criteria`).
        """
        column, needed = self.path_resolver.resolve_nested_path(path)
        for relationship_attr, alias, join_path in needed:
            prop = relationship_attr.property
            onclause = relationship_attr.of_type(alias)
            live = self._live_criteria(prop, alias)
            self.joins[join_path] = Join(
                alias,
                (onclause if live is None else onclause.and_(live),),
                isouter=isouter or not prop.uselist,
                to_one=prop._use_get,
            )
        return column

    def register_columns(self, response_model: type[SQLModel] | None = None) -> "QueryBuilder":
        """Tier 2/3 컬럼 등록 - 필터링 전에 호출"""
        if response_model:
            self.column_inspector.auto_discover_computed_fields(response_model)
        if self.request.virtualColumns:
            taken = next((alias for alias in self.request.virtualColumns if alias in self.labels), None)
            if taken is not None:
                raise HTTPException(status_code=400, detail=f"virtualColumns: '{taken}': 표의 열 이름과 겹친다")
            try:
                self.column_inspector.register_virtual_columns(
                    self.request.virtualColumns,
                    response_model=response_model or self.model,
                    resolve=self._resolve_virtual_column,
                    authorize=self._authorize_vc_identifier,
                )
            except ValueError as e:
                # 수식 오류는 요청 오류다 — 500 이 아니라 400 (문구에 물리 컬럼 목록을 싣지 않는다)
                raise HTTPException(status_code=400, detail=f"virtualColumns: {e}") from e
            # SQL 로 내려갈 수 있는 vc 는 서브쿼리 컬럼으로 올린다 — 그래야 GROUP BY /
            # 집계 대상이 된다 (라벨 축 `[{item_code}]{item_name}` 이 이 경로로 성립).
            self.extras.update(self.column_inspector.sql_virtual_columns())
        # 집계 키도 클라이언트 경로다 — computed_field 전개(아래)가 키를 바꾸기 전에 본다.
        # idx·deleted 는 집계가 원래 건너뛰는 키라(AggMixin) 값이 나가지 않는다 — 묻지 않는다.
        for key in list((self.request.aggregation or {}).keys()):
            if key not in AGGREGATION_SKIPPED_KEYS:
                self.authorize_path(key, "aggregation")
                self._check_aggregation(key)
        if response_model and getattr(self.request, "aggregation", None):
            from kokotable_server.query.grouping.aggregate import enrich_computed_fields

            # 대입이 아니라 병합이다 — 위에서 올린 vc 컬럼을 덮으면 그 축이 사라진다.
            computed_cols, self._virtual_agg_map = enrich_computed_fields(response_model, self.model, self.request)
            self.extras.update(computed_cols)
        # 전개 뒤의 키 — 검사를 마친 키에서 나온 것들이다 (AggMixin 이 다시 묻지 않는다)
        self._aggregation_keys_checked = set((self.request.aggregation or {}).keys())
        return self

    def _check_aggregation(self, key: str) -> None:
        """관계를 지나는 집계는 목록의 열만 한다 — 하나만 연결된 행의 값(`customer.balance`)은 주문마다 되풀이되고, 관계 자체는 값이 없다."""
        if key in self.extras or key in self.column_inspector.columns or reduced(key):
            return
        if "." not in key and attribute_kind(self.model, key) != "relationship":
            return
        try:
            info = self.column_inspector.analyze_path(key)
            if info.crosses_to_many and info.column_type != "relation":
                return
        except ValueError:
            pass
        raise HTTPException(status_code=400, detail=f"집계할 수 없는 열 — '{_shown(key)}'")

    def _reject_invalid_paths(self) -> None:
        """해석 못 한 경로가 하나라도 있으면 400 — 조용히 버리지 않는다.

        예전엔 `invalid_paths` 에 담아 두고 아무도 읽지 않았다. 그래서 컬럼명을 오타 내면
        WHERE 절이 통째로 빠진 채 200 이 나갔다 — 사용자는 걸렀다고 믿고 전량을 본다.
        정렬은 더 나쁘다: ORDER BY 가 사라져 기본 정렬조차 없는 상태로 LIMIT/OFFSET 이
        걸린다(페이지 간 순서 보장 상실).

        "필터가 안 먹었다"보다 "요청이 틀렸다"가 낫다. 걸리는 것은 전부 호출자의 오타이거나
        개명을 못 따라온 코드다.
        """
        if not self.invalid_paths:
            return
        # selectable(subquery/CTE) 소스에는 __name__ 이 없다 — 이름은 메시지용일 뿐이라
        # 여기서 AttributeError 로 바뀌면 400 이 500 이 된다.
        source = (
            getattr(self.model, "__tablename__", None)
            or getattr(self.model, "__name__", None)
            or getattr(self.model, "name", "source")
        )
        raise HTTPException(
            status_code=400,
            detail=f"{source}: 해석할 수 없는 컬럼 경로 — " + "; ".join(self.invalid_paths),
        )

    # ===== 쿼리 빌드 =====
    def _ordered(self) -> Select:
        query = self._statement().order_by(*self.order)
        return query if self.page is None else query.offset(self.page[0]).limit(self.page[1])

    def _lists(self) -> List[str]:
        """조인해 펼친 목록의 경로 — 그 줄 수만큼 표의 행이 겹친다."""
        return [
            path for path, join in self.joins.items() if getattr(getattr(join.on[0], "property", None), "uselist", False)
        ]

    def _row_keys(self) -> List[Tuple[ColumnElement, str]]:
        """펼친 목록이 있을 때 원본에 함께 싣는 기본 키 — 집계가 같은 주문과 같은 줄을 알아본다 (`Once`)."""
        entities = {path: self.joins[path].alias for path in self._lists()}
        if not entities:
            return []
        keys = [(key, path) for path, entity in {"": self.model, **entities}.items() for key in primary_key(entity)]
        return [
            *((key, f"{ROW_KEY}{i}.{path}") for i, (key, path) in enumerate(keys)),
            *((and_(*conditions), f"{ADDED}.{path}") for path, conditions in self._line_conditions.items()),
        ]

    def _expand_values(self, paths: Sequence[str]) -> None:
        """집계할 값의 목록을 붙인다 — 줄이 없는 주문도 남게 LEFT 로.

        그 목록에 건 필터는 맞는 줄의 값만 더하게도 한다. 어느 주문을 셀지는 이미 건 조건이 정하므로 값을 더해도 건수가
        바뀌지 않고, 줄은 목록마다 따로 고르므로 다른 값의 합도 바뀌지 않는다.
        """
        if self.invalid_paths:
            return  # 400 이 될 요청 — 필터를 다시 읽으면 같은 오류가 두 번 적힌다
        before = self._lists()
        for path in paths:
            self.resolve_column(path)
        added = [path for path in self._lists() if path not in before]
        owners = {max((path for path in added if name.startswith(f"{path}.")), key=len, default="") for name in paths}
        chosen, expanded = self.conditions, self._expanded_paths
        for path in added:
            if path not in owners:
                continue  # 지나기만 하는 목록 — 더할 값이 없다
            chain = tuple(f"{outer}." for outer in added if inside(path, outer))
            self.conditions, self._expanded_paths = [], (*expanded, f"{path}.")
            for batch in (self.request, *self.request.filterStages):
                on_lists = [
                    column_filter
                    for column_filter in batch.columnFilters
                    if any(
                        part.strip().startswith(chain) and not reduced(part.strip())
                        for part in column_filter.id.split(ANY_OF_SEPARATOR)
                    )
                ]
                self._collect_filters(batch, on_lists)
            if self.conditions:
                self._line_conditions[path] = self.conditions
        self.conditions, self._expanded_paths = chosen, expanded

    def _statement(self, joins: Optional[Dict[str, Join]] = None) -> Select:
        """바탕 + 조인 + 조건. 행 · 건수 · 그룹 · 피벗이 모두 여기서 갈라진다."""
        joins = self.joins if joins is None else joins

        def joined(kept: Dict[str, Join]) -> Select:
            query = self.base
            for join in kept.values():
                query = query.join(*join.on, isouter=join.isouter)
            return query

        query = joined(joins).where(*self.conditions) if self.conditions else joined(joins)
        lists = [path for path in self._lists() if path in joins]
        if not lists or self._group_state is None or self._group_state.mode != "rows":
            return query
        # 펼친 그룹의 행 — 맞는 줄이 여럿이어도 주문은 한 번 나온다
        keys = primary_key(self.model)
        matched = query.add_columns(*(key.label(f"{ROW_KEY}{i}") for i, key in enumerate(keys))).subquery()
        found = select(*(matched.c[f"{ROW_KEY}{i}"] for i in range(len(keys))))
        rows = joined({p: j for p, j in joins.items() if not any(p == path or p.startswith(f"{path}.") for path in lists)})
        return rows.where((keys[0] if len(keys) == 1 else tuple_(*keys)).in_(found))

    @property
    def query(self) -> Select:
        """지금까지 모은 것으로 만든 행 문장 — 연결된 행을 읽는 설정은 `build()` 가 얹는다."""
        return self._ordered().add_columns(*(expr.label(name) for name, expr in self.labels.items()))

    @query.setter
    def query(self, query: Select) -> None:
        # 받은 문장에는 모은 것이 이미 다 들어 있다. 별칭은 `path_resolver` 가 기억하므로 뒤의 경로도 그 조인을 쓴다
        self.base, self.conditions, self.joins, self.order, self.page = query, [], {}, [], None

    def _count_joins(self) -> Dict[str, Join]:
        """건수에 드는 조인 — 기본 키로 잇는 관계는 행 수를 바꾸지 않으므로, 조건이 읽지 않으면 뺀다."""
        read = {
            element.table
            for condition in self.conditions
            for element in visitors.iterate(condition)
            if isinstance(element, ColumnClause)
        }
        needed = [path for path, join in self.joins.items() if not join.to_one or sa_inspect(join.alias).selectable in read]
        return {
            path: join
            for path, join in self.joins.items()
            if any(end == path or end.startswith(f"{path}.") for end in needed)
        }

    def build(self) -> Select:
        """실행 가능한 최종 쿼리. **필터 조립의 끝이자 실행의 유일한 입구다.**

        관계는 층마다 SQL 하나로 미리 읽고(N+1 방지), 지운 자식은 읽을 때 뺀다 — 조회 후 파이썬으로 걷어내지 않는다.
        """
        self._reject_invalid_paths()
        return self.query.options(*loads(self._root, self._shows_deleted)) if self._root else self.query

    def subquery(self):
        """조립된 쿼리 + 파생 컬럼(투영·가상)을 담은 서브쿼리.

        `build()` 가 ORM 엔티티 쿼리(eager load 포함)를 주는 반면 이쪽은 컬럼 집합이다.
        """
        self._reject_invalid_paths()
        return self._build_filtered_subquery(self._ordered(), [])

    def source(self, paths: Iterable[str]) -> Subquery:
        """피벗의 원본 — 조건에 맞는 모든 행에 `paths` 의 값을 얹는다. 집계의 원본이라 차례도 쪽도 없다.
        축(`pivot_paths`)이 펼치지 않은 목록의 값은 그룹의 집계처럼 더한다.

        해석하지 못한 경로는 싣지 않는다. 없는 이름은 부르는 쪽이 모아서 알린다.
        """
        self._reject_invalid_paths()
        paths = list(paths)
        self._expand_values(paths)
        self._project(paths)
        self.invalid_paths.clear()
        return self._build_filtered_subquery(self._statement(), self._row_keys())

    def virtual_row_values(self, session: Session, rows: Sequence[Any]) -> Optional[List[Dict[str, Any]]]:
        """SQL 로 번역된 가상 컬럼의 행 값 — 행마다 `{alias: 값}`, 행 순서 그대로.

        거르고 정렬한 **바로 그 SQL 식**을 읽는다. 파이썬으로 다시 계산하면 날짜(epoch 의 시간대 ·
        날짜가 없는 행)와 참거짓 · NULL 이 거르는 값과 어긋났다. `execute()` 는 행과 함께 읽어 `values` 에 두므로
        부를 일이 없다. 앱이 `build()` 를 직접 실행해 받은 행의 값을 기본 키로 한 번 더 읽는 자리다.
        기본 키가 없으면 None — 파이썬 폴백.
        """
        exprs = self.column_inspector.sql_row_virtuals()
        if not exprs or not rows:
            return None
        mapper = sa_inspect(self.model, raiseerr=False)
        keys = getattr(mapper, "primary_key", ())
        if getattr(self.model, "c", None) is not None or not keys:
            return None
        attributes = [mapper.get_property_by_column(key).key for key in keys]
        ids = [tuple(getattr(row, attribute, None) for attribute in attributes) for row in rows]
        labels = {alias: f"__vc_{i}" for i, alias in enumerate(exprs)}
        # 이 빌더의 쿼리(조인 · 조건 포함)에서 쪽 나눔 · 정렬만 뗀다 — 식이 기대는 조인 별칭이 그대로 있다
        base = self._statement().order_by(None).limit(None).offset(None)
        base = base.add_columns(*(expr.label(labels[alias]) for alias, expr in exprs.items()))
        values: Dict[tuple, Dict[str, Any]] = {}
        wanted = list(dict.fromkeys(i for i in ids if None not in i))
        for start in range(0, len(wanted), 500):
            chunk = wanted[start : start + 500]
            found = keys[0].in_([i[0] for i in chunk]) if len(keys) == 1 else tuple_(*keys).in_(chunk)
            rows_query = base.where(found).subquery()
            columns = [rows_query.c[name] for name in (*(key.name for key in keys), *labels.values())]
            for row in session.execute(select(*columns)):
                values[tuple(row[: len(keys)])] = dict(zip(labels, row[len(keys) :]))
        return [values.get(i, {}) for i in ids]

    def fill_virtual_columns(self, rows: Sequence[Any], sql_values: Optional[List[Dict[str, Any]]] = None) -> None:
        """실행 결과(응답 객체)에 가상 컬럼 값을 채운다 — `sql_values`(`QueryResult.values`)가 있으면 그 값을.

        조립·실행이 끝난 뒤 호출한다 — 티어 판정은 column_inspector 소유다.
        """
        self.column_inspector.fill_virtual_columns(rows, sql_values)

    def execute(self, session: Session) -> "QueryResult":
        """조립된 요청을 실행한다 — **모드 분기는 여기서 끝난다.**

        그룹이든 아니든 `QueryResult{total_count, rows, groups, values}` 하나로 돌려주므로
        호출자가 `execute_group()` 결과가 None 인지 보고 일반 경로를 손수 잇는
        보일러플레이트가 필요 없다 (그 복붙이 3곳에 있었다).

        DTO 변환과 응답 봉투는 여전히 밖의 몫이다 — 빌더는 행까지만 책임진다.
        """
        result = self.execute_group(session)
        if result is not None:
            return result
        return self._execute_rows(session)

    def _execute_rows(self, session: Session) -> "QueryResult":
        """건수와 이 쪽의 행. 식 열의 값은 행 문장이 함께 읽는다 — 거르고 정렬한 바로 그 식의 값이다."""
        total_count = self.count(session)
        formulas = self.column_inspector.sql_row_virtuals()
        # shortcut: 서브쿼리 표의 식은 파이썬이 채운다 — SQL 번역기가 `subquery.c` 의 열을 읽게 되면 이 조건을 뺀다
        if is_selectable(self.model) or not (self.labels or formulas):
            found = session.execute(self.build())  # sqlalchemy 의 select 에 exec 는 `(행,)` 을 준다
            return QueryResult(total_count=total_count, rows=list(found.scalars() if self._root else found))
        names = [*self.labels, *formulas]
        # shortcut: PostgreSQL 은 차례를 정하기 전에 쪽 밖의 행에서도 식을 계산한다. 결과가 64비트를 넘는 행이 하나라도 있으면
        # 정렬한 쪽이 500 이다 — 그런 표가 나오면 쪽의 행을 먼저 고르고 그 행에서만 식을 읽는다
        query = self.build().add_columns(*(expr.label(name) for name, expr in formulas.items()))
        found = session.execute(query).all()
        return QueryResult(
            total_count=total_count,
            rows=[row[0] for row in found],
            values=[dict(zip(names, row[1:])) for row in found],
        )

    def count(self, session: Session) -> int:
        """조립된 필터 기준 전체 행 수 — 페이지로 자르기 **전** 기준이다. 그룹 노드를 읽는 요청이면 그룹 수."""
        self._reject_invalid_paths()
        query = self.row_count_query
        if query is None and self._group_state is not None and self._group_state.mode == "groups":
            query = self._group_count_query()
        elif query is None:
            # 앱이 `query` 를 통째로 바꿨으면 그 문장에 차례와 쪽이 들어 있다
            rows = self._statement(self._count_joins()).order_by(None).limit(None).offset(None)
            query = select(func.count()).select_from(rows.subquery())
        return session.exec(query).one()

    # ===== Properties =====
    @property
    def pagination(self) -> Dict:
        """페이지네이션 정보 반환"""
        return {
            "pageIndex": self.request.pagination.pageIndex,
            "pageSize": self.request.pagination.pageSize,
            "offset": self.request.pagination.pageIndex * self.request.pagination.pageSize,
        }

    @property
    def sorting(self) -> List[Dict]:
        """정렬 정보 반환"""
        return [{"id": sort.id, "desc": sort.desc} for sort in self.request.sorting]

    @property
    def column_filters(self) -> List[Dict]:
        """컬럼 필터 정보 반환"""
        return [
            {
                "id": f.id,
                "value": f.value,
                "filterFn": self.request.columnFilterFns.get(f.id, "fuzzy"),
            }
            for f in self.request.columnFilters
        ]

    @property
    def global_filter(self) -> Dict:
        """글로벌 필터 정보 반환"""
        return {
            "filter": self.request.globalFilter,
            "filterFn": self.request.globalfilterFns,
        }
