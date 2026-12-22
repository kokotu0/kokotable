"""``examples/graphql_app.py`` — GraphQL 로 붙인 예제가 REST 와 **같은 봉투**를 돌려주는가.

프런트가 실제 훅으로 만든 요청 19종(``tests/contract/requests``)을 REST 데모(``examples/demo_app``)와
GraphQL 데모에 똑같이 보내 결과를 비교한다. 문서(``demo-site/docs/graphql.md``)의 예제가 썩지 않게 하는 테스트다.
"""

from __future__ import annotations

import pytest

pytest.importorskip("strawberry")
pytest.importorskip("fastapi")
pytest.importorskip("httpx")

from fastapi.testclient import TestClient  # noqa: E402

from examples.demo_app import app as rest_app  # noqa: E402
from examples.graphql_app import app as graphql_app  # noqa: E402

from .conftest import REQUEST_DIR, load_request_cases, require_frontend_fixtures  # noqa: E402

require_frontend_fixtures()
CASES = load_request_cases(REQUEST_DIR)
QUERY = "query KokoTable($request: JSON!) { ordersTable(request: $request) }"

rest = TestClient(rest_app)
graphql = TestClient(graphql_app)


def ask(request: dict, headers: dict | None = None) -> dict:
    response = graphql.post("/graphql", json={"query": QUERY, "variables": {"request": request}}, headers=headers or {})
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize("case", sorted(CASES))
def test_same_envelope_as_rest(case: str) -> None:
    request = CASES[case]
    expected = rest.post("/orders/query", json=request)
    body = ask(request)
    if expected.status_code == 200:
        assert "errors" not in body, body
        assert body["data"]["ordersTable"] == expected.json()
    else:
        assert body["errors"][0]["extensions"]["status"] == expected.status_code


def test_request_errors_carry_the_http_status() -> None:
    # 경계 밖 경로 — REST 의 400 과 같은 상태를 extensions.status 로
    body = ask(
        {
            "columnFilters": [{"id": "items.order.name", "value": "x"}],
            "columnFilterFns": {"items.order.name": "contains"},
        }
    )
    assert body["data"] is None
    assert body["errors"][0]["extensions"] == {"code": "BAD_USER_INPUT", "status": 400}
    assert "items.order.name" in body["errors"][0]["message"]

    # 형식이 틀린 요청 — 422
    malformed = ask({"pagination": {"pageIndex": -1, "pageSize": 10}})
    assert malformed["errors"][0]["extensions"]["status"] == 422


def test_scope_applies_to_rows_and_total() -> None:
    everything = ask({"pagination": {"pageIndex": 0, "pageSize": 5}})["data"]["ordersTable"]
    seoul = ask({"pagination": {"pageIndex": 0, "pageSize": 5}}, headers={"X-Region": "%EC%84%9C%EC%9A%B8"})["data"][
        "ordersTable"
    ]
    assert 0 < seoul["meta"]["total_count"] < everything["meta"]["total_count"]
    assert {row["region"] for row in seoul["data"]} == {"서울"}
