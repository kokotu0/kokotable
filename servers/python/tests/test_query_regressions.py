"""주문 자료로 집계, 정렬, 검색과 상대 기간의 회귀를 확인한다.

시드는 conftest 참고 — 주문 idx 1..5 가 살아 있고 idx 6 은 soft delete.
"""

from __future__ import annotations

import time
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from typing import Any, List, Optional
from zoneinfo import ZoneInfo

import pytest
from pydantic import BaseModel, NaiveDatetime
from sqlalchemy import create_engine, func, text
from sqlalchemy.pool import StaticPool
from sqlmodel import Field, Session, SQLModel, select

from kokotable_server import HTTPException, PivotSpec, TableQuery, TableRequest, response_to_json
from kokotable_server.sqlite_compat import register_sqlite_functions

from .conftest import needs_utc_datetime
from .fields import fields
from .models import Order, OrderStatus, Trip, TripStop


class OrderOut(BaseModel):
    model_config = {"from_attributes": True, "extra": "allow"}

    idx: int
    name: str
    status: OrderStatus
    amount: float
    region: Optional[str] = None


ORDERS = TableQuery(select(Order), response=OrderOut)
# 관계 필터를 보는 표 — 연결된 표의 열은 요청 모델에 적어야 이름 댈 수 있다
WITH_ITEMS = TableQuery(select(Order), request=fields(Order, "*", "items.*"))


def request(**payload: Any) -> TableRequest:
    return TableRequest.model_validate(payload)


def idxs(response) -> List[int]:
    return [row.idx for row in response.data]


def cells(response, name: str) -> dict:
    """{idx: 클라이언트가 받는 값}"""
    return {row["idx"]: row[name] for row in response_to_json(response)["data"]}


def roots(response, **kw) -> dict:
    """그룹 헤더 응답을 `{group_value: node}` 로."""
    return {node.group_value: node for node in response.groups.nodes}


# ──────────────────────────────────────────────────────────────────────────────
# 텍스트와 날짜에도 개수 집계를 적용한다.
# ──────────────────────────────────────────────────────────────────────────────


def test_count_aggregation_on_a_text_column(session: Session) -> None:
    """텍스트 컬럼의 개수도 집계 결과에 포함한다."""
    response = ORDERS.run(
        session,
        request(
            grouping=["status"], groupExpansion={"path": [], "offset": 0, "limit": 10}, aggregation={"name": ["count"]}
        ),
    )
    by_status = roots(response)
    assert by_status[OrderStatus.DONE].aggregates["name"]["count"] == 3
    assert by_status[OrderStatus.PENDING].aggregates["name"]["count"] == 1
    assert by_status[OrderStatus.CANCELLED].aggregates["name"]["count"] == 1


def test_count_aggregation_on_a_date_column(session: Session) -> None:
    response = ORDERS.run(
        session,
        request(
            grouping=["status"],
            groupExpansion={"path": [], "offset": 0, "limit": 10},
            aggregation={"created_at": ["count"]},
        ),
    )
    assert roots(response)[OrderStatus.DONE].aggregates["created_at"]["count"] == 3


def test_count_skips_nulls_and_count_distinct_folds_duplicates(session: Session) -> None:
    """`count` 는 NULL 을 세지 않고 중복은 센다 — 중복을 접는 쪽은 `count_distinct` 다.

    살아 있는 주문의 region 은 서울·부산·서울·서울·NULL 이다.
    """
    response = ORDERS.run(
        session,
        request(
            groupExpansion={"path": [], "offset": 0, "limit": 10},
            grouping=["deleted"],
            aggregation={"region": ["count", "count_distinct"]},
        ),
    )
    node = next(iter(response.groups.nodes))
    assert node.aggregates["region"]["count"] == 4  # NULL 인 박지훈 주문은 빠진다
    assert node.aggregates["region"]["count_distinct"] == 2  # 서울·부산


def test_count_true_stays_boolean_only(session: Session) -> None:
    """`count_true` 는 boolean 전용 — 텍스트 컬럼에 요청하면 타입 검사에서 빠진다."""
    response = ORDERS.run(
        session,
        request(
            grouping=["status"],
            groupExpansion={"path": [], "offset": 0, "limit": 10},
            aggregation={"name": ["count_true"]},
        ),
    )
    assert roots(response)[OrderStatus.DONE].aggregates == {}


# ──────────────────────────────────────────────────────────────────────────────
# 정렬 — 빈 값은 항상 뒤로
# PostgreSQL 기본은 내림차순에서 NULL 이 앞이라 "최신순" 이 값 없는 행으로 시작했다.
# ──────────────────────────────────────────────────────────────────────────────


def test_descending_sort_puts_nulls_last(session: Session) -> None:
    """SQLite 는 내림차순에서 NULL 을 뒤로 보내므로 여기서는 수정 없이도 통과한다 —
    고정하는 대상은 PostgreSQL(기본이 NULLS FIRST)이고, 그 차이를 없애는 것이 `nulls_last()` 다.
    오름차순 쪽(`test_ascending_sort_puts_nulls_last_too`)이 SQLite 에서도 갈린다."""
    response = ORDERS.run(
        session, request(sorting=[{"id": "region", "desc": True}], pagination={"pageIndex": 0, "pageSize": 10})
    )
    assert idxs(response)[-1] == 5  # region 이 NULL 인 박지훈 주문


def test_ascending_sort_puts_nulls_last_too(session: Session) -> None:
    response = ORDERS.run(
        session, request(sorting=[{"id": "region", "desc": False}], pagination={"pageIndex": 0, "pageSize": 10})
    )
    assert idxs(response)[-1] == 5


# ──────────────────────────────────────────────────────────────────────────────
# 한 칸이 여러 컬럼을 보는 필터 — `a|b|c`
# 화면의 한 칸이 여러 값을 함께 보여줄 때(발송처 = 업체명·연락처·주소) 그 칸의 검색도
# 셋 다 봐야 한다. 경로 하나짜리 필터 여러 개는 AND 라 뜻이 다르다.
# ──────────────────────────────────────────────────────────────────────────────


def test_any_of_filter_ors_the_paths(session: Session) -> None:
    """`name|region` 한 칸 — 이름으로도 걸리고 지역으로도 걸린다."""
    by_region = ORDERS.run(
        session,
        request(columnFilters=[{"id": "name|region", "value": "부산"}], columnFilterFns={"name|region": "contains"}),
    )
    assert idxs(by_region) == [2]  # 이름에는 "부산" 이 없다 — region 이 걸었다

    by_name = ORDERS.run(
        session,
        request(columnFilters=[{"id": "name|region", "value": "이민수"}], columnFilterFns={"name|region": "contains"}),
    )
    assert idxs(by_name) == [3]  # region 에는 "이민수" 가 없다 — name 이 걸었다

    # 경로 하나만 보면 둘 중 하나는 안 걸린다 — OR 이 실제로 일을 한다는 대조
    only_name = ORDERS.run(
        session, request(columnFilters=[{"id": "name", "value": "부산"}], columnFilterFns={"name": "contains"})
    )
    assert idxs(only_name) == []


def test_any_of_filter_rejects_an_unknown_path(session: Session) -> None:
    """경로 하나라도 해석되지 않으면 400 — 조용히 일부만 걸리면 "걸렀다고 믿고 전량을 본다"."""
    with pytest.raises(HTTPException) as exc:
        ORDERS.run(
            session,
            request(columnFilters=[{"id": "name|nope", "value": "김"}], columnFilterFns={"name|nope": "contains"}),
        )
    assert exc.value.status_code == 400
    assert "nope" in str(exc.value.detail)


def test_sorting_by_an_any_of_id_uses_the_first_path(session: Session) -> None:
    """정렬은 OR 로 묶을 수 없다 — 그 칸의 대표값인 첫 경로로 읽는다.

    화면이 정렬 펼치기를 빠뜨려도 400 이 아니라 상식대로 정렬된다.
    """
    combined = ORDERS.run(
        session, request(sorting=[{"id": "region|name", "desc": False}], pagination={"pageIndex": 0, "pageSize": 10})
    )
    first_path = ORDERS.run(
        session, request(sorting=[{"id": "region", "desc": False}], pagination={"pageIndex": 0, "pageSize": 10})
    )
    assert idxs(combined) == idxs(first_path)


# ──────────────────────────────────────────────────────────────────────────────
# 전역검색이 1:N 경로를 지날 때 — JOIN 이 아니라 EXISTS
# JOIN 은 자식 수만큼 부모 행을 복제해 목록과 count 가 함께 부푼다.
# ──────────────────────────────────────────────────────────────────────────────


@pytest.fixture()
def two_matching_children() -> Session:
    """주문 하나가 needle 에 걸리는 자식을 **둘** 가진 별도 DB.

    공용 시드는 한 주문에 걸리는 자식이 하나뿐이라 부풀기가 드러나지 않는다.
    """
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    register_sqlite_functions(engine)
    SQLModel.metadata.create_all(engine)
    from .models import OrderItem

    with Session(engine) as session:
        session.add(
            Order(
                idx=1,
                name="한 건",
                status=OrderStatus.DONE,
                amount=100,
                created_at=datetime(2026, 3, 1, 9, 0),
                items=[OrderItem(sku="AA-1", quantity=1), OrderItem(sku="AA-2", quantity=1)],
            )
        )
        session.commit()
        yield session


def test_global_filter_over_a_to_many_path_does_not_inflate(two_matching_children: Session) -> None:
    """자식 둘이 걸려도 부모는 한 번 — 목록도 count 도."""
    table = TableQuery(select(Order), response=OrderOut, search=["items.sku"])
    response = table.run(
        two_matching_children,
        request(globalFilter="AA", globalfilterFns="contains", pagination={"pageIndex": 0, "pageSize": 10}),
    )
    assert idxs(response) == [1]
    assert response.meta.total_count == 1


def test_global_filter_over_a_to_one_path_still_joins(session: Session) -> None:
    """N:1 은 부모를 복제하지 않으니 그대로 JOIN 이다 — EXISTS 전환은 1:N 에만 걸린다."""
    from .models import OrderItem

    items = TableQuery(select(OrderItem), search=["order.region"])
    response = items.run(
        session, request(globalFilter="부산", globalfilterFns="contains", pagination={"pageIndex": 0, "pageSize": 10})
    )
    assert response.meta.total_count == 1  # 김영희 주문의 자식 하나


def by_region() -> TableQuery:
    orders = func.count(Order.idx).label("orders")
    return TableQuery(select(Order.region, orders).group_by(Order.region))


@pytest.mark.parametrize("word, expected", [("서울", ["서울"]), ("zzz", [])])
def test_global_filter_reads_the_columns_of_a_select(session: Session, word, expected) -> None:
    """subquery 의 열은 속성이 아니라 `.c` 에 있다 — 검색어가 무시되고 모든 행이 나왔다."""
    response = by_region().run(session, request(globalFilter=word))
    assert [row.region for row in response.data] == expected
    assert response.meta.total_count == len(expected)


def test_global_filter_with_nothing_to_search_finds_nothing(session: Session) -> None:
    counts = TableQuery(select(func.count(Order.idx).label("orders")))
    assert counts.run(session, request(globalFilter="서울")).data == []  # 글자 열이 없다
    assert TableQuery(select(Order), search=[]).run(session, request(globalFilter="서울")).data == []
    for names in ([], ["nope"]):
        response = by_region().run(session, request(globalFilter="서울", globalFilterFields=names))
        assert (response.data, response.meta.total_count, response.meta.globalFilterFields) == ([], 0, [])


def test_global_filter_that_matches_no_enum_value_finds_nothing(session: Session) -> None:
    fields = {"globalFilterFields": ["status"]}
    assert idxs(ORDERS.run(session, request(globalFilter="대기", **fields))) == [3]
    assert ORDERS.run(session, request(globalFilter="zzz", **fields)).data == []


# ──────────────────────────────────────────────────────────────────────────────
# 상대 기간 토큰의 기준 시계
# 프로세스와 업무의 시간대가 다르면 "오늘"의 경계도 달라진다.
# ──────────────────────────────────────────────────────────────────────────────


def test_period_tokens_read_the_injected_clock() -> None:
    from kokotable_server.query.filters import date as period

    try:
        period.set_now(lambda: datetime(2026, 3, 15, 4, 0))
        start, end = period.resolve_period("thisMonth")
        assert (start, end) == (datetime(2026, 3, 1), datetime(2026, 4, 1))
        start, end = period.resolve_period("today")
        assert (start, end) == (datetime(2026, 3, 15), datetime(2026, 3, 16))
    finally:
        period.set_now(None)


def test_period_clock_resets_to_the_process_clock() -> None:
    from kokotable_server.query.filters import date as period

    period.set_now(lambda: datetime(2000, 1, 1))
    period.set_now(None)
    assert abs((period.now() - datetime.now()).total_seconds()) < 5


def test_explicit_now_still_wins_over_the_clock() -> None:
    """`resolve_period(token, now=...)` 는 주입된 시계보다 세다 — 테스트·배치용."""
    from kokotable_server.query.filters import date as period

    try:
        period.set_now(lambda: datetime(2026, 3, 15))
        start, _ = period.resolve_period("today", now=datetime(2020, 6, 1, 23, 30))
        assert start == datetime(2020, 6, 1)
    finally:
        period.set_now(None)


# ──────────────────────────────────────────────────────────────────────────────
# SQLModel 의 `datetime` 열
# 시간대 없는 값을 거부하는 타입(UTCDateTime)이라 날짜 조건마다 500 이었다. 시간대 없는 열과 답이 같아야 한다.
# ──────────────────────────────────────────────────────────────────────────────


class Visit(SQLModel, table=True):
    """같은 시각을 두 열에 둔다 — `aware` 는 UTC 로 저장된다."""

    __tablename__ = "kts_visit"

    idx: int = Field(primary_key=True)
    naive: Optional[NaiveDatetime] = None
    aware: Optional[datetime] = None


VISITS = TableQuery(select(Visit))
SEOUL = ZoneInfo("Asia/Seoul")


@pytest.fixture(params=["SQLAlchemy 가 넣은 글자", "다른 프로그램이 넣은 글자"])
def visits(request: pytest.FixtureRequest) -> Session:
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    register_sqlite_functions(engine)
    SQLModel.metadata.create_all(engine)
    night, morning = datetime(2026, 1, 31, 23, 59, 59), datetime(2026, 2, 1, 9, 30)
    times = [night, datetime(2026, 2, 1), morning, datetime(2026, 2, 2), None]
    with Session(engine) as session:
        session.add_all(
            Visit(idx=idx, naive=at, aware=at and at.replace(tzinfo=timezone.utc)) for idx, at in enumerate(times, 1)
        )
        session.commit()
        if request.param.startswith("다른"):  # '… 09:30:00.000000' 이 아니라 '… 09:30:00'
            for column in ("naive", "aware"):
                session.exec(text(f"UPDATE kts_visit SET {column} = replace({column}, '.000000', '')"))
            session.commit()
        yield session


@pytest.mark.parametrize("column", ["naive", "aware"])
@pytest.mark.parametrize(
    "operator, value, expected",
    [
        ("equals", "2026-02-01", [2, 3]),
        ("equals", "2026-02-01T09:30:00Z", [3]),
        ("notEquals", "2026-02-01T09:30:00", [1, 2, 4]),
        ("lessThan", "2026-02-01T09:30:00", [1, 2]),
        ("lessThanOrEqualTo", "2026-02-01T09:30:00", [1, 2, 3]),
        ("greaterThan", "2026-02-01T09:30:00", [4]),
        ("greaterThanOrEqualTo", "2026-02-01T09:30:00", [3, 4]),
        ("lessThanOrEqualTo", "2026-02-01", [1, 2, 3]),
        ("greaterThan", "2026-02-01", [4]),
        ("between", ["2026-01-31", "2026-02-02"], [2, 3]),
        ("betweenInclusive", ["2026-02-01", None], [2, 3, 4]),
        ("inPeriod", "thisMonth", [2, 3, 4]),
        ("inArray", ["2026-02-01T09:30:00", "EMPTY"], [3, 5]),
    ],
)
def test_date_filters_on_a_datetime_column(visits: Session, monkeypatch, column, operator, value, expected) -> None:
    monkeypatch.setattr("kokotable_server.query.filters.date._now", lambda: datetime(2026, 2, 10))
    response = VISITS.run(
        visits,
        request(
            columnFilters=[{"id": column, "value": value}],
            columnFilterFns={column: operator},
            pagination={"pageIndex": 0, "pageSize": 10},
        ),
    )
    assert sorted(idxs(response)) == expected


@pytest.mark.parametrize("stored", ["09:30:00.5", "09:30:00.50", "09:30:00.500", "09:30:00.500000"])
def test_a_fraction_of_a_second_is_one_instant_however_it_is_written(visits: Session, stored) -> None:
    visits.exec(text(f"UPDATE kts_visit SET naive = '2026-02-01 {stored}' WHERE idx = 3"))
    for operator, expected in (("equals", [3]), ("lessThan", [1, 2]), ("greaterThan", [4]), ("notEquals", [1, 2, 4]), ("inArray", [3]), ("notInArray", [1, 2, 4])):
        asked = request(columnFilters=[{"id": "naive", "value": "2026-02-01T09:30:00.5"}], columnFilterFns={"naive": operator})
        assert sorted(idxs(VISITS.run(visits, asked))) == expected


@contextmanager
def frozen(monkeypatch, process_zone: str, instant: datetime, clock: Optional[ZoneInfo] = None):
    """서버의 시간대와 지금을 고정한다. `clock` 은 `set_now()` 로 넘긴 시계의 시간대다."""
    from kokotable_server.query.filters import date as period

    class Frozen(datetime):
        @classmethod
        def now(cls, tz=None):
            return instant.astimezone(tz) if tz else instant.astimezone().replace(tzinfo=None)

    try:
        with monkeypatch.context() as patch:
            patch.setenv("TZ", process_zone)
            time.tzset()
            patch.setattr(period, "datetime", Frozen)
            patch.setattr(period, "_now", (lambda: Frozen.now(clock)) if clock else Frozen.now)
            yield
    finally:
        time.tzset()


def in_period(session: Session, column: str, period: str) -> List[int]:
    fns = {column: "inPeriod"}
    return sorted(idxs(VISITS.run(session, request(columnFilters=[{"id": column, "value": period}], columnFilterFns=fns))))


@pytest.mark.parametrize("column", ["naive", "aware"])
@pytest.mark.parametrize("process_zone, clock", [("Asia/Seoul", None), ("UTC", SEOUL)])
def test_today_on_a_datetime_column_starts_at_local_midnight(
    visits: Session, monkeypatch, process_zone, clock, column
) -> None:
    """한국 시각으로 도는 서버의 오늘은 한국의 자정부터다 — UTC 로 저장한 열도 같은 순간에서 자른다."""
    midnight = datetime(2026, 3, 10, tzinfo=SEOUL)
    around = [midnight + timedelta(minutes=m) for m in (-30, 30, 23 * 60 + 30, 24 * 60 + 30)]
    visits.add_all(Visit(idx=idx, naive=at.replace(tzinfo=None), aware=at) for idx, at in enumerate(around, 11))
    visits.commit()
    with frozen(monkeypatch, process_zone, midnight + timedelta(hours=12), clock):
        assert in_period(visits, column, "today") == [12, 13]


@needs_utc_datetime
def test_a_period_across_a_clock_change_uses_the_offset_of_each_boundary(visits: Session, monkeypatch) -> None:
    """런던의 11월은 UTC 와 같지만 10월 1일 자정은 서머타임이라 UTC 로 9월 30일 23시다."""
    instants = [(9, 30, 22, 30), (9, 30, 23, 30), (10, 31, 23, 30), (11, 1, 0, 30)]
    visits.add_all(
        Visit(idx=idx, aware=datetime(2026, *at, tzinfo=timezone.utc)) for idx, at in enumerate(instants, 11)
    )
    visits.commit()
    with frozen(monkeypatch, "Europe/London", datetime(2026, 11, 2, 12, tzinfo=timezone.utc)):
        assert in_period(visits, "aware", "lastMonth") == [12, 13]


@pytest.mark.parametrize("column", ["naive", "aware"])
@pytest.mark.parametrize("value", [0, False, 1.5])
def test_a_number_is_not_a_date(visits: Session, column, value) -> None:
    with pytest.raises(HTTPException) as exc:
        VISITS.run(visits, request(columnFilters=[{"id": column, "value": value}], columnFilterFns={column: "equals"}))
    assert exc.value.status_code == 400


@needs_utc_datetime
@pytest.mark.parametrize("value", ["0001-01-01T00:30:00+09:00", "9999-12-31T23:00:00-08:00"])
def test_an_instant_outside_the_utc_range_is_400(visits: Session, value) -> None:
    by_filter = request(columnFilters=[{"id": "aware", "value": value}], columnFilterFns={"aware": "equals"})
    by_list = request(columnFilters=[{"id": "aware", "value": [value]}], columnFilterFns={"aware": "inArray"})
    path = {"path": [{"key": "aware", "value": value}], "offset": 0, "limit": 10}
    for body in (by_filter, by_list, request(grouping=["aware"], groupExpansion=path)):
        with pytest.raises(HTTPException) as exc:
            VISITS.run(visits, body)
        assert exc.value.status_code == 400


@pytest.mark.parametrize("column", ["naive", "aware"])
def test_groups_and_formulas_on_a_datetime_column(visits: Session, column) -> None:
    def opened(path: list, **grouping):
        return VISITS.run(
            visits,
            request(
                grouping=[column],
                groupExpansion={"path": [{"key": column, "value": v} for v in path], "offset": 0, "limit": 10},
                **grouping,
            ),
        )

    by_day = {"groupingTransforms": {column: "date"}}
    assert [(node.group_value, node.count) for node in opened([], **by_day).groups.nodes] == [
        ("2026-01-31", 1),
        ("2026-02-01", 2),
        ("2026-02-02", 1),
        (None, 1),
    ]
    assert sorted(idxs(opened(["2026-02-01"], **by_day))) == [2, 3]

    # 응답의 그룹 값을 그대로 돌려보내면 그 그룹이 열린다
    values = [node["group_value"] for node in response_to_json(opened([]))["groups"]["nodes"]]
    assert idxs(opened([values[2]])) == [3]
    assert idxs(opened(["2026-02-01T09:30:00"])) == [3]

    days = VISITS.run(
        visits,
        request(
            virtualColumns={"v": {"expr": f"EXTRACT('day', {{{column}}})", "type": "number"}},
            pagination={"pageIndex": 0, "pageSize": 10},
        ),
    )
    assert cells(days, "v") == {1: 31, 2: 1, 3: 1, 4: 2, 5: None}


class VisitPart(SQLModel, table=True):
    """기본 키가 두 열인 표."""

    __tablename__ = "kts_visit_part"

    visit: int = Field(primary_key=True)
    part: int = Field(primary_key=True)
    at: Optional[datetime] = None


def test_formula_value_is_the_sql_value_with_a_composite_key(visits: Session) -> None:
    """보이는 값이 거르는 값과 같다 — 기본 키가 둘이어도 SQL 이 계산한 값을 읽는다."""
    visits.add_all([VisitPart(visit=1, part=1), VisitPart(visit=1, part=2, at=datetime(2026, 2, 1, tzinfo=timezone.utc))])
    visits.commit()
    rows = TableQuery(select(VisitPart)).run(
        visits,
        request(
            virtualColumns={"v": {"expr": "EXTRACT('day', {at})", "type": "number"}},
            sorting=[{"id": "part", "desc": False}],
        ),
    )
    assert [(row["part"], row["v"]) for row in response_to_json(rows)["data"]] == [(1, None), (2, 1)]


class VisitDraft(SQLModel, table=True):
    """기본 키 하나가 비어도 되는 표 — SQLite 는 NULL 이 든 기본 키를 받는다."""

    __tablename__ = "kts_visit_draft"

    visit: int = Field(primary_key=True)
    version: Optional[int] = Field(default=None, primary_key=True, nullable=True)
    amount: Optional[int] = None


def test_formula_value_of_a_row_with_a_partly_empty_key(visits: Session) -> None:
    """키로 다시 읽을 수 없는 행은 파이썬이 계산한다 — 빈칸으로 두지 않는다. SQL 이 NULL 이라 한 값은 NULL 이다."""
    visits.connection().exec_driver_sql("INSERT INTO kts_visit_draft VALUES (1, NULL, 4), (2, 1, 8), (3, 1, 0)")
    share = {"v": {"expr": "8 / {amount}", "type": "number"}}
    rows = TableQuery(select(VisitDraft)).run(visits, request(virtualColumns=share, sorting=[{"id": "visit", "desc": False}]))
    assert [row["v"] for row in response_to_json(rows)["data"]] == [2, 1, None]


# ──────────────────────────────────────────────────────────────────────────────
# 드라이버와 SQLAlchemy 가 받지 못하던 값과 이름
# ──────────────────────────────────────────────────────────────────────────────


class OddName(SQLModel, table=True):
    """열 이름이 SQLAlchemy 의 Row · ColumnCollection 이 가진 이름과 같다."""

    __tablename__ = "kts_odd_name"

    idx: Optional[int] = Field(default=None, primary_key=True)
    t: str
    keys: str
    amount: int


@pytest.fixture
def odd_names(session: Session) -> Session:
    session.add_all([OddName(t="가", keys="나", amount=1), OddName(t="가", keys="나", amount=2)])
    session.flush()
    return session


@pytest.mark.parametrize("name, value", [("t", "가"), ("keys", "나")])
def test_a_column_may_be_named_like_a_row_attribute(odd_names: Session, name, value) -> None:
    table = TableQuery(select(OddName))
    nodes = table.run(odd_names, request(grouping=[name])).groups.nodes
    assert [(node.group_value, node.count) for node in nodes] == [(value, 2)]
    spec = {"axes": [[{"source": name}], []], "values": [{"agg": "SUM", "source": "amount"}]}
    facts = table.pivot(odd_names, PivotSpec.model_validate(spec)).facts
    assert [(fact.dim_values, fact.values["amount@@SUM"]) for fact in facts] == [({name: value}, 3)]
    copied = TableQuery(select(OddName.idx, OddName.t, OddName.keys, OddName.amount))
    assert copied.run(odd_names, request(globalFilter=value)).meta.total_count == 2


def test_a_pivot_alias_may_look_like_a_value_key(odd_names: Session) -> None:
    axis = {"source": "t", "alias": "amount@@SUM"}
    spec = {"axes": [[axis], []], "values": [{"agg": "SUM", "source": "amount"}], "sort": {"value": "amount"}, "subtotals": True}
    facts = TableQuery(select(OddName)).pivot(odd_names, PivotSpec.model_validate(spec)).facts
    assert [(fact.dim_values, fact.values["amount@@SUM"]) for fact in facts] == [({"amount@@SUM": "가"}, 3), ({}, 3)]


def test_a_group_or_pivot_value_beyond_64_bits_matches_nothing(odd_names: Session) -> None:
    table = TableQuery(select(OddName))
    path = {"path": [{"key": "amount", "value": 2**63}], "offset": 0, "limit": 10}
    assert table.run(odd_names, request(grouping=["amount"], groupExpansion=path)).data == []
    banded = request(grouping=["amount"], groupingTransforms={"amount": "range_10k"}, groupExpansion=path)
    assert table.run(odd_names, banded).data == []
    path["path"][0]["key"] = "t"
    assert table.run(odd_names, request(grouping=["t"], groupExpansion=path)).data == []
    spec = {
        "axes": [[{"source": "t"}], [{"source": "amount"}]],
        "values": [{"agg": "SUM", "source": "amount"}],
        "sort": {"value": "amount", "column": {"amount": 2**63}},
        "group_pagination": {"enabled": True},
    }
    assert len(table.pivot(odd_names, PivotSpec.model_validate(spec)).facts) == 2
    spec |= {"axes": [[{"source": "t"}], [{"source": "keys"}]], "sort": {"value": "amount", "column": {"keys": 2**63}}}
    assert len(table.pivot(odd_names, PivotSpec.model_validate(spec)).facts) == 1


def test_a_text_child_compared_with_a_number_beyond_64_bits_matches_nothing(session: Session) -> None:
    condition = {"column": "sku", "operator": "equals", "value": 2**63}
    filters = {
        "columnFilters": [{"id": "items", "value": {"groups": [{"conditions": [condition]}]}}],
        "columnFilterFns": {"items": "hasAny"},
    }
    assert WITH_ITEMS.run(session, request(**filters)).data == []


def test_a_formula_number_that_is_not_finite_is_400(session: Session) -> None:
    """무한대는 JSON 에 실을 수 없어 응답을 만들다 500 이었다."""
    formula = lambda expr: request(virtualColumns={"v": {"expr": expr, "type": "number"}})  # noqa: E731
    with pytest.raises(HTTPException) as error:
        ORDERS.run(session, formula("9" * 309))
    assert error.value.status_code == 400
    assert cells(ORDERS.run(session, formula("9" * 308)), "v")[1] == 1e308
    # 셈하다 넘친 값은 빈 칸이다
    assert cells(ORDERS.run(session, formula("9" * 200 + " * " + "9" * 200)), "v")[1] is None


@pytest.mark.parametrize("operator", ["greaterThan", "lessThan", "greaterThanOrEqual", "lessThanOrEqual"])
def test_an_empty_relation_value_has_no_order(session: Session, operator) -> None:
    """숫자 칸의 빈 글자보다 크거나 작은 자식은 없다 — 다른 서버와 같다. null 은 400 이다(공통 시험)."""
    condition = {"column": "quantity", "operator": operator, "value": ""}
    filters = {
        "columnFilters": [{"id": "items", "value": {"groups": [{"conditions": [condition]}]}}],
        "columnFilterFns": {"items": "hasAny"},
    }
    assert WITH_ITEMS.run(session, request(**filters)).data == []


@pytest.mark.parametrize(
    "column, operator, value, expected",
    [
        # DATE 칸은 그 날 0시다 — 조건의 시각을 떼면 2/1 이 '2/1 12시' 와 같아진다
        ("day", "lessThan", "2026-02-01T12:00:00", [1]),
        ("day", "equals", "2026-02-01T12:00:00", []),
        ("day", "greaterThanOrEqual", "2026-02-01T12:00:00", [2]),
        ("day", "equals", "2026-02-01T00:00:00", [1]),
        # 빈 칸은 isNull 로 찾는다 — 빈 값과 같은 칸은 없다
        ("weight", "equals", "", []),
        ("weight", "isNull", True, [3]),
    ],
)
def test_a_relation_condition_reads_the_child_cell(column, operator, value, expected) -> None:
    engine = create_engine("sqlite://", poolclass=StaticPool)
    SQLModel.metadata.create_all(engine, tables=[Trip.__table__, TripStop.__table__])
    condition = {"column": column, "operator": operator, "value": value}
    filters = {
        "columnFilters": [{"id": "stops", "value": {"groups": [{"conditions": [condition]}]}}],
        "columnFilterFns": {"stops": "hasAny"},
        "sorting": [{"id": "idx", "desc": False}],
    }
    with Session(engine) as db:
        db.add_all(Trip(idx=idx) for idx in (1, 2, 3))
        db.add_all(
            [
                TripStop(trip_idx=1, day=date(2026, 2, 1), weight=1),
                TripStop(trip_idx=2, day=date(2026, 2, 2), weight=2),
                TripStop(trip_idx=3),
            ]
        )
        db.commit()
        table = TableQuery(select(Trip), request=fields(Trip, "*", "stops.*"))
        assert idxs(table.run(db, request(**filters))) == expected


SHAPE, GROUP, CONDITION = "groups 목록이 있는 객체여야 합니다", "conditions 목록 필요", "관계 필터 조건 형식"


@pytest.mark.parametrize("operator", ["hasAny", "hasAll"])
@pytest.mark.parametrize(
    "value, detail",
    [
        ([{"conditions": []}], SHAPE),
        ("nope", SHAPE),
        (5, SHAPE),
        (True, SHAPE),
        ({}, SHAPE),
        ({"conditions": []}, SHAPE),
        ({"group": []}, SHAPE),
        ({"groups": None}, SHAPE),
        ({"groups": 1}, SHAPE),
        ({"groups": [{}]}, GROUP),
        ({"groups": [1]}, GROUP),
        ({"groups": [{"conditions": {}}]}, GROUP),
        ({"groups": [{"conditions": [1]}]}, CONDITION),
        ({"groups": [{"conditions": [{"operator": "equals", "value": "A"}]}]}, CONDITION),
        ({"groups": [{"conditions": [{"column": "sku", "value": "A"}]}]}, CONDITION),
        ({"groups": [{"conditions": [{"column": "sku", "operator": "equals"}]}]}, CONDITION),
    ],
)
def test_a_relation_value_of_the_wrong_shape_is_400(session: Session, operator, value, detail) -> None:
    """조건이 없는 값으로 읽혀 자식이 있는 모든 행이 나왔다."""
    filters = {"columnFilters": [{"id": "items", "value": value}], "columnFilterFns": {"items": operator}}
    with pytest.raises(HTTPException) as error:
        WITH_ITEMS.run(session, request(**filters))
    assert error.value.status_code == 400
    assert detail in error.value.detail


@pytest.mark.parametrize("operator", ["hasAny", "hasAll"])
@pytest.mark.parametrize(
    "value, expected",
    [
        ({"groups": []}, [1, 2, 4]),  # 화면의 빈 값 - 자식이 있는 행
        ({"groups": [{"conditions": []}]}, [1, 2, 4]),
        (None, [1, 2, 3, 4, 5]),  # 값이 비면 필터가 없다
        ("", [1, 2, 3, 4, 5]),
        ([], [1, 2, 3, 4, 5]),
    ],
)
def test_an_empty_relation_value(session: Session, operator, value, expected) -> None:
    filters = {"columnFilters": [{"id": "items", "value": value}], "columnFilterFns": {"items": operator}}
    response = WITH_ITEMS.run(session, request(**filters))
    assert sorted(idxs(response)) == expected


@pytest.mark.parametrize("operator, expected", [("hasChild", [1, 2, 4]), ("hasNotChild", [3, 5])])
@pytest.mark.parametrize(
    "value",
    [True, None, {}, {"groups": None}, {"groups": [{}]}, {"groups": [{"conditions": [{"column": "nope"}]}]}],
)
def test_has_child_does_not_read_its_value(session: Session, operator, value, expected) -> None:
    filters = {"columnFilters": [{"id": "items", "value": value}], "columnFilterFns": {"items": operator}}
    response = WITH_ITEMS.run(session, request(**filters))
    assert sorted(idxs(response)) == expected


@pytest.mark.parametrize("column", ["deleted", "sku"])
def test_a_child_that_is_no_number_or_date_has_no_size(session: Session, column) -> None:
    """앞에 붙던 '해석할 수 없는 컬럼 경로' 가 없다. 경로는 맞다."""
    condition = {"column": column, "operator": "greaterThanOrEqual", "value": True}
    filters = {
        "columnFilters": [{"id": "items", "value": {"groups": [{"conditions": [condition]}]}}],
        "columnFilterFns": {"items": "hasAny"},
    }
    with pytest.raises(HTTPException) as error:
        WITH_ITEMS.run(session, request(**filters))
    assert error.value.status_code == 400
    assert error.value.detail == f"items.{column}: 크기 비교(greaterThanOrEqual)는 숫자 · 날짜 열에만 쓸 수 있다"
