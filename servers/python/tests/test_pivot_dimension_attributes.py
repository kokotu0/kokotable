"""실제 표의 피벗 응답에서 표시 속성은 묶음 키와 집계에 관여하지 않는다."""

import json

import pytest
from pydantic import ValidationError
from sqlmodel import Session, select

from kokotable_server import ColumnSpec, ColumnTransform, GroupPaginationSpec, PivotSpec, SourceRequest, TableQuery

from .models import Order

ORDERS = TableQuery(select(Order), search=["name"])


def sales(row: str, **options) -> PivotSpec:
    return PivotSpec(
        axes=([ColumnSpec(source=row)], [ColumnSpec(source="created_at", transform="month", alias="sales_month")]),
        values=[{"source": "amount", "agg": "SUM", "aggs": ["SUM", "COUNT_DISTINCT"]}],
        subtotals=True,
        **options,
    )


def test_attributes_keep_duplicate_labels_separate_and_preserve_the_wire_result(session: Session) -> None:
    spec = sales("idx")
    request = SourceRequest(globalFilter="김")
    options = dict(
        where=Order.idx < 4,
        meta={"idx": {"type": "common_code"}},
        code_name_loader=lambda db, keys: {key: "동명" for key in keys},
    )
    before = ORDERS.pivot(session, spec, request, **options).model_dump(mode="json")
    assert before["dimensions"][0]["values"] == [{"raw": 1, "label": "동명"}, {"raw": 2, "label": "동명"}]
    calls = []

    def load(db, source, transform, keys):
        assert db is session
        calls.append((source, transform, keys))
        if source == "idx":
            return {1: {"code": "A", "active": True, "rank": 1, "note": None}, 4: {"code": "제외"}}
        return {1: {"period": "초봄 전", "weight": 0.5}}

    result = ORDERS.pivot(session, spec, request, dimension_attributes_loader=load, **options)
    assert calls == [("idx", ColumnTransform.NONE, [1, 2]), ("created_at", ColumnTransform.MONTH, [1])]
    wire = result.model_dump(mode="json")
    assert json.loads(result.model_dump_json()) == wire
    rows, columns = wire["dimensions"]
    assert rows["values"][0].pop("attributes") == {"code": "A", "active": True, "rank": 1, "note": None}
    assert "attributes" not in rows["values"][1]
    assert columns["source"] == "sales_month"
    assert columns["values"][0].pop("attributes") == {"period": "초봄 전", "weight": 0.5}
    assert wire == before
    assert [f["dim_values"] for f in wire["facts"] if not f.get("rolled_up")] == [
        {"idx": 1, "sales_month": 1}, {"idx": 2, "sales_month": 1}
    ]
    assert next(f.values for f in result.facts if not f.dim_values) == {"amount@@SUM": 2300, "amount@@COUNT_DISTINCT": 2}


def test_request_virtual_column_does_not_supply_identifiers(session: Session) -> None:
    request = SourceRequest(virtualColumns={"label": {"expr": "[{idx}]{name}", "type": "string"}})
    calls = []

    def load(db, source, transform, keys):
        calls.append(source)
        return {}

    result = ORDERS.pivot(session, sales("label"), request, dimension_attributes_loader=load)
    assert result.dimensions[0].values
    assert calls == ["created_at"]


def test_source_filters_precede_group_pages_but_rollups_and_attributes_are_page_local(session: Session) -> None:
    request = SourceRequest(
        columnFilters=[{"id": "amount", "value": 500}],
        columnFilterFns={"amount": "greaterThan"},
        filterStages=[{"columnFilters": [{"id": "amount", "value": 10000}], "columnFilterFns": {"amount": "lessThan"}}],
    )
    calls = []

    def load(db, source, transform, keys):
        calls.append((source, keys))
        return {key: {"name": str(key)} for key in keys}

    def page(number):
        spec = sales("region", group_pagination=GroupPaginationSpec(enabled=True, page=number, page_size=1))
        result = ORDERS.pivot(session, spec, request, dimension_attributes_loader=load)
        assert result.total_source_rows == 3
        assert result.total_row_groups == 2
        return result

    first, second = page(1), page(2)
    assert page(3).facts == []
    assert calls == [("region", ["부산"]), ("created_at", [1]), ("region", ["서울"]), ("created_at", [1, 2])]
    assert second.dimensions[0].values[0].attributes == {"name": "서울"}
    assert [v.attributes for v in second.dimensions[1].values] == [{"name": "1"}, {"name": "2"}]
    full = ORDERS.pivot(session, sales("region"), request)
    assert [next(f.values for f in result.facts if not f.dim_values) for result in (first, second, full)] == [
        {"amount@@SUM": 800, "amount@@COUNT_DISTINCT": 1},
        {"amount@@SUM": 4500, "amount@@COUNT_DISTINCT": 2},
        {"amount@@SUM": 5300, "amount@@COUNT_DISTINCT": 3},
    ]


def test_ambiguous_alias_cannot_supply_another_dimensions_keys(session: Session) -> None:
    spec = sales("idx")
    spec.rows[0].alias = "sales_month"
    result = ORDERS.pivot(session, spec, dimension_attributes_loader=lambda *_: pytest.fail("겹친 축 이름"))
    assert all("attributes" not in value.model_dump() for dim in result.dimensions for value in dim.values)


@pytest.mark.parametrize("value", [{"name": "비공개"}, [1], float("inf"), float("nan")])
def test_attributes_only_accept_json_scalars(session: Session, value) -> None:
    with pytest.raises(ValidationError, match="attributes"):
        ORDERS.pivot(session, sales("idx"), dimension_attributes_loader=lambda *_: {1: {"bad": value}})
