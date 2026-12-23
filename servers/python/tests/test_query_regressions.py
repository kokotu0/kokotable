"""주문 자료로 집계, 정렬, 검색과 상대 기간의 회귀를 확인한다.

시드는 conftest 참고 — 주문 idx 1..5 가 살아 있고 idx 6 은 soft delete.
"""

from __future__ import annotations

import time
from datetime import datetime, timedelta, timezone
from typing import Any, List, Optional
from zoneinfo import ZoneInfo

import pytest
from pydantic import BaseModel, NaiveDatetime
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlmodel import Field, Session, SQLModel

from koko_table_server import HTTPException, TableQuery, TableRequest, response_to_json
from koko_table_server.sqlite_compat import register_sqlite_functions

from .models import Order, OrderStatus


class OrderOut(BaseModel):
    model_config = {"from_attributes": True, "extra": "allow"}

    idx: int
    name: str
    status: OrderStatus
    amount: float
    region: Optional[str] = None


# 응답 모델에 없는 컬럼(날짜·soft delete)으로도 집계·그룹·필터를 거는 테스트들이라
# 그 경로를 명시적으로 연다 — 기본값은 응답 모델의 필드뿐이다 (tests/test_path_policy.py).
ORDERS = TableQuery(
    Order,
    OrderOut,
    extra_paths=["created_at", "deleted"],
)


def request(**payload: Any) -> TableRequest:
    return TableRequest.model_validate(payload)


def idxs(response) -> List[int]:
    return [row.idx for row in response.data]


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
    table = TableQuery(Order, OrderOut, global_filter_columns=["items.sku"], extra_paths=["items.sku"])
    response = table.run(
        two_matching_children,
        request(globalFilter="AA", globalfilterFns="contains", pagination={"pageIndex": 0, "pageSize": 10}),
    )
    assert idxs(response) == [1]
    assert response.meta.total_count == 1


def test_global_filter_over_a_to_one_path_still_joins(session: Session) -> None:
    """N:1 은 부모를 복제하지 않으니 그대로 JOIN 이다 — EXISTS 전환은 1:N 에만 걸린다."""
    from .models import OrderItem

    items = TableQuery(
        OrderItem, deleted_column=None, global_filter_columns=["order.region"], extra_paths=["order.region"]
    )
    response = items.run(
        session, request(globalFilter="부산", globalfilterFns="contains", pagination={"pageIndex": 0, "pageSize": 10})
    )
    assert response.meta.total_count == 1  # 김영희 주문의 자식 하나


# ──────────────────────────────────────────────────────────────────────────────
# 상대 기간 토큰의 기준 시계
# 프로세스와 업무의 시간대가 다르면 "오늘"의 경계도 달라진다.
# ──────────────────────────────────────────────────────────────────────────────


def test_period_tokens_read_the_injected_clock() -> None:
    from koko_table_server.query.filters import date as period

    try:
        period.set_now(lambda: datetime(2026, 3, 15, 4, 0))
        start, end = period.resolve_period("thisMonth")
        assert (start, end) == (datetime(2026, 3, 1), datetime(2026, 4, 1))
        start, end = period.resolve_period("today")
        assert (start, end) == (datetime(2026, 3, 15), datetime(2026, 3, 16))
    finally:
        period.set_now(None)


def test_period_clock_resets_to_the_process_clock() -> None:
    from koko_table_server.query.filters import date as period

    period.set_now(lambda: datetime(2000, 1, 1))
    period.set_now(None)
    assert abs((period.now() - datetime.now()).total_seconds()) < 5


def test_explicit_now_still_wins_over_the_clock() -> None:
    """`resolve_period(token, now=...)` 는 주입된 시계보다 세다 — 테스트·배치용."""
    from koko_table_server.query.filters import date as period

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


VISITS = TableQuery(Visit)
SEOUL = ZoneInfo("Asia/Seoul")


@pytest.fixture()
def visits() -> Session:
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
        yield session


@pytest.mark.parametrize("column", ["naive", "aware"])
@pytest.mark.parametrize(
    "operator, value, expected",
    [
        ("equals", "2026-02-01", [2, 3]),
        ("equals", "2026-02-01T09:30:00Z", [3]),
        ("notEquals", "2026-02-01T09:30:00", [1, 2, 4]),
        ("lessThanOrEqualTo", "2026-02-01", [1, 2, 3]),
        ("greaterThan", "2026-02-01", [4]),
        ("between", ["2026-01-31", "2026-02-02"], [2, 3]),
        ("betweenInclusive", ["2026-02-01", None], [2, 3, 4]),
        ("inPeriod", "thisMonth", [2, 3, 4]),
        ("inArray", ["2026-02-01T09:30:00", "EMPTY"], [3, 5]),
    ],
)
def test_date_filters_on_a_datetime_column(visits: Session, monkeypatch, column, operator, value, expected) -> None:
    monkeypatch.setattr("koko_table_server.query.filters.date._now", lambda: datetime(2026, 2, 10))
    response = VISITS.run(
        visits,
        request(
            columnFilters=[{"id": column, "value": value}],
            columnFilterFns={column: operator},
            pagination={"pageIndex": 0, "pageSize": 10},
        ),
    )
    assert sorted(idxs(response)) == expected


@pytest.mark.parametrize("column", ["naive", "aware"])
@pytest.mark.parametrize("process_zone, clock", [("Asia/Seoul", None), ("UTC", lambda: datetime.now(SEOUL))])
def test_today_on_a_datetime_column_starts_at_local_midnight(
    visits: Session, monkeypatch, process_zone, clock, column
) -> None:
    """한국 시각으로 도는 서버의 오늘은 한국의 자정부터다 — UTC 로 저장한 열도 같은 순간에서 자른다."""
    from koko_table_server.query.filters import date as period

    monkeypatch.setenv("TZ", process_zone)
    time.tzset()
    period.set_now(clock)
    try:
        midnight = datetime.now(SEOUL).replace(hour=0, minute=0, second=0, microsecond=0)
        around = [midnight + timedelta(minutes=m) for m in (-30, 30, 23 * 60 + 30, 24 * 60 + 30)]
        visits.add_all(Visit(idx=idx, naive=at.replace(tzinfo=None), aware=at) for idx, at in enumerate(around, 11))
        visits.commit()
        today = request(columnFilters=[{"id": column, "value": "today"}], columnFilterFns={column: "inPeriod"})
        assert sorted(idxs(VISITS.run(visits, today))) == [12, 13]
    finally:
        period.set_now(None)
        monkeypatch.undo()
        time.tzset()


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
    assert {row.idx: row.v for row in days.data} == {1: 31, 2: 1, 3: 1, 4: 2, 5: None}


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
    rows = TableQuery(VisitPart).run(
        visits,
        request(
            virtualColumns={"v": {"expr": "EXTRACT('day', {at})", "type": "number"}},
            sorting=[{"id": "part", "desc": False}],
        ),
    )
    assert [(row.part, row.v) for row in rows.data] == [(1, None), (2, 1)]
