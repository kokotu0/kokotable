"""앱이 쓰는 표의 선언 — `TableQuery(select(…), request=, response=)` 와 그 라우트."""

from typing import Annotated, Any, Iterator, List, Optional

import pytest
from sqlalchemy import ForeignKey, event, func, union_all
from sqlalchemy.orm import aliased, joinedload, registry, selectinload
from sqlalchemy.pool import StaticPool
from sqlmodel import Relationship, Session, SQLModel, create_engine, select

from kokotable_server import (
    Deleted,
    Field,
    HTTPException,
    PivotSpec,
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


ORDERS = TableQuery(select(Order), request=OrderFields, response=OrderRow)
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
        return ORDERS.run(session, request)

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
