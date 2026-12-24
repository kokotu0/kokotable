"""고객이 없는 주문 — 고객 열로 정렬 · 그룹 · 필터해도 사라지지 않는다 (클라이언트 모드와 같은 행)."""

from typing import Iterator, List, Optional

import pytest
from pydantic import BaseModel
from sqlalchemy import event
from sqlalchemy.pool import StaticPool
from sqlmodel import Field, Relationship, Session, SQLModel, create_engine, select

from kokotable_server import TableQuery, TableRequest, response_to_json
from kokotable_server.pivot import PivotSpec
from kokotable_server.sqlite_compat import register_sqlite_functions


class Buyer(SQLModel, table=True):
    __tablename__ = "kts_buyer"

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    grade: Optional[str] = None


class Purchase(SQLModel, table=True):
    __tablename__ = "kts_purchase"

    idx: Optional[int] = Field(default=None, primary_key=True)
    amount: int
    buyer_idx: Optional[int] = Field(default=None, foreign_key="kts_buyer.idx")

    buyer: Optional[Buyer] = Relationship()
    lines: List["PurchaseLine"] = Relationship()
    notes: List["PurchaseNote"] = Relationship()

    @property
    def line_count(self) -> int:
        return len(self.lines)


class PurchaseLine(SQLModel, table=True):
    __tablename__ = "kts_purchase_line"

    idx: Optional[int] = Field(default=None, primary_key=True)
    purchase_idx: int = Field(foreign_key="kts_purchase.idx")
    sku: str


class PurchaseNote(SQLModel, table=True):
    __tablename__ = "kts_purchase_note"

    idx: Optional[int] = Field(default=None, primary_key=True)
    purchase_idx: int = Field(foreign_key="kts_purchase.idx")
    text: str


class BuyerOut(BaseModel):
    model_config = {"from_attributes": True}

    name: str
    grade: Optional[str] = None


class LineOut(BaseModel):
    model_config = {"from_attributes": True}

    sku: str


class PurchaseOut(BaseModel):
    model_config = {"from_attributes": True}

    idx: int
    amount: int
    buyer: Optional[BuyerOut] = None


class WithLines(PurchaseOut):
    lines: List[LineOut] = []


class WithCount(PurchaseOut):
    line_count: int


PURCHASES = TableQuery(select(Purchase), response=PurchaseOut)


@pytest.fixture
def db() -> Iterator[Session]:
    engine = register_sqlite_functions(
        create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    )
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        session.add_all([Buyer(idx=1, name="가람", grade="VIP"), Buyer(idx=2, name="나래")])
        session.add_all(
            Purchase(idx=idx, amount=amount, buyer_idx=buyer)
            for idx, amount, buyer in [(1, 10, 1), (2, 20, None), (3, 30, 2), (4, 40, None)]
        )
        session.add_all([PurchaseLine(purchase_idx=1, sku="A"), PurchaseNote(purchase_idx=1, text="메모")])
        session.commit()
        yield session


def run(db: Session, table: TableQuery = PURCHASES, **request):
    return table.run(db, TableRequest.model_validate({"pagination": {"pageIndex": 0, "pageSize": 100}, **request}))


def ids(response) -> List[int]:
    return [row.idx for row in response.data]


def test_sorting_by_buyer_keeps_orders_without_one(db: Session) -> None:
    for desc, expected in ((False, [1, 3]), (True, [3, 1])):
        response = run(db, sorting=[{"id": "buyer.name", "desc": desc}])
        assert ids(response)[:2] == expected
        assert sorted(ids(response)) == [1, 2, 3, 4]
        assert response.meta.total_count == 4


def test_grouping_by_buyer_keeps_an_empty_group(db: Session) -> None:
    grouping = {"grouping": ["buyer.name"], "aggregation": {"amount": ["sum"]}}
    nodes = run(db, **grouping, groupExpansion={"path": [], "offset": 0, "limit": 10}).groups.nodes
    assert [(node.group_value, node.count, node.aggregates["amount"]["sum"]) for node in nodes] == [
        ("가람", 1, 10),
        ("나래", 1, 30),
        (None, 2, 60),
    ]
    path = [{"key": "buyer.name", "value": None}]
    opened = run(db, **grouping, groupExpansion={"path": path, "offset": 0, "limit": 1})
    assert opened.meta.total_count == 2
    assert opened.data[0].idx in (2, 4)


def test_empty_filter_on_buyer_finds_orders_without_one(db: Session) -> None:
    def filtered(value):
        return sorted(ids(run(db, columnFilters=[{"id": "buyer.name", "value": value}], columnFilterFns={"buyer.name": "isEmpty"})))

    assert filtered(True) == [2, 4]
    assert filtered(False) == [1, 3]


def test_filter_and_search_together_share_one_join(db: Session) -> None:
    response = run(
        db,
        globalFilter="가람",
        columnFilters=[{"id": "buyer.grade", "value": "VIP"}],
        columnFilterFns={"buyer.grade": "equals"},
        sorting=[{"id": "buyer.name", "desc": False}],
    )
    assert ids(response) == [1]


def test_select_without_a_page_gives_every_row(db: Session) -> None:
    request = TableRequest.model_validate({"pagination": {"pageIndex": 0, "pageSize": 1}})
    assert len(db.exec(PURCHASES.select(request)).all()) == 1
    assert len(db.exec(PURCHASES.select(request, paginate=False)).all()) == 4
    assert PURCHASES.run(db, request).meta.total_count == 4  # 쪽으로 자른 뒤에도 건수는 전체다


def test_where_is_applied_to_rows_count_and_groups(db: Session) -> None:
    request = TableRequest.model_validate({"pagination": {"pageIndex": 0, "pageSize": 1}})
    response = PURCHASES.run(db, request, where=Purchase.amount > 10)
    assert (response.meta.total_count, ids(response)) == (3, [4])
    assert [row.idx for row in db.exec(PURCHASES.select(paginate=False, where=Purchase.buyer_idx == 1))] == [1]
    grouped = TableRequest.model_validate({"grouping": ["buyer.name"], "groupExpansion": {"path": [], "offset": 0, "limit": 5}})
    nodes = PURCHASES.run(db, grouped, where=Purchase.amount > 10).groups.nodes
    assert [(node.group_value, node.count) for node in nodes] == [("나래", 1), (None, 2)]


def loaded_tables(db: Session, table: TableQuery) -> List[str]:
    seen: List[str] = []

    def record(_conn, _cursor, statement, *_rest) -> None:
        seen.extend(name for name in ("kts_purchase_line", "kts_purchase_note") if f"FROM {name}" in statement)

    event.listen(db.get_bind(), "before_cursor_execute", record)
    db.expire_all()
    run(db, table)
    event.remove(db.get_bind(), "before_cursor_execute", record)
    return sorted(seen)


def test_only_children_in_the_response_are_read(db: Session) -> None:
    assert loaded_tables(db, PURCHASES) == []
    with_lines = TableQuery(select(Purchase), response=WithLines)
    assert loaded_tables(db, with_lines) == ["kts_purchase_line"]
    assert response_to_json(run(db, with_lines, sorting=[{"id": "idx", "desc": False}]))["data"][0]["lines"] == [{"sku": "A"}]
    # 모델 속성이 자식을 읽는 응답은 무엇을 쓸지 몰라 전부 한 번에 읽는다 — 행마다 읽지 않는다
    assert loaded_tables(db, TableQuery(select(Purchase), response=WithCount)) == ["kts_purchase_line", "kts_purchase_note"]


def test_pivot_value_label_comes_from_meta(db: Session) -> None:
    spec = PivotSpec.model_validate({"axes": [[{"source": "buyer.name"}], []], "values": [{"source": "amount", "agg": "SUM"}]})
    result = PURCHASES.pivot(db, spec, meta={"amount": {"label": "금액"}, "buyer.name": {"label": "고객"}})
    assert [value.label for value in result.values_meta] == ["금액"]
    assert [dimension.label for dimension in result.dimensions] == ["고객"]
