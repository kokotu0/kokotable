"""응답 모델의 `//` · `%` 계산 필드가 응답 값 · 필터 · 정렬 · 집계에서 같은 (파이썬) 뜻인지 본다.

SQL 의 정수 나눗셈 · 나머지는 0 쪽으로 자르므로(-151 / 2 → -75), 그대로 옮기면 음수에서
응답 값(-151 // 2 → -76)과 필터 · 집계가 어긋난다.
"""

from datetime import datetime

import pytest
from pydantic import computed_field
from sqlalchemy import create_engine
from sqlmodel import Session, SQLModel, select

from examples.demo_shop.models import Customer, Order, OrderItem, Product, ShopTable
from kokotable_server import TableQuery, TableRequest, register_sqlite_functions, response_to_json


class FloorRow(SQLModel):
    idx: int
    unit_price: int
    quantity: int

    @computed_field
    @property
    def perUnit(self) -> int:
        return self.unit_price // self.quantity

    @computed_field
    @property
    def remainder(self) -> int:
        return self.unit_price % self.quantity


floor_lines = TableQuery(select(OrderItem), response=FloorRow)

# (idx, unit_price, quantity)
ITEMS = [(1, 100, 3), (2, -151, 2), (3, -151, 3), (4, 7, 2)]


@pytest.fixture
def session():
    engine = create_engine("sqlite://")
    register_sqlite_functions(engine)
    ShopTable.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all(
            [
                Customer(idx=1, name="김하늘", grade="VIP", region="서울", city="마포구", created_at=datetime(2026, 1, 1)),
                Product(idx=1, name="연필", category="문구", price=100),
            ]
        )
        db.add(
            Order(
                idx=1,
                order_no="ORD-1",
                customer_idx=1,
                status="완료",
                channel="온라인",
                ordered_at=datetime(2026, 1, 1),
                amount=0,
                quantity=0,
                paid=True,
            )
        )
        db.flush()
        db.add_all([OrderItem(idx=i, order_idx=1, product_idx=1, unit_price=p, quantity=q) for i, p, q in ITEMS])
        db.commit()
        yield db
    engine.dispose()


def run(session, body):
    return response_to_json(floor_lines.run(session, TableRequest.model_validate(body)))


def test_response_values_follow_python(session):
    payload = run(session, {"sorting": [{"id": "idx", "desc": False}]})
    got = [(r["perUnit"], r["remainder"]) for r in payload["data"]]
    assert got == [(p // q, p % q) for _, p, q in ITEMS] == [(33, 1), (-76, 1), (-51, 2), (3, 1)]


def test_filter_uses_floor_not_truncation(session):
    # 내림이면 -76 하나, 0 쪽 자름(-75)이면 없음
    payload = run(
        session,
        {"columnFilters": [{"id": "perUnit", "value": -75}], "columnFilterFns": {"perUnit": "lessThan"}},
    )
    assert [r["idx"] for r in payload["data"]] == [2]

    # 파이썬 % 는 나머지가 나누는 수의 부호를 따른다: -151 % 3 == 2 (SQL 은 -1)
    payload = run(
        session,
        {"columnFilters": [{"id": "remainder", "value": 2}], "columnFilterFns": {"remainder": "equals"}},
    )
    assert [r["idx"] for r in payload["data"]] == [3]


def test_sort_by_floor_field(session):
    payload = run(session, {"sorting": [{"id": "perUnit", "desc": False}]})
    assert [r["idx"] for r in payload["data"]] == [2, 3, 4, 1]


@pytest.mark.parametrize(
    ("field", "expected"),
    [
        # quantity 3: 33 + (-51), quantity 2: -76 + 3
        ("perUnit", {3: -18, 2: -73}),
        # quantity 3: 1 + 2, quantity 2: 1 + 1
        ("remainder", {3: 3, 2: 2}),
    ],
)
def test_group_aggregate_floor_field(session, field, expected):
    payload = run(
        session,
        {"grouping": ["quantity"], "groupExpansion": {"path": []}, "aggregation": {field: ["sum"]}},
    )
    totals = {n["group_value"]: n["aggregates"][field]["sum"] for n in payload["groups"]["nodes"]}
    assert totals == expected
