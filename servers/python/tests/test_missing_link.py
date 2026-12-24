"""목록 안에서 하나만 이어진 관계가 비어 있는 줄 — 품목이 없는 줄의 품목 이름은 빈 값이다."""

from typing import Iterator, List, Optional

import pytest
from sqlalchemy.orm import registry
from sqlmodel import Relationship, Session, SQLModel, select

from kokotable_server import Field, TableQuery

from .fields import fields
from .lists import DATABASES, database, filters, request


class Base(SQLModel, registry=registry()):
    """이 파일의 테이블만 담는 등록부"""


class Item(Base, table=True):
    idx: int = Field(primary_key=True)
    name: Optional[str] = None


class Slip(Base, table=True):
    idx: int = Field(primary_key=True)
    lines: List["SlipLine"] = Relationship()


class SlipLine(Base, table=True):
    idx: int = Field(primary_key=True)
    slip_idx: int = Field(foreign_key="slip.idx", index=True)
    item_idx: Optional[int] = Field(default=None, foreign_key="item.idx")
    item: Optional[Item] = Relationship()


@pytest.fixture(params=DATABASES, name="db")
def slips(request: pytest.FixtureRequest) -> Iterator[Session]:
    with database(request.param, Base.metadata) as session:
        session.add_all([Item(idx=1, name="의자"), Item(idx=2, name=None), *(Slip(idx=n) for n in (1, 2, 3, 4))])
        session.flush()
        # 1 은 이름 있는 품목, 2 는 이름이 빈 품목, 3 은 품목이 없는 줄, 4 는 줄이 없다
        session.add_all([SlipLine(idx=n, slip_idx=n, item_idx=item) for n, item in ((1, 1), (2, 2), (3, None))])
        session.commit()
        yield session


@pytest.mark.parametrize(
    "operator, value, expected",
    [
        ("isEmpty", True, [2, 3]),
        ("isEmpty", False, [1]),
        ("empty", True, [2, 3]),
        ("notEmpty", True, [1]),
        ("inArray", ["EMPTY"], [2, 3]),
        ("inArray", ["EMPTY", "의자"], [1, 2, 3]),
        ("notInArray", ["EMPTY"], [1]),
        ("notEquals", "책상", [1]),
    ],
)
def test_a_line_without_an_item_has_no_item_name(db: Session, operator: str, value, expected: List[int]) -> None:
    table = TableQuery(select(Slip), request=fields(Slip, "*", "lines.item.name"))
    wanted = filters(("lines.item.name", operator, value))
    assert sorted(row.idx for row in table.run(db, request(**wanted)).data) == expected
    # 품목 이름으로 묶어도 같은 줄을 고른다
    groups = table.run(db, request(**wanted, grouping=["lines.item.name"])).groups
    assert sum(node.count for node in groups.nodes) == len(expected)
