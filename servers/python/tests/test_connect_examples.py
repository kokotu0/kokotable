"""데모의 '서버 코드' 탭이 보여 주는 연결 예시(`examples/connect`). DB 파일마다 연결 파일을 하나씩 붙여 실제로 묻는다."""

import os
import sys
from datetime import datetime
from importlib import import_module

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("httpx")

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlmodel import Session  # noqa: E402

from examples.demo_shop.models import Customer, Order, OrderItem, Product, ShopTable  # noqa: E402

PG_URL = os.environ.get("KOKO_CONFORMANCE_PG_URL")


def seed(url: str) -> None:
    engine = create_engine(url)
    ShopTable.metadata.create_all(engine)
    at = datetime(2026, 1, 2, 9, 0)
    with Session(engine) as session:
        for idx, name in ((1, "김하늘"), (2, "이바다")):
            session.add(Customer(idx=idx, name=name, grade="VIP", region="서울", city="마포구", created_at=at))
        session.add(Product(idx=7, name="무선 이어폰", category="전자", price=500))
        session.flush()
        for idx, customer_idx in ((1, 1), (2, 2), (3, 1)):
            order = Order(idx=idx, order_no=f"ORD-{idx}", customer_idx=customer_idx, status="완료", channel="매장")
            order.sqlmodel_update({"ordered_at": at, "amount": 500 * idx, "quantity": idx, "paid": idx == 1})
            session.add(order)
            session.flush()
            session.add(OrderItem(idx=idx, order_idx=idx, product_idx=7, quantity=idx, unit_price=500))
        session.commit()
    engine.dispose()


@pytest.fixture(scope="module", params=["sqlite", "postgres"])
def database(request, tmp_path_factory):
    """고른 DB 파일을 그 DB 의 주소로 들인다."""
    if request.param == "sqlite":
        url = f"sqlite:///{tmp_path_factory.mktemp('connect') / 'shop.db'}"
    elif PG_URL:
        # 시험 일꾼 여럿이 한 DB 를 쓴다 — 저마다 제 스키마에 표를 만든다
        schema = f"koko_connect_{os.environ.get('PYTEST_XDIST_WORKER', 'main')}"
        with create_engine(PG_URL.replace("postgresql://", "postgresql+psycopg://")).begin() as conn:
            conn.execute(text(f"DROP SCHEMA IF EXISTS {schema} CASCADE"))
            conn.execute(text(f"CREATE SCHEMA {schema}"))
        url = f"{PG_URL.replace('postgresql://', 'postgresql+psycopg://')}?options=-csearch_path%3D{schema}"
    else:
        pytest.skip("KOKO_CONFORMANCE_PG_URL 이 없다 — tests/conformance/conformance-pg.sh 가 Postgres 를 띄워 넘긴다")
    seed(url)
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("DATABASE_URL", url)
        module = import_module(f"examples.connect.{request.param}")
    yield module
    module.engine.dispose()
    del sys.modules[module.__name__]


@pytest.mark.parametrize("connection", ["router", "router_scoped", "route", "route_scoped"])
def test_every_connection_answers_on_every_database(database, connection) -> None:
    app = FastAPI()
    import_module(f"examples.connect.{connection}").connect(app, database.get_session)
    client = TestClient(app)
    scoped = connection.endswith("_scoped")

    def ask(body: dict) -> dict:
        response = client.post("/orders/query", json=body, headers={"X-Customer": "1"} if scoped else {})
        assert response.status_code == 200, response.text
        return response.json()

    page = ask({})
    assert [row["idx"] for row in page["data"]] == ([3, 1] if scoped else [3, 2, 1])
    assert page["meta"]["total_count"] == len(page["data"])
    assert page["data"][-1]["ordered_at"] == "2026-01-02T09:00:00"
    assert page["data"][-1]["customer"]["name"] == "김하늘"
    assert page["data"][-1]["items"][0]["product"]["name"] == "무선 이어폰"
    # 띄어쓰기를 무시하는 검색은 SQLite 에서는 등록한 함수로 돈다
    assert ask({"globalFilter": "무선이어폰"})["meta"]["total_count"] == len(page["data"])
    # 조건은 남의 행을 콕 집어 물어도 걸린다
    only = ask({"columnFilters": [{"id": "customer.name", "value": "이바다"}]})
    assert [row["idx"] for row in only["data"]] == ([] if scoped else [2])
    hidden = {"columnFilters": [{"id": "customer_idx", "value": 1}]}
    assert client.post("/orders/query", json=hidden, headers={"X-Customer": "1"}).status_code == 400
    if scoped:
        assert client.post("/orders/query", json={}).status_code == 422
