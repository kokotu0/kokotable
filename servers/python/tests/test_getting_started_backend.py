"""서버에 연결하기(guides/server-quickstart.md) 3절의 백엔드 한 파일(`# app.py` 블록)을 글에서 그대로 떼어 띄운다.

독자는 그 블록을 복사해 `uvicorn app:app` 으로 띄운다 — 블록이 지금 서버 API 와 어긋나면 여기서 막힌다.
SQLModel 의 전역 등록부(`customer` · `order` 표)가 다른 시험과 섞이지 않게 따로 띄운 파이썬에서 돌린다.
"""

from __future__ import annotations

import re
import subprocess
import sys
import textwrap
from pathlib import Path

import pytest

from .conftest import needs_utc_datetime

pytest.importorskip("fastapi")
pytest.importorskip("httpx")

ROOT = Path(__file__).resolve().parents[3]
SERVER = ROOT / "servers" / "python"


def failure(stderr: str) -> str:
    """긴 SQL 파라미터 덤프 대신 예외 줄과 마지막 traceback 만"""
    lines = [
        line[:400]
        for line in stderr.splitlines()
        if "Error" in line or line.startswith(("Traceback", '  File "<string>"'))
    ]
    return "\n".join(lines[-20:]) or stderr[-2000:]


def app_block() -> str:
    text = (ROOT / "demo-site" / "docs" / "guides" / "server-quickstart.md").read_text(encoding="utf-8")
    m = re.search(r"^```python\n(# app\.py[^\n]*\n.*?)^```", text, re.S | re.M)
    assert m, "서버에 연결하기에 `# app.py` 로 시작하는 python 블록이 없다"
    return m.group(1)


@needs_utc_datetime
def test_getting_started_backend_runs() -> None:
    check = textwrap.dedent(
        """
        from fastapi.testclient import TestClient

        client = TestClient(app)
        res = client.post("/api/orders/query", json={
            "pagination": {"pageIndex": 0, "pageSize": 2},
            "sorting": [{"id": "amount", "desc": True}],
            "columnFilters": [{"id": "customer.grade", "value": ["VIP"]}],
            "columnFilterFns": {"customer.grade": "inArray"},
        })
        assert res.status_code == 200, res.text
        out = res.json()
        assert out["meta"]["total_count"] == 20, out["meta"]
        row = out["data"][0]
        assert set(row) == {"idx", "order_no", "status", "amount", "ordered_at", "customer"}, row
        assert row["customer"]["grade"] == "VIP" and row["amount"] == 290000, row
        bad = client.post("/api/orders/query", json={"sorting": [{"id": "customer_idx", "desc": False}]})
        assert bad.status_code == 400, bad.text
        """
    )
    res = subprocess.run(
        [sys.executable, "-c", app_block() + "\n" + check],
        cwd=SERVER,
        capture_output=True,
        text=True,
        timeout=120,
    )
    assert res.returncode == 0, failure(res.stderr)


def pivot_block() -> str:
    text = (ROOT / "demo-site" / "docs" / "guides" / "pivot-server.md").read_text(encoding="utf-8")
    m = re.search(r"^```python\n(# app\.py[^\n]*\n.*?)^```", text, re.S | re.M)
    assert m, "서버 피벗 안내서(pivot-server.md)에 `# app.py` 로 시작하는 python 블록이 없다"
    return m.group(1)


@needs_utc_datetime
def test_pivot_guide_backend_runs_on_the_getting_started_app() -> None:
    """서버 피벗 안내서의 '양쪽 잇기' 경로를 서버에 연결하기 앱에 더해, 프론트가 보내는 본문({ spec, request })을 받는다."""
    check = textwrap.dedent(
        """
        from fastapi.testclient import TestClient

        client = TestClient(app)
        body = {
            "spec": {
                "axes": [[{"source": "status"}], [{"source": "ordered_at", "transform": "month"}]],
                "values": [{"agg": "SUM", "source": "amount"}],
                "max_pivot_values": 24,
            },
            "request": {
                "columnFilters": [{"id": "customer.grade", "value": ["VIP"]}],
                "columnFilterFns": {"customer.grade": "inArray"},
                "pagination": {"pageIndex": 0, "pageSize": 10},
                "sorting": [{"id": "amount", "desc": True}],
            },
        }
        res = client.post("/api/orders/pivot", json=body)
        assert res.status_code == 200, res.text
        out = res.json()
        assert out["total_source_rows"] == 20, out.get("total_source_rows")
        # 축 이름은 서버의 result_name(변환이 붙으면 ordered_at_month) — 프론트 axisKeyOf 와 같다
        assert [d["transform"] for d in out["dimensions"]] == ["none", "month"], out["dimensions"]
        assert {v["raw"] for v in out["dimensions"][0]["values"]} == {"대기", "진행", "완료", "취소"}
        assert out["facts"] and all("amount@@SUM" in f["values"] for f in out["facts"]), out["facts"][:2]
        """
    )
    res = subprocess.run(
        [sys.executable, "-c", app_block() + "\n" + pivot_block() + "\n" + check],
        cwd=SERVER,
        capture_output=True,
        text=True,
        timeout=120,
    )
    assert res.returncode == 0, failure(res.stderr)


#: 개념 글마다 코드를 모두 이어 붙인 뒤 더 확인할 것 — 글이 함수로만 적고 부르지 않는 것
CONCEPT_CHECKS = {
    "server-concepts": """
        from pydantic import ValidationError

        done = {"columnFilters": [{"id": "status", "value": "완료"}], "columnFilterFns": {"status": "equals"}}
        request = TableRequest.model_validate(done)
        assert TableRequest.model_validate(shown[0]).pagination.pageSize == 2
        assert first_page(request).meta.total_count == 8
        assert total_amount(request) == sum(i * 10000 for i in range(1, 31) if i % 4 == 2)
        assert sales_by_grade(request).total_source_rows == 8
        with Session(engine) as session:
            assert len(session.exec(find_orders("완료", 200000, True)).all()) == 3
            assert len(session.exec(select(Order).where(orders_of(2))).all()) == 10
            change_status(session, 1, StatusIn(status="완료"))
        try:
            StatusIn(status="이상한 값")
            raise AssertionError("목록이 내보내지 못하는 값을 저장할 수 있다")
        except ValidationError:
            pass
        assert first_page(request).meta.total_count == 9
        # select 에는 행 범위도 response 도 들어가지 않는다
        narrow = TableQuery(select(Order), request=OrderRow, response=StatusIn)
        assert "customer_idx" in narrow.select(None).subquery().c
    """,
    "table-query": """
        with Session(engine) as session:
            assert active_orders.run(session).meta.total_count == 23
        missing = client.post("/api/summaries/query", json={"sorting": [{"id": "nope", "desc": True}]}).json()
        assert missing["detail"].replace("nope", "amount") == shown[-1]["detail"]
        # request 에만 있는 열도 묶으면 값이 나온다
        by_date = {"grouping": ["ordered_at"], "groupExpansion": {"path": [], "offset": 0, "limit": 1}}
        assert client.post("/api/summaries/query", json=by_date).json()["groups"]["nodes"][0]["group_value"]
        # 식 열로는 행마다 읽는다
        formula = {"virtualColumns": {"when": {"expr": "{ordered_at}", "type": "string"}}, "pagination": {"pageIndex": 0, "pageSize": 1}}
        assert client.post("/api/summaries/query", json=formula).json()["data"][0]["when"]
        # 이름이 테이블의 열과 겹칠 때만 거절해서, 열이 있다는 것은 드러난다
        named = lambda name: client.post("/api/summaries/query", json={"virtualColumns": {name: {"expr": "1", "type": "number"}}})
        assert (named("customer_idx").status_code, named("nope").status_code) == (400, 200)
        hiding = TableQuery(select(Order), response=OrderSummary)
        with Session(engine) as session:
            by_customer = TableRequest.model_validate({**by_date, "grouping": ["customer_idx"]})
            assert hiding.run(session, by_customer).groups.nodes[0].group_value == 1
            result = orders.run(session)
            assert result.data[0].customer_idx and "customer_idx" not in response_to_json(result)["data"][0]
            assert len(session.exec(orders.select()).all()) == 10
            assert len(session.exec(orders.select(paginate=False)).all()) == 30
        opened = TableQuery(select(Order))
        with Session(engine) as session:
            assert "customer_idx" in response_to_json(opened.run(session))["data"][0]
    """,
    "row-scope": """
        # 앞 글까지 차례로 따라 한 앱에 범위 없는 주소가 남지 않는다
        routes = {(path, method) for path, item in app.openapi()["paths"].items() for method in item}
        assert {path for path, _ in routes} == {"/api/orders/pivot", "/api/orders/query"}, routes
        for path, method in routes:
            body = {"json": {"spec": SPEC} if path.endswith("pivot") else {}} if method == "post" else {}
            res = client.request(method, path, **body)
            assert res.status_code == 422 and "x-customer" in res.text, (path, method, res.text)
        with Session(engine) as session:
            assert orders.run(session, where=orders_of_grade("VIP")).meta.total_count == 20
            assert orders.pivot(session, PivotSpec.model_validate(SPEC), where=orders_of_grade("VIP")).total_source_rows == 20
            joined = TableQuery(select(Order).join(Order.customer))
            assert joined.run(session, where=Customer.grade == "VIP").meta.total_count == 20
            try:
                orders.run(session, where=Customer.grade == "VIP")
                raise AssertionError("이어지지 않은 테이블의 조건이 받아들여졌다")
            except ValueError:
                pass
            # 고객을 request 에만 두어도 묶으면 이름이 나온다
            listed = TableQuery(select(Order), request=OrderRow, response=OrderSummary)
            by_name = {"grouping": ["customer.name"], "groupExpansion": {"path": [], "offset": 0, "limit": 9}}
            names = listed.run(session, TableRequest.model_validate(by_name), where=my_orders(1)).groups.nodes
            assert [node.group_value for node in names] == ["김하늘"]
        pivot = client.post("/api/orders/pivot", json={"spec": SPEC}, headers={"x-customer": "2"})
        assert pivot.json()["total_source_rows"] == 10, pivot.text
        assert visible_orders(0) is ALL_ROWS
        assert client.post("/api/orders/query", json={}).status_code == 422
        try:
            table_query_router(orders, get_session)
            raise AssertionError("scope 없이 라우터가 만들어졌다")
        except TypeError:
            pass
        broken = FastAPI()
        broken.include_router(table_query_router(orders, get_session, scope=lambda: None))
        assert TestClient(broken, raise_server_exceptions=False).post("/query", json={}).status_code == 500
    """,
}


@needs_utc_datetime
@pytest.mark.parametrize("name", CONCEPT_CHECKS)
def test_concept_pages_run_on_the_quickstart_app(name: str) -> None:
    """서버 이해하기의 글은 `app.py` 에 이어진다 — 코드가 돌고, curl 의 답이 글에 적힌 것과 같은지 본다."""
    page = (ROOT / "demo-site/docs/guides" / f"{name}.md").read_text(encoding="utf-8")
    app = app_block()
    if name == "row-scope":  # TableQuery 글까지 따라 한 앱에서, 글이 지우라고 한 주소를 지운다
        before = (ROOT / "demo-site/docs/guides/table-query.md").read_text(encoding="utf-8")
        app += "\n" + "\n".join(re.findall(r"^```python\n(.*?)^```", before, re.S | re.M))
        for prefix in ("/api/orders", "/api/summaries"):
            assert prefix in page
            app, removed = re.subn(rf'^app\.include_router\(.*prefix="{prefix}".*\n', "", app, flags=re.M)
            assert removed == 1, prefix
    blocks = "\n".join(re.findall(r"^```python\n(.*?)^```", page, re.S | re.M))
    calls = re.findall(r"^```bash\n(curl .*?)^```\n(?:(?!```).)*?^```json\n(.*?)^```", page, re.S | re.M)
    shown = re.findall(r"^```json\n(.*?)^```", page, re.S | re.M)
    check = textwrap.dedent("""
        import json, re
        from fastapi.testclient import TestClient
        from kokotable_server import TableRequest, response_to_json

        client = TestClient(app)
        SPEC = {"axes": [[{"source": "status"}], []], "values": [{"source": "amount", "agg": "SUM"}]}

        def same(expected, actual):
            # 글은 응답에서 필요한 필드만 옮긴다. 목록의 길이는 같아야 한다
            if isinstance(expected, dict):
                return all(key in actual and same(value, actual[key]) for key, value in expected.items())
            if isinstance(expected, list):
                return len(expected) == len(actual) and all(map(same, expected, actual))
            return expected == actual

        for command, answer in calls:
            path = re.search(r"localhost:8000(\\S+)", command)[1]
            headers = dict(h.split(": ") for h in re.findall(r"-H '(.*?)'", command))
            got = client.post(path, content=re.search(r"-d '(.*)'", command)[1].encode(), headers=headers).json()
            assert same(json.loads(answer), got), got
        shown = [json.loads(text) for text in shown]
    """)
    source = "\n".join(
        [app, blocks, f"calls = {calls!r}\nshown = {shown!r}", check, textwrap.dedent(CONCEPT_CHECKS[name])]
    )
    res = subprocess.run([sys.executable, "-c", source], cwd=SERVER, capture_output=True, text=True, timeout=120)
    assert res.returncode == 0, failure(res.stderr)
    if name != "server-concepts":
        assert len(calls) == 2
