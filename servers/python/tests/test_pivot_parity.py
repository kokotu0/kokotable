"""피벗 행 축 페이지네이션과 행 정렬.

`group_pagination` 은 특히 나쁜 상태였다: 스펙에 필드가 있고 `_validate()` 가 검증까지
하는데 빌더가 **아무 일도 하지 않았다**. 호출자는 페이지를 받았다고 믿고 전량을 받는다.

시드는 conftest 참고 — 주문 idx 1..5 가 살아 있고 idx 6 은 soft delete.
지역·상태별 금액: 서울/완료 1500 · 부산/완료 800 · 서울/대기 3000 · 서울/완료 12000 ·
NULL/취소 500.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Optional

import pytest
from pydantic import BaseModel
from sqlalchemy import delete, event
from sqlalchemy.orm import registry
from sqlmodel import Field, Session, SQLModel, create_engine, select

from kokotable_server import (
    AggFunc,
    ColumnSpec,
    GroupPaginationSpec,
    HTTPException,
    PivotSortSpec,
    PivotSpec,
    TableQuery,
    TableRequest,
    ValueSpec,
)
from kokotable_server.pivot import Fact, PivotBuilder

from .models import Order, OrderStatus


class OrderOut(BaseModel):
    model_config = {"from_attributes": True, "extra": "allow"}

    idx: int
    name: str
    status: OrderStatus
    amount: float
    region: Optional[str] = None


ORDERS = TableQuery(select(Order), response=OrderOut)


def spec(**kw) -> PivotSpec:
    """행 축 = region, 열 축 = status, 값 = amount 합."""
    return PivotSpec(
        axes=([ColumnSpec(source="region")], [ColumnSpec(source="status")]),
        values=[ValueSpec(agg=AggFunc.SUM, source="amount")],
        **kw,
    )


def row_values(result) -> list:
    return [fact.dim_values["region"] for fact in result.facts]


# ──────────────────────────────────────────────────────────────────────────────
# 행 축 페이지네이션 — 선언만 되고 무시되던 것
# ──────────────────────────────────────────────────────────────────────────────


def test_group_pagination_actually_cuts_the_row_axis(session: Session) -> None:
    """행 축 값 셋(서울·부산·NULL) 중 한 페이지만 집계한다."""
    result = ORDERS.pivot(session, spec(group_pagination=GroupPaginationSpec(enabled=True, page=1, page_size=1)))
    assert len(set(row_values(result))) == 1
    assert result.total_row_groups == 3  # 서울·부산·NULL


def test_group_pagination_reports_the_total_for_page_math(session: Session) -> None:
    """페이지 계산에 쓰는 전체 그룹 수 — 없으면 화면이 마지막 페이지를 모른다."""
    page1 = ORDERS.pivot(session, spec(group_pagination=GroupPaginationSpec(enabled=True, page=1, page_size=2)))
    page2 = ORDERS.pivot(session, spec(group_pagination=GroupPaginationSpec(enabled=True, page=2, page_size=2)))
    assert page1.total_row_groups == page2.total_row_groups == 3
    assert set(row_values(page1)).isdisjoint(set(row_values(page2)))
    assert len(set(row_values(page1)) | set(row_values(page2))) == 3


def test_group_pagination_past_the_end_is_empty_not_everything(session: Session) -> None:
    """범위를 넘긴 페이지는 빈 결과다 — 무시되면 전량이 나왔다."""
    result = ORDERS.pivot(session, spec(group_pagination=GroupPaginationSpec(enabled=True, page=9, page_size=2)))
    assert result.facts == []
    assert result.total_row_groups == 3


def test_group_pagination_keeps_the_null_row_group(session: Session) -> None:
    """NULL 도 하나의 행 축 값이다 — `IN (...)` 만 쓰면 빠진다."""
    pages = [
        ORDERS.pivot(session, spec(group_pagination=GroupPaginationSpec(enabled=True, page=p, page_size=1)))
        for p in (1, 2, 3)
    ]
    assert None in {v for page in pages for v in row_values(page)}


def test_total_row_groups_is_none_when_pagination_is_off(session: Session) -> None:
    result = ORDERS.pivot(session, spec())
    assert result.total_row_groups is None
    assert len(set(row_values(result))) == 3


# ──────────────────────────────────────────────────────────────────────────────
# 행 정렬 — 말단 열 또는 행 합계의 집계값 기준
# 행 축이 서버에서 잘리므로 정렬도 서버가 해야 "전체 중 상위" 가 맞다.
# ──────────────────────────────────────────────────────────────────────────────


def test_sort_by_row_total_desc(session: Session) -> None:
    """행 합계 내림차순 — 서울 16500 · 부산 800 · NULL 500."""
    result = ORDERS.pivot(session, spec(sort=PivotSortSpec(value="amount", agg=AggFunc.SUM, direction="desc")))
    assert row_values(result)[0] == "서울"


def test_sort_by_row_total_asc(session: Session) -> None:
    result = ORDERS.pivot(session, spec(sort=PivotSortSpec(value="amount", agg=AggFunc.SUM, direction="asc")))
    assert row_values(result)[0] == None  # NULL 지역의 500 이 가장 작다  # noqa: E711


def test_sort_by_one_terminal_column(session: Session) -> None:
    """열 하나를 골라 그 값으로 행을 세운다 — "대기" 열은 서울만 값이 있다."""
    result = ORDERS.pivot(
        session,
        spec(
            sort=PivotSortSpec(
                value="amount", agg=AggFunc.SUM, column={"status": OrderStatus.PENDING.value}, direction="desc"
            )
        ),
    )
    assert row_values(result)[0] == "서울"


class ScoreBase(SQLModel, registry=registry()):
    pass


class DecimalScore(ScoreBase, table=True):
    idx: int = Field(primary_key=True)
    rate: Decimal = Field(max_digits=10, decimal_places=2)
    amount: int


def test_decimal_axis_keeps_the_order_of_facts_with_and_without_pages() -> None:
    engine = create_engine("sqlite://")
    ScoreBase.metadata.create_all(engine)
    scores = TableQuery(select(DecimalScore), response=DecimalScore)
    with Session(engine) as db:
        db.add_all([DecimalScore(idx=1, rate=Decimal("0.10"), amount=10), DecimalScore(idx=2, rate=Decimal("0.20"), amount=90)])
        db.commit()
        for direction, expected in [("desc", [0.2, 0.1]), ("asc", [0.1, 0.2])]:
            for paged in (False, True):
                pivot = PivotSpec(
                    axes=([ColumnSpec(source="rate")], []),
                    values=[ValueSpec(agg=AggFunc.AVG, source="amount")],
                    sort=PivotSortSpec(value="amount", agg=AggFunc.AVG, direction=direction),
                    group_pagination=GroupPaginationSpec(enabled=paged, page=1, page_size=2),
                )
                assert [fact.dim_values["rate"] for fact in scores.pivot(db, pivot).facts] == expected, (direction, paged)


@pytest.mark.parametrize("agg", ["AVG", "MIN", "MAX", "COUNT_DISTINCT"])
def test_sort_by_an_aggregate_that_cells_cannot_add_up_to(agg: str) -> None:
    """평균 · 최소 · 최대 · 고유 개수의 정렬은 칸을 더하지 않고 원본에서 다시 센 행의 값을 따른다."""
    engine = create_engine("sqlite://")
    Order.__table__.create(engine)
    # 평균은 A 80 · B 52.5 · C 10 인데 B 의 칸을 더하면 160 이다
    seed = [("A", "a", "완료", 70), ("A", "a", "완료", 80), ("A", "a", "완료", 90), ("B", "p", "완료", 50),
            ("B", "p", "대기", 50), ("B", "q", "취소", 60), ("B", "r", "완료", 50), ("C", "c", "대기", 10)]  # fmt: skip

    def order(direction: str, agg: str = agg, rows=("region", "name"), column=None, page=None) -> str:
        pivot = PivotSpec(
            axes=([ColumnSpec(source=source) for source in rows], [ColumnSpec(source="status")]),
            values=[ValueSpec(agg=AggFunc.SUM, source="amount", aggs=[AggFunc.SUM])],
            sort=PivotSortSpec(value="amount", agg=AggFunc(agg), direction=direction, column=column),
            group_pagination=page and GroupPaginationSpec(enabled=True, page=page, page_size=1),
        )
        return "".join(dict.fromkeys(fact.dim_values[rows[-1]] for fact in ORDERS.pivot(db, pivot).facts))

    def paged(direction: str, *args, **kw) -> str:
        return "".join(order(direction, *args, page=page, **kw) for page in (1, 2, 3))

    done = {"status": "완료"}
    with Session(engine) as db:
        db.add_all(Order(region=r, name=n, status=OrderStatus(s), amount=a) for r, n, s, a in seed)
        db.commit()
        tied = agg == "COUNT_DISTINCT"  # p · q · r 이 모두 1 이면 이름 차례다
        for direction, regions, names, chosen in [
            ("desc", "ABC", "apqrc" if tied else "aqprc", "aprqc"),
            ("asc", "CBA", "cpqra" if tied else "cprqa", "prqac"),
        ]:
            assert order(direction, rows=("region",)) == regions
            assert order(direction) == names
            # 쪽을 나눠도 같은 차례다
            assert paged(direction) == names
            # 고른 열에 칸이 없는 행(q · c)은 방향과 관계없이 뒤다
            assert order(direction, column=done) == paged(direction, column=done) == chosen
        assert order("desc", "SUM") == "apqrc"
        assert order("desc", "COUNT", rows=("region",)) == "BAC"
        # 합과 건수도 쪽을 나눈 오름차순에서 칸이 없는 C 를 0 으로 치지 않는다
        for direction, regions in [("desc", "ABC"), ("asc", "BAC")]:
            for additive in ("SUM", "COUNT"):
                assert order(direction, additive, ("region",), done) == regions
                assert paged(direction, additive, ("region",), done) == regions
        # 합도 평균도 S 와 T 가 같다. 말단 행의 값(l 20 · k 10)이 갈래의 차례를 바꾸거나 섞지 않는다
        db.exec(delete(Order))
        tied = [("S", "g", 15), ("S", "h", 15), ("T", "k", 10), ("T", "l", 20)]
        db.add_all(Order(region=r, name=n, status=OrderStatus.DONE, amount=a) for r, n, a in tied)
        db.commit()
        for direction, names in [("desc", "ghlk"), ("asc", "ghkl")]:
            for fn in ("SUM", "AVG"):
                assert order(direction, fn) == paged(direction, fn) == names


def test_sort_nested_rows_keeps_sum_precision_and_page_priority(session: Session) -> None:
    pivot = PivotSpec(
        axes=([ColumnSpec(source="region"), ColumnSpec(source="name")], [ColumnSpec(source="status")]),
        values=[ValueSpec(agg=AggFunc.SUM, source="amount")],
        sort=PivotSortSpec(value="amount", column={"status": "완료"}, direction="desc"),
    )
    builder = PivotBuilder(session).pivot(pivot)

    def cell(region, name, amount, status="완료"):
        dims = {"region": region, "name": name, "status": status}
        return Fact(dim_values=dims, values={"amount@@SUM": amount})

    # 순차 덧셈이면 서울이 0이 되지만 세 행의 sum은 1이다.
    facts = [
        cell(None, "a", 0.5),
        cell("서울", "b", 1e16),
        cell("서울", "c", 1),
        cell("서울", "d", -1e16),
        cell("서울", "e", 99, "대기"),
    ]
    assert builder._sort_facts(facts, None, {"status": "완료"}) == facts[1:] + facts[:1]
    assert builder._sort_facts(facts, [None, "서울"], {"status": "완료"}) == facts


def test_sort_rejects_a_value_that_is_not_in_values(session: Session) -> None:
    with pytest.raises(ValueError, match="sort.value"):
        spec(sort=PivotSortSpec(value="nope", agg=AggFunc.SUM))


def test_sort_rejects_a_column_key_that_is_not_on_the_column_axis(session: Session) -> None:
    with pytest.raises(ValueError, match="sort.column"):
        spec(sort=PivotSortSpec(value="amount", agg=AggFunc.SUM, column={"nope": "x"}))


def test_group_pagination_picks_the_page_by_the_sort_metric(session: Session) -> None:
    """페이지와 정렬이 함께 오면 "전체 중 상위" 가 그 페이지다 — 합계 최상위는 서울."""
    result = ORDERS.pivot(
        session,
        spec(
            sort=PivotSortSpec(value="amount", agg=AggFunc.SUM, direction="desc"),
            group_pagination=GroupPaginationSpec(enabled=True, page=1, page_size=1),
        ),
    )
    assert set(row_values(result)) == {"서울"}
    assert result.total_row_groups == 3


# ──────────────────────────────────────────────────────────────────────────────
# 해를 담은 날짜 변환 — 행 묶기 year_month · year_quarter 와 같은 값 · 라벨
# ──────────────────────────────────────────────────────────────────────────────


class OrderDatedOut(OrderOut):
    created_at: datetime


def test_year_month_and_year_quarter_axes(session: Session) -> None:
    """연*100+월 · 연*10+분기 — 해를 넘는 달이 섞이지 않고, 값 순서가 곧 시간 순서다."""
    result = TableQuery(select(Order), response=OrderDatedOut).pivot(
        session,
        PivotSpec(
            axes=(
                [ColumnSpec(source="created_at", transform="year_month")],
                [ColumnSpec(source="created_at", transform="year_quarter")],
            ),
            values=[ValueSpec(agg=AggFunc.SUM, source="amount")],
        ),
    )
    cells = {
        (f.dim_values["created_at_year_month"], f.dim_values["created_at_year_quarter"]): f.values["amount@@SUM"]
        for f in result.facts
    }
    assert cells == {(202512, 20254): 500, (202601, 20261): 14300, (202602, 20261): 3000}
    labels = [{v.raw: v.label for v in d.values} for d in result.dimensions]
    assert labels == [
        {202512: "2025년 12월", 202601: "2026년 1월", 202602: "2026년 2월"},
        {20254: "2025년 4분기", 20261: "2026년 1분기"},
    ]


# ──────────────────────────────────────────────────────────────────────────────
# 소계 · 총계 꼭짓점 — subtotals: true 면 축 앞부분마다 원본에서 다시 센다
# ──────────────────────────────────────────────────────────────────────────────


def distinct_spec(**kw) -> PivotSpec:
    """행 = region, 열 = status, 값 = status 고유 개수 — 칸끼리 더하면 틀리는 집계."""
    return PivotSpec(
        axes=([ColumnSpec(source="region")], [ColumnSpec(source="status")]),
        values=[ValueSpec(agg=AggFunc.COUNT_DISTINCT, source="status")],
        **kw,
    )


def test_subtotals_add_exact_vertex_facts(session: Session) -> None:
    """꼭짓점 (1,0) 행 합계 · (0,1) 열 합계 · (0,0) 총계 — 고유 개수가 원본 기준이다."""
    result = ORDERS.pivot(session, distinct_spec(subtotals=True))
    leaf = [f for f in result.facts if not f.rolled_up]
    rolled = [f for f in result.facts if f.rolled_up]
    assert leaf == ORDERS.pivot(session, distinct_spec()).facts
    # 맨 아래 칸 뒤에 꼭짓점 (1,0) → (0,1) → (0,0) 차례
    assert [f.rolled_up for f in rolled] == [["status"]] * 3 + [["region"]] * 3 + [["region", "status"]]
    by_dims = {tuple(sorted(f.dim_values.items(), key=lambda kv: kv[0])): f.values["status@@COUNT_DISTINCT"] for f in rolled}
    assert by_dims[(("region", "서울"),)] == 2  # 완료 · 대기
    assert by_dims[(("region", None),)] == 1
    assert by_dims[(("status", "완료"),)] == 1
    assert by_dims[()] == 3  # 완료 · 대기 · 취소 — 칸 넷을 더하면 4
    # 맨 아래 칸 JSON 에는 rolled_up 이 없다
    dumped = result.model_dump(mode="json")["facts"]
    assert "rolled_up" not in dumped[0] and dumped[-1]["rolled_up"] == ["region", "status"]
    # 축 값 메타는 맨 아래 칸에서만 — 접은 fact 가 NULL 값을 더하지 않는다
    assert result.dimensions == ORDERS.pivot(session, distinct_spec()).dimensions


def test_subtotals_follow_the_row_page(session: Session) -> None:
    """행 축 페이지가 있으면 꼭짓점도 그 페이지의 행만 센다."""
    result = ORDERS.pivot(
        session, distinct_spec(subtotals=True, group_pagination=GroupPaginationSpec(enabled=True, page=1, page_size=1))
    )
    page_rows = {f.dim_values["region"] for f in result.facts if not f.rolled_up}
    assert len(page_rows) == 1
    total = next(f for f in result.facts if f.rolled_up == ["region", "status"])
    leaf_statuses = {f.dim_values["status"] for f in result.facts if not f.rolled_up}
    assert total.values["status@@COUNT_DISTINCT"] == len(leaf_statuses)


def test_subtotals_skip_an_empty_result(session: Session) -> None:
    """칸이 없으면 꼭짓점도 없다 — 총계 한 줄(0)만 남지 않는다."""
    result = ORDERS.pivot(
        session, distinct_spec(subtotals=True, group_pagination=GroupPaginationSpec(enabled=True, page=99, page_size=1))
    )
    assert result.facts == []


def test_counts_and_the_pivot_source_are_not_sorted(session: Session) -> None:
    """세기만 하는 쿼리와 피벗의 원본은 정렬하지 않는다 — 쪽을 자르는 쿼리만 정렬한다."""
    seen: list[str] = []

    def record(_conn, _cursor, statement, *_rest) -> None:
        seen.append(" ".join(statement.split()))

    request = TableRequest.model_validate(
        {"sorting": [{"id": "amount", "desc": True}], "pagination": {"pageIndex": 0, "pageSize": 2}}
    )
    event.listen(session.get_bind(), "before_cursor_execute", record)
    try:
        listed = ORDERS.run(session, request)
        pivoted = ORDERS.pivot(
            session, spec(subtotals=True, group_pagination=GroupPaginationSpec(enabled=True, page=1, page_size=2)), request
        )
    finally:
        event.remove(session.get_bind(), "before_cursor_execute", record)

    assert [row.idx for row in listed.data] == [4, 3]
    assert listed.meta.total_count == 5
    assert (pivoted.total_row_groups, pivoted.total_source_rows) == (3, 5)
    # 목록의 정렬은 쪽을 자르는 쿼리 하나에만 실린다
    ordered = [sql for sql in seen if "kts_order.idx DESC" in sql]
    assert len(ordered) == 1 and "LIMIT" in ordered[0]
    # 목록 · 행 축 · 원본 행 — 수를 세는 쿼리 셋
    counts = [sql for sql in seen if "SELECT count(*) AS count_1 FROM" in sql]
    assert len(counts) == 3 and not any("ORDER BY" in sql for sql in counts)


def by_created_at(value) -> PivotSpec:
    """행 축 = region 첫 쪽, 정렬 = 고른 시각 열의 금액."""
    return PivotSpec(
        axes=([ColumnSpec(source="region")], [ColumnSpec(source="created_at")]),
        values=[ValueSpec(agg=AggFunc.SUM, source="amount")],
        sort=PivotSortSpec(value="amount", column={"created_at": value}),
        group_pagination=GroupPaginationSpec(enabled=True, page=1, page_size=1),
    )


def test_the_sort_column_value_is_read_as_the_column_type(session: Session) -> None:
    """응답의 시각 글자를 그대로 되보내도 그 열로 정렬한다 — PostgreSQL 은 글자와 시각을 견주지 못해 500 이었다."""
    dated = TableQuery(select(Order), response=OrderOut)
    assert set(row_values(dated.pivot(session, by_created_at("2026-01-20T09:00:00")))) == {"부산"}
    with pytest.raises(HTTPException) as error:
        dated.pivot(session, by_created_at("abc"))
    assert error.value.status_code == 400


@pytest.mark.parametrize("paged", [False, True])
@pytest.mark.parametrize("value", ["2026-01-10T09:00:00", "2026-01-10 09:00:00"])
def test_rows_follow_the_sort_column_value_with_or_without_pages(session: Session, value, paged) -> None:
    """쪽을 나누지 않으면 시각을 글자로 견줘 'T' 로 적은 값(응답이 준 꼴)이 아무 칸과도 맞지 않았다."""
    dated = TableQuery(select(Order), response=OrderOut)
    pivot = by_created_at(value)
    pivot.group_pagination = GroupPaginationSpec(enabled=paged, page_size=10)
    assert row_values(dated.pivot(session, pivot))[0] == "서울"


def test_a_wrong_sort_column_value_is_400_without_pages_too(session: Session) -> None:
    pivot = by_created_at("abc")
    pivot.group_pagination = None
    with pytest.raises(HTTPException) as error:
        TableQuery(select(Order), response=OrderOut).pivot(session, pivot)
    assert error.value.status_code == 400


def test_the_sort_column_is_on_the_column_axis_even_if_a_row_has_its_name(session: Session) -> None:
    pivot = PivotSpec(
        axes=([ColumnSpec(source="amount", alias="s")], [ColumnSpec(source="region", alias="s")]),
        values=[ValueSpec(agg=AggFunc.SUM, source="amount")],
        sort=PivotSortSpec(value="amount", column={"s": "부산"}),
        group_pagination=GroupPaginationSpec(enabled=True, page=1, page_size=1),
    )
    assert [fact.values["amount@@SUM"] for fact in ORDERS.pivot(session, pivot).facts] == [800]


def test_the_builder_rejects_a_page_beyond_the_cap_before_any_query() -> None:
    pivot = spec(group_pagination=GroupPaginationSpec(enabled=True, page=2**63 - 1, page_size=10))
    with pytest.raises(HTTPException) as error:
        PivotBuilder(None).from_query(select(Order)).pivot(pivot).execute_long()
    assert error.value.status_code == 400
