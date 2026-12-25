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
