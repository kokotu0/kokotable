"""1:N 관계의 hybrid_property를 필터, 정렬, 피벗에 쓸 때도 삭제한 자식은 제외한다."""

from typing import List, Optional

import pytest
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.hybrid import hybrid_property
from sqlmodel import Relationship, Session, SQLModel

from koko_table_server import Field
from koko_table_server.pivot.types import PivotSpec
from koko_table_server.query import QueryBuilder
from koko_table_server.query.scope import ColumnInspector
from koko_table_server.request import ColumnFilter, Sorting, TableRequest
from koko_table_server.table import TableQuery


class _HPChild(SQLModel, table=True):
    __tablename__ = "test_hp_child"

    idx: Optional[int] = Field(default=None, primary_key=True)
    parent_idx: int = Field(foreign_key="test_hp_parent.idx")
    unit_price: float = 0
    quantity: int = 0
    deleted: bool = Field(default=False, deleted=True)

    parent: "_HPParent" = Relationship(back_populates="children")


class _HPParent(SQLModel, table=True):
    __tablename__ = "test_hp_parent"

    model_config = {"ignored_types": (hybrid_property,)}  # type: ignore[assignment]

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str = ""

    children: List["_HPChild"] = Relationship(back_populates="parent")

    @hybrid_property
    def children_sum(self) -> float:
        """인스턴스 접근 — 파이썬으로 자식 순회 (삭제분 제외)."""
        return sum((c.unit_price or 0) * (c.quantity or 0) for c in self.children if not c.deleted)

    @children_sum.expression
    def children_sum(cls):
        """SQL expression — 상관 서브쿼리 SUM (삭제분 제외)."""
        return (
            select(func.coalesce(func.sum(_HPChild.unit_price * _HPChild.quantity), 0))
            .where(_HPChild.parent_idx == cls.idx, _HPChild.deleted.is_(False))
            .correlate(cls)
            .scalar_subquery()
        )

    @hybrid_property
    def children_count(self) -> int:
        return sum(1 for c in self.children if not c.deleted)

    @children_count.expression
    def children_count(cls):
        return (
            select(func.count(_HPChild.idx))
            .where(_HPChild.parent_idx == cls.idx, _HPChild.deleted.is_(False))
            .correlate(cls)
            .scalar_subquery()
        )


class _HPParentResponse(BaseModel):
    idx: int
    name: str

    model_config = {"from_attributes": True}


@pytest.fixture
def parent_with_children(session: Session) -> _HPParent:
    parent = _HPParent(name="p1")
    session.add(parent)
    session.flush()
    session.add_all(
        [
            _HPChild(parent_idx=parent.idx, unit_price=1000, quantity=2),
            _HPChild(parent_idx=parent.idx, unit_price=500, quantity=3),
            _HPChild(parent_idx=parent.idx, unit_price=999, quantity=1, deleted=True),
        ]
    )
    session.flush()
    session.refresh(parent)
    return parent


class TestInstanceSide:
    def test_matches_manual_sum_and_excludes_deleted(self, parent_with_children: _HPParent):
        assert parent_with_children.children_sum == 2 * 1000 + 3 * 500
        assert parent_with_children.children_count == 2


class TestTier1Detection:
    def test_column_inspector_sees_it_as_hybrid_property(self):
        inspector = ColumnInspector(_HPParent)
        assert "children_sum" in inspector._hybrid_properties
        assert "children_count" in inspector._hybrid_properties


class TestQueryBuilderSortAndFilter:
    def test_sort_by_children_sum(self, session: Session, parent_with_children: _HPParent):
        other = _HPParent(name="p2")
        session.add(other)
        session.flush()
        session.add(_HPChild(parent_idx=other.idx, unit_price=1, quantity=1))
        session.flush()

        request = TableRequest(sorting=[Sorting(id="children_sum", desc=True)])
        qb = QueryBuilder(
            _HPParent, request=request, session=session, deleted_column=None
        ).apply_table_request()
        result = qb.execute(session)
        idxs = [row.idx for row in result.rows]
        assert idxs.index(parent_with_children.idx) < idxs.index(other.idx)

    def test_filter_by_children_sum(self, session: Session, parent_with_children: _HPParent):
        request = TableRequest(
            columnFilters=[ColumnFilter(id="children_sum", value=3000)],
            columnFilterFns={"children_sum": "greaterThanOrEqualTo"},
        )
        qb = QueryBuilder(
            _HPParent, request=request, session=session, deleted_column=None
        ).apply_table_request()
        result = qb.execute(session)
        idxs = {row.idx for row in result.rows}
        assert parent_with_children.idx in idxs

    def test_sql_expression_excludes_deleted_children(self, session: Session, parent_with_children: _HPParent):
        """SQL 쪽(.expression) 도 인스턴스와 동일하게 삭제 자식을 제외해야 값이 일치한다."""
        value = session.execute(
            select(_HPParent.children_sum).where(_HPParent.idx == parent_with_children.idx)
        ).scalar()
        assert value == parent_with_children.children_sum


class TestPivotBuilder:
    """점 없는 계산 속성도 피벗의 값 소스에 투영한다."""

    def _spec(self) -> PivotSpec:
        return PivotSpec(
            axes=[[{"source": "idx"}], [{"source": "name"}]],
            values=[{"agg": "SUM", "source": "children_sum"}],
        )

    def test_hybrid_property_pivots_via_table_query(
        self, session: Session, parent_with_children: _HPParent
    ):
        # children_sum 은 응답 모델(_HPParentResponse)에 없다 — 피벗 값으로 쓰려면 경계를 연다
        table = TableQuery(_HPParent, _HPParentResponse, deleted_column=None, extra_paths=["children_sum"])
        result = table.pivot(session, self._spec())
        fact = next(f for f in result.facts if f.dim_values["idx"] == parent_with_children.idx)
        assert fact.values["children_sum@@SUM"] == parent_with_children.children_sum

    def test_physical_column_projection_is_unaffected(
        self, session: Session, parent_with_children: _HPParent
    ):
        """점 없는 물리 컬럼(name)은 여전히 조용히 건너뛴다 — 라벨 충돌 없이 그대로 축으로 쓰인다."""
        table = TableQuery(_HPParent, _HPParentResponse, deleted_column=None)
        spec = PivotSpec(
            axes=[[{"source": "name"}], [{"source": "idx"}]],
            values=[{"agg": "COUNT", "source": "idx"}],
        )
        result = table.pivot(session, spec)
        assert result.facts
