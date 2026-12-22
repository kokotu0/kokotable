"""
Number Transforms - 숫자 범위 변환들
"""

from typing import Any, List, Optional, Tuple

from sqlalchemy import func
from sqlalchemy.sql.expression import CTE
from sqlmodel import Session, select

from .types import Transform


class RangeTransformBase(Transform):
    """숫자 범위 변환 기본 클래스"""

    # 서브클래스에서 정의해야 함
    UNIT: int = 0
    UNIT_LABEL: str = ""

    def apply(self, column) -> Any:
        """범위 하한값 계산 (FLOOR(value / UNIT) * UNIT)"""
        return func.floor(column / self.UNIT) * self.UNIT

    def get_fixed_values(self) -> Optional[List[Tuple[Any, str]]]:
        """동적 조회 필요"""
        return None

    def resolve_dynamic(self, cte: CTE, source: str, session: Session, max_values: int) -> List[Tuple[Any, str]]:
        col = getattr(cte.c, source)
        range_col = (func.floor(col / self.UNIT) * self.UNIT).label("v")

        q = select(range_col).distinct().where(col.isnot(None)).order_by("v").limit(max_values)
        rows = session.execute(q).fetchall()
        return [(int(r[0]), self.format_label(int(r[0]))) for r in rows if r[0] is not None]

    def make_condition(self, col_expr, raw_value) -> Any:
        return col_expr == raw_value

    def format_label(self, value: int) -> str:
        """레이블 포맷팅 (예: 100000 → '10만~20만')"""
        next_value = value + self.UNIT
        return f"{self._format_korean(value)}~{self._format_korean(next_value)}"

    def _format_korean(self, value: int) -> str:
        """숫자를 한국식으로 포맷팅"""
        if value <= 0:
            return str(value)

        억 = value // 100_000_000
        만 = (value % 100_000_000) // 10_000

        parts = []
        if 억 > 0:
            parts.append(f"{억}억")
        if 만 > 0:
            parts.append(f"{만}만")

        return "".join(parts) if parts else str(value)


class Range10KTransform(RangeTransformBase):
    """1만 단위 범위"""

    UNIT = 10_000
    UNIT_LABEL = "1만"


class Range100KTransform(RangeTransformBase):
    """10만 단위 범위"""

    UNIT = 100_000
    UNIT_LABEL = "10만"


class Range1MTransform(RangeTransformBase):
    """100만 단위 범위"""

    UNIT = 1_000_000
    UNIT_LABEL = "100만"


class Range10MTransform(RangeTransformBase):
    """1000만 단위 범위"""

    UNIT = 10_000_000
    UNIT_LABEL = "1000만"


class Range100MTransform(RangeTransformBase):
    """1억 단위 범위"""

    UNIT = 100_000_000
    UNIT_LABEL = "1억"
