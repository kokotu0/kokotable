"""시작하기가 가리키는 가장 작은 백엔드(`examples/app.py`)가 그대로 돈다.

문서의 첫 길이 썩지 않게 — 앱을 띄워 프론트가 보내는 모양의 요청을 보내고, 시작하기의 `Order` 타입과
같은 모양이 오는지, 응답 모델 밖의 경로는 400 인지 본다.
"""

from __future__ import annotations

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("httpx")

from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture(scope="module")
def client() -> TestClient:
    from importlib import import_module

    from examples import app as minimal

    assert import_module("examples.minimal.app") is minimal
    return TestClient(minimal.app)


def query(client: TestClient, body: dict) -> dict:
    res = client.post("/api/orders/query", json=body)
    assert res.status_code == 200, res.text
    return res.json()


def test_first_page_has_the_frontend_shape(client: TestClient) -> None:
    out = query(client, {"pagination": {"pageIndex": 0, "pageSize": 3}})
    assert out["meta"]["total_count"] == 200
    assert len(out["data"]) == 3
    row = out["data"][0]
    assert set(row) == {"idx", "order_no", "status", "amount", "ordered_at", "customer"}
    assert set(row["customer"]) == {"idx", "name", "grade"}


def test_filter_sort_and_relation_path(client: TestClient) -> None:
    out = query(
        client,
        {
            "columnFilters": [{"id": "status", "value": ["완료"]}, {"id": "customer.grade", "value": ["VIP"]}],
            "columnFilterFns": {"status": "inArray", "customer.grade": "inArray"},
            "sorting": [{"id": "amount", "desc": True}],
            "pagination": {"pageIndex": 0, "pageSize": 1000},
        },
    )
    rows = out["data"]
    assert rows and out["meta"]["total_count"] == len(rows)
    assert all(r["status"] == "완료" and r["customer"]["grade"] == "VIP" for r in rows)
    amounts = [r["amount"] for r in rows if r["amount"] is not None]
    assert amounts == sorted(amounts, reverse=True)
    # 빈 금액은 내림차순에서도 맨 뒤
    blanks = [i for i, r in enumerate(rows) if r["amount"] is None]
    assert blanks == list(range(len(rows) - len(blanks), len(rows)))


def test_global_search_and_grouping(client: TestClient) -> None:
    searched = query(client, {"globalFilter": "김하늘", "pagination": {"pageIndex": 0, "pageSize": 1000}})
    assert searched["data"] and all(r["customer"]["name"] == "김하늘" for r in searched["data"])

    grouped = query(
        client,
        {
            "grouping": ["status"],
            "groupExpansion": {"path": [], "offset": 0, "limit": 10},
            "pagination": {"pageIndex": 0, "pageSize": 10},
        },
    )
    nodes = grouped["groups"]["nodes"]
    assert sum(node["count"] for node in nodes) == 200


def test_path_outside_the_response_model_is_400(client: TestClient) -> None:
    res = client.post(
        "/api/orders/query",
        json={"sorting": [{"id": "customer_idx", "desc": False}], "pagination": {"pageIndex": 0, "pageSize": 5}},
    )
    assert res.status_code == 400


def test_strict_route_from_getting_started_rejects_unknown_keys() -> None:
    """서버에 연결하기 3절의 '모르는 요청 키를 400 으로' 경로 — 문서의 코드 그대로."""
    from fastapi import Body, Depends, FastAPI, HTTPException
    from pydantic import ValidationError
    from sqlmodel import Session

    from examples.app import Order, OrderRow, get_session
    from koko_table_server import TableQuery, TableRequest
    from koko_table_server.contract import validate_strict

    DEBUG = True
    app = FastAPI()
    orders = TableQuery(Order, OrderRow)

    @app.post("/api/orders/query")
    def query_orders(body: dict = Body(...), session: Session = Depends(get_session)):
        try:
            if DEBUG:
                validate_strict(body)
            request = TableRequest.model_validate(body)
        except ValidationError as e:
            raise HTTPException(400, e.errors(include_url=False, include_context=False))
        return orders.run(session, request)

    strict = TestClient(app)
    ok = strict.post("/api/orders/query", json={"pagination": {"pageIndex": 0, "pageSize": 2}})
    assert ok.status_code == 200, ok.text
    assert ok.json()["meta"]["total_count"] == 200 and len(ok.json()["data"]) == 2
    typo = strict.post("/api/orders/query", json={"paginaton": {"pageIndex": 0, "pageSize": 2}})
    assert typo.status_code == 400
