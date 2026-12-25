"""`Deleted` 표시가 달린 모델의 지운 행은 몇 층 아래에 있든 나가지 않는다. 푸는 것은 서버 코드의 `with_deleted` 뿐이다."""

from typing import Iterator, List, Optional

import pytest
from pydantic import BaseModel
from sqlalchemy import create_engine
from sqlalchemy.orm import registry
from sqlalchemy.pool import StaticPool
from sqlmodel import Relationship, Session, SQLModel, select

from kokotable_server import Field, HTTPException, Records, TableQuery, TableRequest, response_to_json

from .models import Article, Order


class Tree(SQLModel, table=True):
    __tablename__ = "kts_tree"

    idx: Optional[int] = Field(default=None, primary_key=True)
    branches: List["Branch"] = Relationship(back_populates="tree")


class Branch(SQLModel, table=True):
    __tablename__ = "kts_branch"

    idx: Optional[int] = Field(default=None, primary_key=True)
    tree_idx: int = Field(foreign_key="kts_tree.idx")
    parent_idx: Optional[int] = Field(default=None, foreign_key="kts_branch.idx")
    gone: bool = Field(default=False, deleted=True)
    tree: Optional[Tree] = Relationship(back_populates="branches")
    twigs: List["Branch"] = Relationship()
    leaves: List["Leaf"] = Relationship()


class Leaf(SQLModel, table=True):
    __tablename__ = "kts_leaf"

    idx: Optional[int] = Field(default=None, primary_key=True)
    branch_idx: int = Field(foreign_key="kts_branch.idx")
    gone: bool = Field(default=False, deleted=True)


class LeafOut(BaseModel):
    model_config = {"from_attributes": True}

    idx: int


class BranchOut(LeafOut):
    leaves: List[LeafOut] = []


class TwigsOut(LeafOut):
    twigs: List[BranchOut] = []


class TreeOut(LeafOut):
    branches: List[BranchOut] = []


class BranchOfTree(LeafOut):
    tree: Optional[TreeOut] = None


@pytest.fixture
def trees() -> Iterator[Session]:
    """나무 1 - 가지 1(잎 1, 지운 잎 2) · 지운 가지 2(잎 3) · 가지 3(가지 1 의 잔가지, 지운 잎 4)."""
    engine = create_engine("sqlite://", poolclass=StaticPool)
    SQLModel.metadata.create_all(engine, tables=[Tree.__table__, Branch.__table__, Leaf.__table__])
    with Session(engine) as session:
        session.add(Tree(idx=1))
        session.add_all([Branch(idx=1, tree_idx=1), Branch(idx=2, tree_idx=1, gone=True)])
        session.add(Branch(idx=3, tree_idx=1, parent_idx=1))
        session.add_all([Leaf(idx=1, branch_idx=1), Leaf(idx=2, branch_idx=1, gone=True)])
        session.add_all([Leaf(idx=3, branch_idx=2), Leaf(idx=4, branch_idx=3, gone=True)])
        session.commit()
        session.expunge_all()
        yield session


def rows(table: TableQuery, session: Session, **options) -> list:
    return response_to_json(table.run(session, **options))["data"]


class TestDeletedLines:
    TREES = TableQuery(select(Tree), response=TreeOut)
    LIVE = {"idx": 1, "branches": [{"idx": 1, "leaves": [{"idx": 1}]}, {"idx": 3, "leaves": []}]}

    def test_a_deleted_grandchild_is_left_out(self, trees: Session):
        assert rows(self.TREES, trees) == [self.LIVE]

    def test_a_single_row_leaves_it_out_too(self, trees: Session):
        assert TreeOut.model_validate(Records(Tree).get(trees, 1)).model_dump() == self.LIVE

    def test_with_deleted_shows_every_grandchild(self, trees: Session):
        branches = rows(self.TREES, trees, with_deleted=True)[0]["branches"]
        assert [[leaf["idx"] for leaf in branch["leaves"]] for branch in branches] == [[1, 2], [3], [4]]

    def test_with_deleted_of_one_model_opens_only_that_model(self, trees: Session):
        branches = rows(self.TREES, trees, with_deleted=[Branch])[0]["branches"]
        assert [[leaf["idx"] for leaf in branch["leaves"]] for branch in branches] == [[1], [3], []]

    def test_groups_and_counts_leave_them_out(self, trees: Session):
        def nodes(key: str, *counted: str) -> dict:
            page = self.TREES.run(trees, TableRequest(grouping=[key], aggregation={path: ["count"] for path in counted}))
            return {node.group_value: [node.aggregates[path]["count"] for path in counted] for node in page.groups.nodes}

        assert nodes("idx", "branches.idx", "branches.leaves.idx") == {1: [2, 1]}
        assert nodes("branches.idx", "branches.leaves.idx") == {1: [1], 3: [0]}

    def test_through_a_parent(self, trees: Session):
        # 지운 가지 2 는 맨 위의 행이라 빠진다
        assert [row["tree"] for row in rows(TableQuery(select(Branch), response=BranchOfTree), trees)] == [self.LIVE] * 2

    def test_through_the_same_table(self, trees: Session):
        table = TableQuery(select(Branch), response=TwigsOut)
        assert {row["idx"]: row["twigs"] for row in rows(table, trees)} == {1: [{"idx": 3, "leaves": []}], 3: []}

    def test_a_deleted_or_missing_single_row_is_404(self, trees: Session):
        for idx in (2, 99):
            with pytest.raises(HTTPException) as error:
                Records(Branch).get(trees, idx)
            assert (error.value.status_code, error.value.detail) == (404, "찾을 수 없습니다")


def where_of(model, **options) -> str:
    sql = str(TableQuery(select(model)).select(**options).compile(compile_kwargs={"literal_binds": True}))
    return sql.partition("WHERE ")[2].lower()


class TestMark:
    def test_a_marked_model_reads_live_rows_only(self):
        assert "deleted = false" in where_of(Order)

    def test_with_deleted_includes_everything(self):
        assert "deleted" not in where_of(Order, with_deleted=True)
        assert "deleted" not in where_of(Order, with_deleted=[Order])

    def test_a_model_without_the_mark_is_untouched(self):
        assert where_of(Article) == ""

    def test_a_deleted_column_without_the_mark_is_an_error_at_the_declaration(self):
        """표시를 빠뜨린 표가 지운 행을 말없이 내보내지 않는다."""

        class Forgot(SQLModel, registry=registry()):
            pass

        class Unmarked(Forgot, table=True):
            idx: Optional[int] = Field(default=None, primary_key=True)
            owner_idx: Optional[int] = Field(default=None, foreign_key="owner.idx")
            deleted: bool = False

        class Owner(Forgot, table=True):
            idx: Optional[int] = Field(default=None, primary_key=True)
            lines: List[Unmarked] = Relationship()

        for statement in (select(Unmarked), select(Unmarked.idx), select(Owner)):
            with pytest.raises(ValueError, match="Unmarked.deleted: Deleted 표시가 없습니다"):
                TableQuery(statement)


def test_an_empty_mark_is_not_deleted() -> None:
    """비울 수 있는 참거짓 열에도 표시를 단다. 옛 표의 빈 값은 지우지 않은 행이고, 되살리면 거짓을 적는다."""

    class Old(SQLModel, registry=registry()):
        pass

    class OldLine(Old, table=True):
        idx: Optional[int] = Field(default=None, primary_key=True)
        doc_idx: Optional[int] = Field(default=None, foreign_key="olddoc.idx")
        name: str
        deleted: Optional[bool] = Field(default=None, deleted=True)

    class OldDoc(Old, table=True):
        idx: Optional[int] = Field(default=None, primary_key=True)
        deleted: Optional[bool] = Field(default=None, deleted=True)
        lines: List[OldLine] = Relationship()

    class LineOut(LeafOut):
        name: str

    class DocOut(LeafOut):
        lines: List[LineOut]

    engine = create_engine("sqlite://", poolclass=StaticPool)
    Old.metadata.create_all(engine)
    docs, records = TableQuery(select(OldDoc), response=DocOut), Records(OldDoc)
    with Session(engine) as session:
        session.add_all([OldDoc(idx=1), OldDoc(idx=2, deleted=False), OldDoc(idx=3, deleted=True)])
        session.add_all([OldLine(idx=1, doc_idx=1, name="a"), OldLine(idx=2, doc_idx=2, name="a", deleted=True)])
        session.commit()
        session.expunge_all()

        shown = {row["idx"]: [line["idx"] for line in row["lines"]] for row in rows(docs, session)}
        assert shown == {1: [1], 2: []}
        named = TableRequest(columnFilters=[{"id": "lines.name", "value": "a"}], columnFilterFns={"lines.name": "equals"})
        assert [row["idx"] for row in rows(docs, session, request=named)] == [1]
        assert [row["idx"] for row in rows(docs, session, where=OldDoc.lines.any(OldLine.name == "a"))] == [1]
        groups = docs.run(session, TableRequest(grouping=["lines.name"])).groups.nodes
        assert [(node.group_value, node.count) for node in groups] == [("a", 1)]

        records.delete(session, 1)
        with pytest.raises(HTTPException):
            records.get(session, 1)
        records.restore(session, 1)
        assert records.get(session, 1).deleted is False
