from datetime import datetime
from operator import ge, le
from typing import Any, List

from kokotable_server.query.filters.common import BaseFilter
from kokotable_server.request import LIST_OPERATORS, ListOperator
from sqlalchemy import ColumnElement, and_, or_, true

from .coerce import coerce_value, compare, python_type, spellings

# EMPTY 필터 값 상수 (프론트엔드와 동일)
EMPTY_FILTER_VALUE = "EMPTY"


def _is_enum_column(column: ColumnElement) -> bool:
    """enum 컬럼인가 — 멤버 목록(`type.enums`)이 있으면 그렇다.

    enum 에 빈 문자열 멤버는 없으므로 `column == ""` 는 어떤 행도 못 맞춘다. 그런데
    네이티브 enum(PostgreSQL)에서는 그 비교가 캐스팅 오류를 일으킨다.
    """
    return bool(getattr(getattr(column, "type", None), "enums", None))


class ListFilter(BaseFilter[ListOperator]):
    """리스트 필터 구현"""

    def supports_operator(self, operator: str) -> bool:
        return operator in LIST_OPERATORS

    def _build_condition_with_empty(
        self, column: ColumnElement, values: List[Any], include_empty: bool, negate: bool = False
    ) -> ColumnElement:
        """
        EMPTY 처리를 포함한 조건 생성

        Args:
            column: 대상 컬럼
            values: 실제 필터 값들 (EMPTY 제외)
            include_empty: EMPTY가 선택되었는지 여부
            negate: notIn의 경우 True
        """
        conditions = []

        # EMPTY가 선택된 경우: NULL 또는 빈 문자열 조건 추가
        # (글자 열이 아니면 NULL 만 본다 — enum · 숫자 · 날짜 · 참거짓에는 빈 글자가 없고, 견주면 PostgreSQL 이 500)
        if include_empty:
            if _is_enum_column(column) or python_type(column) not in (str, None):
                empty_condition = column.isnot(None) if negate else column.is_(None)
            elif negate:
                # notIn + EMPTY: NULL/빈 문자열이 아닌 것만
                empty_condition = and_(column.isnot(None), column != "")
            else:
                empty_condition = or_(column.is_(None), column == "")
            conditions.append(empty_condition)

        # 실제 값 필터링
        if values:
            if negate:
                conditions.append(~column.in_(values))
            else:
                conditions.append(column.in_(values))

        # 조건 결합
        if not conditions:
            # 조건이 없으면 모든 행 반환 (필터 없음과 동일)
            return column.isnot(None) | column.is_(None)  # 항상 True

        if negate:
            # notIn: 모든 조건을 AND로 결합
            return and_(*conditions) if len(conditions) > 1 else conditions[0]
        else:
            # in: 조건 중 하나만 만족하면 됨 (OR)
            return or_(*conditions) if len(conditions) > 1 else conditions[0]

    def apply(self, column: ColumnElement, operator: ListOperator, value: Any) -> ColumnElement:
        """리스트 필터 적용"""
        # 스칼라 값은 한 칸짜리 목록이다 — 그대로 두면 `"" in 1` 이 TypeError(500)였고,
        # 문자열은 글자 단위로 쪼개져 `IN ('a','b','c')` 가 됐다.
        if not isinstance(value, list):
            value = [value]
        # 받은 그대로 두 칸이면 범위다 — 빈 칸을 뺀 뒤에 세면 세 칸짜리 목록이 범위가 된다
        if operator == "between" and len(value) == 2:
            # 비어 있는 끝(null · 빈 글자)은 열린 경계다
            low, high = value
            bounds = []
            if low is not None and low != "":
                bounds.append(compare(column, ge, coerce_value(column, low)))
            if high is not None and high != "":
                bounds.append(compare(column, le, coerce_value(column, high)))
            return and_(*bounds) if bounds else true()
        # 빈 문자열 제거 (단, EMPTY 상수는 유지)
        if isinstance(value, list):
            value = [v for v in value if v != "" or v == EMPTY_FILTER_VALUE]
        if "" in value:
            value = [v for v in value if v != ""]

        if not isinstance(operator, str) or operator not in LIST_OPERATORS:
            operator = "in"  # 기본값

        # EMPTY 값 처리
        include_empty = False
        if isinstance(value, list) and EMPTY_FILTER_VALUE in value:
            include_empty = True
            value = [v for v in value if v != EMPTY_FILTER_VALUE]

        # 목록의 null 은 값이 아니다(NOT IN 에 NULL 이 끼면 0건). 나머지는 열 타입으로 — 글자로 온 숫자 · 날짜 · 참거짓
        given = [v for v in value if v is not None]
        value = [coerce_value(column, v) for v in given]
        for text, bound in zip(given, value):
            if bound is None:  # 숫자 열의 공백뿐인 글자 — NULL 로 묶이면 `NOT IN` 이 모든 행을 뺐다
                raise ValueError(f"숫자 컬럼에 '{text}' 를 넣을 수 없다")

        value = [bound for v in value for bound in (spellings(column, v) if isinstance(v, datetime) else (v,))]

        if operator == "in" and isinstance(value, list):
            return self._build_condition_with_empty(column, value, include_empty, negate=False)
        elif operator == "notIn" and isinstance(value, list):
            return self._build_condition_with_empty(column, value, include_empty, negate=True)
        elif (operator == "inArray" or operator == "inArrayFilter") and isinstance(value, list):
            # 셀 값이 필터 배열에 포함되는지 확인
            return self._build_condition_with_empty(column, value, include_empty, negate=False)
        elif operator == "notInArray" and isinstance(value, list):
            # 셀 값이 필터 배열에 포함되면 제외
            return self._build_condition_with_empty(column, value, include_empty, negate=True)
        # 필요시 PostgreSQL의 JSON 연산자 사용
        else:
            values = value if isinstance(value, list) else [value]
            return self._build_condition_with_empty(column, values, include_empty, negate=False)
