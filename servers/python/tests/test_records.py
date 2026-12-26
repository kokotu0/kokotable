"""한 건 읽기와 쓰기(`Records`). SQLite 는 늘, PostgreSQL 은 KOKO_CONFORMANCE_PG_URL 이 있을 때 돈다."""

import os
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Annotated, Any, Callable, Iterator, List, Optional
from uuid import UUID, uuid4

import pytest
from pydantic import ValidationError, create_model
from sqlalchemy import Boolean, Column, Integer, UniqueConstraint, event
from sqlalchemy.orm import registry
from sqlalchemy.pool import StaticPool
from sqlmodel import Relationship, Session, SQLModel, create_engine, select

from examples.conformance.app import database_engine
from kokotable_server import Deleted, Field, HTTPException, Records, partial

PG_URL = os.environ.get("KOKO_CONFORMANCE_PG_URL")
pytestmark = pytest.mark.filterwarnings("error::sqlalchemy.exc.SAWarning")


class Base(SQLModel, registry=registry()):
    """이 파일의 테이블만 담는 등록부"""

    __table_args__ = {"sqlite_autoincrement": True}


# ── 세 층. 주문 · 줄은 표시를 달고, 구성은 표시가 없어 정말로 지운다 ──
class Customer(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    discount: Optional[int] = 10
    credit: Optional[int] = Field(default=None, sa_column=Column(Integer, server_default="5"))


class Order(Base, table=True):
    __tablename__ = "orders"

    idx: Optional[int] = Field(default=None, primary_key=True)
    order_no: str = Field(unique=True, max_length=10)
    buyer: Optional[str] = None
    tenant: int = 1
    version: int = Field(default=1, version=True)
    deleted: bool = Field(default=False, deleted=True)
    customer_idx: Optional[int] = Field(default=None, foreign_key="customer.idx")
    customer: Optional[Customer] = Relationship(sa_relationship_kwargs={"lazy": "joined"})
    lines: List["Line"] = Relationship(back_populates="order")


class Line(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    order_idx: int = Field(foreign_key="orders.idx")
    product: str
    qty: int = 7
    deleted: Annotated[bool, Deleted] = False
    maker_idx: Optional[int] = Field(default=None, foreign_key="customer.idx")
    maker: Optional[Customer] = Relationship()
    order: Order = Relationship(back_populates="lines")
    parts: List["Part"] = Relationship(back_populates="line")


class Part(Base, table=True):
    __table_args__ = (UniqueConstraint("line_idx", "code"),)

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    line_idx: int = Field(foreign_key="line.idx")
    code: str
    line: Line = Relationship(back_populates="parts")


# ── 번호를 사람이 정하는 문서와 줄. 문서에는 표시가 없다 ──
class DocTag(Base, table=True):
    doc_code: str = Field(foreign_key="doc.code", primary_key=True)
    tag_idx: int = Field(foreign_key="tag.idx", primary_key=True)


class Tag(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)


class Doc(Base, table=True):
    code: str = Field(primary_key=True)
    title: str
    items: List["Item"] = Relationship(back_populates="doc", sa_relationship_kwargs={"cascade": "all, delete-orphan"})
    old_items: List["Item"] = Relationship(sa_relationship_kwargs={"viewonly": True})
    notes: List["Note"] = Relationship()
    tags: List[Tag] = Relationship(link_model=DocTag)


class Item(Base, table=True):
    doc_code: str = Field(foreign_key="doc.code", primary_key=True)
    sku: str = Field(default="", primary_key=True)
    name: str
    qty: int = 1
    memo: Optional[str] = None
    rank: int = Field(default=None, sa_column=Column(Integer, nullable=False, server_default="3"))
    removed: bool = Field(sa_column=Column("is_removed", Boolean, nullable=False), deleted=True)
    doc: Doc = Relationship(back_populates="items")


class Note(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    doc_code: Optional[str] = Field(default=None, foreign_key="doc.code")


# ── 표시 없는 목록이 cascade 로 이어지고, 그 아래에 표시 있는 목록이 있다 ──
class Shelf(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    label: Optional[str] = Field(default=None, unique=True)
    boxes: List["Box"] = Relationship(sa_relationship_kwargs={"cascade": "all, delete-orphan", "lazy": "raise"})
    card: Optional["Card"] = Relationship(sa_relationship_kwargs={"uselist": False, "cascade": "all, delete-orphan"})
    slips: List["Slip"] = Relationship(sa_relationship_kwargs={"passive_deletes": True})


class Card(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    shelf_idx: int = Field(foreign_key="shelf.idx")


class Slip(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    shelf_idx: int = Field(foreign_key="shelf.idx", ondelete="CASCADE")


class BoxGood(Base, table=True):
    box_idx: int = Field(foreign_key="box.idx", primary_key=True)
    good_idx: int = Field(foreign_key="good.idx", primary_key=True)


class Box(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    shelf_idx: int = Field(foreign_key="shelf.idx")
    goods: List["Good"] = Relationship(sa_relationship_kwargs={"cascade": "all, delete-orphan", "lazy": "raise"})
    seals: List["Seal"] = Relationship()
    lent: List["Good"] = Relationship(link_model=BoxGood)


class Good(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    box_idx: int = Field(foreign_key="box.idx")
    deleted: bool = Field(default=False, deleted=True)


class Seal(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    box_idx: Optional[int] = Field(default=None, foreign_key="box.idx")


# ── 자기 자신을 가리키는 목록 ──
class Place(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    parent_idx: Optional[int] = Field(default=None, foreign_key="place.idx")
    parent: Optional["Place"] = Relationship(
        back_populates="children", sa_relationship_kwargs={"remote_side": "Place.idx"}
    )
    children: List["Place"] = Relationship(back_populates="parent")


# ── 입력 모델 ──
class PartIn(SQLModel):
    id: Optional[UUID] = None
    code: str
    deleted: bool = False


class LineIn(SQLModel):
    idx: Optional[int] = None
    order_idx: Optional[int] = None
    product: str = Field(max_length=5)
    qty: Optional[int] = Field(default=None, ge=1)
    parts: List[PartIn] = []
    deleted: bool = False


class OrderIn(SQLModel):
    order_no: str
    buyer: Optional[str] = None
    lines: List[LineIn] = []


class ItemIn(SQLModel):
    sku: str
    name: str
    qty: Optional[int] = None
    memo: Optional[str] = None
    doc_code: Optional[str] = None
    removed: bool = False


class DocIn(SQLModel):
    items: List[ItemIn] = []
    code: Optional[str] = None
    title: str


class BoxIn(SQLModel):
    idx: Optional[int] = None
    deleted: bool = False


class ShelfIn(SQLModel):
    label: Optional[str] = None
    boxes: Optional[List[BoxIn]] = None


class PlaceIn(SQLModel):
    idx: Optional[int] = None
    name: str
    parent_idx: Optional[int] = None
    children: List["PlaceIn"] = []


OrderPatch, DocPatch, ShelfPatch, PlacePatch = partial(OrderIn), partial(DocIn), partial(ShelfIn), partial(PlaceIn)
orders, docs, shelves, places = Records(Order), Records(Doc), Records(Shelf), Records(Place)


class Database:
    def __init__(self, engine: Any) -> None:
        self.engine = engine
        self.sql: List[str] = []
        event.listen(engine, "before_cursor_execute", self.keep)

    def keep(self, *args: Any) -> None:
        if not args[2].startswith(("BEGIN", "SAVEPOINT", "RELEASE", "ROLLBACK")):
            self.sql.append(args[2])

    def do(self, work: Callable[[Session], Any]) -> Any:
        with Session(self.engine) as session:
            out = work(session)
            session.commit()
            return out

    def refused(self, work: Callable[[Session], Any]) -> tuple[int, str]:
        with Session(self.engine) as session, pytest.raises(HTTPException) as caught:
            work(session)
        return caught.value.status_code, caught.value.detail

    def patch(self, key: Any, body: dict, **options: Any) -> Any:
        return self.do(lambda s: orders.patch(s, key, OrderPatch.model_validate(body), **options))

    def bad_patch(self, key: Any, body: dict, **options: Any) -> tuple[int, str]:
        return self.refused(lambda s: orders.patch(s, key, OrderPatch.model_validate(body), **options))

    def update(self, key: Any, body: dict) -> Any:
        version = self.do(lambda s: s.get(Order, key).version)
        return self.do(lambda s: orders.update(s, key, OrderIn.model_validate(body), version=version))

    def lines(self, key: Any = 1, **options: Any) -> dict:
        """{줄 번호: (품목, 수량, 구성)}"""

        def read(session: Session) -> dict:
            row = orders.get(session, key, **options)
            return {x.idx: (x.product, x.qty, sorted(p.code for p in x.parts)) for x in row.lines}

        return self.do(read)

    def part(self, code: str) -> str:
        return str(self.do(lambda s: s.exec(select(Part.id).where(Part.code == code)).one()))

    def items(self) -> dict:
        return self.do(lambda s: {x.sku: (x.name, x.qty, x.memo) for x in docs.get(s, "KR").items})


@pytest.fixture(params=["sqlite", "postgres"])
def db(request: pytest.FixtureRequest) -> Iterator[Database]:
    if request.param == "sqlite":
        engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
        event.listen(engine, "connect", lambda connection, _: connection.execute("PRAGMA foreign_keys=ON"))
    elif PG_URL:
        schema = "records_" + os.environ.get("PYTEST_XDIST_WORKER", "main")
        admin = database_engine(PG_URL)
        with admin.begin() as connection:
            connection.exec_driver_sql(f"DROP SCHEMA IF EXISTS {schema} CASCADE")
            connection.exec_driver_sql(f"CREATE SCHEMA {schema}")
        admin.dispose()
        engine = database_engine(PG_URL, connect_args={"options": f"-csearch_path={schema}"})
    else:
        pytest.skip("KOKO_CONFORMANCE_PG_URL 이 없다 — tests/conformance/conformance-pg.sh 가 Postgres 를 띄워 넘긴다")
    Base.metadata.create_all(engine)
    out = Database(engine)
    chair = {"product": "의자", "qty": 1, "parts": [{"code": "다리"}, {"code": "못"}]}
    for body in (
        {"order_no": "A", "lines": [chair, {"product": "책상"}]},
        {"order_no": "B", "lines": [{"product": "남", "parts": [{"code": "x"}]}]},
    ):
        out.do(lambda s: orders.create(s, OrderIn.model_validate(body)))
    items = [{"sku": "a", "name": "가"}, {"sku": "b", "name": "나", "qty": 2, "memo": "급함"}]
    out.do(lambda s: docs.create(s, DocIn.model_validate({"code": "KR", "title": "t", "items": items})))
    yield out
    engine.dispose()


NOT_HERE = (404, "찾을 수 없습니다")
STALE = (409, "다른 사람이 먼저 고쳤습니다. 다시 불러온 뒤 고치세요")
IN_USE = (409, "저장할 수 없습니다. 이미 있는 값이거나 다른 자료와 이어져 있습니다")
NO_ROOM = (400, "열에 들어갈 수 없는 값이 있습니다")


# ── 등록 ──
def test_create_three_levels_and_return_the_key(db: Database) -> None:
    assert db.lines(1) == {1: ("의자", 1, ["다리", "못"]), 2: ("책상", 7, [])}  # 7: 테이블의 기본값
    assert db.do(lambda s: orders.create(s, OrderIn(order_no="C"))) == 3
    item = ItemIn(doc_code="KR", sku="c", name="다")
    assert db.do(lambda s: Records(Item).create(s, item)) == ("KR", "c")


def test_create_refused(db: Database) -> None:
    def create(body: dict) -> tuple[int, str]:
        return db.refused(lambda s: orders.create(s, OrderPatch.model_validate(body)))

    assert create({}) == (400, "order_no: 값이 필요합니다")
    assert create({"order_no": "C", "lines": [{"qty": 2}]}) == (400, "lines[0].product: 값이 필요합니다")
    line = {"idx": 1, "product": "의자"}
    assert create({"order_no": "C", "lines": [line]}) == (400, "lines[0]: 이 문서에 없는 줄입니다")
    assert create({"order_no": "C", "lines": [{"product": "의자", "qty": None}]}) == (400, "lines[0].qty: 비울 수 없습니다")
    numbered = create_model("Numbered", __base__=OrderIn, idx=(int, 9))
    assert db.refused(lambda s: orders.create(s, numbered(order_no="C"))) == (400, "idx: 번호는 바꿀 수 없습니다")
    assert create({"order_no": "B"}) == IN_USE
    assert db.refused(lambda s: docs.create(s, DocIn(title="t"))) == (400, "code: 값이 필요합니다")
    assert db.refused(lambda s: docs.create(s, DocIn(code="KR", title="t"))) == IN_USE


def test_create_keeps_a_null_that_was_sent(db: Database) -> None:
    fields = {"name": (str, ...), "discount": (Optional[int], None), "credit": (Optional[int], None)}
    CustomerIn, customers = create_model("CustomerIn", __base__=SQLModel, **fields), Records(Customer)
    for body, stored in (({}, (10, 5)), ({"discount": None, "credit": None}, (None, None))):
        key = db.do(lambda s: customers.create(s, CustomerIn(name="가게", **body)))
        assert db.do(lambda s: (customers.get(s, key).discount, customers.get(s, key).credit)) == stored


def test_create_uses_the_default_list_of_the_input_model(db: Database) -> None:
    filled = create_model("Filled", __base__=OrderIn, lines=(List[LineIn], [LineIn(product="기본")]))
    db.do(lambda s: orders.create(s, filled(order_no="C")))
    assert [line[0] for line in db.lines(3).values()] == ["기본"]


# ── 통째로 바꾸기 ──
def test_update_keeps_keys_and_removes_what_is_missing(db: Database) -> None:
    db.patch(1, {"buyer": "갑"})
    nail, leg = db.part("못"), db.part("다리")
    chair = {"idx": 1, "product": "의자", "qty": 5, "parts": [{"id": leg, "code": "긴다리"}]}
    db.update(1, {"order_no": "A2", "lines": [chair, {"product": "선반"}]})

    assert db.lines(1) == {1: ("의자", 5, ["긴다리"]), 4: ("선반", 7, [])}
    assert db.do(lambda s: s.get(Order, 1).buyer) is None  # 안 보낸 칸은 비운다
    assert db.do(lambda s: s.get(Line, 2).deleted) is True  # 표시만
    assert db.do(lambda s: s.get(Part, UUID(nail))) is None  # 정말로


def test_a_list_that_is_not_sent_stays(db: Database) -> None:
    before = db.lines(1)
    db.update(1, {"order_no": "A"})
    assert db.lines(1) == before
    kept = [{"idx": 1, "product": "의자", "qty": 1}, {"idx": 2, "product": "책상", "qty": 7}]
    db.update(1, {"order_no": "A", "lines": kept})  # 줄 안의 목록도 같다
    assert db.lines(1) == before
    db.update(1, {"order_no": "A", "lines": []})
    assert db.lines(1) == {}


def test_a_replaced_line_may_reuse_a_unique_value(db: Database) -> None:
    """번호 없이 보낸 줄은 새 줄이고 옛 줄은 지운다. 둘의 품목이 같아도 부딪히지 않는다."""
    old = db.part("다리")
    db.update(1, {"order_no": "A", "lines": [{"idx": 1, "product": "의자", "qty": 1, "parts": [{"code": "다리"}]}]})
    assert db.lines(1)[1][2] == ["다리"] and db.part("다리") != old
    old = db.part("다리")
    parts = [{"code": "다리"}, {"id": old, "deleted": True}]
    db.patch(1, {"lines": [{"idx": 1, "parts": parts}]})
    assert db.lines(1)[1][2] == ["다리"] and db.part("다리") != old


# ── 일부만 고치기 ──
def test_patch_leaves_the_rest_at_each_level(db: Database) -> None:
    db.patch(1, {"buyer": "갑"})
    db.patch(1, {"lines": [{"idx": 1, "parts": [{"id": db.part("다리"), "code": "긴다리"}, {"code": "판"}]}]})
    db.patch(1, {"lines": []})
    assert db.lines(1) == {1: ("의자", 1, ["긴다리", "못", "판"]), 2: ("책상", 7, [])}
    row = db.do(lambda s: s.get(Order, 1).model_dump(include={"order_no", "buyer", "version"}))
    assert row == {"order_no": "A", "buyer": "갑", "version": 4}  # 구성만 고쳐도 판이 오른다


def test_patch_deletes_a_line_by_its_flag(db: Database) -> None:
    db.patch(1, {"lines": [{"idx": 2, "deleted": True}, {"idx": 1, "parts": [{"id": db.part("못"), "deleted": True}]}]})
    assert db.lines(1) == {1: ("의자", 1, ["다리"])}
    assert db.lines(1, with_deleted=True)[2] == ("책상", 7, [])


def test_refused_lines_say_where(db: Database) -> None:
    nail = db.part("못")
    db.patch(1, {"lines": [{"product": "선반"}]})
    db.patch(1, {"lines": [{"idx": 4, "deleted": True}]})
    for line, message in [
        ({"idx": 3, "product": "훔침"}, "lines[0]: 이 문서에 없는 줄입니다"),
        ({"idx": 2, "parts": [{"id": nail}]}, "lines[0].parts[0]: 이 문서에 없는 줄입니다"),
        ({"idx": 1, "order_idx": 2}, "lines[0].order_idx: 다른 문서로 옮길 수 없습니다"),
        ({"order_idx": 2, "product": "새"}, "lines[0].order_idx: 다른 문서로 옮길 수 없습니다"),
        ({"idx": 4, "qty": 3}, "lines[0]: 이미 지운 줄입니다"),
        ({"idx": 1, "qty": None}, "lines[0].qty: 비울 수 없습니다"),
        ({"qty": 2}, "lines[0].product: 값이 필요합니다"),
        ({"product": "새", "deleted": True}, "lines[0].deleted: 새 줄을 지울 수는 없습니다"),
    ]:
        assert db.bad_patch(1, {"lines": [line]}) == (400, message)
    assert db.bad_patch(1, {"lines": [{"idx": 1}, {"idx": 1}]}) == (400, "lines[1]: 같은 줄을 두 번 보냈습니다")
    assert db.bad_patch(1, {"customer.name": "x"}) == (400, "고칠 칸이 없습니다")
    extra = create_model("Extra", __config__={"extra": "allow"}, buyer=(str, ""))
    assert db.refused(lambda s: orders.patch(s, 1, extra(order="x"))) == (400, "고칠 칸이 없습니다")
    db.do(lambda s: s.add(Shelf(idx=1)))
    assert db.refused(lambda s: shelves.patch(s, 1, ShelfPatch(boxes=None))) == (400, "boxes: 목록이어야 합니다")
    assert db.lines(1) == {1: ("의자", 1, ["다리", "못"]), 2: ("책상", 7, [])}


def test_the_key_of_the_same_document_is_accepted(db: Database) -> None:
    db.patch(1, {"lines": [{"idx": 1, "order_idx": 1}, {"order_idx": 1, "product": "새"}]})
    assert [line[0] for line in db.lines(1).values()] == ["의자", "책상", "새"]
    items = [ItemIn(sku="a", name="가", doc_code="JP")]
    assert db.do(lambda s: docs.create(s, DocIn(code="JP", title="t", items=items))) == "JP"
    assert db.do(lambda s: docs.patch(s, "KR", DocPatch(code="KR", title="u"))) == "KR"
    assert db.refused(lambda s: docs.patch(s, "KR", DocPatch(code="US"))) == (400, "code: 번호는 바꿀 수 없습니다")


# ── 판과 DB 의 거절 ──
def test_a_stale_version_is_409(db: Database) -> None:
    db.patch(1, {"buyer": "갑"}, version=1)
    assert db.bad_patch(1, {"buyer": "을"}, version=1) == STALE
    assert db.refused(lambda s: orders.update(s, 1, OrderIn(order_no="A"), version=1)) == STALE
    assert db.refused(lambda s: orders.delete(s, 1, version=1)) == STALE
    db.do(lambda s: orders.delete(s, 1, version=2))
    assert db.refused(lambda s: orders.restore(s, 1, version=2)) == STALE
    db.do(lambda s: orders.restore(s, 1, version=3))
    assert db.do(lambda s: orders.get(s, 1).version) == 4
    status, message = db.refused(lambda s: orders.update(s, 1, OrderIn(order_no="A")))
    assert (status, message) == (400, "version: 통째로 바꿀 때는 읽은 판을 함께 보내야 합니다")


def test_a_line_saved_through_its_document_gets_a_new_version() -> None:
    class Own(SQLModel, registry=registry()):
        pass

    class Sheet(Own, table=True):
        idx: Optional[int] = Field(default=None, primary_key=True)
        cells: List["Cell"] = Relationship()

    class Cell(Own, table=True):
        code: str = Field(primary_key=True)
        sheet_idx: Optional[int] = Field(default=None, foreign_key="sheet.idx")
        name: str = ""
        version: int = Field(default=1, version=True)
        deleted: bool = Field(default=False, deleted=True)

    CellIn = create_model("CellIn", __base__=SQLModel, code=(str, ...), name=(str, ""), deleted=(bool, False))
    SheetIn = create_model("SheetIn", __base__=SQLModel, cells=(List[CellIn], []))
    engine = create_engine("sqlite://", poolclass=StaticPool)
    Own.metadata.create_all(engine)
    with Session(engine) as session:
        sheets, cells = Records(Sheet), Records(Cell)
        sheets.create(session, SheetIn(cells=[{"code": "a"}, {"code": "b"}]))
        for cell in ({"code": "a", "name": "가"}, {"code": "a", "deleted": True}, {"code": "a", "name": "나"}):
            sheets.patch(session, 1, SheetIn(cells=[cell]))
        assert (cells.get(session, "a").version, cells.get(session, "b").version) == (4, 1)  # 지웠다 되살려도 이어진다
        with pytest.raises(HTTPException) as caught:
            cells.patch(session, "a", CellIn(code="a", name="다"), version=1)
        assert (caught.value.status_code, caught.value.detail) == STALE


def test_the_database_refuses_with_409_at_any_moment(db: Database) -> None:
    assert db.bad_patch(1, {"order_no": "B"}) == IN_USE
    db.do(lambda s: s.add_all([Shelf(idx=1, boxes=[Box(idx=1)]), Shelf(idx=2, label="둘")]))
    # 지울 줄의 아래를 살피는 조회가 덜 채운 문서를 먼저 내보내도 같은 답이어야 한다
    body = ShelfPatch.model_validate({"label": "둘", "boxes": [{"idx": 1, "deleted": True}]})
    assert db.refused(lambda s: shelves.patch(s, 1, body)) == IN_USE


def test_values_the_driver_cannot_send(db: Database) -> None:
    assert db.refused(lambda s: orders.get(s, 2**63)) == NO_ROOM
    assert db.bad_patch(1, {"buyer": "\ud800"}) == NO_ROOM


# ── 범위 ──
def test_where_hides_the_document_from_every_call(db: Database) -> None:
    other = {"where": [Order.tenant == 2]}
    patch, put = OrderPatch(buyer="갑"), OrderIn(order_no="A")
    assert db.refused(lambda s: orders.get(s, 1, **other)) == NOT_HERE
    assert db.refused(lambda s: orders.patch(s, 1, patch, **other)) == NOT_HERE
    assert db.refused(lambda s: orders.update(s, 1, put, version=1, **other)) == NOT_HERE
    assert db.refused(lambda s: orders.delete(s, 1, **other)) == NOT_HERE
    db.do(lambda s: orders.delete(s, 1, where=Order.tenant == 1))
    assert db.refused(lambda s: orders.restore(s, 1, **other)) == NOT_HERE


def test_a_saved_document_stays_inside_where(db: Database) -> None:
    mine, moved = {"where": Order.tenant == 1}, create_model("Moved", __base__=OrderIn, tenant=(int, 1))
    outside = (403, "볼 수 있는 범위를 벗어나는 값으로는 저장할 수 없습니다")
    assert db.refused(lambda s: orders.patch(s, 1, partial(moved)(tenant=2), **mine)) == outside
    assert db.refused(lambda s: orders.update(s, 1, moved(order_no="A", tenant=2), version=1, **mine)) == outside
    assert db.refused(lambda s: orders.create(s, moved(order_no="C", tenant=2), **mine)) == outside
    assert db.do(lambda s: orders.patch(s, 1, partial(moved)(tenant=1, buyer="갑"), where=(c for c in [Order.tenant == 1]))) == 1
    assert db.do(lambda s: (orders.get(s, 1, **mine).buyer, len(s.exec(select(Order)).all()))) == ("갑", 2)


def test_create_takes_the_values_the_server_decides(db: Database) -> None:
    named = create_model("Named", __base__=OrderIn, tenant=(int, 9))
    for order_no, data in (("C", OrderIn), ("D", named)):  # 입력 모델에 같은 칸이 있어도 서버의 값이다
        key = db.do(lambda s: orders.create(s, data(order_no=order_no), where=Order.tenant == 2, tenant=2))
        assert db.do(lambda s: orders.get(s, key).tenant) == 2
    shop = create_model("Shop", __base__=SQLModel, name=(str, ...))
    key = db.do(lambda s: Records(Customer).create(s, shop(name="가게"), discount=None))
    assert db.do(lambda s: s.get(Customer, key).discount) is None  # 비운 칸에 기본값 10 을 넣지 않는다
    for name in ("nope", "version", "deleted", "lines"):
        with pytest.raises(TypeError, match=f"Order.{name}"):
            db.do(lambda s: orders.create(s, OrderIn(order_no="E"), **{name: 1}))


def test_a_refused_write_leaves_nothing_even_if_the_app_commits(db: Database) -> None:
    moved = create_model("Moved", __base__=OrderIn, tenant=(int, 1))
    full = {"order_no": "Z", "tenant": 2, "lines": [{"idx": 1, "product": "의자", "qty": 9}, {"product": "새 줄"}]}
    mine = {"where": Order.tenant == 1}
    writes = [
        (403, lambda s: orders.patch(s, 1, partial(moved).model_validate(full), **mine)),
        (403, lambda s: orders.update(s, 1, moved.model_validate(full), version=1, **mine)),
        (403, lambda s: orders.create(s, moved(order_no="Z", tenant=2, lines=[{"product": "새 줄"}]), **mine)),
        (409, lambda s: orders.patch(s, 1, OrderPatch(order_no="B", lines=[{"idx": 1, "qty": 9}, {"product": "새 줄"}]))),
        (409, lambda s: orders.create(s, OrderIn(order_no="B", lines=[{"product": "새 줄"}]))),
        (400, lambda s: orders.patch(s, 1, OrderPatch(buyer="을", lines=[{"idx": 1, "qty": 9}, {"idx": 99, "qty": 1}]))),
    ]

    def stored() -> tuple:
        rows = lambda s: [tuple(row) for model in (Order, Line, Part) for row in s.execute(select(*model.__table__.c))]
        return db.do(rows)

    before = stored()
    for status, write in writes:
        with Session(db.engine) as session:
            row = orders.get(session, 1)
            with pytest.raises(HTTPException) as caught:
                write(session)
            assert caught.value.status_code == status
            assert not session.new and not session.dirty
            assert (row.order_no, row.tenant, row.version, [(x.idx, x.qty) for x in row.lines]) == ("A", 1, 1, [(1, 1), (2, 7)])
            session.commit()
        assert stored() == before
    with Session(db.engine) as session:  # 거절하기 전에 앱이 한 일은 남고, 이어서 저장할 수 있다
        session.add(Customer(name="앞"))
        with pytest.raises(HTTPException):
            orders.patch(session, 1, OrderPatch(order_no="B"))
        orders.patch(session, 1, OrderPatch(buyer="병"), version=1)
        session.commit()
    assert db.do(lambda s: (s.exec(select(Customer.name)).all(), orders.get(s, 1).buyer)) == (["앞"], "병")


def test_a_write_is_not_final_until_the_app_commits(db: Database) -> None:
    with Session(db.engine) as session:
        orders.create(session, OrderIn(order_no="C"))
        orders.patch(session, 1, OrderPatch(buyer="을"))
        session.rollback()
    assert db.do(lambda s: [(row.order_no, row.buyer) for row in s.exec(select(Order).order_by(Order.idx))]) == [("A", None), ("B", None)]


def test_a_refused_write_keeps_the_lists_the_app_has_read(db: Database) -> None:
    db.patch(1, {"lines": [{"idx": 2, "deleted": True}]})
    writes = [
        lambda s: orders.patch(s, 1, OrderPatch(lines=[{"idx": 1, "qty": 9}]), version=1),
        lambda s: orders.patch(s, 1, OrderPatch(order_no="B", lines=[{"idx": 1, "qty": 9, "parts": [{"code": "새"}]}])),
        lambda s: orders.patch(s, 1, OrderPatch(lines=[{"product": "새 줄"}, {"idx": 99}])),
    ]
    for write in writes:
        with Session(db.engine) as session:
            row = orders.get(session, 1)
            with pytest.raises(HTTPException):
                write(session)
            assert (row.order_no, row.version) == ("A", 2)
            assert [(line.idx, line.qty, sorted(part.code for part in line.parts)) for line in row.lines] == [(1, 1, ["다리", "못"])]


def test_replacing_a_list_leaves_the_lines_that_are_already_deleted() -> None:
    class Own(SQLModel, registry=registry()):
        pass

    class Sheet(Own, table=True):
        idx: Optional[int] = Field(default=None, primary_key=True)
        cells: List["Cell"] = Relationship()

    class Cell(Own, table=True):
        idx: Optional[int] = Field(default=None, primary_key=True)
        sheet_idx: Optional[int] = Field(default=None, foreign_key="sheet.idx")
        version: int = Field(default=1, version=True)
        deleted: bool = Field(default=False, deleted=True)

    CellIn = create_model("CellIn", __base__=SQLModel, idx=(Optional[int], None))
    SheetIn = create_model("SheetIn", __base__=SQLModel, cells=(List[CellIn], []))
    engine = create_engine("sqlite://", poolclass=StaticPool)
    Own.metadata.create_all(engine)
    with Session(engine) as session:
        Records(Sheet).create(session, SheetIn(cells=[{}]))
        for _ in range(3):
            Records(Sheet).update(session, 1, SheetIn(cells=[]))
        assert session.exec(select(Cell.version)).all() == [2]


def test_the_commit_hook_of_the_page_runs_once_and_only_for_the_app(db: Database) -> None:
    calls = []

    def sent(session: Session) -> None:
        calls.append("all")
        if session.in_nested_transaction():
            return
        calls.append("sent")

    with Session(db.engine) as session:
        event.listen(session, "after_commit", sent)
        orders.patch(session, 1, OrderPatch(buyer="갑"))
        assert calls == ["all"]
        session.commit()
    assert calls == ["all", "all", "sent"]


# ── SQLite 의 트랜잭션 ──
@pytest.fixture
def sqlite_file(tmp_path: Path) -> Iterator[Callable[..., Database]]:
    """파일 하나에 연결을 여러 벌 여는 앱. 잠금을 기다리지 않는다."""
    opened = []

    def connect(**options: Any) -> Database:
        engine = create_engine(f"sqlite:///{tmp_path}/orders.db", connect_args={"timeout": 0, **options})
        opened.append(engine)
        Base.metadata.create_all(engine)
        return Database(engine)

    yield connect
    for engine in opened:
        engine.dispose()


def test_sqlite_refuses_to_save_inside_a_savepoint_it_cannot_undo(sqlite_file: Callable[..., Database]) -> None:
    def saved(db: Database) -> int:
        with Session(db.engine) as session:
            with session.begin_nested():
                orders.create(session, OrderIn(order_no="A"))
            session.rollback()
        with db.engine.connect() as connection:  # 바깥 트랜잭션을 앱이 쥔 세션
            outer = connection.begin()
            with Session(connection, join_transaction_mode="create_savepoint") as session:
                orders.create(session, OrderIn(order_no="B"))
                session.commit()
            outer.rollback()
        return len(db.do(lambda s: s.exec(select(Order)).all()))

    assert saved(sqlite_file(autocommit=False)) == 0
    plain = sqlite_file()
    with pytest.raises(ValueError, match='"autocommit": False'):
        saved(plain)
    assert plain.do(lambda s: s.exec(select(Order)).all()) == []


def test_sqlite_refuses_a_connection_whose_commit_does_nothing(sqlite_file: Callable[..., Database]) -> None:
    with pytest.raises(ValueError, match='"autocommit": True 를 뺍니다'):
        sqlite_file(autocommit=True).do(lambda s: orders.create(s, OrderIn(order_no="A")))
    assert sqlite_file().do(lambda s: orders.create(s, OrderIn(order_no="B"))) == 1  # 잠기지 않았다


def test_a_refusal_does_not_keep_sqlite_locked(sqlite_file: Callable[..., Database]) -> None:
    db = sqlite_file()
    with Session(db.engine) as session:
        with pytest.raises(HTTPException) as caught:
            orders.patch(session, 99, OrderPatch(buyer="갑"))
        assert caught.value.status_code == 404
        assert db.do(lambda s: orders.create(s, OrderIn(order_no="A"))) == 1
        session.add(Customer(name="앞"))  # 앱이 먼저 한 일이 있으면 되돌리지 않는다
        with pytest.raises(HTTPException):
            orders.patch(session, 99, OrderPatch(buyer="갑"))
        session.commit()
    assert db.do(lambda s: s.exec(select(Customer.name)).all()) == ["앞"]


# ── 삭제와 복원 ──
def test_delete_marks_only_the_document(db: Database) -> None:
    db.patch(1, {"lines": [{"idx": 2, "deleted": True}]})
    db.do(lambda s: orders.delete(s, 1))
    assert db.do(lambda s: [line.deleted for line in s.exec(select(Line).order_by(Line.idx))]) == [False, True, False]
    assert db.refused(lambda s: orders.get(s, 1)) == NOT_HERE
    assert db.bad_patch(1, {"buyer": "갑"}) == NOT_HERE
    assert db.refused(lambda s: orders.delete(s, 1)) == NOT_HERE
    assert list(db.lines(1, with_deleted=[Order])) == [1]
    assert list(db.lines(1, with_deleted=True)) == [1, 2]
    assert db.do(lambda s: orders.restore(s, 1)) == 1
    assert list(db.lines(1)) == [1]
    assert db.refused(lambda s: orders.restore(s, 1)) == NOT_HERE


def test_delete_without_a_mark_is_physical(db: Database) -> None:
    db.do(lambda s: docs.patch(s, "KR", DocPatch(items=[ItemIn(sku="a", name="", removed=True)])))
    db.do(lambda s: s.add(Note(idx=1, doc_code="KR")))
    assert db.refused(lambda s: docs.delete(s, "KR")) == (409, "notes: 이어진 자료가 있어 지울 수 없습니다")
    assert db.do(lambda s: (s.get(Note, 1).doc_code, len(s.exec(select(Item)).all()))) == ("KR", 2)

    db.do(lambda s: s.delete(s.get(Note, 1)))
    # 같은 세션이 지운 줄을 빼고 읽어 둔 뒤에도 cascade 는 그 줄까지 지운다
    db.do(lambda s: (docs.get(s, "KR").items, docs.delete(s, "KR")))
    assert db.do(lambda s: s.exec(select(Item)).all()) == []


def test_what_goes_along_is_what_the_model_says(db: Database) -> None:
    db.do(lambda s: s.add(Shelf(idx=1, card=Card(), slips=[Slip()])))
    db.do(lambda s: shelves.delete(s, 1))
    assert db.do(lambda s: [s.exec(select(model)).all() for model in (Shelf, Card, Slip)]) == [[], [], []]


def test_a_physical_delete_reaches_deleted_rows_two_levels_down(db: Database) -> None:
    box = Box(idx=1, goods=[Good(), Good(deleted=True)], seals=[Seal(idx=1)])
    db.do(lambda s: s.add(Shelf(idx=1, boxes=[box])))
    assert db.refused(lambda s: shelves.delete(s, 1)) == (409, "seals: 이어진 자료가 있어 지울 수 없습니다")
    assert db.do(lambda s: s.get(Seal, 1).box_idx) == 1

    db.do(lambda s: s.delete(s.get(Seal, 1)))
    db.do(lambda s: (shelves.get(s, 1), shelves.delete(s, 1)))
    assert db.do(lambda s: [s.exec(select(model)).all() for model in (Shelf, Box, Good)]) == [[], [], []]


def test_a_physical_delete_unlinks_deleted_rows_of_a_shared_list(db: Database) -> None:
    lent = Good(idx=1, box_idx=2, deleted=True)
    db.do(lambda s: s.add_all([Shelf(idx=1, boxes=[Box(idx=1, lent=[lent])]), Shelf(idx=2, boxes=[Box(idx=2)])]))

    def read_then_delete(session: Session) -> Any:
        boxes = list(shelves.get(session, 1).boxes)  # 앱이 쥐고 있어 세션에 남는 줄. lent 는 지운 것을 빼고 읽혔다
        shelves.delete(session, 1)
        return len(boxes)

    assert db.do(read_then_delete) == 1
    assert db.do(lambda s: (s.exec(select(BoxGood)).all(), s.get(Good, 1).box_idx)) == ([], 2)


def test_a_physical_delete_of_the_row_just_read_unlinks_too(db: Database) -> None:
    """지울 행을 바로 앞에서 `get` 으로 읽었어도, 그때 숨긴 줄의 연결까지 끊는다."""
    db.do(lambda s: s.add_all([Shelf(idx=1, boxes=[Box(idx=1, lent=[Good(idx=1, box_idx=2, deleted=True)])]), Shelf(idx=2, boxes=[Box(idx=2)])]))

    def read_then_delete(session: Session) -> Any:
        box = Records(Box).get(session, 1)
        Records(Box).delete(session, 1)
        return box.lent is not None

    assert db.do(read_then_delete) is True
    assert db.do(lambda s: (s.exec(select(BoxGood)).all(), s.get(Good, 1).box_idx)) == ([], 2)


# ── 번호를 사람이 정하는 줄 ──
def test_lines_with_chosen_keys(db: Database) -> None:
    items = [{"sku": "b", "name": "나", "qty": 3}, {"sku": "c", "name": "다"}]
    db.do(lambda s: docs.update(s, "KR", DocIn.model_validate({"title": "t", "items": items})))
    assert db.items() == {"b": ("나", 3, None), "c": ("다", 1, None)}
    assert db.do(lambda s: s.get(Item, ("KR", "a")).removed) is True
    db.do(lambda s: Records(Item).delete(s, ("KR", "c")))
    assert db.items() == {"b": ("나", 3, None)}
    with pytest.raises(ValueError, match="doc_code, sku"):
        db.do(lambda s: Records(Item).get(s, "KR"))


def test_a_deleted_line_with_a_chosen_key_comes_back_as_a_new_line(db: Database) -> None:
    db.do(lambda s: docs.patch(s, "KR", DocPatch.model_validate({"items": [{"sku": "b", "removed": True}]})))
    assert list(db.items()) == ["a"]

    def add(item: dict) -> Callable[[Session], Any]:
        return lambda s: docs.patch(s, "KR", DocPatch.model_validate({"items": [item]}))

    assert db.refused(add({"sku": "b"})) == (400, "items[0].name: 값이 필요합니다")
    assert db.refused(add({"sku": "b", "name": "나", "removed": True}))[0] == 400
    db.do(add({"sku": "b", "name": "새로"}))
    assert db.items() == {"a": ("가", 1, None), "b": ("새로", 1, None)}  # 지우기 전의 2 · 급함은 남지 않는다
    assert db.do(lambda s: s.get(Item, ("KR", "b")).rank) == 3  # DB 가 채우는 열은 비우지 않는다


# ── 자기 자신을 가리키는 목록 ──
def test_a_self_relation_is_written_one_level_deep(db: Database) -> None:
    house = {"name": "창고", "children": [{"name": "A"}, {"name": "B"}]}
    assert db.do(lambda s: places.create(s, PlaceIn.model_validate(house))) == 1
    db.do(lambda s: places.patch(s, 1, PlacePatch.model_validate({"children": [{"idx": 2, "parent_idx": 1}]})))
    db.do(lambda s: places.patch(s, 2, PlacePatch.model_validate({"children": [{"name": "A1"}]})))
    deep = PlacePatch.model_validate({"children": [{"idx": 2, "children": [{"name": "A2"}]}]})
    message = "children[0].children: 자기 자신을 가리키는 목록은 한 층까지만 고칩니다"
    assert db.refused(lambda s: places.patch(s, 1, deep)) == (400, message)
    assert db.refused(lambda s: places.delete(s, 1))[0] == 409
    whole = PlaceIn.model_validate({"name": "창고", "children": [{"idx": 3, "name": "B"}]})
    assert db.refused(lambda s: places.update(s, 1, whole))[0] == 409  # A 아래에 A1 이 있다
    db.do(lambda s: places.delete(s, 3))
    assert db.do(lambda s: [child.name for child in places.get(s, 1).children]) == ["A"]


# ── 한 세션에서 이어 쓰기 ──
def test_reading_and_writing_in_one_session(db: Database) -> None:
    db.patch(1, {"lines": [{"idx": 2, "deleted": True}]})
    assert db.do(lambda s: (orders.get(s, 1, with_deleted=True), len(orders.get(s, 1).lines)))[1] == 1
    again = OrderPatch.model_validate({"lines": [{"idx": 2}]})
    status, message = db.refused(lambda s: (orders.get(s, 1), orders.patch(s, 1, again)))
    assert (status, message) == (400, "lines[0]: 이미 지운 줄입니다")
    drop = OrderPatch.model_validate({"lines": [{"idx": 1, "deleted": True}]})
    assert db.do(lambda s: (orders.patch(s, 1, drop), len(orders.get(s, 1).lines))) == (1, 0)


def test_number_of_statements(db: Database) -> None:
    db.sql.clear()
    db.patch(1, {"buyer": "갑"})
    assert len(db.sql) == 2  # 칸 하나: 조회 하나 · 수정 하나
    db.sql.clear()
    db.lines(1)
    assert len(db.sql) == 3  # 세 층: 층마다 하나
    db.patch(1, {"lines": [{"product": "줄", "parts": [{"code": "x"}]} for _ in range(50)]})
    db.sql.clear()
    assert len(lines := db.lines(1)) == 52
    assert len(db.sql) == 3
    db.sql.clear()
    db.patch(1, {"lines": [{"idx": idx, "parts": []} for idx in lines]})
    assert len(db.sql) == 4  # 고칠 때도 층마다 하나 · 판을 올리는 수정 하나

    def add_makers(session: Session) -> None:
        for line in orders.get(session, 1).lines:
            line.maker = Customer(name=f"만든 곳 {line.idx}")

    db.do(add_makers)
    db.sql.clear()
    assert len(db.do(lambda s: {line.maker.name for line in orders.get(s, 1).lines})) == 52
    assert len(db.sql) == 4  # 줄마다 하나씩 연결된 것도 한 번에 읽는다


def test_reading_again_keeps_what_is_not_saved_yet(db: Database) -> None:
    def work(session: Session) -> Any:
        row = orders.get(session, 1)
        with session.no_autoflush:
            row.buyer = "을"
            return orders.get(session, 1).buyer

    assert db.do(work) == "을"


# ── 개발자의 실수는 400 이 아니라 ValueError ──
def test_declaration_errors() -> None:
    class Loose(Base):
        idx: Optional[int] = Field(default=None, primary_key=True)

    class Unmarked(Loose, table=True):
        deleted: bool = False

    class Twice(Loose, table=True):
        deleted: bool = Field(default=False, deleted=True)
        gone: bool = Field(default=False, deleted=True)

    class Counted(Loose, table=True):
        deleted: int = Field(default=0, deleted=True)

    class Worded(Loose, table=True):
        rev: str = Field(default="1", version=True)

    class Revised(Loose, table=True):
        rev: int = Field(default=1, version=True)
        edition: int = Field(default=1, version=True)

    class Unknown(Loose, table=True):
        rev: Optional[int] = Field(default=1, version=True)

    class Unset(Loose, table=True):
        rev: int = Field(version=True)

    for model in (Unmarked, Twice, Counted, Worded, Revised, Unknown, Unset):
        with pytest.raises(ValueError, match=model.__name__):
            Records(model)


def test_sqlite_never_gives_a_removed_number_to_a_new_line() -> None:
    def replaced(options: dict) -> list:
        class Own(SQLModel, registry=registry()):
            __table_args__ = options

        class Sheet(Own, table=True):
            idx: Optional[int] = Field(default=None, primary_key=True)
            cells: List["Cell"] = Relationship()

        class Cell(Own, table=True):
            idx: Optional[int] = Field(default=None, primary_key=True)
            sheet_idx: Optional[int] = Field(default=None, foreign_key="sheet.idx")
            name: str

        CellIn = create_model("CellIn", __base__=SQLModel, idx=(Optional[int], None), name=(str, ...))
        SheetIn = create_model("SheetIn", __base__=SQLModel, cells=(List[CellIn], []))
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Own.metadata.create_all(engine)
        with Session(engine) as session:
            records = Records(Sheet)
            key = records.create(session, SheetIn(cells=[{"name": "A"}, {"name": "B"}]))
            records.update(session, key, SheetIn(cells=[{"idx": 1, "name": "A"}, {"name": "C"}]))
            return [(cell.idx, cell.name) for cell in records.get(session, key).cells]

    with pytest.raises(ValueError, match="Cell: .*sqlite_autoincrement"):
        replaced({})
    assert replaced({"sqlite_autoincrement": True}) == [(1, "A"), (3, "C")]


def test_sqlite_checks_the_lines_the_database_deletes() -> None:
    class Own(SQLModel, registry=registry()):
        pass

    class Folder(Own, table=True):
        code: str = Field(primary_key=True)
        papers: List["Paper"] = Relationship(sa_relationship_kwargs={"passive_deletes": True})

    class Paper(Own, table=True):
        idx: Optional[int] = Field(default=None, primary_key=True)
        folder_code: str = Field(foreign_key="folder.code", ondelete="CASCADE")

    engine = create_engine("sqlite://", poolclass=StaticPool)
    Own.metadata.create_all(engine)
    with Session(engine) as session:
        session.add_all([Folder(code="빈"), Folder(code="찬", papers=[Paper()])])
        session.flush()
        Records(Folder).delete(session, "빈")
        with pytest.raises(ValueError, match="Paper: .*sqlite_autoincrement"):
            Records(Folder).delete(session, "찬")


def test_input_models_that_do_not_fit(db: Database) -> None:
    class Linked(SQLModel):
        customer: Optional[LineIn] = None

    class Version(SQLModel):
        version: int = 3

    class Tags(SQLModel):
        tags: List[PartIn] = []

    class ViewOnly(SQLModel):
        old_items: List[ItemIn] = []

    for records, key, data in [
        (orders, 1, Linked(customer=None)),
        (orders, 1, Version(version=3)),
        (docs, "KR", Tags(tags=[])),
        (docs, "KR", ViewOnly(old_items=[])),
    ]:
        with pytest.raises(ValueError, match=type(data).__name__):
            db.do(lambda s: records.patch(s, key, data))
    with pytest.raises(ValueError, match="Deleted"):
        db.do(lambda s: docs.restore(s, "KR"))


def test_lists_that_are_only_read(db: Database) -> None:
    db.do(lambda s: s.add(Tag(idx=5)))
    db.do(lambda s: s.add(DocTag(doc_code="KR", tag_idx=5)))
    db.do(lambda s: docs.patch(s, "KR", DocPatch(title="u")))
    with Session(db.engine) as session:
        doc = docs.get(session, "KR")
        assert ([tag.idx for tag in doc.tags], len(doc.old_items)) == ([5], 2)


# ── partial ──
def test_partial_requires_nothing_but_still_checks() -> None:
    body = {"lines": [{"idx": 1, "qty": 3, "parts": [{"code": "x"}]}]}
    assert OrderPatch.model_validate(body).model_dump(exclude_unset=True) == body
    assert ShelfPatch(boxes=[{}]).boxes[0].model_fields_set == set()
    assert "required" not in OrderPatch.model_json_schema()
    maybe = partial(create_model("Maybe", lines=(Optional[List[LineIn]], None)))
    assert maybe.model_validate(body).model_dump(exclude_unset=True) == body
    for whole in (OrderIn, create_model("Below", __base__=OrderIn)):  # 원래 모델과, 뒤에 물려받은 모델은 그대로다
        with pytest.raises(ValidationError):
            whole.model_validate({"lines": []})
    for bad, where in [
        ({"order_no": None}, ("order_no",)),
        ({"lines": None}, ("lines",)),
        ({"lines": [{"product": "여섯글자다요"}]}, ("lines", 0, "product")),
        ({"lines": [{"qty": 0}]}, ("lines", 0, "qty")),
    ]:
        with pytest.raises(ValidationError) as caught:
            OrderPatch.model_validate(bad)
        assert caught.value.errors()[0]["loc"] == where


# ── PostgreSQL 에서만 보이는 것 ──
@pytest.fixture
def postgres(db: Database) -> Database:
    if db.engine.dialect.name != "postgresql":
        pytest.skip("PostgreSQL 에서만")
    return db


def test_the_second_writer_waits_and_gets_409(postgres: Database) -> None:
    db = postgres
    with ThreadPoolExecutor(1) as pool, Session(db.engine) as first:
        orders.patch(first, 1, OrderPatch(buyer="갑"), version=1)
        second = pool.submit(db.bad_patch, 1, {"buyer": "을"}, version=1)
        waiting = "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE '%%FOR UPDATE%%'"
        with db.engine.connect() as look:
            until = time.monotonic() + 10
            while not look.exec_driver_sql(waiting).scalar():
                assert time.monotonic() < until and not second.done()
                look.rollback()
                time.sleep(0.02)
        first.commit()
        assert second.result(10) == STALE
    assert db.do(lambda s: orders.get(s, 1).buyer) == "갑"


def test_values_the_columns_cannot_hold(postgres: Database) -> None:
    db = postgres
    assert db.bad_patch(1, {"order_no": "열한글자가넘는주문번호다"}) == NO_ROOM
    assert db.bad_patch(1, {"lines": [{"idx": 1, "qty": 2**40}]}) == NO_ROOM
    assert db.refused(lambda s: orders.get(s, 2**40)) == NO_ROOM


def test_the_session_works_after_a_rollback(postgres: Database) -> None:
    with Session(postgres.engine) as session:
        with pytest.raises(HTTPException):
            orders.patch(session, 1, OrderPatch(order_no="B"))
        session.rollback()
        orders.patch(session, 1, OrderPatch(order_no="C"), version=1)
        session.commit()
        assert orders.get(session, 1).order_no == "C"
