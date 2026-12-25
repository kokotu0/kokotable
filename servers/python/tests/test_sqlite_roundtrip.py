"""What only the Python server does, on SQLite: select, one record, common codes, deleted rows, enum member names.

The meaning of filters, sorting, groups and pages is in the shared cases (``tests/conformance``).
Seed (see conftest): live orders idx 1..5, idx 6 is soft-deleted.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

import pytest
from pydantic import BaseModel
from sqlalchemy import func
from sqlmodel import Session, select

from kokotable_server import HTTPException, Records, TableQuery, TableRequest, TableResponse

from .fields import fields
from .models import Article, Order, OrderItem, OrderStatus

class OrderResponse(BaseModel):
    model_config = {"from_attributes": True, "extra": "allow"}

    idx: int
    name: str
    status: OrderStatus
    amount: float
    region: Optional[str] = None


ORDERS = TableQuery(select(Order), request=fields(Order, "*"), response=OrderResponse)


def request(**payload: Any) -> TableRequest:
    return TableRequest.model_validate(payload)


def idxs(response: TableResponse) -> List[int]:
    return [row.idx for row in response.data]


def test_group_expansion_path_accepts_enum_member_name(session: Session) -> None:
    response = ORDERS.run(
        session,
        request(
            grouping=["status"], groupExpansion={"path": [{"key": "status", "value": "DONE"}], "offset": 0, "limit": 10}
        ),
    )
    assert set(idxs(response)) == {1, 2, 4}


def test_aggregation_skips_only_the_column_grouped_at_that_level(session: Session) -> None:
    """그룹 행의 그 열 칸은 집계가 아니라 그룹 값이다.

    그 단계에서 묶은 열과 ``idx``·``deleted`` 는 집계하지 않고, 윗 단계의 그룹 열은 하위 노드에서
    집계한다. 클라이언트 ``groupRows`` 도 같은 규칙이다 (packages/core/src/grouping/grouping.test.ts).
    """
    aggregation = {"status": ["count"], "region": ["count"], "amount": ["sum"], "idx": ["count"], "deleted": ["count"]}
    grouping = ["status", "region"]

    roots = ORDERS.run(
        session,
        request(grouping=grouping, aggregation=aggregation, groupExpansion={"path": [], "offset": 0, "limit": 10}),
    )
    done = next(n for n in roots.groups.nodes if n.group_value is OrderStatus.DONE)
    assert done.aggregates == {"region": {"count": 3}, "amount": {"sum": 14300}}

    children = ORDERS.run(
        session,
        request(
            grouping=grouping,
            aggregation=aggregation,
            groupExpansion={"path": [{"key": "status", "value": "완료"}], "offset": 0, "limit": 10},
        ),
    )
    seoul = next(n for n in children.groups.nodes if n.group_value == "서울")
    assert seoul.aggregates == {"status": {"count": 2}, "amount": {"sum": 13500}}


def test_grouping_by_relationship_path(session: Session) -> None:
    items = TableQuery(select(OrderItem), request=fields(OrderItem, "*", "order.region"))
    response = items.run(
        session,
        request(
            grouping=["order.region"],
            groupExpansion={"path": [], "offset": 0, "limit": 10},
            aggregation={"quantity": ["sum"]},
        ),
        with_deleted=[OrderItem],
    )
    by_region = {n.group_value: n for n in response.groups.nodes}
    assert by_region["서울"].aggregates == {"quantity": {"sum": 6}}
    assert by_region["부산"].aggregates == {"quantity": {"sum": 5}}
    assert all(n.group_key == "order.region" for n in response.groups.nodes)


def test_run_and_select_leave_the_same_rows_out(session: Session) -> None:
    by_idx = request(sorting=[{"id": "idx", "desc": False}])
    assert idxs(ORDERS.run(session, by_idx)) == [row.idx for row in session.exec(ORDERS.select(by_idx))] == [1, 2, 3, 4, 5]
    everything = session.exec(ORDERS.select(by_idx, with_deleted=True))
    assert idxs(ORDERS.run(session, by_idx, with_deleted=True)) == [row.idx for row in everything] == [1, 2, 3, 4, 5, 6]


def test_deleted_lines_are_not_loaded(session: Session) -> None:
    table = TableQuery(select(Order))
    fifth = request(columnFilters=[{"id": "idx", "value": 5}], columnFilterFns={"idx": "equals"})
    rows = table.run(session, fifth).data
    assert len(rows) == 1 and rows[0].items == []  # its only item is deleted
    session.expire_all()  # identity map would otherwise keep the filtered collection
    assert len(table.run(session, fifth, with_deleted=True).data[0].items) == 1


def test_one_record(session: Session) -> None:
    orders = Records(Order)
    assert orders.get(session, 1).name == "김철수 주문"
    with pytest.raises(HTTPException) as exc:
        orders.get(session, 6)
    assert (exc.value.status_code, exc.value.detail) == (404, "찾을 수 없습니다")
    assert orders.get(session, 6, with_deleted=True).idx == 6


def test_model_without_deleted_column(session: Session) -> None:
    assert TableQuery(select(Article)).run(session, request()).meta.total_count == 1


def test_a_select_of_columns(session: Session) -> None:
    table = TableQuery(
        select(OrderItem.order_idx.label("order_idx"), func.sum(OrderItem.quantity).label("qty"))
        .group_by(OrderItem.order_idx)
    )
    response = table.run(
        session,
        request(
            sorting=[{"id": "qty", "desc": True}],
            columnFilters=[{"id": "qty", "value": 1}],
            columnFilterFns={"qty": "greaterThan"},
        ),
    )
    assert [(row.order_idx, row.qty) for row in response.data] == [(2, 5), (1, 3), (4, 3)]
    assert response.meta.total_count == 3
    with pytest.raises(HTTPException) as exc:
        table.run(
            session,
            request(columnFilters=[{"id": "order.region", "value": "x"}], columnFilterFns={"order.region": "contains"}),
        )
    assert exc.value.status_code == 400


def test_pivot_common_code_loader_is_injected(session: Session) -> None:
    from kokotable_server.pivot.types import AggFunc, ColumnSpec, PivotSpec, ValueSpec

    spec = PivotSpec(
        axes=([ColumnSpec(source="idx")], [ColumnSpec(source="status")]),
        values=[ValueSpec(agg=AggFunc.SUM, source="amount", aggs=[AggFunc.SUM])],
    )
    meta = {"idx": {"label": "주문", "type": "common_code", "options": None, "common_code_path": ""}}
    seen: List[Any] = []

    def loader(_session: Session, values: List[Any]) -> Dict[Any, str]:
        seen.extend(values)
        return {v: f"code-{v}" for v in values}

    result = ORDERS.pivot(session, spec, meta=meta, code_name_loader=loader)
    labels = {v.raw: v.label for v in result.dimensions[0].values}
    assert sorted(seen) == [1, 2, 3, 4, 5]
    assert labels[1] == "code-1"
