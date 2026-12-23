"""그룹 묶는 단위 — 연속 값(날짜 · 숫자)을 구간으로 묶는 SQL 식.

요청 `groupingTransforms` 의 값이다. 그룹 값은 변환한 값으로 나가고, 같은 값으로 경로를 펼친다.
클라이언트 엔진(`packages/core/src/grouping/transforms.ts`)과 네 백엔드가 같은 값을 낸다:

- `date` → `'YYYY-MM-DD'` 글자 · `year_month` → 연*100+월(202611) · `year_quarter` → 연*10+분기(20264)
- `hour` · `minute` · `second` (시각 열만) → `'YYYY-MM-DD HH'` · `'… HH:MM'` · `'… HH:MM:SS'` 글자
- `year` → 연 · `range_*` · `range:<N>` → `floor(값 / 단위) * 단위`
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Dict

from sqlalchemy import (
    BigInteger,
    Float,
    Integer,
    Numeric,
    String,
    cast,
    func,
)
from sqlalchemy.sql.expression import extract

from koko_table_server.errors import HTTPException

from ...pivot.date import year_month_expr, year_quarter_expr
from ..filters.coerce import python_type

DATE_TRANSFORMS = {"date", "year_month", "year_quarter", "year"}
# 시각 글자의 앞 몇 자 — 날짜 열에는 시각이 없어 400
TIME_TRANSFORMS = {"hour": 13, "minute": 16, "second": 19}
RANGE_UNITS: Dict[str, int] = {
    "range_10k": 10_000,
    "range_100k": 100_000,
    "range_1m": 1_000_000,
    "range_10m": 10_000_000,
    "range_100m": 100_000_000,
}


def _is_date(column: Any) -> bool:
    return python_type(column) in (date, datetime)


def _is_number(column: Any) -> bool:
    return isinstance(getattr(column, "type", None), (Integer, Numeric, Float))


def transform_expr(key: str, column: Any, transform: str) -> Any:
    """열 식에 묶는 단위를 씌운다. 열 타입에 맞지 않으면 400."""
    if transform in DATE_TRANSFORMS and _is_date(column):
        if transform == "date":
            # 시각 · 날짜 모두 앞 10자가 날짜다 — SQLite 는 글자로, PostgreSQL 은 varchar 로 바꿔 자른다
            return func.substr(cast(column, String), 1, 10)
        if transform == "year":
            return cast(extract("year", column), Integer)
        if transform == "year_month":
            return year_month_expr(column)
        return year_quarter_expr(column)
    if transform in TIME_TRANSFORMS and python_type(column) is datetime:
        # SQLite 는 'T' 로, PostgreSQL 은 공백으로 날짜와 시각을 잇는다 — 공백으로 맞춘다
        return func.replace(func.substr(cast(column, String), 1, TIME_TRANSFORMS[transform]), "T", " ")
    unit = RANGE_UNITS.get(transform)
    if transform.startswith("range:"):
        unit = int(transform[len("range:") :])
    if unit is not None and _is_number(column):
        return cast(func.floor(column / float(unit)) * unit, BigInteger)
    raise unit_mismatch(key)


def unit_mismatch(key: str) -> HTTPException:
    return HTTPException(status_code=400, detail=f"groupingTransforms: 열 타입에 맞지 않는 단위 — '{key}'")


def path_value_fits(transform: str, value: Any) -> bool:
    """펼침 경로 값이 단위가 내는 그룹 값의 JSON 타입인가 — NULL(빈 그룹)은 늘 맞다. 글자 "2" 는 숫자가 아니다."""
    if value is None:
        return True
    if transform in ("date", *TIME_TRANSFORMS):
        return isinstance(value, str)
    if isinstance(value, bool):
        return False
    if transform in DATE_TRANSFORMS:
        return isinstance(value, int)
    return isinstance(value, (int, float))
