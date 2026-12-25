"""문서가 보여 주는 저장 예제(`examples/edit_app.py`)와 그 글(`guides/records.md`)의 코드가 그대로 돈다."""

import json
import re
from pathlib import Path

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("httpx")

from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture(scope="module", autouse=True)
def app(tmp_path_factory: pytest.TempPathFactory):
    with pytest.MonkeyPatch.context() as patch:
        patch.chdir(tmp_path_factory.mktemp("edit"))  # 예제가 여기에 orders.db 를 만든다
        from examples import edit_app

        yield edit_app.app
        edit_app.engine.dispose()


def test_the_requests_of_an_editable_table(app) -> None:
    client = TestClient(app)
    url = "/api/orders/1"

    def lines() -> list:
        return [(line["idx"], line["product"], line["qty"]) for line in client.get(url).json()["lines"]]

    # 등록
    body = {"order_no": "ORD-1", "lines": [{"product": "의자", "qty": 2}, {"product": "책상"}]}
    created = client.post("/api/orders", json=body)
    assert (created.status_code, created.json()) == (200, 1)
    first = client.get(url).json()
    assert set(first) == {"idx", "order_no", "memo", "version", "lines"}
    assert (first["version"], lines()) == (1, [(1, "의자", 2), (2, "책상", 1)])

    # 칸 하나, 줄 하나
    assert client.patch(url, json={"memo": "급함"}).status_code == 200
    assert client.patch(url, params={"version": 2}, json={"lines": [{"idx": 2, "deleted": True}]}).status_code == 200
    assert (client.get(url).json()["memo"], lines()) == ("급함", [(1, "의자", 2)])

    # 통째로
    whole = {"order_no": "ORD-1", "lines": [{"idx": 1, "product": "의자", "qty": 5}, {"product": "선반"}]}
    assert client.put(url, params={"version": 3}, json=whole).status_code == 200
    assert (client.get(url).json()["memo"], lines()) == (None, [(1, "의자", 5), (3, "선반", 1)])

    # 삭제와 복원
    assert client.delete(url, params={"version": 4}).status_code == 200
    assert client.get(url).status_code == 404
    assert client.post(f"{url}/restore").status_code == 200
    assert len(lines()) == 2

    # 거절. 화면은 detail 을 그대로 보여 줄 수 있다
    stale = client.patch(url, params={"version": 1}, json={"memo": "x"})
    assert stale.status_code == 409 and stale.json()["detail"].startswith("다른 사람이 먼저 고쳤습니다")
    assert client.post("/api/orders", json={"order_no": "ORD-1"}).status_code == 409
    nothing = client.patch(url, json={})
    assert (nothing.status_code, nothing.json()["detail"]) == (400, "고칠 칸이 없습니다")
    # 입력 모델에 없는 칸은 버리지 않고 거절한다. 본문에 넣은 판을 버리면 막혔다고 믿고 남의 저장을 덮어쓴다
    before = client.get(url).json()
    for method, path, unknown in (
        ("PATCH", url, {"memo": "x", "version": 1}),
        ("PATCH", url, {"customer.name": "x"}),
        ("PATCH", url, {"lines": [{"idx": 1, "price": 9}]}),
        ("PUT", f"{url}?version={before['version']}", {**whole, "version": 1}),
        ("POST", "/api/orders", {"order_no": "ORD-2", "tenant_idx": 9}),
    ):
        refused = client.request(method, path, json=unknown)
        assert (refused.status_code, refused.json()["detail"][0]["type"]) == (422, "extra_forbidden")
    assert client.get(url).json() == before
    for refused in (
        client.get(url, headers={"x-tenant": "2"}),
        client.patch(url, headers={"x-tenant": "2"}, json={"memo": "x"}),
        client.delete(url, headers={"x-tenant": "2"}),
    ):
        assert refused.status_code == 404


def test_each_session_of_the_example_has_its_own_transaction() -> None:
    from sqlmodel import Session

    from examples.edit_app import Order, OrderPatch, engine, records

    with Session(engine) as session:
        session.add_all([Order(idx=idx, order_no=f"T-{idx}", tenant_idx=7) for idx in (71, 72)])
        session.commit()
    with Session(engine) as first, Session(engine) as second:
        records.patch(first, 71, OrderPatch(memo="취소할 것"))
        second.get(Order, 72)
        second.commit()
        first.rollback()
    with Session(engine) as session:
        assert records.get(session, 71).memo is None


def test_the_rest_of_the_page_runs_too(monkeypatch) -> None:
    from fastapi import HTTPException
    from sqlmodel import Session, delete

    from examples import edit_app
    from kokotable_server import Records

    page = (Path(__file__).parents[3] / "demo-site/docs/guides/records.md").read_text(encoding="utf-8")
    names = {**vars(edit_app)}
    for code in re.findall(r"^```python\n(.*?)^```", page, re.M | re.S):  # `file=` 블록은 npm run typecheck 가 원본과 견준다
        exec(code, names)
    client = TestClient(edit_app.app)

    with Session(edit_app.engine) as session:
        session.exec(delete(edit_app.OrderLine))
        session.exec(delete(edit_app.Order))
        session.commit()
    created, patched = (json.loads(body) for body in re.findall(r"-d '(.*?)'", page))
    shown = [json.loads(body) for body in re.findall(r"^```json\n(.*?)^```", page, re.M | re.S)]
    assert client.post("/api/orders", json=created).json() == 1
    assert client.get("/api/orders/1").json() == shown[0]
    assert client.patch("/api/orders/1?version=1", json=patched).status_code == 200
    assert client.get("/api/orders/1").json() == shown[1]
    assert client.patch("/api/orders/1?version=1", json=patched).status_code == 409
    assert client.post("/api/orders/query", json={}).json()["data"] == [shown[1]]

    names["Tag"].metadata.create_all(edit_app.engine, tables=[names["Tag"].__table__])
    with Session(edit_app.engine) as session:
        names["records"].patch(session, 1, edit_app.OrderPatch(memo="마감"))
        with pytest.raises(HTTPException, match="마감한 주문"):
            names["records"].patch(session, 1, edit_app.OrderPatch(memo="x"))
        assert type(names["records"]) is not Records
        session.rollback()

        # 확인한 뒤 저장하기 전에 다른 사람이 마감한다
        edit_app.records.patch(session, 1, edit_app.OrderPatch(memo="열림"))
        session.commit()
        read = Records.get

        def closed_after_reading(self, *args, **options):
            row = read(self, *args, **options)
            with Session(edit_app.engine) as other:
                edit_app.records.patch(other, 1, edit_app.OrderPatch(memo="마감"))
                other.commit()
            return row

        with monkeypatch.context() as patch, pytest.raises(HTTPException) as late:
            patch.setattr(Records, "get", closed_after_reading)
            names["records"].patch(session, 1, edit_app.OrderPatch(memo="x"))
        assert late.value.status_code == 409
        session.rollback()
        assert read(edit_app.records, session, 1).memo == "마감"

    with names["engine"].connect() as connection:  # 저장점을 쓰는 앱의 연결
        assert connection.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1
    names["engine"].dispose()

    with Session(edit_app.engine) as session:
        session.add(names["Tag"](idx=1, name="가"))
        names["tags"].delete(session, 1)  # 번호를 다시 쓰지 않는 테이블이라 지울 수 있다
