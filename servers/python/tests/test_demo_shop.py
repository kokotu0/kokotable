"""문서 놀이터의 데모 백엔드(`examples/demo_shop`) — 놀이터가 기대는 응답 모양과 값.

프론트 쪽 약속은 `demo-site/src/examples/_shared/contract.ts`(엔드포인트, DemoSchema, *Row 모양)다.
앱은 처음 부를 때 시드 DB 를 만든다 — 모듈을 들일 때가 아니라 픽스처에서 들여, 이 파일의
시험을 받지 않은 xdist 일꾼까지 DB 를 만들지는 않는다.
"""

from __future__ import annotations

import gzip
import json
import threading

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("httpx")

from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture(scope="module")
def demo():
    from examples.demo_shop import app as demo_app

    return demo_app


@pytest.fixture(scope="module")
def client(demo) -> TestClient:
    return TestClient(demo.app)


def query(client: TestClient, resource: str, body: dict) -> dict:
    response = client.post(f"/{resource}/query", json=body)
    assert response.status_code == 200, response.text
    return response.json()


def test_schema(client) -> None:
    payload = client.get("/schema").json()
    assert payload["counts"]["orders"] == 30_000
    assert payload["counts"]["customers"] == 2_000
    assert payload["counts"]["products"] == 300
    assert payload["counts"]["order_items"] > 30_000
    assert set(payload) == {"erDiagram", "counts", "samples"}
    assert payload["erDiagram"].startswith("erDiagram")
    assert 'customers ||--o{ orders : "customer_idx"' in payload["erDiagram"]
    assert {name: len(rows) for name, rows in payload["samples"].items()} == {
        "orders": 5,
        "order_items": 5,
        "customers": 5,
        "products": 5,
    }


def test_all_rows_match_query_rows(client, demo) -> None:
    """클라이언트 모드(/all)와 서버 모드(/query)가 같은 행을 같은 모양 · 같은 기본 차례(idx 내림차순)로 낸다."""
    raw, packed = demo.all_rows_payload("orders")
    assert json.loads(gzip.decompress(packed)) == json.loads(raw)
    first = query(
        client, "orders", {"sorting": [{"id": "idx", "desc": True}], "pagination": {"pageIndex": 0, "pageSize": 3}}
    )["data"]
    assert json.loads(raw)[:3] == first


def test_cors(client) -> None:
    for origin in ("https://kokotu0.github.io", "http://localhost:5173", "http://127.0.0.1:4173"):
        response = client.options("/orders/query", headers={"Origin": origin, "Access-Control-Request-Method": "POST"})
        assert response.headers.get("access-control-allow-origin") == origin
    other = client.options(
        "/orders/query", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"}
    )
    assert other.headers.get("access-control-allow-origin") is None


def test_all_rows_built_once_under_concurrent_first_requests(demo, monkeypatch) -> None:
    """막 깬 인스턴스에 첫 /all 이 몰려도 행을 한 번만 만든다."""
    monkeypatch.setattr(demo, "_all_rows", {})
    built = []
    real = demo._build_all_rows

    def counting(name):
        built.append(name)
        return real(name)

    monkeypatch.setattr(demo, "_build_all_rows", counting)
    start = threading.Barrier(6)

    def first_request():
        start.wait()
        demo.all_rows_payload("products")

    threads = [threading.Thread(target=first_request) for _ in range(6)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert built == ["products"]
