import time as system_time
from datetime import date, datetime, time, timedelta
from operator import eq, ge, gt, le, lt, ne
from typing import Any, Callable, Dict, Optional, Tuple

from kokotable_server.errors import HTTPException
from kokotable_server.query.filters.common import BaseFilter
from kokotable_server.request import DATE_OPERATORS, DateOperator
from sqlalchemy import ColumnElement, Date, DateTime, and_, false, or_

from .coerce import compare, datetime_param, to_datetime

# 값이 "날짜만"인지 판정 — 시각 표기가 없으면 사용자는 **그 날 전체**를 뜻한다.
_TIME_MARKS = ("T", " ", ":")


def _parse(value: str) -> Tuple[datetime, bool]:
    """ISO 문자열 -> (datetime, 날짜만인가).

    `"2025-01-31"` 과 `"2025-01-31T00:00:00"` 은 다른 뜻이다. 전자는 "그 날",
    후자는 "그 날 자정". 프론트는 전자를 보낸다(실측) — 이 구분이 없으면
    `<= 2025-01-31 00:00` 이 되어 **마지막 날이 통째로 빠진다**.
    """
    return to_datetime(value), not any(m in value for m in _TIME_MARKS)


def _day_after(dt: datetime) -> Optional[datetime]:
    """다음 날 00:00 — 9999-12-31 처럼 다음 날이 없으면 None (끝이 없는 경계)."""
    try:
        return dt.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)
    except OverflowError:
        return None


def _before(column: ColumnElement, end: Optional[datetime]) -> ColumnElement:
    """`column < end` — 끝이 없으면 값이 있는 행 전부."""
    return column.isnot(None) if end is None else _at(column, lt, end)


def _from(column: ColumnElement, start: Optional[datetime]) -> ColumnElement:
    """`column >= start` — 시작이 없으면(다음 날이 없는 날의 다음) 0건."""
    return false() if start is None else _at(column, ge, start)


def _is_date_column(column: ColumnElement) -> bool:
    column_type = getattr(column, "type", None)
    return isinstance(column_type, Date) and not isinstance(column_type, DateTime)


def _at(column: ColumnElement, op: Callable[[Any, Any], Any], dt: datetime) -> ColumnElement:
    """`op(column, dt)` — 날짜(DATE) 열에 거는 자정 경계는 date 로 묶는다.

    SQLAlchemy 는 DATE 열과 datetime 값을 견주면 값을 DATETIME 으로 묶는데, SQLite 는 DATE 를
    'YYYY-MM-DD' 글자로 두어 '2026-02-01' >= '2026-02-01 00:00:00.000000' 이 거짓이 된다 — 그 날 행이
    `equals` · `>=` 에서 빠졌다(공통 시험 묶음 date 케이스). 자정이 아닌 경계는 글자 비교도 PostgreSQL 과 같은
    답이라 그대로 둔다.
    """
    if _is_date_column(column) and dt.time() == time(0):
        return op(column, dt.date())
    return compare(column, op, datetime_param(column, dt))


class DateFilter(BaseFilter[DateOperator]):
    """날짜 필터 구현.

    **경계 규칙**: 값이 날짜만이면(`"2025-01-31"`) 그 날 전체를 뜻하고, 상한은
    다음 날 00:00 **미만**(반열림)으로 푼다. 닫힌 구간으로 두면 마지막 날의
    시각이 붙은 행이 전부 사라진다. 반열림은 원컬럼 비교라 인덱스도 그대로 쓸 수 있다.

    시각이 붙은 값은 사용자가 그 순간을 지정한 것이므로 손대지 않는다.
    """

    def supports_operator(self, operator: str) -> bool:
        return operator in DATE_OPERATORS

    def apply(self, column: ColumnElement, operator, value: Any) -> ColumnElement:
        if not isinstance(operator, str) or operator not in DATE_OPERATORS:
            operator = "equals"

        # 서버 코드가 만든 요청은 날짜 객체도 준다 — 글자로 바꿔 같은 규칙으로 읽는다: date 는 그 날 전체, datetime 은 그 순간
        items = [v.isoformat() if isinstance(v, date) else v for v in (value if isinstance(value, list) else [value])]
        value = items if isinstance(value, list) else items[0]

        try:
            if operator == "inPeriod":
                return self._in_period(column, value)
            if operator in ("between", "betweenInclusive", "dateBetween"):
                return self._between(column, operator, value)
            return self._single(column, operator, value)
        except (ValueError, AttributeError, TypeError) as e:
            # 해석 실패는 **400 이다.** 구 동작은 `column == value` 로 폴백했는데,
            # 날짜 컬럼에 파싱 안 되는 문자열을 비교하면 DB 가 캐스팅에서 터져
            # "invalid input syntax for type timestamp" 500 이 나갔다(실측: 기간
            # 토큰 오타 -> DataError). ValueError 로 올리면 상위가 invalid_paths 에
            # 넣고 **필터를 조용히 버려** 전체 데이터가 나온다 — 그것도 답이 아니다.
            raise HTTPException(status_code=400, detail=f"날짜 필터 값을 해석할 수 없습니다: {e}") from e

    # ------------------------------------------------------------------

    def _in_period(self, column: ColumnElement, value: Any) -> ColumnElement:
        """상대 기간 토큰 -> `[start, end)`. 기준 시각은 `set_now()` 로 정하는 시계다."""
        start, end = resolve_period(str(value))
        # 서버 시계가 UTC 가 아니면 그 시간대의 순간으로 자른다 — UTC 로 저장한 열(datetime_param)이 오늘을 UTC 자정에서 잘랐다
        # (서머타임을 쓰는 런던은 지금 UTC 와 같아도 다른 경계는 다를 수 있어 시간대 자체를 본다)
        if _now == datetime.now and (system_time.timezone or system_time.daylight):
            start, end = start.astimezone(), end.astimezone()
        return and_(_at(column, ge, start), _at(column, lt, end))

    def _single(self, column: ColumnElement, operator: str, value: Any) -> ColumnElement:
        if isinstance(value, (int, float, list, dict)):
            raise ValueError(f"날짜가 아닌 값: {value!r}")
        if not isinstance(value, str):
            return column == value
        parsed, date_only = _parse(value)
        # 날짜만이면 그 날은 [dt, 다음날) 구간이다 — 비교 연산자를 그 구간에 맞춘다.
        nxt = _day_after(parsed)

        if operator == "notEquals":
            return or_(_at(column, lt, parsed), _from(column, nxt)) if date_only else _at(column, ne, parsed)
        if operator == "lessThan":
            return _at(column, lt, parsed)
        if operator == "lessThanOrEqualTo":
            # "1/31 까지" = 1/31 을 포함 = 2/1 미만
            return _before(column, nxt) if date_only else _at(column, le, parsed)
        if operator == "greaterThan":
            # "1/31 초과" = 1/31 을 제외 = 2/1 이상
            return _from(column, nxt) if date_only else _at(column, gt, parsed)
        if operator == "greaterThanOrEqualTo":
            return _at(column, ge, parsed)
        return and_(_at(column, ge, parsed), _before(column, nxt)) if date_only else _at(column, eq, parsed)

    def _between(self, column: ColumnElement, operator: str, value: Any) -> ColumnElement:
        """구간 필터. **끝값이 날짜만이면 경계가 하루 단위로 움직인다.**

        닫힌(`betweenInclusive`) 구간에서 "1/31 까지"는 1/31 을 포함해야 하므로
        상한이 2/1 미만이 된다. 열린(`between`) 구간에서 "1/31 미만"은 그 날을
        통째로 빼므로 1/31 00:00 미만이다 — 하한도 같은 대칭으로, "1/1 초과"는
        1/2 이상이다. 한쪽만 하루 단위로 움직이면 같은 요청이 비대칭으로 해석된다.
        """
        if not (isinstance(value, list) and len(value) == 2):
            kind = type(value).__name__
            detail = f"{kind}, 길이 {len(value)}" if isinstance(value, list) else kind
            raise ValueError(f"{operator} 는 2원소 배열이 필요합니다 (받은 값: {detail})")

        lo = hi = None
        lo_day = hi_day = False
        # 비어 있는 끝(null · 빈 글자)은 열린 경계다
        if value[0] is not None and value[0] != "":
            lo, lo_day = _parse(value[0])
        if value[1] is not None and value[1] != "":
            hi, hi_day = _parse(value[1])

        if lo is None and hi is None:
            return column == column  # 항상 참 (조건 없음)

        open_ = operator == "between"
        conditions = []
        if lo is not None:
            if not open_:
                conditions.append(_at(column, ge, lo))  # 포함 — 날짜만이면 그 날 00:00 부터
            else:
                conditions.append(_from(column, _day_after(lo)) if lo_day else _at(column, gt, lo))
        if hi is not None:
            if not open_:
                conditions.append(_before(column, _day_after(hi)) if hi_day else _at(column, le, hi))
            else:
                conditions.append(_at(column, lt, hi))  # 제외 — 날짜만이면 그 날 00:00 미만

        return conditions[0] if len(conditions) == 1 else and_(*conditions)


# 토큰 -> (start, end) 반열림. now 는 항상 주입받는다 (테스트 가능성 + 단일 기준).
PeriodResolver = Callable[[datetime], Tuple[datetime, datetime]]

#: 토큰을 풀 때 쓰는 "현재" 의 출처. 기본은 프로세스 로컬 시각이다.
_now: Callable[[], datetime] = datetime.now


def set_now(clock: Optional[Callable[[], datetime]]) -> None:
    """상대 기간 토큰의 기준 시계를 박는다. `None` 이면 기본(`datetime.now()`)으로 되돌린다.

    업무 시각대가 프로세스 TZ 와 다를 때 쓴다 — 예를 들어 컨테이너는 UTC 인데 업무가
    KST 면, KST 의 현재를 주는 함수를 넘긴다::

        from datetime import datetime
        from zoneinfo import ZoneInfo
        from kokotable_server.query.filters.date import set_now

        set_now(lambda: datetime.now(ZoneInfo("Asia/Seoul")))

    프로세스당 한 번, 시작할 때 부른다. 시간대가 붙은 값이면 UTC 로 저장한 열(SQLModel 의
    `datetime`)도 그 시간대의 자정에서 자른다. 시간대가 없으면 그 열은 DB 의 자정에서 자른다.
    """
    global _now
    _now = clock or datetime.now


def now() -> datetime:
    """기준 시계의 현재 — `set_now()` 가 박은 것, 없으면 `datetime.now()`."""
    return _now()


def _day(dt: datetime) -> datetime:
    return dt.replace(hour=0, minute=0, second=0, microsecond=0)


def _month(dt: datetime) -> datetime:
    return _day(dt).replace(day=1)


def _add_months(dt: datetime, n: int) -> datetime:
    """월 단위 이동 — 일자는 1일 기준이라 말일 보정이 필요 없다."""
    total = dt.year * 12 + (dt.month - 1) + n
    return dt.replace(year=total // 12, month=total % 12 + 1)


def _quarter(dt: datetime) -> datetime:
    return _month(dt).replace(month=((dt.month - 1) // 3) * 3 + 1)


def _year(dt: datetime) -> datetime:
    return _month(dt).replace(month=1)


def _week(dt: datetime) -> datetime:
    """ISO 주 시작(월요일) — `_truncate_datetime` 의 week 규약과 같다."""
    return _day(dt) - timedelta(days=dt.weekday())


def _trailing_days(n: int) -> PeriodResolver:
    """오늘 포함 최근 n일. `last7days` = [오늘-6일, 내일)."""
    return lambda now: (_day(now) - timedelta(days=n - 1), _day(now) + timedelta(days=1))


def _trailing_months(n: int) -> PeriodResolver:
    """이번 달 포함 최근 n개월. `last12months` = [11개월 전 1일, 다음달 1일)."""
    return lambda now: (_add_months(_month(now), -(n - 1)), _add_months(_month(now), 1))


PERIODS: Dict[str, PeriodResolver] = {
    "today": lambda now: (_day(now), _day(now) + timedelta(days=1)),
    "yesterday": lambda now: (_day(now) - timedelta(days=1), _day(now)),
    "thisWeek": lambda now: (_week(now), _week(now) + timedelta(days=7)),
    "lastWeek": lambda now: (_week(now) - timedelta(days=7), _week(now)),
    "thisMonth": lambda now: (_month(now), _add_months(_month(now), 1)),
    "lastMonth": lambda now: (_add_months(_month(now), -1), _month(now)),
    "thisQuarter": lambda now: (_quarter(now), _add_months(_quarter(now), 3)),
    "lastQuarter": lambda now: (_add_months(_quarter(now), -3), _quarter(now)),
    "thisYear": lambda now: (_year(now), _year(now).replace(year=now.year + 1)),
    "lastYear": lambda now: (_year(now).replace(year=now.year - 1), _year(now)),
    "last7days": _trailing_days(7),
    "last30days": _trailing_days(30),
    "last90days": _trailing_days(90),
    "last12months": _trailing_months(12),
}


def resolve_period(token: str, now: Optional[datetime] = None) -> Tuple[datetime, datetime]:
    """토큰 -> 반열림 `[start, end)`. 모르는 토큰은 ValueError.

    `now` 를 안 주면 기준 시계(`set_now()`, 기본 `datetime.now()`)를 읽는다. `utcnow()` 는
    쓰지 않는다 — 업무 시각대가 UTC 보다 앞서면 자정 직후가 전날 구간으로 샌다.
    """
    resolver = PERIODS.get(token)
    if resolver is None:
        raise ValueError(f"알 수 없는 기간 토큰: {token!r}. 사용 가능: {sorted(PERIODS)}")
    return resolver(now or _now())
