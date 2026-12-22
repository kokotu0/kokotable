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
from sqlalchemy import text  # noqa: E402

PAGE = {"pageIndex": 0, "pageSize": 20}


@pytest.fixture(scope="module")
def demo():
    from examples.demo_shop import app as demo_app

    return demo_app


@pytest.fixture(scope="module")
def client(demo) -> TestClient:
    return TestClient(demo.app)


def scalar(demo, sql: str):
    with demo.engine.connect() as conn:
        return conn.execute(text(sql)).scalar_one()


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
    assert "Relationship(" in payload["modelsSource"] and "class OrderRow" in payload["modelsSource"]
    assert "TableQuery(" in payload["tableQuerySource"]
    assert payload["erDiagram"].startswith("erDiagram")
    assert 'customers ||--o{ orders : "customer_idx"' in payload["erDiagram"]
    assert {name: len(rows) for name, rows in payload["samples"].items()} == {
        "orders": 5,
        "order_items": 5,
        "customers": 5,
        "products": 5,
    }


def test_order_row_shape(client) -> None:
    """contract.ts 의 OrderRow 와 같은 이름들."""
    row = query(client, "orders", {"pagination": {"pageIndex": 0, "pageSize": 1}})["data"][0]
    assert set(row) == {
        "idx",
        "order_no",
        "status",
        "channel",
        "ordered_at",
        "amount",
        "quantity",
        "memo",
        "paid",
        "customer",
        "items",
    }
    assert isinstance(row["paid"], bool)
    assert set(row["customer"]) == {"idx", "name", "grade", "region", "city"}
    assert set(row["items"][0]) == {"idx", "product_idx", "product", "quantity", "unit_price"}
    assert all(item["product_idx"] == item["product"]["idx"] for item in row["items"])
    assert set(row["items"][0]["product"]) == {"idx", "name", "category"}
    assert row["amount"] == sum(i["quantity"] * i["unit_price"] for i in row["items"])

    customer = query(client, "customers", {"pagination": {"pageIndex": 0, "pageSize": 1}})["data"][0]
    assert set(customer) == {"idx", "name", "grade", "region", "city", "created_at"}
    product = query(client, "products", {"pagination": {"pageIndex": 0, "pageSize": 1}})["data"][0]
    assert set(product) == {"idx", "name", "category", "price"}


def test_relation_filter_on_customer_grade(client, demo) -> None:
    body = {
        "columnFilters": [{"id": "customer.grade", "value": ["VIP"]}],
        "columnFilterFns": {"customer.grade": "inArray"},
        "pagination": PAGE,
    }
    payload = query(client, "orders", body)
    expected = scalar(
        demo, "SELECT count(*) FROM orders o JOIN customers c ON c.idx = o.customer_idx WHERE c.grade = 'VIP'"
    )
    assert 0 < payload["meta"]["total_count"] == expected < 30_000
    assert {row["customer"]["grade"] for row in payload["data"]} == {"VIP"}


@pytest.mark.parametrize("value,where", [(True, "quantity <> 1"), (False, "quantity = 1")])
def test_boolean_virtual_column_filter(client, demo, value, where) -> None:
    """virtual-columns 안내서의 vc_3(`{quantity} - 1`, 참/거짓) — 필터가 행 값처럼 '0 이 아니면 참'."""
    body = {
        "virtualColumns": {"vc_3": {"expr": "{quantity} - 1", "type": "boolean"}},
        "columnFilters": [{"id": "vc_3", "value": value}],
        "columnFilterFns": {"vc_3": "equals"},
        "pagination": PAGE,
    }
    payload = query(client, "orders", body)
    assert payload["meta"]["total_count"] == scalar(demo, f"SELECT count(*) FROM orders WHERE {where}")
    assert {row["vc_3"] for row in payload["data"]} == {value}


def test_grouping_by_status_with_aggregation(client, demo) -> None:
    body = {
        "grouping": ["status"],
        "groupExpansion": {"path": [], "offset": 0, "limit": 30},
        "aggregation": {"amount": ["sum"], "quantity": ["avg"]},
    }
    payload = query(client, "orders", body)
    nodes = payload["groups"]["nodes"]
    assert {n["group_value"] for n in nodes} == {"대기", "진행", "완료", "취소"}
    assert sum(n["count"] for n in nodes) == 30_000
    assert sum(n["aggregates"]["amount"]["sum"] for n in nodes) == scalar(demo, "SELECT sum(amount) FROM orders")
    assert payload["data"] == []

    # 한 단계 펼친 잎: 그 그룹의 행
    leaf = query(
        client,
        "orders",
        {**body, "groupExpansion": {"path": [{"key": "status", "value": "취소"}], "offset": 0, "limit": 10}},
    )
    assert leaf["data"] and {row["status"] for row in leaf["data"]} == {"취소"}


def test_sorting(client, demo) -> None:
    payload = query(client, "orders", {"sorting": [{"id": "amount", "desc": True}], "pagination": PAGE})
    amounts = [row["amount"] for row in payload["data"]]
    assert amounts == sorted(amounts, reverse=True)
    assert amounts[0] == scalar(demo, "SELECT max(amount) FROM orders")

    by_name = query(client, "orders", {"sorting": [{"id": "customer.name", "desc": False}], "pagination": PAGE})
    names = [row["customer"]["name"] for row in by_name["data"]]
    assert names == sorted(names)


def test_paging(client) -> None:
    first = query(
        client, "orders", {"sorting": [{"id": "idx", "desc": False}], "pagination": {"pageIndex": 0, "pageSize": 50}}
    )
    second = query(
        client, "orders", {"sorting": [{"id": "idx", "desc": False}], "pagination": {"pageIndex": 1, "pageSize": 50}}
    )
    assert [r["idx"] for r in first["data"]] == list(range(1, 51))
    assert [r["idx"] for r in second["data"]] == list(range(51, 101))
    assert first["meta"]["total_count"] == second["meta"]["total_count"] == 30_000


def test_export_all_page_size(client) -> None:
    """'조건 전체 내보내기'(fetchAllRows)는 PAGE_SIZE_ALL 한 쪽으로 받는다 — 3만 건이 한 번에 온다."""
    everything = query(client, "orders", {"pagination": {"pageIndex": 0, "pageSize": 999999}})
    assert len(everything["data"]) == everything["meta"]["total_count"] == 30_000
    response = client.post("/orders/query", json={"pagination": {"pageIndex": 0, "pageSize": 1_000_000}})
    assert response.status_code == 400


def test_global_search_matches_client_fields(client) -> None:
    """서버 전역 검색이 클라이언트 모드 예제가 찾는 칸(채널 · 상태 포함)을 덮는다 — 두 모드가 같은 건수."""
    rows = client.get("/orders/all").json()

    def client_count(needle: str, fields: list[str]) -> int:
        def get(row: dict, path: str):
            for part in path.split("."):
                row = row.get(part) if isinstance(row, dict) else None
            return row

        return sum(1 for row in rows if any(needle in str(get(row, f) or "").lower() for f in fields))

    for needle, fields in (
        ("매장", ["order_no", "channel"]),
        ("취소", ["order_no", "customer.name", "status"]),
    ):
        served = query(client, "orders", {"globalFilter": needle, "pagination": PAGE})["meta"]["total_count"]
        assert 0 < served == client_count(needle, fields)


def test_debug_sql(client) -> None:
    body = {
        "columnFilters": [{"id": "customer.grade", "value": ["VIP"]}],
        "columnFilterFns": {"customer.grade": "inArray"},
        "pagination": {"pageIndex": 0, "pageSize": 5},
    }
    debug = query(client, "orders", body)["meta"]["debug"]
    assert debug["statements"] >= 2
    sql = debug["sql"]
    assert "FROM orders" in sql and "'VIP'" in sql
    # 값이 채워져 있다 — 자리표시자가 남지 않는다
    assert "?" not in sql
    assert "LIMIT 5" in sql


def test_all_rows(client) -> None:
    response = client.get("/orders/all", headers={"Accept-Encoding": "gzip"})
    assert response.status_code == 200
    assert response.headers["content-encoding"] == "gzip"
    rows = response.json()
    assert len(rows) == 30_000
    assert rows[0]["customer"]["idx"] and rows[0]["items"][0]["product"]["name"]

    plain = client.get("/customers/all", headers={"Accept-Encoding": "identity"})
    assert plain.headers.get("content-encoding") is None
    assert len(plain.json()) == 2_000


def test_all_rows_match_query_rows(client, demo) -> None:
    """클라이언트 모드(/all)와 서버 모드(/query)가 같은 행을 같은 모양 · 같은 기본 차례(idx 내림차순)로 낸다."""
    raw, packed = demo.all_rows_payload("orders")
    assert json.loads(gzip.decompress(packed)) == json.loads(raw)
    first = query(
        client, "orders", {"sorting": [{"id": "idx", "desc": True}], "pagination": {"pageIndex": 0, "pageSize": 3}}
    )["data"]
    assert json.loads(raw)[:3] == first


# ── 계산 열 — order_items 의 line_total(@computed_field, 단가 × 수량) ─────────────
# 문서 놀이터의 computed-columns/server-fields 예제가 두 모드에서 같은 값을 내는지의 서버 쪽.
# 클라이언트 모드는 /order_items/all 의 unit_price · quantity 로 accessorFn 이 같은 곱을 낸다.

LINE_TOTAL_SQL = "unit_price * quantity"


def test_order_items_row_shape(client) -> None:
    row = query(client, "order_items", {"pagination": {"pageIndex": 0, "pageSize": 1}})["data"][0]
    assert set(row) == {"idx", "order_idx", "product_idx", "product", "quantity", "unit_price", "line_total"}
    assert set(row["product"]) == {"idx", "name", "category"}
    assert row["line_total"] == row["unit_price"] * row["quantity"]


def test_line_total_filter_and_sort(client, demo) -> None:
    body = {
        "columnFilters": [{"id": "line_total", "value": 3_000_000}],
        "columnFilterFns": {"line_total": "greaterThanOrEqualTo"},
        "sorting": [{"id": "line_total", "desc": True}, {"id": "idx", "desc": False}],
        "pagination": {"pageIndex": 0, "pageSize": 5},
    }
    payload = query(client, "order_items", body)
    expected = scalar(demo, f"SELECT count(*) FROM order_items WHERE {LINE_TOTAL_SQL} >= 3000000")
    assert 0 < payload["meta"]["total_count"] == expected < 59_759
    with demo.engine.connect() as conn:
        top = conn.execute(
            text(
                f"SELECT idx, {LINE_TOTAL_SQL} FROM order_items WHERE {LINE_TOTAL_SQL} >= 3000000"
                f" ORDER BY {LINE_TOTAL_SQL} DESC, idx LIMIT 5"
            )
        ).all()
    assert [(row["idx"], row["line_total"]) for row in payload["data"]] == [tuple(r) for r in top]
    # 계산은 SQL 이 한다 — 파이썬이 3만 행을 읽어 거르지 않는다
    assert "order_items.unit_price, NULL), 0) * coalesce" in payload["meta"]["debug"]["sql"]


def test_line_total_aggregate_by_category(client, demo) -> None:
    body = {
        "grouping": ["product.category"],
        "groupExpansion": {"path": [], "offset": 0, "limit": 30},
        "aggregation": {"line_total": ["sum"]},
    }
    nodes = query(client, "order_items", body)["groups"]["nodes"]
    with demo.engine.connect() as conn:
        expected = dict(
            conn.execute(
                text(
                    "SELECT p.category, sum(i.unit_price * i.quantity)"
                    " FROM order_items i JOIN products p ON p.idx = i.product_idx GROUP BY p.category"
                )
            ).all()
        )
    assert {n["group_value"]: n["aggregates"]["line_total"]["sum"] for n in nodes} == expected
    assert sum(n["count"] for n in nodes) == scalar(demo, "SELECT count(*) FROM order_items")


def test_group_by_line_total(client, demo) -> None:
    body = {
        "grouping": ["line_total"],
        "groupExpansion": {"path": [], "offset": 0, "limit": 3},
        "sorting": [{"id": "line_total", "desc": True}],
        "aggregation": {"quantity": ["sum"]},
    }
    nodes = query(client, "order_items", body)["groups"]["nodes"]
    with demo.engine.connect() as conn:
        expected = [
            tuple(r)
            for r in conn.execute(
                text(f"SELECT {LINE_TOTAL_SQL} AS t, count(*) FROM order_items GROUP BY t ORDER BY t DESC LIMIT 3")
            )
        ]
    assert [(n["group_value"], n["count"]) for n in nodes] == expected


def test_line_total_all_rows_match_client_formula(client, demo) -> None:
    """/all 행의 line_total 은 클라이언트의 accessorFn(단가 × 수량)과 같고, /query 와 같은 모양이다."""
    raw, _ = demo.all_rows_payload("order_items")
    rows = json.loads(raw)
    assert len(rows) == scalar(demo, "SELECT count(*) FROM order_items")
    assert all(row["line_total"] == row["unit_price"] * row["quantity"] for row in rows)
    first = query(
        client,
        "order_items",
        {"sorting": [{"id": "idx", "desc": True}], "pagination": {"pageIndex": 0, "pageSize": 3}},
    )["data"]
    assert rows[:3] == first


def test_cors(client) -> None:
    for origin in ("https://kokotu0.github.io", "http://localhost:5173", "http://127.0.0.1:4173"):
        response = client.options("/orders/query", headers={"Origin": origin, "Access-Control-Request-Method": "POST"})
        assert response.headers.get("access-control-allow-origin") == origin
    other = client.options(
        "/orders/query", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"}
    )
    assert other.headers.get("access-control-allow-origin") is None


def test_paid_filter(client, demo) -> None:
    unpaid = query(
        client,
        "orders",
        {
            "columnFilters": [{"id": "paid", "value": False}],
            "columnFilterFns": {"paid": "equals"},
            "pagination": PAGE,
        },
    )
    assert 0 < unpaid["meta"]["total_count"] == scalar(demo, "SELECT count(*) FROM orders WHERE paid = 0") < 30_000
    assert {row["paid"] for row in unpaid["data"]} == {False}
    # 끝난 주문은 거의 다 입금됐다 — 시드가 상태를 보고 정한다
    done_paid = scalar(demo, "SELECT avg(paid) FROM orders WHERE status = '완료'")
    waiting_paid = scalar(demo, "SELECT avg(paid) FROM orders WHERE status = '대기'")
    assert done_paid > 0.9 > waiting_paid


def test_linear_filter_on_flat_product_idx(client, demo) -> None:
    """선형결합 필터의 대상 id 를 품목의 평평한 product_idx 에서 읽는다(서버 모드에서도)."""
    value = {
        "relation": "items",
        "mode": "contains",
        "terms": [{"target_idx": 95, "quantity": 3, "quantity_op": "gte"}],
        "target_fk": "product_idx",
        "quantity_field": "quantity",
    }
    payload = query(
        client,
        "orders",
        {
            "columnFilters": [{"id": "items", "value": value}],
            "columnFilterFns": {"items": "linearContains"},
            "pagination": PAGE,
        },
    )
    expected = scalar(
        demo, "SELECT count(DISTINCT order_idx) FROM order_items WHERE product_idx = 95 AND quantity >= 3"
    )
    assert 0 < payload["meta"]["total_count"] == expected
    for row in payload["data"]:
        assert any(i["product_idx"] == 95 and i["quantity"] >= 3 for i in row["items"])


def test_customer_paths_filter_and_sort(client, demo) -> None:
    body = {
        "columnFilters": [{"id": "customer.region", "value": ["제주"]}],
        "columnFilterFns": {"customer.region": "inArray"},
        "sorting": [{"id": "customer.name", "desc": True}],
        "pagination": PAGE,
    }
    payload = query(client, "orders", body)
    expected = scalar(
        demo, "SELECT count(*) FROM orders o JOIN customers c ON c.idx = o.customer_idx WHERE c.region = '제주'"
    )
    assert payload["meta"]["total_count"] == expected
    names = [row["customer"]["name"] for row in payload["data"]]
    assert {row["customer"]["region"] for row in payload["data"]} == {"제주"}
    assert names == sorted(names, reverse=True)


def test_numeric_virtual_columns_sort_and_filter_on_sqlite(client, demo) -> None:
    """숫자 가상 열의 SQL 이 SQLite 에서 돈다(정렬 · 필터 · 그룹)."""
    vc = {"vc_1": {"expr": "{amount} / {quantity}", "type": "number"}}
    ordered = query(
        client, "orders", {"virtualColumns": vc, "sorting": [{"id": "vc_1", "desc": True}], "pagination": PAGE}
    )
    values = [row["vc_1"] for row in ordered["data"]]
    assert values == sorted(values, reverse=True)
    assert values[0] == scalar(demo, "SELECT max(amount * 1.0 / quantity) FROM orders")

    filtered = query(
        client,
        "orders",
        {
            "virtualColumns": vc,
            "columnFilters": [{"id": "vc_1", "value": [50000, None]}],
            "columnFilterFns": {"vc_1": "betweenInclusive"},
            "pagination": PAGE,
        },
    )
    assert filtered["meta"]["total_count"] == scalar(
        demo, "SELECT count(*) FROM orders WHERE amount * 1.0 / quantity >= 50000"
    )

    month = {"vc_1": {"expr": "EXTRACT('month', {ordered_at})", "type": "number"}}
    grouped = query(
        client,
        "orders",
        {"virtualColumns": month, "grouping": ["vc_1"], "groupExpansion": {"path": [], "offset": 0, "limit": 20}},
    )
    assert sorted(n["group_value"] for n in grouped["groups"]["nodes"]) == list(range(1, 13))


def test_virtual_column_template_over_customer_path(client) -> None:
    vc = {"vc_2": {"expr": "{customer.name} / {channel}", "type": "string"}}
    payload = query(
        client, "orders", {"virtualColumns": vc, "sorting": [{"id": "vc_2", "desc": False}], "pagination": PAGE}
    )
    values = [row["vc_2"] for row in payload["data"]]
    assert values == sorted(values)
    assert all(row["vc_2"] == f"{row['customer']['name']} / {row['channel']}" for row in payload["data"])


def test_lookups(client, demo) -> None:
    regions = client.get("/lookups/regions")
    assert regions.status_code == 200 and regions.headers["cache-control"] == "public, max-age=3600"
    assert regions.json() == sorted(regions.json())
    assert len(regions.json()) == scalar(demo, "SELECT count(DISTINCT region) FROM customers") == 17

    categories = client.get("/lookups/categories").json()
    assert categories == sorted(categories) and len(categories) == 6

    books = client.get("/lookups/products", params={"category": "도서"}).json()
    assert len(books) == scalar(demo, "SELECT count(*) FROM products WHERE category = '도서'")
    assert {p["category"] for p in books} == {"도서"} and set(books[0]) == {"idx", "name", "category"}
    assert len(client.get("/lookups/products").json()) == 300

    jeju = client.get("/lookups/customers", params={"region": "제주"}).json()
    assert len(jeju) == scalar(demo, "SELECT count(*) FROM customers WHERE region = '제주'")
    assert {c["region"] for c in jeju} == {"제주"} and set(jeju[0]) == {"idx", "name", "grade", "region", "city"}

    found = client.get("/lookups/customers", params={"q": "민준", "limit": 3}).json()
    assert len(found) == 3 and all("민준" in c["name"] for c in found)
    # LIKE 의 와일드카드는 글자 그대로 찾는다
    assert client.get("/lookups/customers", params={"q": "%"}).json() == []
    assert len(client.get("/lookups/customers").json()) == 2_000
    assert client.get("/lookups/customers", params={"limit": 5000}).status_code == 422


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
