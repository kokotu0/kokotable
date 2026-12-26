"""표가 읽지 않는 관계는 어느 층에서든 오류다 — 그대로 읽으면 지운 줄까지 나온다. 읽는 것은 `response` 가 정한다."""

from typing import Any, Iterator, List, Optional

import pytest
from pydantic import BaseModel
from sqlalchemy import __version__ as SQLALCHEMY
from sqlalchemy import func
from sqlalchemy import select as sa_select
from sqlalchemy.exc import InvalidRequestError
from sqlalchemy.orm import (
    Load,
    column_property,
    defaultload,
    immediateload,
    joinedload,
    lazyload,
    raiseload,
    registry,
    selectinload,
    subqueryload,
)
from sqlmodel import Relationship, Session, SQLModel, select

from kokotable_server import Field, Records, TableQuery, TableRequest, TableResponse, response_to_json

from .lists import DATABASES, database


class Base(SQLModel, registry=registry()):
    """이 파일의 테이블만 담는 등록부"""


class Shelves(SQLModel, registry=registry()):
    """앱이 받은 행을 지우고 바꾸는 시험의 테이블"""


# 목록의 조건이 그 아래의 관계까지 내려가는 SQLAlchemy (안내의 "알려진 한계")
SINGLE_LINK_LOST = SQLALCHEMY.startswith("2.0.")


def link(key: str, **more: Any) -> dict:
    return {"foreign_keys": f"[{key}]", "order_by": f"{key.split('.')[0]}.idx", **more}


class Bill(Base, table=True):
    __tablename__ = "kdl_bill"

    idx: Optional[int] = Field(default=None, primary_key=True)
    buyer_idx: Optional[int] = Field(default=None, foreign_key="kdl_buyer.idx")
    rows: List["Row"] = Relationship(back_populates="bill", sa_relationship_kwargs=link("Row.bill_idx"))
    buyer: Optional["Buyer"] = Relationship()


class Buyer(Base, table=True):
    __tablename__ = "kdl_buyer"

    idx: Optional[int] = Field(default=None, primary_key=True)
    gone: bool = Field(default=False, deleted=True)
    notes: List["Note"] = Relationship(sa_relationship_kwargs=link("Note.buyer_idx"))


class Note(Base, table=True):
    __tablename__ = "kdl_note"

    idx: Optional[int] = Field(default=None, primary_key=True)
    buyer_idx: int = Field(foreign_key="kdl_buyer.idx")
    text: str
    gone: bool = Field(default=False, deleted=True)


class Row(Base, table=True):
    __tablename__ = "kdl_row"

    idx: Optional[int] = Field(default=None, primary_key=True)
    bill_idx: int = Field(foreign_key="kdl_bill.idx")
    up_idx: Optional[int] = Field(default=None, foreign_key="kdl_row.idx")
    name: str
    gone: bool = Field(default=False, deleted=True)
    bill: Optional[Bill] = Relationship(back_populates="rows")
    parts: List["Piece"] = Relationship(sa_relationship_kwargs=link("Piece.row_idx"))
    tags: List["Tag"] = Relationship(sa_relationship_kwargs=link("Tag.row_idx", lazy="joined"))
    under: List["Row"] = Relationship(sa_relationship_kwargs=link("Row.up_idx"))


class Piece(Base, table=True):
    __tablename__ = "kdl_piece"

    idx: Optional[int] = Field(default=None, primary_key=True)
    row_idx: int = Field(foreign_key="kdl_row.idx")
    from_idx: Optional[int] = Field(default=None, foreign_key="kdl_row.idx")
    sku: str
    gone: Optional[bool] = Field(default=None, deleted=True)  # 비울 수 있는 표시
    came_from: Optional[Row] = Relationship(sa_relationship_kwargs={"foreign_keys": "[Piece.from_idx]"})


class Tag(Base, table=True):
    __tablename__ = "kdl_tag"

    idx: Optional[int] = Field(default=None, primary_key=True)
    row_idx: int = Field(foreign_key="kdl_row.idx")
    text: str
    gone: bool = Field(default=False, deleted=True)


# 지운 줄까지 세려고 앱이 직접 만든 열
Bill.__mapper__.add_property(
    "ever", column_property(sa_select(func.count(Row.idx)).where(Row.bill_idx == Bill.idx).correlate_except(Row).scalar_subquery())
)


class Head(BaseModel):
    model_config = {"from_attributes": True}
    idx: int


class RowOut(Head):
    name: str


class BillOut(Head):
    rows: List[RowOut]


class PieceOut(Head):
    sku: str


class OriginPiece(PieceOut):
    came_from: Optional[RowOut]


class OriginRow(RowOut):
    parts: List[OriginPiece]


class OriginBill(Head):
    rows: List[OriginRow]


class DeepRow(RowOut):
    parts: List[PieceOut]


class DeepBill(Head):
    rows: List[DeepRow]


@pytest.fixture(params=DATABASES)
def db(request: pytest.FixtureRequest) -> Iterator[Session]:
    with database(request.param, Base.metadata) as session:
        fill(session)
        session.expunge_all()
        yield session


def fill(session: Session) -> None:
    session.add(Buyer(idx=1, gone=True))
    session.flush()
    session.add_all([Bill(idx=1, buyer_idx=1), Note(idx=1, buyer_idx=1, text="쪽지"), Note(idx=2, buyer_idx=1, text="지운쪽지", gone=True)])
    session.flush()
    session.add_all([Row(idx=1, bill_idx=1, name="책상"), Row(idx=2, bill_idx=1, name="지운책상", gone=True)])
    session.flush()
    session.add_all([Row(idx=3, bill_idx=1, up_idx=1, name="의자"), Row(idx=4, bill_idx=1, up_idx=1, name="지운의자", gone=True)])
    session.add_all([Piece(idx=1, row_idx=1, sku="다리", from_idx=2), Piece(idx=2, row_idx=1, sku="지운다리", gone=True)])
    session.add_all([Tag(row_idx=1, text="새것"), Tag(row_idx=1, text="지운표", gone=True)])
    session.commit()


def one(table: TableQuery, session: Session, **more: Any) -> Any:
    return table.run(session, **more).data[0]


def names(bill: Bill) -> list:
    return [row.name for row in bill.rows]


def skus(bill: Bill) -> list:
    return [part.sku for row in bill.rows for part in row.parts]


UNREAD = "is not available due to lazy='raise_on_sql'"  # 안내 글이 이 문장을 그대로 설명한다


# ── select 의 options() ──
@pytest.mark.parametrize("load", [selectinload, subqueryload, lazyload, immediateload, joinedload])
def test_a_list_only_written_in_select_is_refused_at_the_declaration(load: Any) -> None:
    with pytest.raises(ValueError, match=r"Bill\.rows .*response"):
        TableQuery(select(Bill).options(load(Bill.rows)), response=Head)


@pytest.mark.parametrize(
    "option, named",
    [
        (selectinload(Bill.rows).selectinload(Row.parts), r"Row\.parts"),
        (selectinload(Bill.rows).load_only(Row.name).options(joinedload(Row.parts)), r"Row\.parts"),
        (selectinload(Bill.buyer).selectinload(Buyer.notes), r"Buyer\.notes"),
        (selectinload(Bill.rows).selectinload("*"), r"Row\."),
    ],
)
def test_the_first_list_the_table_does_not_read_is_named(option: Any, named: str) -> None:
    with pytest.raises(ValueError, match=named):
        TableQuery(select(Bill).options(option), response=BillOut)


@pytest.mark.parametrize(
    "option",
    [
        selectinload(Bill.rows),
        selectinload(Bill.rows).load_only(Row.name),
        selectinload(Bill.rows).selectinload(Row.parts),
        selectinload(Bill.buyer),
        Load(Bill).selectinload(Bill.rows),
        lazyload("*"),
    ],
)
def test_options_the_table_can_filter_or_that_leak_nothing(db: Session, option: Any) -> None:
    bill = one(TableQuery(select(Bill).options(option), response=DeepBill), db)
    assert (names(bill), skus(bill)) == (["책상", "의자"], ["다리"])


@pytest.mark.parametrize("option", [raiseload(Bill.rows), defaultload(Bill.rows).load_only(Row.name)])
def test_options_that_read_nothing_are_allowed(db: Session, option: Any) -> None:
    bill = one(TableQuery(select(Bill).options(option), response=Head), db)
    with pytest.raises(InvalidRequestError):
        bill.rows


def test_a_list_the_app_filters_itself(db: Session) -> None:
    live = selectinload(Bill.rows.and_(Row.gone == False)).selectinload(Row.parts.and_(Piece.gone.is_not(True)))  # noqa: E712
    bill = one(TableQuery(select(Bill).options(live), response=Head), db)
    assert (names(bill), skus(bill)) == (["책상", "의자"], ["다리"])


def test_immediateload_drops_the_condition_of_the_app(db: Session) -> None:
    """SQLAlchemy 는 immediateload 에 적은 조건을 버린다 — 앱이 거른 줄 알았던 목록에 지운 줄이 나온다."""
    option = immediateload(Bill.rows.and_(Row.gone == False))  # noqa: E712
    assert len(db.exec(select(Bill).options(option)).one().rows) == 4
    with pytest.raises(ValueError, match=r"Bill\.rows .*response"):
        TableQuery(select(Bill).options(option), response=Head)


# ── 읽지 않은 관계 ──
@pytest.mark.parametrize("read", [lambda row: row.parts, lambda row: row.under, lambda row: row.tags])
def test_an_unread_list_below_is_an_error(db: Session, read: Any) -> None:
    """자기 자신을 가리키는 목록과, 모델에 lazy="joined" 로 적은 목록도 같다."""
    desk = one(TableQuery(select(Bill), response=BillOut), db).rows[0]
    with pytest.raises(InvalidRequestError, match=UNREAD):
        read(desk)


def test_an_unread_single_link_below_is_an_error(db: Session) -> None:
    piece = one(TableQuery(select(Bill), response=DeepBill), db).rows[0].parts[0]
    with pytest.raises(InvalidRequestError, match=f"Piece.came_from' {UNREAD}"):
        piece.came_from


def test_a_route_wider_than_the_table_names_the_relation(db: Session) -> None:
    answer = TableQuery(select(Bill), response=BillOut).run(db)
    with pytest.raises(ValueError, match=f"Row.parts' {UNREAD}"):
        TableResponse[DeepBill].model_validate(answer, from_attributes=True)


def test_known_limit_rows_are_read_anew_after_a_commit(db: Session) -> None:
    """commit 뒤에는 SQLAlchemy 가 표의 조건 없이 다시 읽는다. 안내에 적은 한계 — 이 시험이 깨지면 안내도 고친다."""
    bill = one(TableQuery(select(Bill), response=BillOut), db)
    db.commit()
    assert names(bill) == ["책상", "지운책상", "의자", "지운의자"]
    assert names(one(TableQuery(select(Bill), response=BillOut), db)) == ["책상", "의자"]


def test_known_limit_a_row_the_app_read_first_keeps_its_own_loading(db: Session) -> None:
    """앱이 먼저 읽어 둔 행은 표가 읽어도 앱이 읽은 방식 그대로다. response 에 적은 목록만 바르다."""
    held = db.get(Bill, 1)
    assert names(one(TableQuery(select(Bill), response=Head), db)) == ["책상", "지운책상", "의자", "지운의자"]
    db.expire(held, ["rows"])
    assert names(one(TableQuery(select(Bill), response=BillOut), db)) == ["책상", "의자"]


def test_known_limit_refresh_reads_without_the_condition(db: Session) -> None:
    bill = one(TableQuery(select(Bill), response=BillOut), db)
    db.refresh(bill)
    assert names(bill) == ["책상", "지운책상", "의자", "지운의자"]


def test_export_statement(db: Session) -> None:
    bill = db.exec(TableQuery(select(Bill), response=BillOut).select(paginate=False)).one()
    assert names(bill) == ["책상", "의자"]
    with pytest.raises(InvalidRequestError, match=UNREAD):
        skus(bill)


def test_records_get(db: Session) -> None:
    bill = Records(Bill).get(db, 1)
    assert (names(bill), skus(bill), bill.buyer.idx) == (["책상", "의자"], ["다리"], 1)
    with pytest.raises(InvalidRequestError, match=f"Buyer.notes' {UNREAD}"):
        bill.buyer.notes


# ── 읽는 관계 ──
def test_a_declared_single_link_shows_even_when_deleted(db: Session) -> None:
    """부품의 원래 줄은 지워졌고, 같은 모델이 목록으로도 닿는다."""
    if SINGLE_LINK_LOST:
        pytest.xfail("SQLAlchemy 2.0 은 목록의 조건을 아래의 관계에도 건다")
    assert one(TableQuery(select(Bill), response=OriginBill), db).rows[0].parts[0].came_from.name == "지운책상"


def test_the_apps_own_count_does_not_change(db: Session) -> None:
    assert one(TableQuery(select(Bill), response=BillOut), db).ever == 4


@pytest.mark.parametrize(
    "with_deleted, rows, parts",
    [(True, 4, ["다리", "지운다리"]), ([Row], 4, ["다리"]), ([Piece], 2, ["다리", "지운다리"]), (lambda: iter([Row]), 4, ["다리"])],
)
def test_with_deleted_opens_lists_one_model_at_a_time(db: Session, with_deleted: Any, rows: int, parts: list) -> None:
    opened = with_deleted() if callable(with_deleted) else with_deleted  # 한 번만 읽을 수 있는 것도 받는다
    bill = one(TableQuery(select(Bill), response=DeepBill), db, with_deleted=opened)
    assert (len(bill.rows), skus(bill)) == (rows, parts)


def test_with_deleted_on_a_second_read_of_the_same_session(db: Session) -> None:
    """앞에서 읽은 행을 앱이 쥐고 있어도, 이번 읽기의 `with_deleted` 대로 나온다."""
    table = TableQuery(select(Bill), response=DeepBill)
    seen = []
    held = []
    for with_deleted in (False, True, False):
        held.append(one(table, db, with_deleted=with_deleted))
        seen.append((len(held[-1].rows), skus(held[-1])))
    assert seen == [(2, ["다리"]), (4, ["다리", "지운다리"]), (2, ["다리"])]


def test_rows_of_an_opened_group(db: Session) -> None:
    request = TableRequest(grouping=["buyer_idx"], groupExpansion={"path": [{"key": "buyer_idx", "value": 1}]})
    assert [names(bill) for bill in TableQuery(select(Bill), response=BillOut).run(db, request).data] == [["책상", "의자"]]


def test_json(db: Session) -> None:
    rows = response_to_json(TableQuery(select(Bill), response=DeepBill).run(db))["data"][0]["rows"]
    assert [[part["sku"] for part in row["parts"]] for row in rows] == [["다리"], []]


# ── 앱의 세션 ──
def test_other_reads_of_the_app_are_untouched(db: Session) -> None:
    bill = db.exec(select(Bill)).one()
    assert (len(bill.rows), len(bill.rows[0].parts)) == (4, 2)


def test_a_row_the_app_read_first_still_reads_its_lists(db: Session) -> None:
    desk = db.get(Row, 1)
    one(TableQuery(select(Bill), response=BillOut), db)
    assert len(desk.parts) == 2


def test_the_app_reads_a_held_row_with_its_own_options(db: Session) -> None:
    """쥐고 있는 행은 같은 객체라 앱이 다시 가져와도 오류다. 지운 줄이 빠진 목록을 말없이 받지는 않는다."""
    held = one(TableQuery(select(Bill), response=BillOut), db)
    with pytest.raises(InvalidRequestError, match=UNREAD):
        db.get(Row, 1).parts
    assert len(db.exec(select(Row).where(Row.idx == 1).options(selectinload(Row.parts))).unique().one().parts) == 2
    assert held.rows[0] is db.get(Row, 1)
    db.expunge_all()
    assert len(db.get(Row, 1).tags) == 2


class Case(Shelves, table=True):
    __tablename__ = "kdl_case"

    idx: Optional[int] = Field(default=None, primary_key=True)
    boxes: List["Box"] = Relationship(cascade_delete=True)


class BoxTag(Shelves, table=True):
    __tablename__ = "kdl_box_label"

    box_idx: int = Field(foreign_key="kdl_box.idx", primary_key=True)
    label_idx: int = Field(foreign_key="kdl_label.idx", primary_key=True)


class Box(Shelves, table=True):
    __tablename__ = "kdl_box"

    idx: Optional[int] = Field(default=None, primary_key=True)
    case_idx: int = Field(foreign_key="kdl_case.idx")
    owned: List["Owned"] = Relationship(cascade_delete=True)  # 함께 지우는 줄
    lent: List["Lent"] = Relationship()  # 번호만 비우는 줄
    labels: List["LabelRow"] = Relationship(link_model=BoxTag)


class Owned(Shelves, table=True):
    __tablename__ = "kdl_owned"

    idx: Optional[int] = Field(default=None, primary_key=True)
    box_idx: int = Field(foreign_key="kdl_box.idx")
    gone: bool = Field(default=False, deleted=True)


class Lent(Shelves, table=True):
    __tablename__ = "kdl_lent"

    idx: Optional[int] = Field(default=None, primary_key=True)
    box_idx: Optional[int] = Field(default=None, foreign_key="kdl_box.idx")
    gone: bool = Field(default=False, deleted=True)


class LabelRow(Shelves, table=True):
    __tablename__ = "kdl_label"

    idx: Optional[int] = Field(default=None, primary_key=True)
    gone: bool = Field(default=False, deleted=True)


class CaseOut(Head):
    boxes: List[Head]


CASES = TableQuery(select(Case), response=CaseOut)


@pytest.fixture(params=["sqlite", "sqlite-fk", "postgres"])
def shelf(request: pytest.FixtureRequest) -> Iterator[Session]:
    """SQLite 는 외래 키를 켜지 않으면 짝 없는 줄이 남아도 알리지 않는다. 둘 다 본다."""
    with database(request.param.split("-")[0], Shelves.metadata) as session:
        if request.param == "sqlite-fk":
            session.connection().exec_driver_sql("PRAGMA foreign_keys=ON")
            assert session.connection().exec_driver_sql("PRAGMA foreign_keys").scalar() == 1
        session.add(Case(idx=1, boxes=[Box(idx=1, owned=[Owned(), Owned(gone=True)], lent=[Lent(), Lent(gone=True)], labels=[LabelRow(), LabelRow(gone=True)])]))
        session.commit()
        session.expunge_all()
        yield session


def left(session: Session) -> tuple:
    """(상자, 함께 지우는 줄, 아직 상자를 가리키는 줄, 꼬리표 연결)"""
    session.expunge_all()
    count = lambda model, *where: session.exec(select(func.count()).select_from(model).where(*where)).one()  # noqa: E731
    return count(Box), count(Owned), count(Lent, Lent.box_idx.is_not(None)), count(BoxTag)


@pytest.mark.parametrize("pick", [lambda case: case, lambda case: case.boxes[0]])
def test_deleting_a_returned_row_leaves_nothing_behind(shelf: Session, pick: Any) -> None:
    shelf.delete(pick(one(CASES, shelf)))
    shelf.commit()
    assert left(shelf) == (0, 0, 0, 0)


def test_known_limit_merging_a_detached_row_deletes_the_hidden_ones(shelf: Session) -> None:
    """merge 는 받은 목록에 없는 줄을 뺀 줄로 본다. 안내에 적은 한계 — 이 시험이 깨지면 안내도 고친다."""
    box = Records(Box).get(shelf, 1)
    shelf.expunge_all()
    shelf.merge(box)
    shelf.commit()
    assert left(shelf) == (1, 1, 1, 1)


@pytest.mark.parametrize("name, value", [("owned", lambda: [Owned()]), ("lent", lambda: []), ("labels", lambda: [])])
def test_replacing_an_unread_list_writes_nothing(shelf: Session, name: str, value: Any) -> None:
    box = one(CASES, shelf).boxes[0]
    with pytest.raises(InvalidRequestError, match=f"Box.{name}' {UNREAD}"):
        setattr(box, name, value())
        shelf.commit()
    shelf.rollback()
    assert left(shelf) == (1, 2, 2, 2)
