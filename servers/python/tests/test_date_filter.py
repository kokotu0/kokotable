"""날짜 필터 — 공통 시험 묶음이 보지 않는 값의 모양과 해를 넘는 기간.

DB 없이 SQL 표현식 문자열로 검증한다 — 경계는 "어떤 비교가 만들어지는가"의 문제라
행 수보다 표현식이 정확한 증거다.
"""

from datetime import date, datetime

import pytest
from kokotable_server.errors import HTTPException
from sqlalchemy import Column, DateTime, Integer, MetaData, Table

from kokotable_server.query.filters.date import DateFilter, resolve_period

_t = Table("t", MetaData(), Column("idx", Integer), Column("d", DateTime))
COL = _t.c.d


def sql(operator, value) -> str:
    return str(DateFilter().apply(COL, operator, value).compile(compile_kwargs={"literal_binds": True}))


def test_equals_on_an_instant_stays_exact():
    # 양 끝이 같은 구간 — SQLite 에서는 한 시각의 짧은 글자와 긴 글자다
    assert sql("equals", "2025-01-31T00:00:00") == "t.d >= '2025-01-31 00:00:00' AND t.d <= '2025-01-31 00:00:00'"


def test_year_boundary_rolls_over():
    """12월의 이번 달은 다음 해 1월 1일에 끝난다."""
    s, e = resolve_period("thisMonth", datetime(2025, 12, 20))
    assert (s.year, s.month, e.year, e.month) == (2025, 12, 2026, 1)


@pytest.mark.parametrize("value", ["thisWeek", ["2025-01-01"], ["2025-01-01", "2025-01-15", "2025-01-31"]])
@pytest.mark.parametrize("operator", ["between", "betweenInclusive", "dateBetween"])
def test_a_range_that_is_not_a_pair_is_400(operator, value):
    """둘이 아닌 값을 `column == value` 로 읽으면 DB 의 캐스팅 오류(500)가 된다."""
    with pytest.raises(HTTPException) as exc:
        sql(operator, value)
    assert exc.value.status_code == 400


class TestDateObjects:
    """서버 코드가 만든 요청의 값 — 날짜 객체도 같은 값을 적은 글자와 같은 조건이다."""

    @pytest.mark.parametrize("value", [date(2025, 1, 31), datetime(2025, 1, 31), datetime(2025, 1, 31, 18, 30)])
    @pytest.mark.parametrize(
        "operator",
        ["equals", "notEquals", "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo"],
    )
    def test_single(self, operator, value):
        assert sql(operator, value) == sql(operator, value.isoformat())

    @pytest.mark.parametrize("operator", ["between", "betweenInclusive", "dateBetween"])
    def test_between(self, operator):
        low, high = date(2025, 1, 1), datetime(2025, 1, 31, 18)
        assert sql(operator, [low, high]) == sql(operator, ["2025-01-01", "2025-01-31T18:00:00"])
        assert sql(operator, [None, high]) == sql(operator, [None, "2025-01-31T18:00:00"])
