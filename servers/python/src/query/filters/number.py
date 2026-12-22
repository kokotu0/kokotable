from typing import Any

from koko_table_server.query.filters.common import BaseFilter
from koko_table_server.request import NUMBER_OPERATORS, FilterFns, NumberOperator
from sqlalchemy import ColumnElement, and_, or_, true

from .coerce import number_param, to_number


class NumberFilter(BaseFilter[NumberOperator]):
    """숫자 필터 구현"""

    def supports_operator(self, operator: str) -> bool:
        return operator in NUMBER_OPERATORS

    @staticmethod
    def _to_number(val: Any) -> Any:
        """값을 숫자로 묶은 SQL 값으로 — 빈 값은 None, 숫자가 아닌 글자는 ValueError(400).

        BIGINT 로 묶는다: 열 타입(int4)으로 묶으면 32비트를 넘는 값이 PostgreSQL 에서 500 이다.
        """
        return number_param(to_number(val))

    def apply(self, column: ColumnElement, operator: FilterFns, value: Any) -> ColumnElement:
        """숫자 필터 적용"""
        if not isinstance(operator, str) or operator not in NUMBER_OPERATORS:
            raise ValueError("지원하지 않는 숫자 필터 연산자입니다")

        if operator == "isEmpty":
            # 값 `false` 는 "비어 있지 않음" — 클라이언트 `matchIsEmpty`·텍스트 `empty` 와 같은 방향 규약.
            # `== False` 로 보면 숫자 0 도 걸리므로 bool 자체만 본다.
            if value is False:
                return column.isnot(None)
            return column.is_(None)

        # 값 타입 검증 및 변환
        if isinstance(value, list):
            if len(value) == 2 and operator in ("between", "betweenInclusive", "outsideRange"):
                val1, val2 = self._to_number(value[0]), self._to_number(value[1])

                # 둘 다 비면 조건 없음 — 프론트는 이런 값을 미입력으로 보고 건너뛴다(NULL 행도 남는다).
                # 예전 `column == column` 은 NULL 행을 떨어뜨려 두 모드가 갈렸다.
                if val1 is None and val2 is None:
                    return true()

                # 한쪽만 있으면 열림/닫힘 구분 없이 포함 비교 — 범위 안은 `>= lo` · `<= hi`,
                # 범위 밖은 그 여집합 `< lo` · `> hi` (프론트 `matchRange` 와 같다). NULL 은 어느 쪽에도 걸리지 않는다.
                if val2 is None:
                    return column < val1 if operator == "outsideRange" else column >= val1
                if val1 is None:
                    return column > val2 if operator == "outsideRange" else column <= val2
                # 둘 다 있으면 BETWEEN 조건
                if operator == "between":
                    return and_(column > val1, column < val2)
                if operator == "betweenInclusive":
                    return and_(column >= val1, column <= val2)
                return or_(column < val1, column > val2)
            else:
                # 리스트가 아니면 첫 번째 값 사용
                value = value[0] if value else None

        value = self._to_number(value)

        if value is None and operator in ("lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo"):
            # 빈 입력("")은 None 과 같은 뜻 — 조건 없음. `column > None` 은 ArgumentError(500)였다.
            return true()

        if operator == "equals":
            return column == value
        elif operator == "notEquals":
            return column != value
        elif operator == "lessThan":
            return column < value
        elif operator == "lessThanOrEqualTo":
            return column <= value
        elif operator == "greaterThan":
            return column > value
        elif operator == "greaterThanOrEqualTo":
            return column >= value
        else:
            return column == value  # 기본값
