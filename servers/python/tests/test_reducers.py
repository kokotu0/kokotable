"""줄인 열 `lines.qty:sum` — 목록의 값을 주문마다 하나로 줄여 거르기 · 정렬 · 묶기 · 집계 · 피벗이 함께 쓴다.

기대값은 손으로 셈한 표다. 화면이 받은 행으로 셈하는 packages/core/src/client/lists.test.ts 와 같은 씨앗, 같은 답이다.
"""

from datetime import date
from decimal import Decimal
from typing import Any, Iterator, List, Optional

import pytest
from sqlalchemy import JSON, BigInteger, Column, String
from sqlalchemy.orm import registry
from sqlmodel import Relationship, Session, SQLModel, select

from kokotable_server import Field, HTTPException, PivotSpec, TableQuery, response_to_json

from .fields import fields
from .lists import DATABASES, Line, Shipment, database, filters, request, shipments_db, shipments_statements  # noqa: F401  fixture `db` · `statements`
from .test_once_per_order import SHIPMENTS, facts, nodes, pivot


def ids(session: Session, table: TableQuery = SHIPMENTS, asked: Any = None, **options) -> List[int]:
    return [row.idx for row in table.run(session, asked, **options).data]


def kept(session: Session, *wanted, table: TableQuery = SHIPMENTS, **options) -> List[int]:
    return sorted(ids(session, table, request(**filters(*wanted)), **options))


def cells(session: Session, column: str, table: TableQuery = SHIPMENTS, **options) -> List[Any]:
    """주문마다의 줄인 값 — 값마다 묶어 그 묶음의 행을 읽는다."""
    found = {}
    for node in table.run(session, request(grouping=[column]), **options).groups.nodes:
        opened = {"path": [{"key": column, "value": node.group_value}], "offset": 0, "limit": 100}
        rows = table.run(session, request(grouping=[column], groupExpansion=opened), **options).data
        assert len(rows) == node.count
        found.update({row.idx: node.group_value for row in rows})
    return [found[idx] for idx in sorted(found)]


@pytest.mark.parametrize(
    ("column", "expected"),
    [
        ("lines.qty:sum", [10, 11, 3, 0]),
        ("lines.qty:max", [9, 6, 3, None]),
        ("lines.qty:min", [1, 5, 3, None]),
        ("lines.qty:count", [2, 2, 1, 0]),
        ("lines.parts.qty:sum", [14, 10, 0, 0]),
        ("lines.parts.qty:count", [3, 2, 0, 0]),
        ("lines.product:max", ["책상", "의자", "선반", None]),
        ("lines.shipment.amount:sum", [2, 4, 3, 0]),
    ],
)
def test_one_value_per_order(db: Session, column: str, expected: list) -> None:
    """묶은 값과 그 묶음을 펼친 행이 맞는다. 지운 줄과 지운 부품은 세지 않고, 줄이 없으면 0 이나 빈 값이다."""
    assert cells(db, column) == expected


def test_deleted_lines_count_only_when_the_server_shows_them(db: Session) -> None:
    assert cells(db, "lines.qty:sum", with_deleted=True) == [10, 11, 102, 0, 1000]
    assert cells(db, "lines.parts.qty:sum", with_deleted=True) == [514, 10, 708, 0, 1000]
    assert cells(db, "lines.parts.qty:sum", with_deleted=[Line]) == [14, 10, 700, 0]


def test_sorting(db: Session, statements: List[str]) -> None:
    def order(column: str, desc: bool) -> List[int]:
        return ids(db, SHIPMENTS, request(sorting=[{"id": column, "desc": desc}]))

    assert order("lines.qty:sum", True) == [2, 1, 3, 4]
    assert order("lines.qty:sum", False) == [4, 3, 1, 2]
    # 최대가 없는 주문은 어느 쪽으로 정렬해도 뒤다
    assert order("lines.qty:max", False) == [3, 2, 1, 4]
    assert order("lines.qty:max", True) == [1, 2, 3, 4]

    statements.clear()
    plain = ids(db, SHIPMENTS, request())
    count = len(statements)
    statements.clear()
    assert (order("lines.parts.qty:sum", True), len(statements)) == ([1, 2, 4, 3], count)  # 문장이 늘지 않는다
    assert plain == [4, 3, 2, 1]


def test_filters(db: Session) -> None:
    assert kept(db, ("lines.qty:sum", "greaterThan", 9)) == [1, 2]
    assert kept(db, ("lines.qty:sum", "equals", 0)) == [4]
    assert kept(db, ("lines.qty:sum", "between", [2, 11])) == [1, 3]
    assert kept(db, ("lines.qty:sum", "inArray", [3, 10])) == [1, 3]
    assert kept(db, ("lines.qty:max", "isEmpty", True)) == [4]
    assert kept(db, ("lines.qty:sum", "greaterThan", 9), ("lines.qty:max", "greaterThan", 8)) == [1]
    assert kept(db, ("lines.product:max", "contains", "의")) == [2]
    # 여러 열을 함께 보는 필터와 거르는 단계
    assert kept(db, ("status|lines.product:max", "contains", "책")) == [1]
    staged = request(filterStages=[filters(("lines.qty:sum", "greaterThan", 5)), filters(("lines.qty:max", "lessThan", 7))])
    assert ids(db, SHIPMENTS, staged) == [2]


def test_groups_add_the_value_once_per_order(db: Session) -> None:
    wanted = {"amount": ["sum"], "lines.qty:sum": ["sum", "avg"], "lines.qty:max": ["max"], "lines.product:max": ["min"]}
    assert nodes(db, ["status"], wanted) == {
        "대기": (2, {"amount": {"sum": 7}, "lines.qty:sum": {"sum": 3, "avg": 1.5}, "lines.qty:max": {"max": 3}, "lines.product:max": {"min": "선반"}}),
        "완료": (2, {"amount": {"sum": 3}, "lines.qty:sum": {"sum": 21, "avg": 10.5}, "lines.qty:max": {"max": 9}, "lines.product:max": {"min": "의자"}}),
    }
    counted = nodes(db, ["lines.qty:count"], {"amount": ["sum"], "lines.qty:sum": ["sum"]})
    assert counted == {
        0: (1, {"amount": {"sum": 4}, "lines.qty:sum": {"sum": 0}}),
        1: (1, {"amount": {"sum": 3}, "lines.qty:sum": {"sum": 3}}),
        2: (2, {"amount": {"sum": 3}, "lines.qty:sum": {"sum": 21}}),
    }


def test_beside_an_expanded_list_it_is_still_a_value_of_the_order(db: Session) -> None:
    """줄로 묶으면 `lines.qty` 는 그 묶음의 줄만, `lines.qty:sum` 은 주문의 값이라 모든 줄을 주문마다 한 번 더한다."""
    wanted = {"lines.qty": ["sum", "listed"], "lines.qty:sum": ["sum", "count", "listed"]}
    assert nodes(db, ["lines.product"], wanted) == {
        "의자": (2, {"lines.qty": {"sum": 12, "listed": [1, 5, 6]}, "lines.qty:sum": {"sum": 21, "count": 2, "listed": [10, 11]}}),
        "책상": (1, {"lines.qty": {"sum": 9, "listed": [9]}, "lines.qty:sum": {"sum": 10, "count": 1, "listed": [10]}}),
        "선반": (1, {"lines.qty": {"sum": 3, "listed": [3]}, "lines.qty:sum": {"sum": 3, "count": 1, "listed": [3]}}),
    }
    assert nodes(db, ["lines.qty:count", "lines.product"], {"lines.qty": ["sum"]}, path=(("lines.qty:count", 2),)) == {
        "의자": (2, {"lines.qty": {"sum": 12}}),
        "책상": (1, {"lines.qty": {"sum": 9}}),
    }


def test_a_filter_on_the_reduced_value_does_not_choose_lines(db: Session) -> None:
    """줄에 건 필터는 더할 줄을 고르지만, 주문의 합계에 건 필터는 주문만 고른다."""
    big = filters(("lines.qty:sum", "greaterThan", 10))
    assert nodes(db, ["status"], {"lines.qty": ["sum"]}, **big) == {"완료": (1, {"lines.qty": {"sum": 11}})}
    # 줄인 열로 묶는다고 줄이 펼쳐지지 않는다 — 두 필터는 저마다 다른 줄이 맞아도 된다
    apart = filters(("lines.product", "equals", "의자"), ("lines.qty", "greaterThan", 8))
    assert nodes(db, ["lines.qty:sum"], {"amount": ["sum"]}, **apart) == {10: (1, {"amount": {"sum": 1}})}
    assert facts(db, ["lines.qty:sum"], ["amount"], request=request(**apart)) == {(10,): [1]}
    # 줄의 값을 함께 펼친 피벗에서도 줄이 없는 주문이 남는다
    none = filters(("status|lines.qty:sum", "equals", 0))
    assert kept(db, ("status|lines.qty:sum", "equals", 0)) == [4]
    assert facts(db, ["status"], ["amount", "lines.qty"], request=request(**none)) == {("대기",): [4, 0]}
    assert facts(db, ["lines.product"], ["amount"], request=request(**none)) == {(None,): [4]}


def test_pivot(db: Session) -> None:
    assert facts(db, ["status"], ["amount", "lines.qty:sum"]) == {("대기",): [7, 3], ("완료",): [3, 21]}
    assert facts(db, ["lines.qty:count"], ["amount"], ["status"]) == {(0, "대기"): [4], (1, "대기"): [3], (2, "완료"): [3]}
    whole = facts(db, ["lines.product"], ["amount", "lines.qty", "lines.qty:sum"], subtotals=True)
    assert whole == {("의자",): [3, 12, 21], ("책상",): [1, 9, 10], ("선반",): [3, 3, 3], (None,): [4, 0, 0], (): [10, 24, 24]}
    paged = pivot(
        db, ["status"], ["lines.qty:sum"],
        group_pagination={"enabled": True, "page": 1, "page_size": 1}, sort={"value": "lines.qty:sum", "agg": "SUM", "direction": "desc"},
    )
    assert [(fact.dim_values["status"], fact.values["lines.qty:sum@@SUM"]) for fact in paged.facts] == [("완료", 21)]


WHERE_NAMED = {
    "filter": lambda column: request(**filters((column, "equals", 1))),
    "any of": lambda column: request(**filters((f"status|{column}", "equals", 1))),
    "sort": lambda column: request(sorting=[{"id": column, "desc": True}]),
    "group": lambda column: request(grouping=[column]),
    "open": lambda column: request(grouping=["status"], groupExpansion={"path": [{"key": column, "value": 1}], "offset": 0, "limit": 5}),
    "aggregate": lambda column: request(grouping=["status"], aggregation={column: ["sum"]}),
    "relation": lambda column: request(
        **filters(("lines", "hasAny", {"groups": [{"conditions": [{"column": column[len("lines."):], "operator": "equals", "value": 1}]}]}))
    ),
}


def refused(run) -> HTTPException:
    with pytest.raises(HTTPException) as error:
        run()
    assert error.value.status_code == 400
    return error.value


@pytest.mark.parametrize(
    "column",
    [
        "lines.qty:avg", "lines.qty:", "lines.qty:SUM", "lines.nope:sum",  # 모르는 이름
        "amount:sum", "buyer.balance:sum",  # 목록을 지나지 않는다
        "lines:count", "lines.parts:count",  # 관계 자체는 값이 없다
        "lines.product:sum",  # 글자는 더하지 않는다
    ],
)
def test_what_cannot_be_reduced_is_400(db: Session, column: str, statements: List[str]) -> None:
    for name, ask in WHERE_NAMED.items():
        error = refused(lambda: SHIPMENTS.run(db, ask(column)))
        assert name == "relation" or column in error.detail
    for rows, values in (([column], ["amount"]), (["status"], [column])):
        assert column in refused(lambda: pivot(db, rows, values)).detail
    assert statements == []


def test_a_condition_inside_the_list_takes_no_reduced_column(db: Session) -> None:
    refused(lambda: SHIPMENTS.run(db, WHERE_NAMED["relation"]("lines.parts.qty:sum")))


def test_search_does_not_look_at_reduced_columns(db: Session) -> None:
    assert ids(db, SHIPMENTS, request(globalFilter="의자", globalFilterFields=["lines.product:max"])) == []
    with pytest.raises(ValueError, match="search"):
        TableQuery(select(Shipment), search=["lines.product:max"])


# ── 값의 종류 ──────────────────────────────


class Base(SQLModel, registry=registry()):
    """이 파일의 테이블만 담는 등록부"""


class Receipt(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    entries: List["Entry"] = Relationship()


class Entry(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    receipt_idx: int = Field(foreign_key="receipt.idx", index=True)
    qty: Optional[int] = None
    rate: Optional[float] = None
    price: Optional[Decimal] = Field(default=None, max_digits=12, decimal_places=2)
    paid: Optional[bool] = None
    due: Optional[date] = None
    cost: int = Field(default=0, secret=True)
    code: str = Field(default="", sa_column=Column("entry_code", String))
    memo: Optional[dict] = Field(default=None, sa_column=Column("memo", JSON(none_as_null=True)))
    big: Optional[int] = Field(default=None, sa_column=Column("big", BigInteger))
    quantity_received_at_the_warehouse_before_the_inspection: int = 1


@pytest.fixture(params=DATABASES, name="receipts")
def receipts_db(request: pytest.FixtureRequest) -> Iterator[Session]:
    with database(request.param, Base.metadata) as session:
        session.add_all(
            [
                Receipt(idx=1, entries=[
                    Entry(qty=None, rate=0.1, price=Decimal("0.10"), paid=False, due=date(2026, 1, 31), cost=5, code="가"),
                    Entry(qty=3, rate=0.2, price=Decimal("0.20"), paid=True, due=date(2026, 2, 1), cost=6, code="나", memo={}),
                    Entry(),
                ]),
                Receipt(idx=2, entries=[Entry(paid=False, rate=5, price=Decimal("1.10"), big=2**40), Entry(price=Decimal("2.20"), big=2**40)]),
                Receipt(idx=3),
            ]
        )
        session.commit()
        session.expunge_all()
        yield session


RECEIPTS = TableQuery(select(Receipt), request=fields(Receipt, "*", "entries.*"))


def test_empty_values_are_skipped(receipts: Session) -> None:
    assert cells(receipts, "entries.qty:count", RECEIPTS) == [1, 0, 0]
    assert cells(receipts, "entries.qty:sum", RECEIPTS) == [3, 0, 0]
    assert cells(receipts, "entries.qty:max", RECEIPTS) == [3, None, None]


@pytest.mark.parametrize("column", ["entries.rate:sum", "entries.price:sum"])
def test_a_sum_of_decimals_is_the_written_number(receipts: Session, column: str) -> None:
    """0.1 과 0.2 의 합계는 0.30000000000000004 가 아니라 0.3 이다."""
    assert kept(receipts, (column, "equals", 0.3), table=RECEIPTS) == [1]
    assert kept(receipts, (column, "greaterThan", 0.3), table=RECEIPTS) == [2]
    page = response_to_json(RECEIPTS.run(receipts, request(grouping=[column])))
    assert [node["group_value"] for node in page["groups"]["nodes"]] == [0, 0.3, 5 if "rate" in column else 3.3]


def test_a_large_sum_is_a_number(receipts: Session) -> None:
    """PostgreSQL 은 bigint 의 합계를 numeric 으로 준다 — 그대로 내면 JSON 에서 글자가 된다."""
    page = response_to_json(RECEIPTS.run(receipts, request(grouping=["entries.big:sum"])))
    assert [node["group_value"] for node in page["groups"]["nodes"]] == [0, 2**41]


def test_long_names_do_not_meet(receipts: Session) -> None:
    """PostgreSQL 은 이름을 63바이트에서 자른다 — 한 열의 합계와 최대를 함께 물으면 뒤만 다른 두 이름이 같아져 500 이었다."""
    path = "entries.quantity_received_at_the_warehouse_before_the_inspection"
    asked = request(grouping=[f"{path}:sum"], aggregation={f"{path}:count": ["sum"], f"{path}:max": ["sum"], f"{path}:min": ["sum"]})
    assert [(node.group_value, node.aggregates) for node in RECEIPTS.run(receipts, asked).groups.nodes] == [
        (total, {f"{path}:count": {"sum": total}, f"{path}:max": {"sum": top}, f"{path}:min": {"sum": top}})
        for total, top in ((0, None), (2, 1), (3, 1))
    ]
    spec = {"axes": [[{"source": f"{path}:count"}], []], "values": [{"source": f"{path}:{how}", "agg": "SUM", "aggs": ["SUM"]} for how in ("sum", "max")]}
    facts = RECEIPTS.pivot(receipts, PivotSpec.model_validate(spec)).facts
    assert [list(fact.values.values()) for fact in facts] == [[0, 0], [2, 1], [3, 1]]


def test_true_and_false(receipts: Session) -> None:
    """PostgreSQL 에는 참거짓의 max 가 없다 — 하나라도 참이면 max 가 참이다."""
    assert str(cells(receipts, "entries.paid:max", RECEIPTS)) == "[True, False, None]"
    assert str(cells(receipts, "entries.paid:min", RECEIPTS)) == "[False, False, None]"
    assert kept(receipts, ("entries.paid:max", "equals", True), table=RECEIPTS) == [1]
    refused(lambda: RECEIPTS.run(receipts, request(sorting=[{"id": "entries.paid:sum", "desc": True}])))


def test_values_without_an_order_can_only_be_counted(receipts: Session) -> None:
    """PostgreSQL 에는 JSON 의 max 가 없다."""
    assert cells(receipts, "entries.memo:count", RECEIPTS) == [1, 0, 0]
    for how in ("max", "min", "sum"):
        refused(lambda: RECEIPTS.run(receipts, request(sorting=[{"id": f"entries.memo:{how}", "desc": True}])))


def test_dates(receipts: Session) -> None:
    assert cells(receipts, "entries.due:max", RECEIPTS) == [date(2026, 2, 1), None, None]
    assert kept(receipts, ("entries.due:min", "equals", "2026-01-31"), table=RECEIPTS) == [1]
    months = RECEIPTS.run(receipts, request(grouping=["entries.due:max"], groupingTransforms={"entries.due:max": "year_month"}))
    assert [(node.group_value, node.count) for node in months.groups.nodes] == [(202602, 1), (None, 2)]
    refused(lambda: RECEIPTS.run(receipts, request(sorting=[{"id": "entries.due:sum", "desc": True}])))


def test_a_column_renamed_in_the_database(receipts: Session) -> None:
    assert cells(receipts, "entries.code:max", RECEIPTS) == ["나", "", None]


def test_a_secret_column_stays_closed(receipts: Session) -> None:
    """줄인 값으로도 물을 수 없고, 없는 열과 같은 답을 받는다. 서버가 풀면 그때만 열린다."""
    for column in ("entries.cost:sum", "entries.nope:sum"):
        for name in ("filter", "sort", "group"):
            error = refused(lambda: RECEIPTS.run(receipts, WHERE_NAMED[name](column)))
            assert error.detail.endswith(f": 허용되지 않은 컬럼 경로 — '{column}'")
        for more in (
            {"grouping": ["idx"], "aggregation": {column: ["sum"]}},
            {"grouping": ["idx"], "groupExpansion": {"path": [{"key": column, "value": 11}], "offset": 0, "limit": 5}},
            {"sorting": [{"id": "idx", "key": column, "desc": True}]},
            filters((f"entries.qty:sum|{column}", "equals", 11)),
        ):
            assert refused(lambda: RECEIPTS.run(receipts, request(**more))).detail.endswith(f": 허용되지 않은 컬럼 경로 — '{column}'")
        for rows, value in ((column, "idx"), ("idx", column)):
            spec = {"axes": [[{"source": rows}], []], "values": [{"source": value, "agg": "SUM", "aggs": ["SUM"]}]}
            assert column in refused(lambda: RECEIPTS.pivot(receipts, PivotSpec.model_validate(spec))).detail
    assert cells(receipts, "entries.cost:sum", RECEIPTS, unlock=[Entry.cost]) == [11, 0, 0]


def test_a_list_that_the_table_does_not_open_stays_closed(db: Session) -> None:
    refused(lambda: TableQuery(select(Shipment)).run(db, request(sorting=[{"id": "lines.qty:sum", "desc": True}])))
