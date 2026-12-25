"""필터 값을 열 타입의 값으로 — 목록 · 숫자 · 관계 조건 필터가 같이 쓴다.

요청 값은 JSON 이라 숫자 · 날짜 · 참거짓이 글자로 오기도 한다("1500", "2026-01-15", "false").
그대로 묶으면 PostgreSQL 이 `integer = character varying` 같은 비교에서 500 을 내고, SQLite 는 글자와
숫자를 다르게 견줘 0건을 낸다. 열 타입으로 먼저 바꾸고, 못 바꾸면 ValueError(→ 400)다.
"""

from __future__ import annotations

import math
import re
from datetime import date, datetime, time, timezone
from decimal import Decimal
from operator import eq, gt, le, ne
from typing import Any, Callable, Optional

import sqlmodel
from sqlalchemy import BigInteger, Boolean, DateTime, Float, Numeric, String, TypeDecorator, and_, literal, or_

# int · float · fromisoformat 은 '1_500' · '１５００' · '20260115' · '2026-W03-4' 도 읽는다 — 네 서버가 같이 받는 꼴만 넘긴다
_INTEGER_TEXT = re.compile(r"[+-]?\d+", re.ASCII)
_DECIMAL_TEXT = re.compile(r"[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?", re.ASCII | re.IGNORECASE)
_ISO_TEXT = re.compile(r"\d{4}-\d\d-\d\d([T ]\d\d(:?\d\d(:?\d\d([.,]\d+)?)?)?(Z|[+-]\d\d(:?\d\d(:?\d\d(\.\d+)?)?)?)?)?", re.ASCII)
_STORED_TEXT = re.compile(r"(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)(?:\.(\d{1,6}))?", re.ASCII)
_INT64 = 2**63
# sqlmodel 이 `datetime` 칸에 쓰는 타입 — 0.0.44 까지는 없다
UTC_DATETIME = getattr(sqlmodel, "UTCDateTime", ())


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
        number = float(text) if _DECIMAL_TEXT.fullmatch(text) else math.nan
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
    if not _ISO_TEXT.fullmatch(value):
        raise ValueError(f"Invalid isoformat string: {value!r}")
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def datetime_param(column: Any, value: datetime) -> datetime:
    """시각을 열에 맞춘다 — 'Z' · 오프셋은 떼고 벽시계 값을 그대로 쓴다 (열이 시간대 없는 시각이다)."""
    if not isinstance(getattr(column, "type", None), UTC_DATETIME):
        return value.replace(tzinfo=None)
    try:
        return value if value.tzinfo is None else value.astimezone(timezone.utc)
    except OverflowError as e:
        raise ValueError(f"UTC 로 바꾸면 범위를 벗어나는 시각: {value.isoformat()}") from e


class _Moment(TypeDecorator):
    """열과 같은 꼴로 묶는 시각. SQLite 에는 같은 시각이 `…:00` 으로도 `…:00.000000` 으로도 들어 있어 짧은 글자나 긴 글자(`last`)로 묶는다."""

    impl = DateTime
    cache_ok = True

    def __init__(self, own: Any, last: bool) -> None:
        super().__init__()
        self.own, self.last = own, last

    def load_dialect_impl(self, dialect: Any) -> Any:
        return (self.own.impl if isinstance(self.own, TypeDecorator) else self.own).dialect_impl(dialect)

    def bind_processor(self, dialect: Any) -> Any:
        process = self.own.dialect_impl(dialect).bind_processor(dialect)
        if dialect.name != "sqlite" or process is None:
            return process

        def spelled(value: Any) -> Any:
            text = process(value)
            found = _STORED_TEXT.fullmatch(text) if isinstance(text, str) else None
            if not found:  # 앱이 저장 꼴을 따로 정한 열
                return text
            second, fraction = found[1], found[2] or ""
            if self.last:
                return f"{second}.{fraction.ljust(6, '0')}"
            return f"{second}.{fraction.rstrip('0')}".rstrip(".")

        return spelled


def spellings(column: Any, value: datetime) -> tuple[Any, Any]:
    """같은 시각의 가장 작은 글자와 가장 큰 글자. SQLite 가 아니면 둘이 같은 값이다."""
    own = getattr(column, "type", None)
    # UTC 열은 시간대 없는 값을 거부한다 — DB 의 벽시계(SQLite 는 UTC, PostgreSQL 은 세션 시간대)로 견줘 날짜 묶기와 같은 날로 본다
    if python_type(column) is not datetime or (isinstance(own, UTC_DATETIME) and value.tzinfo is None):
        own = DateTime()
    return literal(value, _Moment(own, False)), literal(value, _Moment(own, True))


def compare(column: Any, op: Callable[[Any, Any], Any], value: Any) -> Any:
    """`op(column, value)` — 시각은 저장된 글자가 달라도 같은 시각이면 같다. 열에 함수를 씌우지 않아 인덱스를 그대로 쓴다."""
    if not isinstance(value, datetime):
        return op(column, value)
    first, last = spellings(column, value)
    if op is eq:
        return and_(column >= first, column <= last)
    if op is ne:
        return or_(column < first, column > last)
    return op(column, last if op in (gt, le) else first)


def coerce_value(column: Any, value: Any) -> Any:
    """값 하나를 열 타입으로 — 숫자 · 참거짓은 묶은 SQL 값이 된다. None 은 그대로. 시각이 올 수 있으면 `compare` 로 견준다."""
    if value is None:
        return None
    kind = python_type(column)
    if kind is bool:
        from .boolean import _to_bool

        # 묶은 값으로 — SQLAlchemy 는 `column >= True` 를 거부한다(500)
        return literal(_to_bool(value), Boolean())
    if is_number_type(kind):
        return number_param(to_number(value))
    if kind is str and isinstance(value, (int, float)):
        # 글자 칸의 수 · 참거짓은 글자로 — 수로 묶으면 SQLite 가 모든 글자보다 작게 보고, 64비트를 넘으면 드라이버가 묶지 못한다(500)
        return str(value).lower() if isinstance(value, bool) else str(value)
    try:
        if kind is datetime:
            return datetime_param(column, to_datetime(value))
        if kind is date:
            moment = to_datetime(value)
            # 자정이 아닌 시각은 떼지 않는다 — DATE 칸은 그 날 0시라 '1/31 23:59:59' 와 같지 않다(DateFilter 와 같은 경계)
            return moment.date() if moment.time() == time(0) else literal(moment.replace(tzinfo=None), DateTime())
    except ValueError as e:
        raise ValueError(f"날짜 필터 값을 해석할 수 없습니다: {value!r}") from e
    return value
