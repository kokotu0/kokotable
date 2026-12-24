"""Soft-delete default: **having the column is the declaration.**

deleted 열이 있으면 기본으로 삭제된 행을 제외한다. deleted_column=None으로 해제할 수 있다.
"""

from typing import Iterator, List, Optional

import pytest
from pydantic import BaseModel
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlmodel import Relationship, Session, SQLModel

from koko_table_server import Field, TableQuery
from koko_table_server.query import QueryBuilder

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


class TestRelationshipDeletedColumns:
    """`relationship_deleted_columns` 의 선언은 적은 깊이 그대로 걸리고, 틀린 이름은 선언할 때 ValueError 다."""

    TREES = TableQuery(Tree, TreeOut, relationship_deleted_columns={"branches": "gone", "branches.leaves": "gone"})
    LIVE = {"idx": 1, "branches": [{"idx": 1, "leaves": [{"idx": 1}]}, {"idx": 3, "leaves": []}]}

    def test_a_deleted_grandchild_is_left_out(self, trees: Session):
        assert [row.model_dump() for row in self.TREES.run(trees).data] == [self.LIVE]

    def test_a_single_row_leaves_it_out_too(self, trees: Session):
        assert self.TREES.get_by_idx(trees, 1).model_dump() == self.LIVE

    def test_load_deleted_shows_every_grandchild(self, trees: Session):
        branches = self.TREES.run(trees, load_deleted=True).data[0].branches
        assert [[leaf.idx for leaf in branch.leaves] for branch in branches] == [[1, 2], [3], [4]]

    def test_only_the_grandchild_is_declared(self, trees: Session):
        table = TableQuery(Tree, TreeOut, relationship_deleted_columns={"branches.leaves": "gone"})
        branches = table.run(trees).data[0].branches
        assert [[leaf.idx for leaf in branch.leaves] for branch in branches] == [[1], [3], []]

    def test_through_a_parent(self, trees: Session):
        declared = {"tree.branches": "gone", "tree.branches.leaves": "gone"}
        table = TableQuery(Branch, BranchOfTree, relationship_deleted_columns=declared)
        assert [row.tree.model_dump() for row in table.run(trees).data] == [self.LIVE] * 3

    def test_through_the_same_table(self, trees: Session):
        table = TableQuery(Branch, TwigsOut, relationship_deleted_columns={"twigs.leaves": "gone"})
        rows = {row.idx: row.model_dump()["twigs"] for row in table.run(trees).data}
        assert rows == {1: [{"idx": 3, "leaves": []}], 2: [], 3: []}

    @pytest.mark.parametrize(
        "path, column",
        [
            ("branchs", "gone"),
            ("branches.leafs", "gone"),
            ("branches.nope.leaves", None),
            ("idx", "gone"),
            ("branches.tree", "idx"),  # 목록이 아니다 - 지운 부모는 거르지 않는다
            ("branches", "gonne"),
            ("branches", ""),
            ("branches.leaves", "deleted"),
        ],
    )
    @pytest.mark.parametrize("declare", [TableQuery, QueryBuilder])
    def test_a_wrong_name_is_an_error(self, declare, path, column):
        with pytest.raises(ValueError, match="relationship_deleted_columns"):
            declare(Tree, relationship_deleted_columns={path: column})

    def test_none_keeps_the_deleted_children(self, trees: Session):
        table = TableQuery(Tree, TreeOut, relationship_deleted_columns={"branches": None, "branches.leaves": None})
        assert [branch.idx for branch in table.run(trees).data[0].branches] == [1, 2, 3]


def where_of(**kwargs) -> str:
    qb = QueryBuilder(Order, **kwargs).apply_table_request()
    return str(qb.build().compile(compile_kwargs={"literal_binds": True})).partition("WHERE ")[2]


class TestAutoDetect:
    def test_unspecified_filters_deleted(self):
        assert "deleted = false" in where_of().lower()

    def test_explicit_none_opts_out(self):
        assert "deleted" not in where_of(deleted_column=None).lower()

    def test_load_deleted_includes_everything(self):
        assert "deleted" not in where_of(load_deleted=True).lower()

    def test_explicit_column_still_works(self):
        assert "deleted = false" in where_of(deleted_column="deleted").lower()

    def test_model_without_the_column_is_untouched(self):
        qb = QueryBuilder(Article).apply_table_request()
        assert qb.deleted_column is None

    def test_naming_a_missing_column_is_an_error(self):
        with pytest.raises(ValueError, match="soft delete"):
            QueryBuilder(Article, deleted_column="없는컬럼")

    def test_property_is_not_mistaken_for_a_column(self):
        from koko_table_server.query.builder import _has_column

        assert _has_column(Order, "deleted")
        assert not _has_column(Order, "__class__")
        assert not _has_column(Order, "items")


class TestLateServerFilter:
    """서버 조건은 거는 순서와 상관없이 주 쿼리와 server_query 양쪽에 남는다."""

    @staticmethod
    def _wheres(qb: QueryBuilder) -> tuple:
        def where(query) -> str:
            return str(query.compile(compile_kwargs={"literal_binds": True})).partition("WHERE ")[2].lower()

        return where(qb.build()), where(qb.server_query)

    def test_add_after_global_filter(self):
        qb = QueryBuilder(Order)
        qb.apply_global_filter()
        qb.add_column_filter("region", "equals", "서울")
        qb.apply_column_filter()
        for where in self._wheres(qb):
            assert "deleted = false" in where and "'서울'" in where

    def test_add_between_column_filters(self):
        qb = QueryBuilder(Order)
        qb.apply_column_filter()
        qb.add_column_filter("region", "equals", "서울")
        qb.apply_column_filter()
        for where in self._wheres(qb):
            assert "deleted = false" in where and "'서울'" in where
