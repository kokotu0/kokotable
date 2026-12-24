"""``kokotable_server.fastapi.table_query_router`` - optional extra smoke test."""

from __future__ import annotations

import json

import pytest

fastapi = pytest.importorskip("fastapi")
pytest.importorskip("httpx")

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlmodel import Session, select  # noqa: E402

from kokotable_server import ALL_ROWS, PivotSpec, Records, TableQuery, narrow  # noqa: E402
from kokotable_server.fastapi import table_query_router  # noqa: E402

from .models import Order  # noqa: E402

ORDERS = TableQuery(select(Order))


@pytest.fixture()
def client(engine):
    def get_session():
        with Session(engine) as session:
            yield session

    app = FastAPI()
    app.include_router(table_query_router(ORDERS, get_session, scope=ALL_ROWS, prefix="/orders"))

    @app.post("/own")
    def own(request: ORDERS.request) -> None: ...

    @app.post("/narrowed")
    def narrowed(request: narrow(Order)) -> None: ...

    return TestClient(app)


def test_post_body(client) -> None:
    body = {
        "columnFilters": [{"id": "status", "value": ["완료"]}],
        "columnFilterFns": {"status": "inArray"},
        "pagination": {"pageIndex": 0, "pageSize": 2},
        "sorting": [{"id": "idx", "desc": False}],
    }
    response = client.post("/orders/query", json=body)
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["success"] is True
    assert payload["meta"]["total_count"] == 3
    assert [row["idx"] for row in payload["data"]] == [1, 2]
    assert payload["data"][0]["status"] == "완료"


def test_get_filter_json(client) -> None:
    body = {
        "grouping": ["status"],
        "groupExpansion": {"path": [], "offset": 0, "limit": 10},
        "aggregation": {"amount": ["sum"]},
    }
    response = client.get("/orders/query", params={"filter_json": json.dumps(body, ensure_ascii=False)})
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["data"] == []
    assert {n["group_value"] for n in payload["groups"]["nodes"]} == {"완료", "대기", "취소"}


def test_bad_path_is_400(client) -> None:
    response = client.post("/orders/query", json={"sorting": [{"id": "nope", "desc": True}]})
    assert response.status_code == 400
    assert "nope" in response.json()["detail"]


def test_unknown_grouping_unit_is_400(client) -> None:
    response = client.post(
        "/orders/query", json={"grouping": ["amount"], "groupingTransforms": {"amount": "quantile:4"}}
    )
    assert response.status_code == 400, response.text
    assert response.json()["detail"].startswith("groupingTransforms")


@pytest.mark.parametrize("transforms", [[], {"amount": 5}])
def test_misshapen_grouping_units_stay_422(client, transforms) -> None:
    response = client.post("/orders/query", json={"grouping": ["amount"], "groupingTransforms": transforms})
    assert response.status_code == 422, response.text


def test_virtual_columns_are_serialized(client) -> None:
    body = {
        "virtualColumns": {
            "vc_1": {"expr": "{amount} * 2", "type": "number"},
            "vc_label": {"expr": "[{idx}]{name}", "type": "string"},
        },
        "pagination": {"pageIndex": 0, "pageSize": 2},
        "sorting": [{"id": "idx", "desc": False}],
    }
    response = client.post("/orders/query", json=body)
    assert response.status_code == 200, response.text
    row = response.json()["data"][0]
    assert row["vc_1"] == row["amount"] * 2
    assert row["vc_label"] == f"[{row['idx']}]{row['name']}"


def test_get_can_be_turned_off(engine) -> None:
    def get_session():
        with Session(engine) as session:
            yield session

    app = FastAPI()
    app.include_router(table_query_router(ORDERS, get_session, scope=ALL_ROWS, prefix="/orders", allow_get=False))
    assert TestClient(app).get("/orders/query").status_code == 405


def test_lone_surrogate_is_400(client) -> None:
    response = client.post(
        "/orders/query", content='{"globalFilter": "\\ud800"}', headers={"content-type": "application/json"}
    )
    assert response.status_code == 400, response.text


def test_deeply_nested_value_is_400(client) -> None:
    value = "[" * 3000 + "]" * 3000
    body = '{"columnFilters": [{"id": "name", "value": ' + value + "}]}"
    response = client.post("/orders/query", content=body, headers={"content-type": "application/json"})
    assert response.status_code == 400, response.text


def test_scope_must_be_given() -> None:
    """빠뜨린 권한은 앱이 뜰 때 드러난다 — 남의 행이 나간 뒤가 아니라."""
    with pytest.raises(TypeError, match="scope=ALL_ROWS"):
        table_query_router(ORDERS, lambda: None, scope=None)
    with pytest.raises(TypeError, match="조건을 돌려주는 함수"):
        table_query_router(ORDERS, lambda: None, scope=Order.status == "완료")
    with pytest.raises(TypeError, match="scope"):
        table_query_router(ORDERS, lambda: None)


@pytest.mark.parametrize(
    "forgotten",
    [None, [], [None], [None, Order.status == "완료"], [ALL_ROWS], [ALL_ROWS, Order.status == "완료"], True, False, [True]],
)
def test_scope_that_gives_no_condition_is_an_error_not_every_row(session, forgotten) -> None:
    """`return` 을 빠뜨린 함수는 None 을 돌려준다. 그때 모든 행이 나가거나, 제한 둘 가운데 하나만 남으면 안 된다."""
    app = FastAPI()
    app.include_router(table_query_router(ORDERS, lambda: session, scope=lambda: forgotten, prefix="/orders"))
    client = TestClient(app)
    with pytest.raises(TypeError, match="ALL_ROWS"):
        client.post("/orders/query", json={})
    with pytest.raises(TypeError, match="ALL_ROWS"):
        client.get("/orders/query")
    records = Records(Order)
    spec = PivotSpec(axes=[[{"source": "status"}], []], values=[{"agg": "COUNT", "source": "idx"}])
    for call in (
        lambda: ORDERS.run(session, where=forgotten),
        lambda: ORDERS.select(where=forgotten),
        lambda: ORDERS.pivot(session, spec, where=forgotten),
        lambda: records.get(session, 1, where=forgotten),
        lambda: records.delete(session, 1, where=forgotten),
    ):
        with pytest.raises(TypeError, match="ALL_ROWS"):
            call()


def test_scope_may_answer_all_rows_for_some_people(session) -> None:
    assert ORDERS.run(session, where=ALL_ROWS).meta.total_count == ORDERS.run(session).meta.total_count > 0


@pytest.mark.parametrize(
    "body, where",
    [
        ({"paginaton": {"pageIndex": 0}}, "/ must NOT have additional properties ('paginaton')"),
        ({"filterStages": [{"columnFilters": []}], "wher": 1}, "/ must NOT have additional properties ('wher')"),
        ({"pagination": {"pageIndex": 0, "size": 5}}, "/pagination must NOT have additional properties ('size')"),
        ({"sorting": [{"id": "idx", "dir": "asc"}]}, "/sorting/0 must NOT have additional properties ('dir')"),
        (
            {"grouping": ["status"], "groupExpansion": {"path": [{"key": "status", "value": "완료", "x": 1}]}},
            "/groupExpansion/path/0 must NOT have additional properties ('x')",
        ),
        (
            {"virtualColumns": {"vc": {"expr": "{amount}", "kind": "number"}}},
            "/virtualColumns/vc must NOT have additional properties ('kind')",
        ),
    ],
)
def test_unknown_keys_are_400_with_the_same_words_as_the_other_servers(client, body, where) -> None:
    detail = f"request: 계약(table-request.schema.json)에 맞지 않는다 — {where}"
    for path in ("/orders/query", "/own", "/narrowed"):
        posted = client.post(path, json=body)
        assert (posted.status_code, posted.json()) == (400, {"detail": detail}), path
    asked = client.get("/orders/query", params={"filter_json": json.dumps(body)})
    assert (asked.status_code, asked.json()) == (400, {"detail": detail})
