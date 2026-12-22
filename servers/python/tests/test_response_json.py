"""``response_to_json`` — 전송 방식과 무관한 JSON 봉투 (GraphQL ``JSON`` 스칼라·웹소켓 등).

REST 라우터가 FastAPI 를 거쳐 내보내는 것과 **같은 dict** 여야 한다 — 같은 프런트 ``queryFn`` 이
어느 전송으로 받아도 같은 화면이 되도록.
"""

from __future__ import annotations

import json

import pytest
from sqlalchemy import func, select
from sqlmodel import Session

from koko_table_server import TableQuery, TableRequest, response_to_json

from .models import Order

fastapi = pytest.importorskip("fastapi")
pytest.importorskip("httpx")

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from koko_table_server.fastapi import table_query_router  # noqa: E402

REQUESTS = [
    # 목록 + 가상 열(응답 모델 extra 로 실리는 값) + 날짜 컬럼
    {
        "virtualColumns": {"vc_double": {"expr": "{amount} * 2", "type": "number"}},
        "sorting": [{"id": "idx", "desc": False}],
        "pagination": {"pageIndex": 0, "pageSize": 3},
    },
    # 서버 그룹핑 — 그룹 노드·집계
    {"grouping": ["region"], "aggregation": {"amount": ["sum", "count"]}},
    # 필터 + 전역검색
    {
        "columnFilters": [{"id": "status", "value": ["완료"]}],
        "columnFilterFns": {"status": "inArray"},
        "globalFilter": "주문",
    },
]


@pytest.fixture()
def client(engine) -> TestClient:
    def get_session():
        with Session(engine) as session:
            yield session

    app = FastAPI()
    app.include_router(table_query_router(Order, get_session, prefix="/orders"))
    return TestClient(app)


@pytest.mark.parametrize("body", REQUESTS)
def test_same_envelope_as_the_rest_router(client: TestClient, session: Session, body: dict) -> None:
    rest = client.post("/orders/query", json=body)
    assert rest.status_code == 200, rest.text

    payload = response_to_json(TableQuery(Order).run(session, TableRequest(**body)))

    # dict 그대로 JSON 이 된다 (날짜·Enum·Decimal 이 남아 있지 않다)
    assert json.loads(json.dumps(payload)) == payload
    assert payload == rest.json()


def test_virtual_column_values_and_dates_survive(session: Session) -> None:
    payload = response_to_json(TableQuery(Order).run(session, TableRequest(**REQUESTS[0])))
    first = payload["data"][0]
    assert first["vc_double"] == first["amount"] * 2
    assert isinstance(first["created_at"], str) and first["created_at"].startswith("2026-")
    assert payload["meta"]["total_count"] >= 3


def test_selectable_rows_become_named_dicts(session: Session) -> None:
    sub = (
        select(Order.region.label("region"), func.count(Order.idx).label("orders"))
        .group_by(Order.region)
        .subquery("orders_by_region")
    )
    payload = response_to_json(
        TableQuery.from_selectable(sub).run(session, TableRequest(sorting=[{"id": "region", "desc": False}]))
    )
    assert payload["data"], payload
    assert set(payload["data"][0]) == {"region", "orders"}
    json.dumps(payload)
