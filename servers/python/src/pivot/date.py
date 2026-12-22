"""
Date Transforms - 날짜 관련 변환들
"""

from typing import Any, List, Optional, Tuple

from sqlalchemy import Integer, cast, func
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.sql.expression import CTE, Extract
from sqlalchemy.sql.expression import extract as sql_extract
from sqlmodel import Session, select

from .types import Transform


class _CalendarPart(Extract):
    inherit_cache = True


@compiles(_CalendarPart, "sqlite")
def _sqlite_calendar_part(expr, compiler, **kw):
    # SQLite 에서는 분기와 ISO 주차를 직접 구한다. ISO 연도의 첫 주에는 첫 목요일이 들어 있다.
    col = compiler.process(expr.expr, **kw)
    if expr.field == "quarter":
        return f"((CAST(strftime('%m', {col}) AS INTEGER) - 1) / 3 + 1)"
    return f"((CAST(strftime('%j', date({col}, '-3 days', 'weekday 4')) AS INTEGER) - 1) / 7 + 1)"


def year_month_expr(column) -> Any:
    """연*100+월(202611) — 행 묶기 `year_month` 와 같은 식."""
    return cast(sql_extract("year", column) * 100 + sql_extract("month", column), Integer)


def year_quarter_expr(column) -> Any:
    """연*10+분기(20264) — 행 묶기 `year_quarter` 와 같은 식."""
    return cast(sql_extract("year", column) * 10 + _CalendarPart("quarter", column), Integer)


class YearTransform(Transform):
    """연도 추출 (2023, 2024, ...)"""

    @staticmethod
    def format_label(value: Any) -> str:
        return f"{value}년"

    def apply(self, column) -> Any:
        return sql_extract("year", column)

    def get_fixed_values(self) -> Optional[List[Tuple[Any, str]]]:
        """연도는 동적 조회 필요"""
        return None

    def resolve_dynamic(  # type: ignore[override]
        self, cte: CTE, source: str, session: Session, max_values: int
    ) -> List[Tuple[Any, str]] | None:
        col = getattr(cte.c, source)
        extracted = self.apply(col).label("v")

        q = select(extracted).distinct().where(extracted.isnot(None)).order_by("v").limit(max_values)
        rows = session.execute(q).fetchall()
        return [(int(r[0]), self.format_label(int(r[0]))) for r in rows if r[0] is not None]

    def make_condition(self, col_expr, raw_value) -> Any:
        return col_expr == raw_value


class YearMonthTransform(YearTransform):
    """해를 담은 달 (202611 → 2026년 11월) — 값 순서가 시간 순서다"""

    @staticmethod
    def format_label(value: Any) -> str:
        return f"{int(value) // 100}년 {int(value) % 100}월"

    def apply(self, column) -> Any:
        return year_month_expr(column)


class YearQuarterTransform(YearTransform):
    """해를 담은 분기 (20264 → 2026년 4분기)"""

    @staticmethod
    def format_label(value: Any) -> str:
        return f"{int(value) // 10}년 {int(value) % 10}분기"

    def apply(self, column) -> Any:
        return year_quarter_expr(column)


class MonthTransform(Transform):
    """월 추출 (1월~12월)"""

    LABELS = {i: f"{i}월" for i in range(1, 13)}

    def apply(self, column) -> Any:
        return sql_extract("month", column)

    def get_fixed_values(self) -> Optional[List[Tuple[Any, str]]]:
        """1~12월 고정값"""
        return [(i, self.LABELS[i]) for i in range(1, 13)]

    def resolve_dynamic(  # type: ignore[override]
        self, cte: CTE, source: str, session: Session, max_values: int
    ) -> List[Tuple[Any, str]] | None:
        # 고정값 사용
        return self.get_fixed_values()

    def make_condition(self, col_expr, raw_value) -> Any:
        return col_expr == raw_value


class QuarterTransform(Transform):
    """분기 추출 (Q1~Q4)"""

    LABELS = {i: f"Q{i}" for i in range(1, 5)}

    def apply(self, column) -> Any:
        return _CalendarPart("quarter", column)

    def get_fixed_values(self) -> Optional[List[Tuple[Any, str]]]:
        """Q1~Q4 고정값"""
        return [(i, self.LABELS[i]) for i in range(1, 5)]

    def resolve_dynamic(  # type: ignore[override]
        self, cte: CTE, source: str, session: Session, max_values: int
    ) -> List[Tuple[Any, str]] | None:
        # 고정값 사용
        return self.get_fixed_values()

    def make_condition(self, col_expr, raw_value) -> Any:
        return col_expr == raw_value


class WeekTransform(Transform):
    """주차 추출 (1주차~53주차)"""

    def apply(self, column) -> Any:
        return _CalendarPart("week", column)

    def get_fixed_values(self) -> Optional[List[Tuple[Any, str]]]:
        """1~53주차 고정값"""
        return [(i, f"{i}주차") for i in range(1, 54)]

    def resolve_dynamic(  # type: ignore[override]
        self, cte: CTE, source: str, session: Session, max_values: int
    ) -> List[Tuple[Any, str]] | None:
        # 고정값 사용
        return self.get_fixed_values()

    def make_condition(self, col_expr, raw_value) -> Any:
        return col_expr == raw_value


class DayOfWeekTransform(Transform):
    """요일 추출 (일~토)"""

    LABELS = {0: "일", 1: "월", 2: "화", 3: "수", 4: "목", 5: "금", 6: "토"}

    def apply(self, column) -> Any:
        return sql_extract("dow", column)

    def get_fixed_values(self) -> Optional[List[Tuple[Any, str]]]:
        """일~토 고정값"""
        return [(i, self.LABELS[i]) for i in range(7)]

    def resolve_dynamic(  # type: ignore[override]
        self, cte: CTE, source: str, session: Session, max_values: int
    ) -> List[Tuple[Any, str]] | None:
        # 고정값 사용
        return self.get_fixed_values()

    def make_condition(self, col_expr, raw_value) -> Any:
        return col_expr == raw_value


class DateTransform(Transform):
    """날짜만 추출 (시간 제외)"""

    def apply(self, column) -> Any:
        return func.date(column)

    def get_fixed_values(self) -> Optional[List[Tuple[Any, str]]]:
        """날짜는 동적 조회 필요"""
        return None

    def resolve_dynamic(self, cte: CTE, source: str, session: Session, max_values: int) -> List[Tuple[Any, str]]:
        col = getattr(cte.c, source)
        date_col = func.date(col).label("v")

        q = select(date_col).distinct().where(date_col.isnot(None)).order_by("v").limit(max_values)
        rows = session.execute(q).fetchall()
        return [(r[0], str(r[0])) for r in rows if r[0] is not None]

    def make_condition(self, col_expr, raw_value) -> Any:
        return col_expr == raw_value
