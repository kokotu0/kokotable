"""열의 이름 — DB 의 이름이 필드 이름과 다른 열(`code = Field(sa_column=Column("doc_code"))`)과 SQLAlchemy 가 쓰는 이름의 열. 요청은 필드 이름으로 말한다."""

from typing import Iterator, List, Optional

import pytest
from pydantic import computed_field
from sqlalchemy import Column, ForeignKey, Integer, String
from sqlalchemy.orm import registry
from sqlmodel import Relationship, Session, SQLModel, select

from kokotable_server import Field, HTTPException, PivotSpec, TableQuery, response_to_json

from .lists import DATABASES, database, filters, request


class Base(SQLModel, registry=registry()):
    """이 파일의 테이블만 담는 등록부"""


class Maker(Base, table=True):
    idx: Optional[int] = Field(default=None, sa_column=Column("maker_id", Integer, primary_key=True))
    name: str = Field(sa_column=Column("maker_name", String))


class Document(Base, table=True):
    idx: Optional[int] = Field(default=None, sa_column=Column("doc_id", Integer, primary_key=True))
    code: str = Field(sa_column=Column("doc_code", String))
    qty: int = Field(sa_column=Column("doc_qty", Integer))
    maker_idx: Optional[int] = Field(default=None, sa_column=Column("doc_maker", ForeignKey("maker.maker_id")))

    maker: Optional[Maker] = Relationship()


class Sample(Base, table=True):
    """a · b · c — `c` 는 서브쿼리가 제 열을 담아 두는 이름이기도 하다"""

    idx: Optional[int] = Field(default=None, primary_key=True)
    a: str
    c: int


class MakerRow(SQLModel):
    name: str


class DocumentRow(SQLModel):
    idx: int
    code: str
    qty: int
    maker: Optional[MakerRow]

    @computed_field
    @property
    def twice(self) -> int:
        return self.qty * 2


DOCUMENTS = TableQuery(select(Document), response=DocumentRow)


@pytest.fixture(params=DATABASES, name="db")
def documents_db(request: pytest.FixtureRequest) -> Iterator[Session]:
    with database(request.param, Base.metadata) as session:
        session.add_all(
            [
                Document(idx=1, code="가", qty=1, maker=Maker(name="도담")),
                Document(idx=2, code="가", qty=5),
                Document(idx=3, code="나", qty=2),
            ]
        )
        session.commit()
        session.expunge_all()
        yield session


def ids(session: Session, **asked) -> List[int]:
    return [row.idx for row in DOCUMENTS.run(session, request(**asked)).data]


def test_filter_sort_and_search(db: Session) -> None:
    """거르기와 정렬은 "존재하지 않습니다" 400 이었고, 거래처의 이름은 말없이 검색에서 빠졌다."""
    assert ids(db, **filters(("code", "equals", "가"))) == [2, 1]
    assert ids(db, **filters(("qty", "greaterThan", 1))) == [3, 2]
    assert ids(db, sorting=[{"id": "qty", "desc": True}]) == [2, 3, 1]
    assert ids(db, sorting=[{"id": "twice", "desc": True}]) == [2, 3, 1]
    assert ids(db, sorting=[{"id": "maker.name", "desc": False}]) == [1, 3, 2]
    assert ids(db, **filters(("maker.name", "equals", "도담"))) == [1]
    assert ids(db, globalFilter="나") == [3]
    assert ids(db, globalFilter="도담") == [1]


def test_groups_add_the_column(db: Session) -> None:
    """합계가 말없이 빠졌다."""
    page = DOCUMENTS.run(db, request(grouping=["code"], aggregation={"qty": ["sum"], "twice": ["sum"]}))
    assert [(node.group_value, node.count, node.aggregates) for node in page.groups.nodes] == [
        ("가", 2, {"qty": {"sum": 6}, "twice": {"sum": 12}}),
        ("나", 1, {"qty": {"sum": 2}, "twice": {"sum": 4}}),
    ]
    page = DOCUMENTS.run(db, request(grouping=["maker.name"], aggregation={"qty": ["sum"]}))
    assert [(node.group_value, node.aggregates["qty"]["sum"]) for node in page.groups.nodes] == [("도담", 1), (None, 7)]
    spec = PivotSpec.model_validate({"axes": [[{"source": "code"}], []], "values": [{"source": "qty", "agg": "SUM", "aggs": ["SUM"]}]})
    assert [(fact.dim_values, fact.values) for fact in DOCUMENTS.pivot(db, spec).facts] == [
        ({"code": "가"}, {"qty@@SUM": 6}),
        ({"code": "나"}, {"qty@@SUM": 2}),
    ]


def test_formulas(db: Session) -> None:
    asked = request(virtualColumns={"x": {"expr": "{qty} * 3", "type": "number"}}, sorting=[{"id": "x", "desc": True}])
    assert [row["x"] for row in response_to_json(DOCUMENTS.run(db, asked))["data"]] == [15, 6, 3]
    # 표의 열 이름은 식의 이름으로 쓸 수 없다. DB 의 이름은 요청이 모르는 이름이라 쓸 수 있고, 서로 섞이지 않는다
    with pytest.raises(HTTPException, match="표의 열 이름과 겹친다"):
        DOCUMENTS.run(db, request(virtualColumns={"code": {"expr": "{qty}", "type": "number"}}))
    named = request(virtualColumns={"doc_code": {"expr": "{code}!", "type": "string"}}, grouping=["doc_code"], aggregation={"code": ["min"]})
    assert [(node.group_value, node.aggregates) for node in DOCUMENTS.run(db, named).groups.nodes] == [
        ("가!", {"code": {"min": "가"}}),
        ("나!", {"code": {"min": "나"}}),
    ]


def test_a_select_of_columns(db: Session) -> None:
    table = TableQuery(select(Document.code, Document.qty.label("amount")))
    asked = request(sorting=[{"id": "amount", "desc": True}], **filters(("code", "equals", "가")))
    assert [tuple(row) for row in table.run(db, asked).data] == [("가", 5), ("가", 1)]


def test_a_model_with_a_column_named_c(db: Session) -> None:
    """그런 모델을 서브쿼리로 보아 표를 선언할 수 없었다."""
    db.add_all([Sample(a="가", c=2), Sample(a="가", c=3)])
    db.commit()
    table = TableQuery(select(Sample))
    assert [row.c for row in table.run(db, request(sorting=[{"id": "c", "desc": True}])).data] == [3, 2]
    groups = table.run(db, request(grouping=["a"], aggregation={"c": ["sum"]})).groups
    assert [(node.group_value, node.aggregates) for node in groups.nodes] == [("가", {"c": {"sum": 5}})]
