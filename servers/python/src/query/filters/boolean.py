from typing import Any

from koko_table_server.query.filters.common import BaseFilter
from koko_table_server.query.filters.list import EMPTY_FILTER_VALUE
from koko_table_server.request import BOOLEAN_OPERATORS, BooleanOperator
from sqlalchemy import or_
from sqlalchemy.sql.elements import ColumnElement

_TRUE_TEXT = {"true", "1"}
_FALSE_TEXT = {"false", "0"}


def _to_bool(value: Any) -> bool:
    """선택지 값은 문자열("true"/"false")로 온다 — Boolean 컬럼에 문자열을 그대로 바인딩하면
    SQLAlchemy 가 TypeError(500)를 낸다. 알 수 없는 값은 ValueError(→ 400)."""
    if isinstance(value, bool):
        return value
    if isinstance(value, int) and value in (0, 1):
        return bool(value)
    if isinstance(value, str):
        text = value.strip().lower()
        if text in _TRUE_TEXT:
            return True
        if text in _FALSE_TEXT:
            return False
    raise ValueError(f"불리언 필터 값이 아니다: {value!r}")


class BooleanFilter(BaseFilter[BooleanOperator]):
    def __init__(self):
        super().__init__()

    def supports_operator(self, operator: str) -> bool:
        return operator in BOOLEAN_OPERATORS

    def apply(self, column: ColumnElement, operator: BooleanOperator, value):
        if operator != "equals":
            raise ValueError(f"지원하지 않는 필터 함수: {operator}")
        values = value if isinstance(value, list) else [value]
        conditions = []
        for item in values:
            # "(비어 있음)" 선택지는 값이 없는 행이다 — 문자열 'EMPTY' 와 비교하면 아무 행도 못 맞췄다
            if item == EMPTY_FILTER_VALUE:
                conditions.append(column.is_(None))
            else:
                conditions.append(column == _to_bool(item))
        if not conditions:
            raise ValueError("불리언 필터 값이 비어 있다")
        return or_(*conditions) if len(conditions) > 1 else conditions[0]
