"""날짜 필터 경계 규칙 + 상대 기간 토큰.

DB 없이 SQL 표현식 문자열로 검증한다 — 경계는 "어떤 비교가 만들어지는가"의 문제라
행 수보다 표현식이 정확한 증거다.
"""

from datetime import date, datetime

import pytest
from kokotable_server.errors import HTTPException
from sqlalchemy import Column, DateTime, Integer, MetaData, Table

from kokotable_server.query.filters.date import DateFilter
from kokotable_server.query.filters.date import PERIODS, resolve_period

_t = Table("t", MetaData(), Column("idx", Integer), Column("d", DateTime))
COL = _t.c.d


def sql(operator, value) -> str:
    return str(DateFilter().apply(COL, operator, value).compile(compile_kwargs={"literal_binds": True}))


class TestDateOnlyBoundary:
    """값에 시각이 없으면 **그 날 전체**다.

    구 동작은 `fromisoformat("2025-01-31")` -> `00:00:00` 을 그대로 상한으로 써서
    마지막 날이 통째로 빠졌다.
    """

    def test_between_inclusive_extends_to_next_day(self):
        s = sql("betweenInclusive", ["2025-01-01", "2025-01-31"])
        assert "d >= '2025-01-01 00:00:00'" in s
        assert "d < '2025-02-01 00:00:00'" in s  # 1/31 을 포함하려면 2/1 미만

    def test_explicit_time_is_left_alone(self):
        """시각을 적었으면 그 순간을 지정한 것 — 손대지 않는다."""
        s = sql("betweenInclusive", ["2025-01-01T00:00:00", "2025-01-31T18:00:00"])
        assert "d <= '2025-01-31 18:00:00'" in s
        assert "2025-02-01" not in s

    def test_between_open_excludes_both_whole_days(self):
        """열린 구간은 양끝 날을 통째로 뺀다 — 한쪽만 하루 단위면 비대칭 해석이 된다."""
        s = sql("between", ["2025-01-01", "2025-01-31"])
        assert "d >= '2025-01-02 00:00:00'" in s
        assert "d < '2025-01-31 00:00:00'" in s

    @pytest.mark.parametrize(
        "operator, expected",
        [
            ("lessThanOrEqualTo", "d < '2025-02-01 00:00:00'"),  # 그 날까지 포함
            ("greaterThan", "d >= '2025-02-01 00:00:00'"),  # 그 날 이후
            ("lessThan", "d < '2025-01-31 00:00:00'"),
            ("greaterThanOrEqualTo", "d >= '2025-01-31 00:00:00'"),
        ],
    )
    def test_single_comparisons_align_to_the_day(self, operator, expected):
        assert expected in sql(operator, "2025-01-31")

    def test_equals_on_a_date_means_the_whole_day(self):
        """`equals "2025-01-31"` 이 `== 00:00:00` 이면 거의 아무것도 안 맞는다."""
        s = sql("equals", "2025-01-31")
        assert "d >= '2025-01-31 00:00:00'" in s
        assert "d < '2025-02-01 00:00:00'" in s

    def test_equals_on_an_instant_stays_exact(self):
        # 양 끝이 같은 구간 — SQLite 에서는 한 시각의 짧은 글자와 긴 글자다
        assert sql("equals", "2025-01-31T00:00:00") == "t.d >= '2025-01-31 00:00:00' AND t.d <= '2025-01-31 00:00:00'"

    def test_open_ended_upper_only(self):
        s = sql("betweenInclusive", [None, "2025-01-31"])
        assert "d < '2025-02-01 00:00:00'" in s


class TestPeriodTokens:
    """상대 기간은 서버가 푼다 — 저장·공유돼도 의미가 값 안에 남는다."""

    NOW = datetime(2025, 1, 15, 14, 30, 0)  # 수요일

    @pytest.mark.parametrize(
        "token, start, end",
        [
            ("today", "2025-01-15", "2025-01-16"),
            ("yesterday", "2025-01-14", "2025-01-15"),
            ("thisWeek", "2025-01-13", "2025-01-20"),  # ISO 월요일 시작
            ("lastWeek", "2025-01-06", "2025-01-13"),
            ("thisMonth", "2025-01-01", "2025-02-01"),
            ("lastMonth", "2024-12-01", "2025-01-01"),
            ("thisQuarter", "2025-01-01", "2025-04-01"),
            ("lastQuarter", "2024-10-01", "2025-01-01"),
            ("thisYear", "2025-01-01", "2026-01-01"),
            ("lastYear", "2024-01-01", "2025-01-01"),
            ("last7days", "2025-01-09", "2025-01-16"),  # 오늘 포함 7일
            ("last12months", "2024-02-01", "2025-02-01"),  # 이번 달 포함 12개월
        ],
    )
    def test_ranges_are_half_open(self, token, start, end):
        s, e = resolve_period(token, self.NOW)
        assert (s.date().isoformat(), e.date().isoformat()) == (start, end)
        assert (s.hour, s.minute, s.second, s.microsecond) == (0, 0, 0, 0)

    def test_year_boundary_rolls_over(self):
        """12월의 lastMonth/thisMonth 가 연도를 넘어간다 (_add_months 회귀 방어)."""
        s, e = resolve_period("thisMonth", datetime(2025, 12, 20))
        assert (s.year, s.month, e.year, e.month) == (2025, 12, 2026, 1)

    def test_in_period_builds_half_open_comparison(self):
        s = sql("inPeriod", "thisMonth")
        assert ">=" in s and "<" in s
        assert "<=" not in s  # 닫힌 상한은 마지막 순간이 샌다

    def test_unknown_token_is_400_not_500(self):
        """오타가 DB 캐스팅 에러(500)나 '필터 조용히 증발'로 가면 안 된다."""
        with pytest.raises(HTTPException) as exc:
            sql("inPeriod", "nextCentury")
        assert exc.value.status_code == 400

    def test_unparseable_date_is_400(self):
        with pytest.raises(HTTPException) as exc:
            sql("betweenInclusive", ["쓰레기", "2025-01-31"])
        assert exc.value.status_code == 400

    def test_vocabulary_is_closed(self):
        """어휘가 늘면 프론트 계약도 같이 움직여야 하므로 목록을 고정한다."""
        assert sorted(PERIODS) == sorted(
            [
                "today",
                "yesterday",
                "thisWeek",
                "lastWeek",
                "thisMonth",
                "lastMonth",
                "thisQuarter",
                "lastQuarter",
                "thisYear",
                "lastYear",
                "last7days",
                "last30days",
                "last90days",
                "last12months",
            ]
        )


class TestBetweenShapeMismatch:
    """`_between` 은 2원소 배열이 아니면 `column == value` 로 조용히 폴백하지 않는다.

    구 동작은 스칼라 값을 그대로 `==` 비교에 넘겨, 프리셋이 `inPeriod` 연산자용
    토큰("thisWeek")을 들고 있는데 컬럼 기본값 `dateBetween` 으로 갈아끼워지면
    그 토큰이 SQL로 나가면 캐스팅 오류가 난다. apply()가 ValueError를 400으로 바꾼다.
    """

    @pytest.mark.parametrize("operator", ["between", "betweenInclusive", "dateBetween"])
    def test_scalar_value_is_400(self, operator):
        with pytest.raises(HTTPException) as exc:
            sql(operator, "thisWeek")
        assert exc.value.status_code == 400

    @pytest.mark.parametrize("operator", ["between", "betweenInclusive", "dateBetween"])
    def test_single_element_list_is_400(self, operator):
        with pytest.raises(HTTPException) as exc:
            sql(operator, ["2025-01-01"])
        assert exc.value.status_code == 400

    @pytest.mark.parametrize("operator", ["between", "betweenInclusive", "dateBetween"])
    def test_three_element_list_is_400(self, operator):
        with pytest.raises(HTTPException) as exc:
            sql(operator, ["2025-01-01", "2025-01-15", "2025-01-31"])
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
