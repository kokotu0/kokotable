"""모델의 열 표시(Deleted · Search · Secret)와, 그 표시를 읽는 관계 나무."""

from datetime import datetime
from typing import Annotated, Iterator, List, Optional

import pytest
from sqlalchemy import Boolean, Column, ForeignKeyConstraint, create_engine, event
from sqlalchemy.orm import registry
from sqlalchemy.pool import StaticPool
from sqlmodel import Relationship, Session, SQLModel, select

from kokotable_server import Deleted, Field, Search, Secret
from kokotable_server.marks import marked
from kokotable_server.tree import loads, tree


class Marked(SQLModel, registry=registry()):
    """이 파일의 테이블만 담는 등록부"""


class Named(Marked):
    name: Annotated[str, Search] = ""
    deleted: Annotated[bool, Deleted] = False


class TagLink(Marked, table=True):
    crate_idx: int = Field(foreign_key="crate.idx", primary_key=True)
    tag_idx: int = Field(foreign_key="tag.idx", primary_key=True)


class Tag(Marked, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)


class Crate(Named, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    code: str = Field(default="", search=True, secret=True, max_length=20, index=True)
    boxes: List["Box"] = Relationship(back_populates="crate")
    old_boxes: List["Box"] = Relationship(sa_relationship_kwargs={"viewonly": True})
    tags: List[Tag] = Relationship(link_model=TagLink)


class Box(Marked, table=True):
    crate_idx: int = Field(foreign_key="crate.idx", primary_key=True)
    no: int = Field(primary_key=True)
    gone: bool = Field(sa_column=Column("is_deleted", Boolean, nullable=False), deleted=True)
    crate: Optional[Crate] = Relationship(back_populates="boxes")
    items: List["Item"] = Relationship(back_populates="box")


class Item(Named, table=True):
    __table_args__ = (ForeignKeyConstraint(["crate_idx", "box_no"], ["box.crate_idx", "box.no"]),)

    idx: Optional[int] = Field(default=None, primary_key=True)
    crate_idx: int
    box_no: int
    parent_idx: Optional[int] = Field(default=None, foreign_key="item.idx")
    box: Optional[Box] = Relationship(back_populates="items")
    parts: List["Item"] = Relationship()


def test_marks_by_annotation_by_field_and_inherited() -> None:
    assert marked(Crate, Deleted) == ("deleted",)
    assert marked(Crate, Search) == ("name", "code")
    assert marked(Crate, Secret) == ("code",)
    assert marked(Tag, Deleted) == ()


def test_both_ways_on_one_field() -> None:
    class Both(SQLModel):
        phone: Annotated[str, Search] = Field(default="", secret=True, max_length=3)

    assert (marked(Both, Search), marked(Both, Secret)) == (("phone",), ("phone",))
    with pytest.raises(ValueError, match="at most 3"):
        Both.model_validate({"phone": "0100"})


def test_field_keeps_the_sqlmodel_arguments() -> None:
    column = Crate.__table__.c.code
    assert (column.type.length, column.index, column.nullable) == (20, True, False)
    assert Named.model_validate({"name": "a"}).model_dump() == {"name": "a", "deleted": False}


def test_a_wrong_keyword_is_an_error() -> None:
    with pytest.raises(TypeError, match="serch"):
        Field(serch=True)


def test_the_mark_follows_the_field_not_the_column_name() -> None:
    assert tree(Box).deleted == "gone"
    assert tree(Box).columns["gone"].name == "is_deleted"


def test_a_child_knows_its_key_and_its_parent() -> None:
    box = tree(Crate).children["boxes"]
    assert (box.path, box.key, box.parent) == ("boxes", ("crate_idx", "no"), {"crate_idx": "idx"})
    item = box.children["items"]
    assert (item.path, item.key, item.parent) == ("boxes.items", ("idx",), {"crate_idx": "crate_idx", "box_no": "no"})


def test_the_tree_does_not_turn_back() -> None:
    item = tree(Crate).children["boxes"].children["items"]
    assert list(item.children) == ["parts"]
    assert not item.children["parts"].children  # 자기 자신을 가리키는 목록은 한 층만


def test_only_one_to_many_lists_can_be_written() -> None:
    assert [name for name, child in tree(Crate).children.items() if child.many] == ["boxes", "old_boxes", "tags"]
    assert list(tree(Crate).lists) == ["boxes"]


class Unmarked(Marked, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    deleted: bool = False


class Twice(Named, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    gone: bool = Field(default=False, deleted=True)


class UnmarkedStamp(Marked, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    deleted: Optional[datetime] = None


class Stamp(Marked, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    gone: int = Field(default=0, deleted=True)


@pytest.mark.parametrize(
    ("model", "says"),
    [
        (Unmarked, "Unmarked.deleted: Deleted 표시가 없습니다"),
        (Twice, "둘 이상입니다 — deleted, gone"),
        (Stamp, "Stamp.gone: 삭제 표시는 참거짓 열에만 답니다. 지금은 INTEGER"),
        (UnmarkedStamp, "UnmarkedStamp.deleted: 삭제 표시는 참거짓 열에만 답니다. 지금은 DATETIME"),
    ],
)
def test_a_wrong_deleted_mark_is_an_error(model, says) -> None:
    with pytest.raises(ValueError, match=says):
        tree(model).deleted


@pytest.fixture
def crates() -> Iterator[Session]:
    engine = create_engine("sqlite://", poolclass=StaticPool)
    Marked.metadata.create_all(engine)
    with Session(engine) as session:
        session.add(Crate(idx=1, tags=[Tag(idx=1)]))
        session.add_all([Box(crate_idx=1, no=1, gone=False), Box(crate_idx=1, no=2, gone=True)])
        session.add_all([Item(idx=1, crate_idx=1, box_no=1), Item(idx=2, crate_idx=1, box_no=1, deleted=True)])
        session.add_all([Item(idx=3, crate_idx=1, box_no=2), Item(idx=4, crate_idx=1, box_no=1, parent_idx=1)])
        session.add(Item(idx=5, crate_idx=1, box_no=1, parent_idx=1, deleted=True))
        session.commit()
        session.expunge_all()
        yield session


def _loaded(session: Session, **kwargs) -> dict:
    crate = session.exec(select(Crate).options(*loads(tree(Crate), **kwargs))).one()
    return {box.no: {item.idx: [part.idx for part in item.parts] for item in box.items} for box in crate.boxes}


def test_loads_leaves_deleted_rows_out_at_every_depth(crates: Session) -> None:
    assert _loaded(crates) == {1: {1: [4], 4: []}}


def test_loads_shows_the_deleted_rows_of_the_named_models(crates: Session) -> None:
    assert _loaded(crates, shown=lambda model: model is Box) == {1: {1: [4], 4: []}, 2: {3: []}}


def test_loads_can_show_every_deleted_row(crates: Session) -> None:
    assert _loaded(crates, shown=lambda model: True) == {1: {1: [4, 5], 2: [], 4: [], 5: []}, 2: {3: []}}


def test_loads_reads_each_list_once(crates: Session) -> None:
    statements: list = []
    event.listen(crates.get_bind(), "before_cursor_execute", lambda *args: statements.append(args[2]))
    _loaded(crates)
    # 상자 · 물건 · 부품, 보기 전용 상자와 그 물건 · 부품, 꼬리표, 그리고 맨 위
    assert len(statements) == 8
