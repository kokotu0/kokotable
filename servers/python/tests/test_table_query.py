"""앱이 쓰는 표의 선언 — `TableQuery(select(…), request=, response=)` 와 그 라우트."""

from enum import Enum
from typing import Annotated, Any, Iterator, List, Optional

import pytest
from pydantic import model_validator
from sqlalchemy import ForeignKey, and_, event, exists, func, or_, union_all
from sqlalchemy.exc import InvalidRequestError
from sqlalchemy.orm import aliased, joinedload, registry, selectinload
from sqlalchemy.pool import StaticPool
from sqlmodel import Relationship, Session, SQLModel, create_engine, select

from kokotable_server import (
    Deleted,
    Field,
    HTTPException,
    PivotSpec,
    Records,
    Search,
    Secret,
    TableQuery,
    TableRequest,
    TableResponse,
    narrow,
    response_to_json,
)
from kokotable_server.sqlite_compat import register_sqlite_functions


class Shop(SQLModel, registry=registry()):
    pass


class Buyer(Shop, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    name: Annotated[str, Search]
    phone: Annotated[str, Secret] = ""
    deleted: Annotated[bool, Deleted] = False


class Order(Shop, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    order_no: str = Field(search=True)
    status: str
    amount: int = 0
    contact: str = Field(default="", secret=True)
    buyer_idx: Optional[int] = Field(default=None, foreign_key="buyer.idx")
    # 표시한 필드의 이름과 DB 의 열 이름이 다르다
    gone: Annotated[bool, Deleted] = Field(default=False, sa_column_kwargs={"name": "is_removed"})

    buyer: Optional[Buyer] = Relationship()
    lines: List["Line"] = Relationship(back_populates="order")
    logs: List["Log"] = Relationship()


class Line(Shop, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    order_idx: int = Field(foreign_key="order.idx")
    product: Annotated[str, Search]
    quantity: int = 1
    cost: Annotated[int, Secret] = 0
    deleted: Annotated[bool, Deleted] = False

    order: Optional[Order] = Relationship(back_populates="lines")
    parts: List["Part"] = Relationship()


class Part(Shop, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    line_idx: int = Field(foreign_key="line.idx")
    code: str
    deleted: Annotated[bool, Deleted] = False


class Log(Shop, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    order_idx: int = Field(sa_column_args=[ForeignKey("order.idx")])
    text: str


class Place(Shop, table=True):
    """자기 자신을 가리키는 관계와 그 뒤의 다른 목록"""

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    parent_idx: Optional[int] = Field(default=None, foreign_key="place.idx")
    children: List["Place"] = Relationship()
    tags: List["Tag"] = Relationship()


class Tag(Shop, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    place_idx: int = Field(foreign_key="place.idx")
    text: str


class PartRow(SQLModel):
    code: str


class LineRow(SQLModel):
    product: str
    quantity: int
    parts: List[PartRow]


class OrderRow(SQLModel):
    idx: int
    order_no: str
    status: str
    amount: int
    lines: List[LineRow]


class BuyerFields(SQLModel):
    name: str


class OrderFields(SQLModel):
    order_no: str
    status: str
    amount: int
    buyer: BuyerFields


class ManagerFields(OrderFields):
    idx: int


class ShortRow(SQLModel):
    order_no: str


class WideRow(ShortRow):
    buyer: Optional[BuyerFields]
    contact: str


class FullRow(OrderRow):
    buyer: Optional[BuyerFields]


ORDERS = TableQuery(select(Order), request=OrderFields, response=OrderRow)
WIDER = TableQuery(select(Order).options(selectinload(Order.buyer)), request=OrderFields, response=OrderRow)
OPEN = TableQuery(select(Order), response=OrderRow)


@pytest.fixture
def db() -> Iterator[Session]:
    """A 책상(다리, 지운 상판)과 지운 의자 · B 의자, 거래처가 지워짐 · C 지운 주문."""
    engine = register_sqlite_functions(
        create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    )
    Shop.metadata.create_all(engine)
    with Session(engine) as session:
        session.add_all(
            [
                Order(
                    idx=1,
                    order_no="A",
                    status="완료",
                    amount=10,
                    contact="010-1",
                    buyer=Buyer(name="가람", phone="02-1"),
                    lines=[
                        Line(product="책상", cost=7, parts=[Part(code="다리"), Part(code="상판", deleted=True)]),
                        Line(product="의자", quantity=9, deleted=True),
                    ],
                    logs=[Log(text="들어옴")],
                ),
                Order(
                    idx=2,
                    order_no="B",
                    status="완료",
                    amount=30,
                    contact="010-2",
                    buyer=Buyer(name="나래", phone="02-2", deleted=True),
                    lines=[Line(product="의자", quantity=3, cost=8)],
                ),
                Order(idx=3, order_no="C", status="대기", amount=50, gone=True, lines=[Line(product="책상")]),
            ]
        )
        session.commit()
        session.expunge_all()
        yield session


def req(**payload: Any) -> TableRequest:
    return TableRequest.model_validate(payload)


def flt(path: str, value: Any, operator: str = "equals", **more: Any) -> TableRequest:
    return req(columnFilters=[{"id": path, "value": value}], columnFilterFns={path: operator}, **more)


def rows(response: TableResponse) -> List[dict]:
    return response_to_json(response)["data"]


def nos(response: TableResponse) -> List[str]:
    assert response.meta.total_count == len(response.data)
    return [row.order_no for row in response.data]


def refused(run: Any) -> str:
    with pytest.raises(HTTPException) as error:
        run()
    assert error.value.status_code == 400
    return error.value.detail


# ──────────────────────────────────────────────────────────────────────────────
# 라우트
# ──────────────────────────────────────────────────────────────────────────────


@pytest.fixture
def client(db: Session):
    pytest.importorskip("fastapi")
    pytest.importorskip("httpx")
    from fastapi import Depends, FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()

    def get_session():
        return db

    @app.post("/orders")
    def list_orders(request: ORDERS.request, session: Session = Depends(get_session)) -> TableResponse[OrderRow]:
        return ORDERS.run(session, request)

    @app.post("/orders/declared", response_model=ORDERS.response)
    def declared(request: TableRequest, session: Session = Depends(get_session)):
        return ORDERS.run(session, request)

    @app.post("/orders/short", response_model=TableResponse[ShortRow])
    def short(request: ORDERS.request, session: Session = Depends(get_session)):
        return ORDERS.run(session, request)

    @app.post("/orders/wide")
    def wide(request: ORDERS.request, session: Session = Depends(get_session)) -> TableResponse[WideRow]:
        return WIDER.run(session, request)

    @app.post("/orders/bare")
    def bare(request: ORDERS.request, session: Session = Depends(get_session)):
        return ORDERS.run(session, request)

    @app.post("/orders/manager", response_model=ORDERS.response)
    def manager(request: narrow(ManagerFields), session: Session = Depends(get_session)):
        return ORDERS.run(session, request)

    return TestClient(app)


A = {
    "idx": 1,
    "order_no": "A",
    "status": "완료",
    "amount": 10,
    "lines": [{"product": "책상", "quantity": 1, "parts": [{"code": "다리"}]}],
}


def test_the_route_decides_the_shape_of_a_row(client) -> None:
    body = {"columnFilters": [{"id": "order_no", "value": "A"}], "columnFilterFns": {"order_no": "equals"}}
    body["virtualColumns"] = {"twice": {"expr": "{amount} * 2", "type": "number"}}
    for path in ("/orders", "/orders/declared", "/orders/bare", "/orders/manager"):
        answer = client.post(path, json=body).json()
        assert answer["data"] == [{**A, "twice": 20}], path
        assert answer["meta"]["total_count"] == 1 and answer["groups"] is None
    assert client.post("/orders/short", json=body).json()["data"] == [{"order_no": "A", "twice": 20}]
    wide = {"order_no": "A", "buyer": {"name": "가람"}, "contact": "010-1", "twice": 20}
    assert client.post("/orders/wide", json=body).json()["data"] == [wide]


def test_the_request_type_of_the_route_decides_what_may_be_named(client) -> None:
    by_idx = {"sorting": [{"id": "idx", "desc": False}]}
    for path in ("/orders", "/orders/declared", "/orders/short"):  # 넓은 TableRequest 로 받아도 열리지 않는다
        answer = client.post(path, json=by_idx)
        assert (answer.status_code, answer.json()) == (400, {"detail": "sorting: 허용되지 않은 컬럼 경로 — 'idx'"})
    assert [row["order_no"] for row in client.post("/orders/manager", json=by_idx).json()["data"]] == ["A", "B"]


def test_the_api_document_names_the_row_and_the_request(client) -> None:
    document = client.get("/openapi.json").json()
    schemas = document["components"]["schemas"]
    assert "OrderFieldsRequest" in schemas and "ManagerFieldsRequest" in schemas
    assert set(schemas["TableResponse_OrderRow_"]["properties"]) == {"success", "message", "data", "meta", "groups"}
    assert schemas["TableResponse_OrderRow_"]["properties"]["data"]["items"] == {"$ref": "#/components/schemas/OrderRow"}


# ──────────────────────────────────────────────────────────────────────────────
# Secret · 경계
# ──────────────────────────────────────────────────────────────────────────────


class Naming(OrderFields):
    contact: str
    lines: List[Line]


def condition(column: str, value: Any) -> dict:
    return {"groups": [{"conditions": [{"column": column, "operator": "equals", "value": value}]}]}


SECRET_REQUESTS = {
    "filter": flt("contact", "010", "startsWith"),
    "filter through a link": flt("lines.cost", 7),
    "relation filter": flt("lines", condition("cost", 7), "hasAny"),
    "sort": req(sorting=[{"id": "contact", "desc": False}]),
    "group": req(grouping=["contact"]),
    "group path": req(grouping=["status"], groupExpansion={"path": [{"key": "contact", "value": "010-1"}]}),
    "aggregate": req(grouping=["status"], aggregation={"contact": ["max"]}),
    "formula": req(virtualColumns={"x": {"expr": "{contact}", "type": "string"}}),
    "formula through a link": req(virtualColumns={"x": {"expr": "{buyer.phone}", "type": "string"}}),
}


@pytest.mark.parametrize("case", sorted(SECRET_REQUESTS))
@pytest.mark.parametrize("fields", [None, Naming])
def test_a_secret_column_cannot_be_named_even_by_the_request_model(db: Session, fields, case: str) -> None:
    table = TableQuery(select(Order), request=fields, response=OrderRow)
    assert "허용되지 않은 컬럼 경로" in refused(lambda: table.run(db, SECRET_REQUESTS[case]))


def test_a_secret_column_is_not_searched_pivoted_or_sent(db: Session) -> None:
    table = TableQuery(select(Order))
    assert table.run(db, req(globalFilter="010")).data == []
    assert table.run(db, req(globalFilter="010", globalFilterFields=["contact"])).data == []
    spec = PivotSpec.model_validate({"axes": [[{"source": "contact"}], []], "values": [{"source": "idx", "agg": "COUNT"}]})
    refused(lambda: table.pivot(db, spec))
    assert table.pivot(db, spec, unlock=[Order.contact]).total_source_rows == 2
    assert "contact" not in rows(table.run(db))[0] and "contact" not in table.run(db).model_dump()["data"][0]
    with pytest.raises(ValueError, match="search: .*'contact'"):
        TableQuery(select(Order), search=["contact"])


def test_unlock_opens_the_named_column_for_one_call(db: Session) -> None:
    contact = flt("contact", "010-1")
    assert nos(ORDERS.run(db, contact, unlock=[Order.contact])) == ["A"]
    refused(lambda: ORDERS.run(db, contact))
    refused(lambda: ORDERS.run(db, flt("lines.cost", 7), unlock=[Order.contact]))
    assert nos(ORDERS.run(db, flt("lines.cost", 7), unlock=[Line.cost])) == ["A"]
    for column in (Order.amount, Log.text):
        with pytest.raises(ValueError, match="Secret 열이 아닙니다"):
            ORDERS.run(db, unlock=[column])


def test_a_renamed_secret_column_stays_closed(db: Session) -> None:
    beside = TableQuery(select(Order, Order.contact.label("tel"), Buyer.phone.label("buyer_tel")).join(Order.buyer))
    chosen = TableQuery(select(Order.order_no, Order.contact.label("tel"), Buyer.phone.label("buyer_tel")).join(Order.buyer))
    for table in (beside, chosen):
        for name, value, column in (("tel", "010-1", Order.contact), ("buyer_tel", "02-1", Buyer.phone)):
            refused(lambda: table.run(db, flt(name, value)))
            assert nos(table.run(db, flt(name, value), unlock=[column])) == ["A"]
            assert table.run(db, req(globalFilter=value)).data == []


def test_without_a_request_model_linked_columns_follow_the_response(db: Session) -> None:
    assert nos(OPEN.run(db, flt("lines.parts.code", "다리"))) == ["A"]
    assert nos(OPEN.run(db, flt("buyer_idx", 1))) == ["A"]  # 응답에 없는 자기 열
    assert "buyer.name" in refused(lambda: OPEN.run(db, flt("buyer.name", "가람")))
    refused(lambda: OPEN.run(db, flt("logs.text", "들어옴")))
    bare = TableQuery(select(Order))
    refused(lambda: bare.run(db, flt("lines.product", "의자")))


# ──────────────────────────────────────────────────────────────────────────────
# 삭제 표시 · where · 미리 읽기
# ──────────────────────────────────────────────────────────────────────────────


def test_deleted_rows_and_lines_are_left_out_unless_opened(db: Session) -> None:
    products = {row["order_no"]: [line["product"] for line in row["lines"]] for row in rows(ORDERS.run(db))}
    assert products == {"B": ["의자"], "A": ["책상"]}
    assert nos(OPEN.run(db, flt("lines.product", "의자"))) == ["B"]
    assert nos(OPEN.run(db, flt("lines.product", "의자"), with_deleted=[Line])) == ["B", "A"]
    assert nos(ORDERS.run(db, with_deleted=[Order])) == ["C", "B", "A"]
    assert nos(ORDERS.run(db, where=Order.lines.any(Line.product == "의자"))) == ["B"]
    assert nos(ORDERS.run(db, flt("buyer.name", "나래"))) == ["B"]  # 지운 거래처도 살아 있는 주문에는 보인다


def test_the_options_the_app_wrote_leave_deleted_lines_out_too(db: Session) -> None:
    written = select(Order).options(selectinload(Order.lines).selectinload(Line.parts))
    table = TableQuery(written, response=OrderRow)
    assert rows(table.run(db, flt("order_no", "A"))) == [A]


def test_options_that_fight_with_the_table_are_an_error_at_the_declaration() -> None:
    with pytest.raises(ValueError, match="without"):
        TableQuery(select(Order).options(joinedload(Order.lines)))


class LineOfOrder(SQLModel):
    product: str
    order: "OrderWithLines"


class OrderWithLines(SQLModel):
    lines: List["LineOfOrder2"]


class LineOfOrder2(SQLModel):
    product: str


LineOfOrder.model_rebuild()
OrderWithLines.model_rebuild()


def test_a_list_behind_a_single_link_leaves_deleted_lines_out(db: Session) -> None:
    table = TableQuery(select(Line), response=LineOfOrder)
    desk = rows(table.run(db, flt("product", "책상"), where=Line.order_idx == 1))
    assert desk == [{"product": "책상", "order": {"lines": [{"product": "책상"}]}}]


@pytest.fixture
def statements(db: Session) -> Iterator[List[str]]:
    seen: List[str] = []

    def record(_conn, _cursor, statement, *_rest) -> None:
        seen.append(statement)

    event.listen(db.get_bind(), "before_cursor_execute", record)
    yield seen
    event.remove(db.get_bind(), "before_cursor_execute", record)


def test_without_leaves_a_big_list_unread(db: Session, statements: List[str]) -> None:
    TableQuery(select(Order)).run(db)
    assert any("FROM log" in sql for sql in statements)
    statements.clear()
    TableQuery(select(Order), without=[Order.logs, Line.parts]).run(db)
    assert not any("FROM log" in sql or "FROM part" in sql for sql in statements)
    assert any("FROM line" in sql for sql in statements)
    with pytest.raises(ValueError, match="OrderRow 이 보여 주는 관계입니다"):
        TableQuery(select(Order), response=OrderRow, without=[Order.lines])
    with pytest.raises(ValueError, match="without: 관계를 적습니다"):
        TableQuery(select(Order), without=[Order.amount])


def test_each_level_is_read_with_one_statement(db: Session, statements: List[str]) -> None:
    for no in range(100):
        lines = [Line(product=f"품목 {i}", parts=[Part(code="다리"), Part(code="못")]) for i in range(3)]
        db.add(Order(order_no=f"N{no}", status="대기", buyer=Buyer(name=f"거래처 {no}"), lines=lines))
    db.commit()
    db.expunge_all()
    page = req(pagination={"pageIndex": 0, "pageSize": 100})
    everything = TableQuery(select(Order))
    for table, count in ((ORDERS, 4), (TableQuery(select(Order), response=FullRow), 5), (everything, 6)):
        statements.clear()
        shape = FullRow if table is everything else table._shape
        answer = TableResponse[shape].model_validate(table.run(db, page)).model_dump()["data"]
        assert len(answer) == 100 and all(len(line["parts"]) == 2 for row in answer for line in row["lines"])
        assert len(statements) == count  # 건수 · 주문 · 층마다 하나 · 거래처 하나 · 기록 하나


def test_a_relation_that_was_not_read_is_an_error(db: Session) -> None:
    b, a = ORDERS.run(db).data
    assert a.lines[0].order is a  # 이미 읽은 행은 SQL 없이 나온다
    with pytest.raises(InvalidRequestError, match="Order.buyer"):
        a.buyer
    with pytest.raises(ValueError, match="Order.buyer"):
        TableResponse[WideRow].model_validate(ORDERS.run(db))
    assert [row["buyer"]["name"] for row in TableResponse[WideRow].model_validate(WIDER.run(db)).model_dump()["data"]] == [
        "나래",  # 지운 거래처도 보인다
        "가람",
    ]
    # 응답 모델이 없으면 거래처의 목록까지는 읽지 않는다 — 거래처 하나에 모든 주문의 줄이 딸려 올 수 있다
    line = TableQuery(select(Line)).run(db, flt("product", "책상"), where=Line.order_idx == 1).data[0]
    db.expire(line.order, ["lines"])
    assert line.order.order_no == "A"
    with pytest.raises(InvalidRequestError, match="Order.logs"):
        line.order.logs


def test_a_row_the_app_read_before_still_reads_its_relations(db: Session) -> None:
    mine = db.get(Order, 1)
    assert nos(ORDERS.run(db)) == ["B", "A"]
    assert mine.buyer.name == "가람"


def test_a_line_deleted_in_the_same_session_is_gone(db: Session) -> None:
    before = ORDERS.run(db, flt("order_no", "A"))
    order = before.data[0]
    order.lines[0].deleted = True
    assert nos(ORDERS.run(db, flt("order_no", "B"))) == ["B"]
    assert [line["product"] for line in rows(before)[0]["lines"]] == ["책상"]  # 이번 쪽에 없는 행은 그대로 둔다
    assert rows(ORDERS.run(db, flt("order_no", "A")))[0]["lines"] == []
    assert len(rows(ORDERS.run(db, flt("order_no", "A"), with_deleted=True))[0]["lines"]) == 2


def test_reading_keeps_what_the_app_has_not_saved_yet(db: Session) -> None:
    order = ORDERS.run(db, flt("order_no", "A")).data[0]
    with db.no_autoflush:
        order.amount = 99
        order.lines.append(Line(product="새 줄"))
        ORDERS.run(db)
    assert (order.amount, [line.product for line in order.lines]) == (99, ["책상", "새 줄"])


def test_a_list_saved_with_records_shows_the_same_lines(db: Session) -> None:
    class LineIn(SQLModel):
        idx: int
        deleted: bool = False

    class OrderIn(SQLModel):
        lines: List[LineIn] = []

    records = Records(Order)
    kept = ORDERS.run(db)  # 이 세션이 줄까지 읽어 둔 주문
    records.patch(db, 1, OrderIn(lines=[LineIn(idx=1, deleted=True)]))
    assert records.get(db, 1).lines == [] and len(kept.data) == 2
    assert rows(ORDERS.run(db, flt("order_no", "A")))[0]["lines"] == []
    db.commit()
    with Session(db.get_bind()) as fresh:
        assert rows(ORDERS.run(fresh, flt("order_no", "A")))[0]["lines"] == []


def test_a_self_relation_is_read_one_level(db: Session) -> None:
    class TagRow(SQLModel):
        text: str

    class ChildRow(SQLModel):
        name: str

    class PlaceRow(ChildRow):
        children: List[ChildRow]
        tags: List[TagRow]

    class TreeRow(SQLModel):
        children: List["TreeRow"]

    db.add(Place(name="창고", tags=[Tag(text="큰")], children=[Place(name="선반", tags=[Tag(text="작은")])]))
    db.commit()
    # 선반은 이 쪽의 행이면서 창고의 하위 행이다. 두 길로 읽혀도 자기 목록을 잃지 않는다
    shelf, store = rows(TableQuery(select(Place), response=PlaceRow).run(db))
    assert shelf == {"name": "선반", "children": [], "tags": [{"text": "작은"}]}
    assert store == {"name": "창고", "children": [{"name": "선반"}], "tags": [{"text": "큰"}]}
    with pytest.raises(ValueError, match="TreeRow.children: .*한 층"):
        TableQuery(select(Place), response=TreeRow)


# ──────────────────────────────────────────────────────────────────────────────
# 검색
# ──────────────────────────────────────────────────────────────────────────────


def test_search_reads_the_marked_columns_the_response_shows(db: Session) -> None:
    assert nos(ORDERS.run(db, req(globalFilter="책상"))) == ["A"]  # 요청이 이름 댈 수 없어도 찾는다
    assert ORDERS.run(db, req(globalFilter="완료")).data == []  # 표시가 없는 열
    assert ORDERS.run(db, req(globalFilter="가람")).data == []  # 응답에 없는 연결
    assert nos(TableQuery(select(Order)).run(db, req(globalFilter="가람"))) == ["A"]


def test_search_may_be_written_for_one_table(db: Session) -> None:
    table = TableQuery(select(Order), response=OrderRow, search=["status", "buyer.name"])
    assert nos(table.run(db, req(globalFilter="완료"))) == ["B", "A"]
    assert nos(table.run(db, req(globalFilter="가람"))) == ["A"]
    assert table.run(db, req(globalFilter="책상")).data == []


def test_search_reads_an_enum_by_the_value_people_see(db: Session) -> None:
    class Rank(Enum):
        GOLD = "금"
        SILVER = "은"

    class Shelf(SQLModel, registry=registry()):
        pass

    class Card(Shelf, table=True):
        idx: Optional[int] = Field(default=None, primary_key=True)
        rank: Rank = Field(search=True)
        box_idx: Optional[int] = Field(default=None, foreign_key="box.idx")

    class Box(Shelf, table=True):
        idx: Optional[int] = Field(default=None, primary_key=True)
        cards: List[Card] = Relationship()

    Shelf.metadata.create_all(db.get_bind())
    db.add(Box(idx=1, cards=[Card(rank=Rank.GOLD), Card(rank=Rank.GOLD), Card(rank=Rank.SILVER)]))
    db.commit()
    for table, gold in ((TableQuery(select(Card)), 2), (TableQuery(select(Box)), 1)):
        counts = [table.run(db, req(globalFilter=word)).meta.total_count for word in ("금", "GOLD", "동")]
        assert counts == [gold, 0, 0]


# ──────────────────────────────────────────────────────────────────────────────
# 라벨을 붙여 더 고른 열 · 열만 고른 select
# ──────────────────────────────────────────────────────────────────────────────

QUANTITY = (
    select(func.coalesce(func.sum(Line.quantity), 0)).where(Line.order_idx == Order.idx).correlate(Order).scalar_subquery()
)


class CountedRow(SQLModel):
    order_no: str
    quantity: int


def test_a_labelled_column_goes_out_beside_the_row(db: Session) -> None:
    counted = select(Order, QUANTITY.label("quantity"))
    more = flt("quantity", 3, virtualColumns={"half": {"expr": "{amount} / 2", "type": "number"}})
    assert rows(TableQuery(counted, response=CountedRow).run(db, more)) == [{"order_no": "B", "quantity": 3, "half": 15}]
    whole = rows(TableQuery(counted).run(db))
    assert [(row["order_no"], row["quantity"]) for row in whole] == [("B", 3), ("A", 1)]  # 지운 줄은 세지 않는다
    assert "contact" not in whole[0]

    class Named(SQLModel):
        quantity: int

    refused(lambda: TableQuery(counted, request=OrderFields).run(db, more))
    assert nos(TableQuery(counted, request=Named).run(db, flt("quantity", 3))) == ["B"]


def test_a_select_of_columns_keeps_the_marks_and_the_scope(db: Session) -> None:
    totals = TableQuery(select(Order.status, func.sum(Order.amount).label("total")).group_by(Order.status))
    assert rows(totals.run(db)) == [{"status": "완료", "total": 40}]
    assert rows(totals.run(db, where=Order.amount > 10)) == [{"status": "완료", "total": 30}]  # 묶기 전의 행에 걸린다
    assert {row["status"]: row["total"] for row in rows(totals.run(db, with_deleted=True))} == {"완료": 40, "대기": 50}
    sold = TableQuery(select(Line.product, Order.order_no).join(Line.order))
    assert {(row["product"], row["order_no"]) for row in rows(sold.run(db))} == {("책상", "A"), ("의자", "B"), ("책상", "C")}


GROUPED = req(grouping=["status"], groupExpansion={"path": [], "offset": 0, "limit": 10})
BY_STATUS = PivotSpec.model_validate(
    {"axes": [[{"source": "status"}], []], "values": [{"source": "amount", "agg": "SUM"}]}
)


def below_garam() -> Any:
    """부서 트리처럼 자기 자신을 다시 읽는 CTE"""
    top = select(Buyer.idx).where(Buyer.name == "가람").cte("below", recursive=True)
    return top.union(select(Buyer.idx).where(Buyer.idx == top.c.idx))


def tied_by_hand() -> Any:
    own = aliased(Buyer)
    return [Order.buyer_idx == own.idx, own.name == "가람"]


@pytest.mark.parametrize(
    "scope",
    [
        lambda: Order.buyer.has(Buyer.name == "가람"),
        lambda: Order.buyer_idx.in_(select(Buyer.idx).where(Buyer.name == "가람")),
        lambda: [Order.buyer_idx == Buyer.idx, Buyer.name == "가람"],
        lambda: and_(Buyer.name == "가람", Order.buyer_idx == Buyer.idx),
        lambda: or_(
            and_(Order.buyer_idx == Buyer.idx, Buyer.name == "가람"), and_(Order.buyer_idx == Buyer.idx, Buyer.name == "없음")
        ),
        lambda: [func.instr(Order.buyer_idx, Buyer.idx) == 1, Buyer.name == "가람"],
        lambda: [Order.buyer_idx == Buyer.idx, Buyer.name == "가람", or_(*[])],  # 빈 or_ 는 SQLAlchemy 가 조건에서 뺀다
        lambda: Order.order_no + Buyer.name == "A가람",
        lambda: [Order.buyer_idx.op("=")(Buyer.idx), Buyer.name == "가람"],
        lambda: exists().where(Buyer.idx == Order.buyer_idx, Buyer.name == "가람"),
        lambda: Order.lines.any(Line.parts.any(Part.code == "다리")),
        lambda: Order.buyer_idx.in_(select(below_garam().c.idx)),
        tied_by_hand,
    ],
)
def test_a_scope_on_a_tied_table_narrows_every_answer(db: Session, scope: Any) -> None:
    assert nos(ORDERS.run(db, where=scope())) == ["A"]
    assert [node.count for node in ORDERS.run(db, GROUPED, where=scope()).groups.nodes] == [1]
    assert ORDERS.pivot(db, BY_STATUS, where=scope()).total_source_rows == 1
    assert [row.order_no for row in db.exec(ORDERS.select(where=scope())).all()] == ["A"]
    assert Records(Order).get(db, 1, where=scope()).order_no == "A"
    with pytest.raises(HTTPException) as error:
        Records(Order).get(db, 2, where=scope())
    assert error.value.status_code == 404


@pytest.mark.parametrize(
    "scope",
    [
        lambda: Buyer.name == "가람",
        lambda: [Order.status == "완료", Buyer.name == "가람"],
        lambda: aliased(Buyer).name == "가람",
        lambda: or_(Order.buyer_idx == Buyer.idx, Order.status == "완료"),
        lambda: [Buyer.idx == Line.idx, Buyer.name == "가람"],
        lambda: [Order.buyer_idx != Buyer.idx, Buyer.name == "가람"],
        lambda: ~or_(Order.status == "대기", Buyer.name == "나래"),
        lambda: Order.lines.any(Buyer.name == "가람"),
        lambda: Order.lines.any(Line.parts.any(Buyer.name == "가람")),
        lambda: or_(Order.status == "대기", Order.lines.any(Buyer.name == "가람")),
        lambda: Order.idx.in_(select(Order.idx).where(Buyer.name == "가람")),
        lambda: exists().where(Line.order_idx == Order.idx, Buyer.name == "가람"),
    ],
)
def test_a_scope_on_a_loose_table_is_an_error_not_every_row(db: Session, scope: Any) -> None:
    """`FROM order, buyer` 는 가람이 있기만 하면 모든 주문을 준다."""
    columns = TableQuery(select(Order.status, func.sum(Order.amount).label("total")).group_by(Order.status))
    records = Records(Order)

    class New(SQLModel):
        order_no: str = "새 주문"
        status: str = "대기"

    for run in (
        lambda: ORDERS.run(db, where=scope()),
        lambda: ORDERS.run(db, GROUPED, where=scope()),
        lambda: ORDERS.pivot(db, BY_STATUS, where=scope()),
        lambda: ORDERS.select(where=scope()),
        lambda: columns.run(db, where=scope()),
        lambda: records.get(db, 2, where=scope()),
        lambda: records.create(db, New(), where=scope()),
        lambda: records.update(db, 2, New(), where=scope()),
        lambda: records.patch(db, 2, New(status="완료"), where=scope()),
        lambda: records.delete(db, 2, where=scope()),
        lambda: records.restore(db, 3, where=scope()),
    ):
        with pytest.raises(ValueError, match="이어지지 않은 테이블을 봅니다 — .*buyer"):
            run()
    assert nos(ORDERS.run(db)) == ["B", "A"]


def test_a_loose_table_in_the_select_is_an_error_when_declared(db: Session) -> None:
    loose = select(Order.order_no).where(Buyer.name == "가람")
    for statement in (
        select(Order).where(Buyer.name == "가람"),
        loose,
        select(loose.subquery()),
        union_all(select(Order.order_no), loose),
    ):
        with pytest.raises(ValueError, match="buyer"):
            TableQuery(statement)
    with pytest.raises(ValueError, match="order 의 별칭"):
        ORDERS.select(where=aliased(Order).status == "완료")
    joined = TableQuery(select(Order).join(Order.buyer).where(Buyer.name == "가람"))
    assert nos(joined.run(db)) == ["A"]
    assert nos(TableQuery(select(Order).join(Order.buyer)).run(db, where=Buyer.name == "가람")) == ["A"]


def test_a_select_whose_tables_come_only_from_its_where_still_works(db: Session) -> None:
    counted = select(func.count().label("n"))
    assert rows(TableQuery(counted.where(Order.amount == 10)).run(db)) == [{"n": 1}]
    assert rows(TableQuery(counted.where(Order.amount > 5, Order.buyer_idx == Buyer.idx)).run(db)) == [{"n": 2}]


def test_a_count_with_no_model_among_its_columns_leaves_deleted_rows_out(db: Session) -> None:
    counted, own = select(func.count().label("n")), aliased(Order)
    for statement, live, every in (
        (counted.select_from(Order), 2, 3),
        (counted.where(Order.amount > 0), 2, 3),
        (counted.where(Order.amount > 0, Order.lines.any(Line.product == "책상")), 1, 2),
        (counted.select_from(own).where(own.amount > 0), 2, 3),
        (counted.select_from(Order).join(Order.lines), 2, 4),
        (counted.select_from(Order.__table__), 3, 3),  # 테이블을 직접 읽으면 모델의 표시가 없다
    ):
        table = TableQuery(statement)
        assert rows(table.run(db)) == [{"n": live}], str(statement)
        assert rows(table.run(db, with_deleted=True)) == [{"n": every}], str(statement)
    assert rows(TableQuery(counted.select_from(Order)).run(db, where=Order.amount > 10)) == [{"n": 1}]


def test_a_switch_that_reads_no_order_is_the_apps_own_choice(db: Session) -> None:
    """`exists()` 를 주문과 잇지 않으면 모두 보이거나 하나도 안 보인다. 관리자 확인처럼 일부러 그렇게 쓰므로 막지 않는다."""
    admin = lambda name: exists().where(Buyer.idx == 1, Buyer.name == name)
    assert nos(ORDERS.run(db, where=or_(Order.amount > 10, admin("가람")))) == ["B", "A"]
    assert nos(ORDERS.run(db, where=or_(Order.amount > 10, admin("나래")))) == ["B"]


def test_a_scope_may_read_rows_made_from_the_tables_own_column(db: Session) -> None:
    letters = func.json_each(func.json_array(Order.status)).table_valued("value")
    assert nos(ORDERS.run(db, where=letters.c.value == "완료")) == ["B", "A"]


def test_an_outer_join_adds_only_the_lines_that_are_not_deleted(db: Session) -> None:
    db.add(Order(order_no="빈 주문", status="완료", lines=[Line(product="책상", quantity=99, deleted=True)]))
    db.flush()
    own, other = aliased(Line), select(Order.order_no, func.sum(Line.quantity).label("total")).group_by(Order.order_no)
    for statement in (
        other.outerjoin(Order.lines),
        other.outerjoin(Line, Line.order_idx == Order.idx),
        other.select_from(Order.__table__.outerjoin(Line.__table__)),
        select(Order.order_no, func.sum(own.quantity).label("total")).outerjoin(own, Order.lines).group_by(Order.order_no),
        other.outerjoin(Order.lines).join(Order.buyer, isouter=True),
    ):
        table = TableQuery(statement)
        assert {row["order_no"]: row["total"] for row in rows(table.run(db))} == {"A": 1, "B": 3, "빈 주문": None}
        shown = {row["order_no"]: row["total"] for row in rows(table.run(db, with_deleted=[Line]))}
        assert shown["빈 주문"] == 99


def test_a_join_inside_an_outer_join_leaves_deleted_lines_out(db: Session) -> None:
    db.add(Order(order_no="빈 주문", status="완료", lines=[Line(product="책상", deleted=True, parts=[Part(code="남은 부품")])]))
    db.flush()
    order, line, part = Order.__table__, Line.__table__, Part.__table__
    counted = select(Order.order_no, func.count(Part.idx).label("parts")).group_by(Order.order_no)
    for below in (line.join(part), line.outerjoin(part)):
        table = TableQuery(counted.select_from(order.outerjoin(below, line.c.order_idx == order.c.idx)))
        assert {row["order_no"]: row["parts"] for row in rows(table.run(db))} == {"A": 1, "B": 0, "빈 주문": 0}


def test_a_union_takes_no_scope_until_it_is_wrapped(db: Session) -> None:
    both = union_all(
        select(Order.order_no, Order.amount).where(Order.amount < 20),
        select(Order.order_no, Order.amount).where(Order.amount == 30),
    )
    assert sorted(nos(TableQuery(both).run(db))) == ["A", "B"]
    with pytest.raises(ValueError, match="subquery"):
        TableQuery(both).run(db, where=Order.amount > 20)
    wrapped = both.subquery()
    assert nos(TableQuery(select(wrapped)).run(db, where=wrapped.c.amount > 20)) == ["B"]


@pytest.mark.parametrize("statement", [select(Order, Buyer), select(aliased(Order))])
def test_a_select_whose_marks_would_not_apply_is_an_error(statement) -> None:
    with pytest.raises(ValueError, match="모델 하나만"):
        TableQuery(statement)


# ── 이름을 틀리게 적은 선언 ──
class LineTypo(SQLModel):
    product: str
    quantty: int


class Mistyped(SQLModel):
    order_no: str
    nope: int


class MistypedLine(SQLModel):
    order_no: str
    lines: List[LineTypo]


@pytest.mark.parametrize(
    "statement, response, message",
    [
        (select(Order), Mistyped, r"response=Mistyped: 'nope' 는 Order 에 없는 열입니다\. 있는 것: .*order_no"),
        (select(Order), MistypedLine, r"response=LineTypo: 'quantty' 는 Line 에 없는 열입니다\. 있는 것: .*product, quantity"),
        (
            select(Order.status, func.sum(Order.amount).label("total")).group_by(Order.status),
            Mistyped,
            "'order_no' 는 .* 없는 열입니다\\. 있는 것: status, total",
        ),
    ],
)
def test_mistyped_name_in_the_response_is_told_when_the_table_is_declared(statement, response, message) -> None:
    """전에는 선언이 지나가고 모든 요청이 500 이었다."""
    with pytest.raises(ValueError, match=message):
        TableQuery(statement, response=response)


@pytest.mark.parametrize("shape", [dict, List[LineTypo], list[LineTypo]])
@pytest.mark.parametrize("name", ["request", "response"])
def test_shape_that_is_not_one_model_is_told_when_the_table_is_declared(name, shape) -> None:
    with pytest.raises(TypeError, match=f"{name}= 는 한 행의 모양을 적은 pydantic 모델 하나"):
        TableQuery(select(Order), **{name: shape})


def test_response_may_have_fields_the_row_does_not(db: Session) -> None:
    """기본값이 있거나, 행 전체를 받는 검증기가 채우거나, 라벨을 붙여 고른 열이면 오타가 아니다."""

    class Filled(SQLModel):
        order_no: str
        photo: str = "없음"
        shown: str

        @model_validator(mode="before")
        @classmethod
        def _fill(cls, row: Any) -> Any:
            return {"order_no": row.order_no, "shown": f"#{row.order_no}"}

    class Labelled(SQLModel):
        order_no: str
        twice: int
        photo: str = "없음"

    assert rows(TableQuery(select(Order), response=Filled).run(db))[0]["shown"].startswith("#")
    doubled = TableQuery(select(Order, (Order.amount * 2).label("twice")), response=Labelled)
    assert {row["photo"] for row in rows(doubled.run(db))} == {"없음"}


def test_mistyped_name_lists_the_names_that_exist() -> None:
    with pytest.raises(ValueError, match="request=Mistyped: 'nope' 는 Order 에 없는 열입니다\\. 있는 것: .*order_no"):
        TableQuery(select(Order), request=Mistyped)
    with pytest.raises(ValueError, match="'lines.nope'\\. 있는 것: .*product, quantity"):
        TableQuery(select(Order), search=["lines.nope"])


def test_mistyped_name_in_an_input_model_lists_the_names_that_exist(db: Session) -> None:
    with pytest.raises(ValueError, match="Mistyped.nope: Order .*있는 것: .*order_no"):
        Records(Order).create(db, Mistyped(order_no="A", nope=1))
