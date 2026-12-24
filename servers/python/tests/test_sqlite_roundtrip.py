"""End-to-end: koko-table requests -> TableQuery on SQLite -> TableResponse envelope.

Uses the fixtures koko-table dumps from its hooks (``tests/contract/requests``)
against the small ``Order``/``OrderItem`` schema in ``tests/models.py``. Each
test asserts the envelope shape (``data`` / ``meta.total_count`` / ``groups.nodes``)
and, where the SQLite seed makes it meaningful, the actual rows.

``regexp_replace``/``trunc`` are shimmed by ``koko_table_server.sqlite_compat``;
the NaN literal of SQL-translated virtual columns compiles to ``NULL`` on SQLite.
"""

from __future__ import annotations

import copy
from typing import Any, Dict, List, Optional

import pytest
from pydantic import BaseModel
from sqlmodel import Session

from koko_table_server import (
    GroupsResult,
    HTTPException,
    QueryBuilder,
    StandardResponse,
    TableQuery,
    TableRequest,
)
from koko_table_server.request import PAGE_SIZE_ALL

from .conftest import REQUEST_DIR, load_request_cases, require_frontend_fixtures
from .models import Article, Order, OrderStatus

require_frontend_fixtures()

FIXTURES = load_request_cases(REQUEST_DIR)

# Seed (see conftest): live orders idx 1..5, idx 6 is soft-deleted.
LIVE_IDX = {1, 2, 3, 4, 5}


class OrderResponse(BaseModel):
    model_config = {"from_attributes": True, "extra": "allow"}

    idx: int
    name: str
    status: OrderStatus
    amount: float
    region: Optional[str] = None


# The frontend fixtures also filter/sort on columns this slim response model does not carry
# (``created_at``, ``planned_process_date``, the ``items`` relation). A client may only name
# the paths the response model exposes, so those are opened explicitly - see
# ``tests/test_path_policy.py`` for the default itself.
ORDERS = TableQuery(
    Order,
    OrderResponse,
    extra_paths=["created_at", "planned_process_date", "items.sku", "items.quantity"],
)


def fixture(case: str, **overrides: Any) -> TableRequest:
    """Frontend fixture as a ``TableRequest``; ``overrides`` replace top-level keys."""
    payload = copy.deepcopy(FIXTURES[case])
    payload.update(overrides)
    return TableRequest.model_validate(payload)


def request(**payload: Any) -> TableRequest:
    return TableRequest.model_validate(payload)


def idxs(response: StandardResponse) -> List[int]:
    return [row.idx for row in response.data]


def assert_envelope(response: StandardResponse) -> None:
    assert response.success is True
    assert response.message == "Success"
    assert isinstance(response.data, list)
    assert response.meta is not None and isinstance(response.meta.total_count, int)
    dumped = response.model_dump()
    assert set(dumped) == {"success", "message", "data", "meta", "groups"}


# --------------------------------------------------------------------------- listing


def test_initial_request_lists_live_rows_only(session: Session) -> None:
    response = ORDERS.run(session, fixture("01-initial"))
    assert_envelope(response)
    assert response.groups is None
    assert response.meta.total_count == 5
    assert set(idxs(response)) == LIVE_IDX
    assert 6 not in idxs(response)  # soft-deleted row is filtered by default
    assert idxs(response) == sorted(idxs(response), reverse=True)  # default ordering: idx desc


def test_text_fuzzy_and_number_range(session: Session) -> None:
    """``name`` fuzzy "김" ignores whitespace in the column; ``amount`` [1000, null] is >= only."""
    response = ORDERS.run(session, fixture("02-text-number-filter"))
    assert_envelope(response)
    assert set(idxs(response)) == {1, 4}  # 김철수(1500), 김 철 수(12000); 김영희 is 800
    assert response.meta.total_count == 2


def test_enum_in_array_uses_serialized_value(session: Session) -> None:
    response = ORDERS.run(session, fixture("03-enum-array"))
    assert set(idxs(response)) == {1, 4}
    assert all(row.status is OrderStatus.DONE for row in response.data)


def test_enum_in_array_accepts_member_name_too(session: Session) -> None:
    response = ORDERS.run(
        session, request(columnFilters=[{"id": "status", "value": ["DONE"]}], columnFilterFns={"status": "inArray"})
    )
    assert set(idxs(response)) == {1, 2, 4}


def test_unknown_enum_value_is_400(session: Session) -> None:
    with pytest.raises(HTTPException) as exc:
        ORDERS.run(
            session,
            request(columnFilters=[{"id": "status", "value": ["없는상태"]}], columnFilterFns={"status": "inArray"}),
        )
    assert exc.value.status_code == 400


def test_relation_has_child(session: Session) -> None:
    response = ORDERS.run(session, fixture("04-relation-hasChild-true"))
    assert set(idxs(response)) == {1, 4}


def test_relation_has_child_alone(session: Session) -> None:
    """Order 5's only item is soft-deleted, so it has no (live) child - the EXISTS skips deleted
    children the same way the eager-loaded ``items`` list does."""
    response = ORDERS.run(
        session, request(columnFilters=[{"id": "items", "value": True}], columnFilterFns={"items": "hasChild"})
    )
    assert set(idxs(response)) == {1, 2, 4}
    no_child = ORDERS.run(
        session, request(columnFilters=[{"id": "items", "value": True}], columnFilterFns={"items": "hasNotChild"})
    )
    assert set(idxs(no_child)) == {3, 5}


def test_relation_has_any_with_conditions(session: Session) -> None:
    value = {
        "groups": [
            {
                "conditions": [
                    {"column": "sku", "operator": "equals", "value": "A"},
                    {"column": "quantity", "operator": "greaterThan", "value": 1},
                ]
            }
        ]
    }
    response = ORDERS.run(
        session, request(columnFilters=[{"id": "items", "value": value}], columnFilterFns={"items": "hasAny"})
    )
    assert set(idxs(response)) == {1, 2}  # A x2 and A x5; idx 5 has A x1


def test_global_filter_from_fixture_is_applied(session: Session) -> None:
    """Fixture 05 searches "검색어" which matches nothing - still a well-formed envelope."""
    response = ORDERS.run(session, fixture("05-global-filter"))
    assert_envelope(response)
    assert response.data == []
    assert response.meta.total_count == 0


def test_global_filter_auto_discovers_text_and_enum_columns(session: Session) -> None:
    by_region = ORDERS.run(session, request(globalFilter="부산"))
    assert set(idxs(by_region)) == {2}
    by_name_no_space = ORDERS.run(session, request(globalFilter="김철수"))
    assert set(idxs(by_name_no_space)) == {1, 4}  # "김 철 수" matches too
    by_enum_value = ORDERS.run(session, request(globalFilter="취소"))
    assert set(idxs(by_enum_value)) == {5}


def test_global_filter_explicit_columns(session: Session) -> None:
    table = TableQuery(Order, OrderResponse, global_filter_columns=["region"])
    assert set(idxs(table.run(session, request(globalFilter="김철수")))) == set()
    assert set(idxs(table.run(session, request(globalFilter="서울")))) == {1, 3, 4}


def test_sorting_expanded(session: Session) -> None:
    response = ORDERS.run(session, fixture("06-sorting-expanded", columnFilters=[], globalFilter=""))
    assert_envelope(response)
    dates = [(session.get(Order, i).planned_process_date, i) for i in idxs(response)]
    # planned_process_date asc (NULL first on SQLite), then idx desc
    non_null = [d for d in dates if d[0] is not None]
    assert non_null == sorted(non_null, key=lambda d: (d[0], -d[1]))


def test_sort_by_relationship_path_and_unknown_sort_is_400(session: Session) -> None:
    with pytest.raises(HTTPException) as exc:
        ORDERS.run(session, request(sorting=[{"id": "nope", "desc": True}]))
    assert exc.value.status_code == 400


def test_pagination_pages(session: Session) -> None:
    page1 = ORDERS.run(
        session, request(pagination={"pageIndex": 0, "pageSize": 2}, sorting=[{"id": "idx", "desc": False}])
    )
    page2 = ORDERS.run(
        session, request(pagination={"pageIndex": 1, "pageSize": 2}, sorting=[{"id": "idx", "desc": False}])
    )
    assert idxs(page1) == [1, 2]
    assert idxs(page2) == [3, 4]
    assert page1.meta.total_count == page2.meta.total_count == 5


def test_page_size_zero_returns_no_rows_but_counts(session: Session) -> None:
    """koko-table: ``pageSize 0`` is LIMIT 0 (0 rows), not "all"."""
    response = ORDERS.run(session, fixture("13-pageSize-0", columnFilters=[], globalFilter=""))
    assert_envelope(response)
    assert response.data == []
    assert response.meta.total_count == 5


def test_omitted_pagination_uses_default_page_size(session: Session) -> None:
    """pagination을 생략하면 스키마 기본값인 pageSize 10을 쓴다."""
    builder = QueryBuilder(Order, request=request(columnFilters=[])).apply_table_request()
    assert builder.wants_pagination()
    assert builder.request.pagination.pageSize == 10
    assert "LIMIT" in str(builder.build().compile()).upper()
    response = ORDERS.run(session, request())
    assert_envelope(response)
    assert set(idxs(response)) == LIVE_IDX  # 5 live rows fit in one default page
    assert response.meta.total_count == 5


def test_fetch_all_rows_fixture_sends_first_block(session: Session) -> None:
    """koko-table ``fetchAllRows`` of a grouped table asks for rows in blocks of 50000 - this is the first block."""
    req = fixture("17-definition-fetchAllRows")
    assert (req.pagination.pageIndex, req.pagination.pageSize) == (0, 50_000)
    assert QueryBuilder(Order, request=req).apply_table_request().wants_pagination()
    response = ORDERS.run(session, req)
    assert_envelope(response)
    assert set(idxs(response)) == LIVE_IDX
    assert response.meta.total_count == len(LIVE_IDX)


def test_page_size_all_means_all_rows(session: Session) -> None:
    """koko-table ``fetchAllRows`` sends ``pageSize: PAGE_SIZE_ALL`` when it asks for all rows at once - no LIMIT is applied."""
    builder = QueryBuilder(
        Order, request=request(pagination={"pageIndex": 0, "pageSize": PAGE_SIZE_ALL})
    ).apply_table_request()
    assert not builder.wants_pagination()
    assert "LIMIT" not in str(builder.build().compile()).upper()
    response = ORDERS.run(session, request(pagination={"pageIndex": 0, "pageSize": PAGE_SIZE_ALL}))
    assert set(idxs(response)) == LIVE_IDX


def test_date_filter_whole_day_bounds(session: Session) -> None:
    response = ORDERS.run(
        session,
        fixture(
            "14-date-filter",
            columnFilters=[{"id": "created_at", "value": ["2026-01-01", "2026-01-31"]}],
            globalFilter="",
            pagination={"pageIndex": 0, "pageSize": 50},
        ),
    )
    assert set(idxs(response)) == {1, 2, 4}  # Jan 10, Jan 20, Jan 25; Feb 1 and Dec 31 excluded


def test_bad_date_range_shape_is_400(session: Session) -> None:
    with pytest.raises(HTTPException) as exc:
        ORDERS.run(
            session,
            request(
                columnFilters=[{"id": "created_at", "value": "2026-01-01"}],
                columnFilterFns={"created_at": "betweenInclusive"},
            ),
        )
    assert exc.value.status_code == 400


def test_unknown_column_is_400(session: Session) -> None:
    with pytest.raises(HTTPException) as exc:
        ORDERS.run(session, request(columnFilters=[{"id": "nope", "value": "x"}], columnFilterFns={"nope": "contains"}))
    assert exc.value.status_code == 400
    assert "nope" in str(exc.value.detail)


# --------------------------------------------------------------------------- grouping


def test_grouping_roots_from_fixture_shape(session: Session) -> None:
    """Fixture 07 carries filters that match nothing on the seed - the shape still holds."""
    response = ORDERS.run(session, fixture("07-grouping-roots"))
    assert_envelope(response)
    assert response.data == []
    assert isinstance(response.groups, GroupsResult)
    assert response.groups.nodes == []
    assert response.groups.headers is None
    assert response.meta.total_count == 0


def test_grouping_roots_with_aggregation_sum(session: Session) -> None:
    response = ORDERS.run(
        session,
        fixture("07-grouping-roots", columnFilters=[], globalFilter="", sorting=[{"id": "status", "desc": False}]),
    )
    assert_envelope(response)
    assert response.data == []
    nodes = response.groups.nodes
    assert [n.group_key for n in nodes] == ["status"] * 3
    assert response.meta.total_count == 3  # distinct statuses among live rows
    by_value = {n.group_value: n for n in nodes}
    assert set(by_value) == {OrderStatus.DONE, OrderStatus.PENDING, OrderStatus.CANCELLED}
    assert by_value[OrderStatus.DONE].count == 3
    assert by_value[OrderStatus.DONE].aggregates == {"amount": {"sum": 1500 + 800 + 12000}}
    assert by_value[OrderStatus.PENDING].aggregates == {"amount": {"sum": 3000}}
    # wire form: group_value serializes to the enum *value*, which is what the frontend echoes back
    assert {n["group_value"] for n in response.model_dump(mode="json")["groups"]["nodes"]} == {"완료", "대기", "취소"}


def test_grouping_roots_pagination_uses_offset_limit(session: Session) -> None:
    first = ORDERS.run(session, request(grouping=["status"], groupExpansion={"path": [], "offset": 0, "limit": 2}))
    second = ORDERS.run(session, request(grouping=["status"], groupExpansion={"path": [], "offset": 2, "limit": 2}))
    assert len(first.groups.nodes) == 2
    assert len(second.groups.nodes) == 1
    assert first.meta.total_count == second.meta.total_count == 3


def test_group_expansion_depth1(session: Session) -> None:
    response = ORDERS.run(session, fixture("08-groupExpansion-depth1", columnFilters=[], globalFilter=""))
    assert_envelope(response)
    assert response.data == []
    nodes = response.groups.nodes
    assert [n.group_key for n in nodes] == ["region"] * 2
    by_region = {n.group_value: n for n in nodes}
    assert by_region["서울"].count == 2 and by_region["서울"].aggregates == {"amount": {"sum": 13500}}
    assert by_region["부산"].count == 1 and by_region["부산"].aggregates == {"amount": {"sum": 800}}


def test_group_expansion_leaf_rows(session: Session) -> None:
    leaf = fixture("09-groupExpansion-leaf-rows", columnFilters=[], globalFilter="")
    leaf.groupExpansion.path[1].value = "서울"
    response = ORDERS.run(session, leaf)
    assert_envelope(response)
    assert response.groups is None
    assert set(idxs(response)) == {1, 4}
    assert response.meta.total_count == 2
    assert all(row.region == "서울" and row.status is OrderStatus.DONE for row in response.data)


def test_group_expansion_leaf_rows_respects_offset_limit(session: Session) -> None:
    base = dict(grouping=["status"], sorting=[{"id": "idx", "desc": False}])
    first = ORDERS.run(
        session, request(**base, groupExpansion={"path": [{"key": "status", "value": "완료"}], "offset": 0, "limit": 2})
    )
    rest = ORDERS.run(
        session, request(**base, groupExpansion={"path": [{"key": "status", "value": "완료"}], "offset": 2, "limit": 2})
    )
    assert idxs(first) == [1, 2]
    assert idxs(rest) == [4]
    assert first.meta.total_count == 3


def test_group_expansion_path_accepts_enum_member_name(session: Session) -> None:
    response = ORDERS.run(
        session,
        request(
            grouping=["status"], groupExpansion={"path": [{"key": "status", "value": "DONE"}], "offset": 0, "limit": 10}
        ),
    )
    assert set(idxs(response)) == {1, 2, 4}


def test_aggregation_explicit_multiple_functions(session: Session) -> None:
    response = ORDERS.run(session, fixture("10-aggregation-explicit", columnFilters=[], globalFilter=""))
    done = next(n for n in response.groups.nodes if n.group_value is OrderStatus.DONE)
    assert done.aggregates["amount"]["sum"] == 14300
    assert done.aggregates["amount"]["avg"] == pytest.approx(14300 / 3)
    # ``status`` is the group column itself - its count_distinct request is skipped
    assert "status" not in done.aggregates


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


def test_grouping_page2_fixture_shape(session: Session) -> None:
    response = ORDERS.run(session, fixture("11-grouping-page2", columnFilters=[], globalFilter=""))
    assert_envelope(response)
    assert response.groups is not None and response.groups.nodes == []  # offset 25 past 3 groups
    assert response.meta.total_count == 3


def test_definition_grouping_roots_fixture(session: Session) -> None:
    response = ORDERS.run(
        session, fixture("16-definition-grouping-roots", groupExpansion={"path": [], "offset": 0, "limit": 50})
    )
    assert response.meta.total_count == 3
    assert {n.group_value for n in response.groups.nodes} == {
        OrderStatus.DONE,
        OrderStatus.PENDING,
        OrderStatus.CANCELLED,
    }


def test_grouping_by_relationship_path(session: Session) -> None:
    from .models import OrderItem

    items = TableQuery(OrderItem, deleted_column=None, extra_paths=["order.region"])
    response = items.run(
        session,
        request(
            grouping=["order.region"],
            groupExpansion={"path": [], "offset": 0, "limit": 10},
            aggregation={"quantity": ["sum"]},
        ),
    )
    by_region = {n.group_value: n for n in response.groups.nodes}
    assert by_region["서울"].aggregates == {"quantity": {"sum": 6}}
    assert by_region["부산"].aggregates == {"quantity": {"sum": 5}}
    assert all(n.group_key == "order.region" for n in response.groups.nodes)


# --------------------------------------------------------------------------- virtual columns


def test_virtual_columns_are_filled_in_python_for_plain_lists(session: Session) -> None:
    response = ORDERS.run(
        session,
        fixture("12-virtual-columns", columnFilters=[], globalFilter="", pagination={"pageIndex": 0, "pageSize": 50}),
    )
    assert_envelope(response)
    rows = {row.idx: row.model_dump() for row in response.data}
    assert rows[1]["vc_1"] == 3000
    assert rows[1]["vc_label"] == "[1]김철수 주문"


def test_pivot_source_filter_fixture_runs_as_a_list(session: Session) -> None:
    """Fixture 15 is a ``SourceRequest`` (no table fields) - it widens to a full request."""
    response = ORDERS.run(session, fixture("15-pivot-source-filter", columnFilters=[], virtualColumns={}))
    assert set(idxs(response)) == LIVE_IDX


def test_grouping_by_sql_virtual_column(session: Session) -> None:
    response = ORDERS.run(
        session,
        request(
            virtualColumns={"double": {"expr": "{amount} * 2", "type": "number"}},
            grouping=["double"],
            groupExpansion={"path": [], "offset": 0, "limit": 10},
        ),
    )
    assert {n.group_value for n in response.groups.nodes} == {3000, 1600, 6000, 24000, 1000}


def test_sorting_and_filtering_by_sql_virtual_column(session: Session) -> None:
    vc = {"half": {"expr": "{amount} / 2", "type": "number"}}
    ordered = ORDERS.run(session, request(virtualColumns=vc, sorting=[{"id": "half", "desc": True}]))
    assert [row.idx for row in ordered.data] == [4, 3, 1, 2, 5]
    filtered = ORDERS.run(
        session,
        request(
            virtualColumns=vc,
            columnFilters=[{"id": "half", "value": [700, None]}],
            columnFilterFns={"half": "betweenInclusive"},
        ),
    )
    assert set(idxs(filtered)) == {1, 3, 4}


# --------------------------------------------------------------------------- misc exits


def test_rows_and_builder_share_soft_delete(session: Session) -> None:
    rows = ORDERS.rows(session, request(sorting=[{"id": "idx", "desc": False}]))
    assert [r.idx for r in rows] == [1, 2, 3, 4, 5]
    deleted_too = ORDERS.rows(session, request(sorting=[{"id": "idx", "desc": False}]), load_deleted=True)
    assert [r.idx for r in deleted_too] == [1, 2, 3, 4, 5, 6]


def test_child_soft_delete_filter_on_eager_load(session: Session) -> None:
    table = TableQuery(Order, relationship_deleted_columns={"items": "deleted"})
    rows = table.rows(session, request(columnFilters=[{"id": "idx", "value": 5}], columnFilterFns={"idx": "equals"}))
    assert len(rows) == 1 and rows[0].items == []  # its only item is deleted
    session.expire_all()  # identity map would otherwise keep the filtered collection
    rows = table.rows(
        session,
        request(columnFilters=[{"id": "idx", "value": 5}], columnFilterFns={"idx": "equals"}),
        load_deleted=True,
    )
    assert len(rows[0].items) == 1


def test_get_by_idx(session: Session) -> None:
    assert ORDERS.get_by_idx(session, 1).name == "김철수 주문"
    with pytest.raises(HTTPException) as exc:
        ORDERS.get_by_idx(session, 6)
    assert exc.value.status_code == 404
    assert ORDERS.get_by_idx(session, 6, load_deleted=True).idx == 6


def test_model_without_deleted_column(session: Session) -> None:
    table = TableQuery(Article)
    assert table.deleted_column is None
    response = table.run(session, request())
    assert response.meta.total_count == 1


def test_selectable_source(session: Session) -> None:
    from sqlalchemy import func
    from sqlmodel import select

    from .models import OrderItem

    sub = (
        select(OrderItem.order_idx.label("order_idx"), func.sum(OrderItem.quantity).label("qty"))
        .group_by(OrderItem.order_idx)
        .subquery("qty_by_order")
    )
    table = TableQuery.from_selectable(sub)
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


def test_pivot_exit_on_sqlite(session: Session) -> None:
    from koko_table_server.pivot.types import AggFunc, ColumnSpec, PivotSpec, ValueSpec

    spec = PivotSpec(
        axes=([ColumnSpec(source="status")], [ColumnSpec(source="region")]),
        values=[ValueSpec(agg=AggFunc.SUM, source="amount", aggs=[AggFunc.SUM, AggFunc.AVG])],
    )
    result = ORDERS.pivot(session, spec)
    assert result.total_source_rows == 5
    totals: Dict[Any, float] = {}
    for fact in result.facts:
        totals[(fact.dim_values["status"], fact.dim_values["region"])] = fact.values["amount@@SUM"]
    assert totals[("완료", "서울")] == 13500
    assert totals[("완료", "부산")] == 800
    assert totals[("취소", None)] == 500
    assert {d.source for d in result.dimensions} == {"status", "region"}


def test_pivot_common_code_loader_is_injected(session: Session) -> None:
    from koko_table_server.pivot.types import AggFunc, ColumnSpec, PivotSpec, ValueSpec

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
