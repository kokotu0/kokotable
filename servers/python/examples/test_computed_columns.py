"""문서의 계산 열 레시피가 응답·필터·정렬·그룹·집계를 같은 값으로 처리하는지 본다."""

from datetime import datetime

import pytest
from sqlalchemy import create_engine
from sqlmodel import Session

from koko_table_server import TableRequest, register_sqlite_functions, response_to_json

from examples.computed_columns import arithmetic_lines, projected_lines
from examples.demo_shop.models import Customer, Order, OrderItem, Product, ShopTable


@pytest.fixture
def session():
    engine = create_engine("sqlite://")
    register_sqlite_functions(engine)
    ShopTable.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all(
            [
                Customer(idx=1, name="김하늘", grade="VIP", region="서울", city="마포구", created_at=datetime(2026, 1, 1)),
                Customer(idx=2, name="이바다", grade="GOLD", region="부산", city="해운대구", created_at=datetime(2026, 1, 1)),
                Product(idx=1, name="연필", category="문구", price=100),
            ]
        )
        for idx, customer_idx in [(1, 1), (2, 2)]:
            db.add(
                Order(
                    idx=idx,
                    order_no=f"ORD-{idx}",
                    customer_idx=customer_idx,
                    status="완료",
                    channel="온라인",
                    ordered_at=datetime(2026, 1, 1),
                    amount=500 if idx == 1 else 400,
                    quantity=5 if idx == 1 else 2,
                    paid=True,
                )
            )
        db.flush()
        db.add_all(
            [
                OrderItem(idx=1, order_idx=1, product_idx=1, unit_price=100, quantity=2),
                OrderItem(idx=2, order_idx=1, product_idx=1, unit_price=100, quantity=3),
                OrderItem(idx=3, order_idx=2, product_idx=1, unit_price=200, quantity=2),
            ]
        )
        db.commit()
        yield db
    engine.dispose()


@pytest.mark.parametrize("table", [arithmetic_lines, projected_lines])
def test_response_filter_sort(session, table):
    request = TableRequest.model_validate(
        {
            "columnFilters": [{"id": "lineTotal", "value": 250}],
            "columnFilterFns": {"lineTotal": "greaterThanOrEqualTo"},
            "sorting": [{"id": "lineTotal", "desc": True}],
            "pagination": {"pageIndex": 0, "pageSize": 1},
        }
    )
    payload = response_to_json(table.run(session, request))
    assert payload["meta"]["total_count"] == 2
    assert [(row["idx"], row["lineTotal"]) for row in payload["data"]] == [(3, 400)]


def test_arithmetic_aggregation(session):
    request = TableRequest.model_validate(
        {
            "grouping": ["unit_price"],
            "groupExpansion": {"path": []},
            "aggregation": {"lineTotal": ["sum"]},
        }
    )
    payload = response_to_json(arithmetic_lines.run(session, request))
    nodes = payload["groups"]["nodes"]
    assert {node["group_value"]: node["aggregates"]["lineTotal"]["sum"] for node in nodes} == {
        100: 500,
        200: 400,
    }


def test_projected_relation_filter_sort(session):
    request = TableRequest.model_validate(
        {
            "columnFilters": [{"id": "customerLabel", "value": "VIP"}],
            "columnFilterFns": {"customerLabel": "contains"},
            "sorting": [{"id": "customerLabel", "desc": False}, {"id": "lineTotal", "desc": True}],
        }
    )
    payload = response_to_json(projected_lines.run(session, request))
    assert [(row["customerLabel"], row["lineTotal"]) for row in payload["data"]] == [
        ("김하늘 (VIP)", 300),
        ("김하늘 (VIP)", 200),
    ]


# 묶는 열 자신은 서버가 집계하지 않으므로(그룹 값이 곧 그 값) 계산 열로 묶을 때는 다른 열을 집계한다
@pytest.mark.parametrize(
    ("group_key", "agg_key", "expected"),
    [
        ("customerLabel", "lineTotal", {"김하늘 (VIP)": 500, "이바다 (GOLD)": 400}),
        ("lineTotal", "quantity", {200: 2, 300: 3, 400: 2}),
    ],
)
def test_projected_group_aggregate(session, group_key, agg_key, expected):
    request = TableRequest.model_validate(
        {
            "grouping": [group_key],
            "groupExpansion": {"path": []},
            "aggregation": {agg_key: ["sum"]},
        }
    )
    payload = response_to_json(projected_lines.run(session, request))
    totals = {node["group_value"]: node["aggregates"][agg_key]["sum"] for node in payload["groups"]["nodes"]}
    assert totals == expected
