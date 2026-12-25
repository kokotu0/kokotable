"""공통 시험 묶음(tests/conformance/) — Python 서버 실행기.

modes 에 "server" 가 든 케이스를 씨앗 DB 위의 TableQuery 선언(examples/conformance/app.py)으로 돌려 기대값과 견준다.
SQLite 는 늘, PostgreSQL 은 KOKO_CONFORMANCE_PG_URL 이 있을 때 돈다(tests/conformance/conformance-pg.sh 가 띄워 넘긴다).
비교 규칙은 tests/conformance/compare.mjs 와 같다(README '비교') — 두 실행기가 같은 기대값에 묶여 있다.
"""

from __future__ import annotations

import json
import math
import os
from datetime import datetime
from typing import Any, Dict, List

import pytest
from pydantic import TypeAdapter
from sqlmodel import Session, select

from examples.conformance.app import CONFORMANCE, REPO_ROOT, TABLES, Order, OrderRow, database_engine, load_seed, sqlite_engine
from kokotable_server import ColumnSpec, GroupAggregation, HTTPException, PivotSpec, SourceRequest, TableQuery, TableRequest, response_to_json
from kokotable_server.fastapi import QueryBody
from kokotable_server.query.filters.date import set_now

PG_URL = os.environ.get("KOKO_CONFORMANCE_PG_URL")


def _load_cases() -> List[Dict[str, Any]]:
    cases = []
    for path in sorted((CONFORMANCE / "cases").glob("*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        for case in doc["cases"]:
            request = case.get("request")
            if "requestRef" in case:
                request = json.loads((REPO_ROOT / case["requestRef"]).read_text(encoding="utf-8"))["request"]
            cases.append({**case, "area": path.stem, "request": request or {}})
    return cases


QUERY_BODY = TypeAdapter(QueryBody)
SERVER_CASES = [case for case in _load_cases() if "server" in case["modes"]]


# ── 비교 (compare.mjs 와 같은 규칙) ──────────────────────────────


def same_value(expected: Any, actual: Any) -> bool:
    if isinstance(expected, bool) or isinstance(actual, bool):
        return type(expected) is type(actual) and expected == actual
    if isinstance(expected, (int, float)) and isinstance(actual, (int, float)):
        return math.isclose(expected, actual, rel_tol=1e-9, abs_tol=1e-9)
    if isinstance(expected, list) and isinstance(actual, list):
        return len(expected) == len(actual) and all(same_value(e, a) for e, a in zip(expected, actual))
    if isinstance(expected, dict) and isinstance(actual, dict):
        return expected.keys() == actual.keys() and all(same_value(expected[k], actual[k]) for k in expected)
    return expected == actual


def is_ordered(case: dict) -> bool:
    if isinstance(case["expect"].get("ordered"), bool):
        return case["expect"]["ordered"]
    return bool(case["request"].get("sorting"))


def axis_name(axis: dict) -> str:
    transform = axis.get("transform") or "none"
    return axis.get("alias") or (axis["source"] if transform == "none" else f"{axis['source']}_{transform}")


def compare(case: dict, actual: dict) -> List[str]:
    expect = case["expect"]
    if "error" in expect:
        if "error" not in actual:
            return [f"오류 {expect['error']['status']} 를 기대했는데 성공했다 (ids {actual.get('ids')})"]
        problems = []
        if actual["error"]["status"] != expect["error"]["status"]:
            problems.append(f"오류 상태: 기대 {expect['error']['status']} · 받음 {actual['error']['status']}")
        detail = str(actual["error"]["detail"])
        if "detail" in expect["error"] and detail != expect["error"]["detail"]:
            problems.append(f"오류 문구: 기대 {expect['error']['detail']!r} · 받음 {detail!r}")
        if "detailPrefix" in expect["error"] and not detail.startswith(expect["error"]["detailPrefix"]):
            problems.append(f"오류 문구: 기대 앞부분 {expect['error']['detailPrefix']!r} · 받음 {detail!r}")
        if "detailContains" in expect["error"] and expect["error"]["detailContains"] not in detail:
            problems.append(f"오류 문구: 기대 포함 {expect['error']['detailContains']!r} · 받음 {detail!r}")
        return problems
    if "error" in actual:
        return [f"오류가 났다: {actual['error']}"]
    problems = []
    if "ids" in expect:
        want, got = expect["ids"], actual["ids"]
        if not is_ordered(case):
            want, got = sorted(want), sorted(got)
        if want != got:
            problems.append(f"ids: 기대 {want} · 받음 {got}")
    if "rowCount" in expect and expect["rowCount"] != actual.get("rowCount"):
        problems.append(f"rowCount: 기대 {expect['rowCount']} · 받음 {actual.get('rowCount')}")
    if "globalFilterFields" in expect:
        got_fields = actual.get("globalFilterFields")
        if not isinstance(got_fields, list) or sorted(expect["globalFilterFields"]) != sorted(got_fields):
            problems.append(f"globalFilterFields: 기대 {expect['globalFilterFields']} · 받음 {got_fields}")
    for want in expect.get("rows", []):
        got = next((row for row in actual.get("rows") or [] if row.get("idx") == want["idx"]), None)
        if got is None:
            problems.append(f"rows: idx={want['idx']} 행이 없다")
            continue
        for key, value in want.items():
            if not same_value(value, got.get(key)):
                problems.append(f"rows[idx={want['idx']}].{key}: 기대 {value!r} · 받음 {got.get(key)!r}")
    if "groups" in expect:
        got_groups = actual.get("groups")
        if got_groups is None or len(got_groups) != len(expect["groups"]):
            problems.append(f"groups: 기대 {[g['value'] for g in expect['groups']]} · 받음 {got_groups}")
        else:
            for i, (want, got) in enumerate(zip(expect["groups"], got_groups)):
                if not same_value(want["value"], got["value"]) or want["count"] != got["count"]:
                    problems.append(f"groups[{i}]: 기대 {want['value']!r}×{want['count']} · 받음 {got['value']!r}×{got['count']}")
                if "aggregates" in want and not same_value(want["aggregates"], got.get("aggregates") or {}):
                    problems.append(f"groups[{i}].aggregates: 기대 {want['aggregates']} · 받음 {got.get('aggregates')}")
    if "pivot" in expect:
        key = lambda dims: json.dumps(sorted(dims.items(), key=lambda kv: kv[0]), ensure_ascii=False)  # noqa: E731
        by_dims = {key(fact["dims"]): fact for fact in actual.get("pivot") or []}
        if len(by_dims) != len(expect["pivot"]):
            problems.append(f"pivot: 칸 수 기대 {len(expect['pivot'])} · 받음 {len(by_dims)}")
        for want in expect["pivot"]:
            got = by_dims.get(key(want["dims"]))
            if got is None:
                problems.append(f"pivot: 칸 {want['dims']} 이 없다")
                continue
            for value_key, value in want["values"].items():
                if not same_value(value, got["values"].get(value_key)):
                    problems.append(f"pivot {want['dims']} {value_key}: 기대 {value} · 받음 {got['values'].get(value_key)}")
        if expect.get("ordered"):
            axes = [axis_name(axis) for axis in case["pivot"]["axes"][0]]
            want, got = (
                list(dict.fromkeys(json.dumps([fact["dims"].get(name) for name in axes], ensure_ascii=False) for fact in facts))
                for facts in (expect["pivot"], actual.get("pivot") or [])
            )
            if want != got:
                problems.append(f"피벗 행 순서: 기대 {want} · 받음 {got}")
    return problems


# ── 실행 ──────────────────────────────


def run_case(engine, case: dict) -> dict:
    table = TABLES[case["table"]]
    with Session(engine) as session:
        try:
            if "pivot" in case:
                source = SourceRequest.model_validate(case["request"]) if case["request"] else None
                result = table.pivot(session, PivotSpec.model_validate(case["pivot"]), source).model_dump(mode="json")
                return {"pivot": [{"dims": fact["dim_values"], "values": fact["values"]} for fact in result["facts"]]}
            # 라우터가 본문을 읽는 그 타입으로 읽는다 — 형식 오류의 상태까지 라우터의 답이다
            body = response_to_json(table.run(session, QUERY_BODY.validate_python(case["request"])))
        except HTTPException as exc:
            return {"error": {"status": exc.status_code, "detail": exc.detail}}
    nodes = (body.get("groups") or {}).get("nodes")
    return {
        "ids": [row.get("idx") for row in body["data"]],
        "rowCount": body["meta"]["total_count"],
        "globalFilterFields": body["meta"].get("globalFilterFields"),
        "rows": body["data"],
        "groups": None
        if nodes is None
        else [{"value": n["group_value"], "count": n["count"], "aggregates": n.get("aggregates") or {}} for n in nodes],
    }


@pytest.fixture(scope="module", autouse=True)
def fixed_now():
    set_now(lambda: datetime(2026, 2, 15, 12))
    yield
    set_now(None)


@pytest.fixture(scope="module")
def sqlite_seeded():
    engine = load_seed(sqlite_engine())
    yield engine
    engine.dispose()


@pytest.fixture(scope="module")
def sqlite_empty():
    engine = load_seed(sqlite_engine(), with_rows=False)
    yield engine
    engine.dispose()


@pytest.fixture(scope="module")
def postgres_seeded():
    if not PG_URL:
        pytest.skip("KOKO_CONFORMANCE_PG_URL 이 없다 — tests/conformance/conformance-pg.sh 가 Postgres 를 띄워 넘긴다")
    # pytest -n 의 일꾼마다 제 스키마 — 한 DB 를 여럿이 동시에 지우고 채우면 씨앗이 겹친다
    schema = "conformance_" + os.environ.get("PYTEST_XDIST_WORKER", "main")
    admin = database_engine(PG_URL)
    with admin.begin() as conn:
        conn.exec_driver_sql(f"DROP SCHEMA IF EXISTS {schema} CASCADE")
        conn.exec_driver_sql(f"CREATE SCHEMA {schema}")
    engine = database_engine(PG_URL, connect_args={"options": f"-csearch_path={schema}"})
    load_seed(engine)
    yield engine
    engine.dispose()
    with admin.begin() as conn:
        conn.exec_driver_sql(f"DROP SCHEMA IF EXISTS {schema} CASCADE")
    admin.dispose()


def _ids(cases: List[dict]) -> List[str]:
    return [f"{c['area']}/{c['case']}" for c in cases]


@pytest.mark.parametrize("case", SERVER_CASES, ids=_ids(SERVER_CASES))
def test_sqlite(sqlite_seeded, case: dict) -> None:
    assert compare(case, run_case(sqlite_seeded, case)) == []


ERROR_CASES = [case for case in SERVER_CASES if "error" in case["expect"] and "pivot" not in case]


@pytest.mark.parametrize("case", ERROR_CASES, ids=_ids(ERROR_CASES))
def test_error_does_not_depend_on_rows(sqlite_empty, case: dict) -> None:
    # 400 은 요청만 보고 낸다 — 행이 없는 DB 에서도 같은 오류여야 한다
    assert compare(case, run_case(sqlite_empty, case)) == []


@pytest.mark.parametrize("case", SERVER_CASES, ids=_ids(SERVER_CASES))
def test_postgres(postgres_seeded, case: dict) -> None:
    assert compare(case, run_case(postgres_seeded, case)) == []


@pytest.mark.parametrize("axis", [{}, {"transform": "none"}, {"transform": "none", "alias": ""}, {"alias": "이름"}, {"transform": "month"}])
def test_compare_sees_reversed_pivot_rows(axis: dict) -> None:
    axis = {"source": "a", **axis}
    name = ColumnSpec.model_validate(axis).result_name
    facts = [{"dims": {name: value}, "values": {}} for value in (1, 2)]
    case = {"pivot": {"axes": [[axis], []]}, "expect": {"pivot": facts, "ordered": True}}
    assert compare(case, {"pivot": facts}) == []
    assert len(compare(case, {"pivot": facts[::-1]})) == 1


def test_case_count_is_not_trivial() -> None:
    # 케이스 파일을 못 읽어 0건으로 '통과' 하는 것을 막는다
    assert len(SERVER_CASES) >= 150


@pytest.mark.parametrize("database", ["sqlite_seeded", "postgres_seeded"])
def test_custom_group_values(database, request):
    engine = request.getfixturevalue(database)
    table = TableQuery(
        select(Order),
        response=OrderRow,
        aggregations=[
            GroupAggregation("paidCount", {"boolean"}, lambda values: sum(v is True for v in values)),
            GroupAggregation("missing", {"boolean", "datetime"}, lambda values: values.count(None)),
            GroupAggregation("firstTime", {"datetime"}, lambda values: min(v for v in values if v is not None)),
        ],
    )
    query = TableRequest(
        grouping=["status"],
        aggregation={"paid": ["paidCount", "missing"], "planned_process_date": ["firstTime", "missing"]},
    )
    with Session(engine) as session:
        nodes = table.run(session, query, where=Order.status == "완료").groups.nodes
        assert len(nodes) == 1
        assert nodes[0].aggregates == {
            "paid": {"paidCount": 3, "missing": 2},
            "planned_process_date": {"firstTime": "2026-01-11T09:00:00", "missing": 3},
        }


@pytest.mark.parametrize("database", ["sqlite_seeded", "postgres_seeded"])
def test_values_reach_the_database_as_the_column_type(database, request) -> None:
    """PostgreSQL 은 `integer = varchar` · `date = varchar` 를 견주지 못해 500 이었다."""
    engine = request.getfixturevalue(database)
    with Session(engine) as session:
        for value, expected in [("1500", [1, 6, 13]), (1500, [1, 6, 13]), ("abc", []), ("", []), (True, [])]:
            path = {"path": [{"key": "amount", "value": value}], "offset": 0, "limit": 10}
            query = {"grouping": ["amount"], "groupExpansion": path, "sorting": [{"id": "idx", "desc": False}]}
            assert [row.idx for row in TABLES["orders"].run(session, TableRequest.model_validate(query)).data] == expected
        for axis, value, first in [
            ({"source": "created_at", "transform": "date"}, "2026-01-20", "부산"),
            ({"source": "created_at", "transform": "month"}, 3, "대구"),
            ({"source": "amount", "transform": "range_10k"}, "10000", "서울"),
        ]:
            spec = {
                "axes": [[{"source": "region"}], [axis]],
                "values": [{"agg": "SUM", "source": "amount"}],
                "sort": {"value": "amount", "column": {f"{axis['source']}_{axis['transform']}": value}},
                "group_pagination": {"enabled": True, "page_size": 1},
            }
            facts = TABLES["orders"].pivot(session, PivotSpec.model_validate(spec)).facts
            assert {fact.dim_values["region"] for fact in facts} == {first}
