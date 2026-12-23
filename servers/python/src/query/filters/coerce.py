"""필터 값을 열 타입의 값으로 — 목록 · 숫자 · 관계 조건 필터가 같이 쓴다.

요청 값은 JSON 이라 숫자 · 날짜 · 참거짓이 글자로 오기도 한다("1500", "2026-01-15", "false").
그대로 묶으면 PostgreSQL 이 `integer = character varying` 같은 비교에서 500 을 내고, SQLite 는 글자와
숫자를 다르게 견줘 0건을 낸다. 열 타입으로 먼저 바꾸고, 못 바꾸면 ValueError(→ 400)다.
"""

from __future__ import annotations

import math
import re
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Optional

import sqlmodel
from sqlalchemy import BigInteger, DateTime, Float, Numeric, String, literal

_INTEGER_TEXT = re.compile(r"[+-]?\d+")
_INT64 = 2**63
# sqlmodel 이 `datetime` 칸에 쓰는 타입 — 0.0.44 까지는 없다
_UTC_DATETIME = getattr(sqlmodel, "UTCDateTime", ())


def python_type(column: Any) -> Optional[type]:
    """열의 파이썬 타입 — enum 이나 모르는 타입은 None (바꾸지 않는다)."""
    col_type = getattr(column, "type", None)
    if col_type is None or getattr(col_type, "enum_class", None) is not None or getattr(col_type, "enums", None):
        return None
    try:
        kind = col_type.python_type
    except (NotImplementedError, AttributeError):
        kind = object
    if kind is object:
        # sqlmodel 의 AutoString · UTCDateTime 은 TypeDecorator 라 파이썬 타입을 모른다 — 속의 타입을 본다
        impl = getattr(col_type, "impl", col_type)
        return str if isinstance(impl, String) else datetime if isinstance(impl, DateTime) else None
    return kind


def is_number_type(kind: Optional[type]) -> bool:
    return kind in (int, float, Decimal)


def to_number(value: Any) -> Any:
    """숫자 값 — 글자는 읽고, 'NaN' · 'Infinity' 나 숫자가 아닌 글자는 ValueError. None · 빈 글자는 None."""
    if value is None:
        return None
    if isinstance(value, bool):
        # bool 은 int 의 하위형이지만 SQLAlchemy 는 `column > True` 를 거부한다(500) — 0/1 로
        return int(value)
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        if not math.isfinite(value):
            raise ValueError(f"숫자 컬럼에 '{value}' 를 넣을 수 없다")
        return value
    if isinstance(value, str):
        text = value.strip()
        if text == "":
            return None
        if _INTEGER_TEXT.fullmatch(text):
            return int(text)
        try:
            number = float(text)
        except ValueError:
            number = math.nan
        if not math.isfinite(number):
            raise ValueError(f"숫자 컬럼에 '{value}' 를 넣을 수 없다")
        return number
    raise ValueError(f"숫자 컬럼에 넣을 수 없는 값 타입: {type(value).__name__}")


def number_param(value: Any) -> Any:
    """숫자를 BIGINT · NUMERIC · FLOAT 로 묶는다 — 열 타입(int4)으로 묶으면 32비트를 넘는 값이 PostgreSQL 에서 500 이다."""
    if isinstance(value, bool) or value is None:
        return value
    if isinstance(value, int):
        return literal(value, BigInteger()) if -_INT64 <= value < _INT64 else literal(value, Numeric())
    if isinstance(value, float):
        return literal(value, Float())
    return value


def to_datetime(value: Any) -> datetime:
    """ISO 시각 — 'Z' · 오프셋은 열을 아는 `datetime_param` 이 뗀다."""
    if isinstance(value, datetime):
        return value
    if isinstance(value, date):
        return datetime(value.year, value.month, value.day)
    if not isinstance(value, str):
        raise ValueError(f"시각 컬럼에 넣을 수 없는 값: {value!r}")
    return datetime.fromisoformat(value.strip().replace("Z", "+00:00"))


def datetime_param(column: Any, value: datetime) -> Any:
    """시각을 열에 맞춰 묶는다 — 'Z' · 오프셋은 떼고 벽시계 값을 그대로 쓴다 (열이 시간대 없는 시각이다)."""
    if not isinstance(getattr(column, "type", None), _UTC_DATETIME):
        return value.replace(tzinfo=None)
    # UTC 열은 시간대 없는 값을 거부한다 — DB 의 벽시계(SQLite 는 UTC, PostgreSQL 은 세션 시간대)로 견줘 날짜 묶기와 같은 날로 본다
    return value if value.tzinfo else literal(value, DateTime())


def coerce_value(column: Any, value: Any) -> Any:
    """값 하나를 열 타입으로 — 숫자는 BIGINT 등으로 묶은 SQL 값이 된다. None 은 그대로."""
    if value is None:
        return None
    kind = python_type(column)
    if kind is bool:
        from .boolean import _to_bool

        return _to_bool(value)
    if is_number_type(kind):
        return number_param(to_number(value))
    try:
        if kind is datetime:
            return datetime_param(column, to_datetime(value))
        if kind is date:
            return to_datetime(value).date()
    except ValueError as e:
        raise ValueError(f"날짜 필터 값을 해석할 수 없습니다: {value!r}") from e
    return value
