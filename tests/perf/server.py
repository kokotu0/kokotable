"""임시 공통 시험 서버에 주문 3만 건을 넣고 HTTP 왕복과 SQL 비용을 구분한다."""

import hashlib
from http.client import HTTPConnection
import json
import os
import re
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
from contextlib import closing
from pathlib import Path
from statistics import median

import psycopg

ROUNDS = int(os.getenv("PERF_ROUNDS", "7"))
PROFILE = os.getenv("PERF_RUST_PROFILE", "debug")
PIVOT = {"axes": [[{"source": "region"}], [{"source": "status"}]], "values": [{"source": "amount", "agg": "SUM"}]}
PAGE = {"pagination": {"pageIndex": 100, "pageSize": 50}}
CASES = {
    "page": PAGE,
    "filterSort": {
        **PAGE,
        "columnFilters": [{"id": "amount", "value": 7500}],
        "columnFilterFns": {"amount": "greaterThanOrEqualTo"},
        "sorting": [{"id": "amount", "desc": True}, {"id": "idx", "desc": True}],
    },
    "p90": {"grouping": ["status"], "aggregation": {"amount": ["p90", "sum"]}},
    "expand": {"grouping": ["status"], "groupExpansion": {"path": [{"key": "status", "value": "완료"}], "offset": 0, "limit": 50}},
    "pivot": {"request": {}, "spec": PIVOT},
    "pivotSort": {"request": {}, "spec": {**PIVOT, "sort": {"value": "amount", "agg": "SUM", "direction": "desc"}}},
}

# 16개 주문을 1875회 반복한다. 삭제 표시·NULL·고객 분포를 보존하고 금액과 지역을 달리한다.
SEED = [
    """WITH RECURSIVE copies(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM copies WHERE n<1874)
       INSERT INTO orders
       SELECT n*16+idx, 'copy-' || n || order_no, name, status, amount+n*11, rate, 'r' || (n%256),
              memo, paid, created_at, due_date, planned_process_date, customer_idx, secret, deleted
         FROM copies CROSS JOIN orders WHERE idx<=16 ORDER BY 1""",
    """INSERT INTO order_items SELECT idx,idx,'A',100,2,FALSE FROM orders WHERE idx>16""",
    "ANALYZE orders", "ANALYZE order_items",
]


def start(runtime, postgres, port, work):
    file, trace = work / "orders.db", work / "trace"
    env = dict(os.environ, DB_FILE=str(file), SQL_LOG=str(trace), PORT=str(port))
    cwd = "."
    if runtime == "python":
        cwd = "servers/python"
        cmd = [sys.executable, "-m", "examples.conformance.app", "--port", str(port), "--url", postgres]
        if not postgres:
            cmd = [sys.executable, str(Path(__file__).resolve()), "sqlite"]
    elif runtime == "node":
        cwd = "servers/node"
        cmd = ["node", "--import", "tsx"]
        if postgres:
            cmd += ["examples/express.ts", "--port", str(port), "--pg", postgres]
        else:
            cmd += ["--input-type=module", "-e", Path("tests/perf/server-sqlite.mjs").read_text()]
    else:
        binary = Path(os.getenv("CARGO_TARGET_DIR", "servers/rust/target")) / PROFILE / "examples/server"
        cmd = [str(binary), "--port", str(port), "--url", postgres or f"sqlite://{file}"]
    return subprocess.Popen(cmd, cwd=cwd, env=env)


def python_sqlite():
    sys.path.insert(0, os.getcwd())
    import uvicorn
    from sqlalchemy import event
    from examples.conformance.app import sqlite_engine, load_seed, create_app

    engine = sqlite_engine(os.environ["DB_FILE"])
    with open(os.environ["SQL_LOG"], "w", buffering=1) as log:
        def trace(query):
            if re.match(r"\s*(SELECT|WITH)", query, re.I):
                print(json.dumps(query), file=log)

        event.listen(engine, "connect", lambda db, _: db.set_trace_callback(trace))
        uvicorn.run(create_app(load_seed(engine)), host="127.0.0.1", port=int(os.environ["PORT"]), log_level="warning")


def sqlite_cost(db, queries):
    # 실제 문장과 값을 SQLite로 재실행한다. 서버가 사용한 SQLite와 판·캐시가 다를 수 있다.
    sql = [json.loads(line) for line in queries.splitlines()]
    plans = [row[3] for query in sql for row in db.execute("EXPLAIN QUERY PLAN " + query)]
    steps = sorted(set(plan.split()[0] for plan in plans))
    samples = []
    for _ in range(ROUNDS + 1):
        t = time.perf_counter()
        for query in sql:
            db.execute(query).fetchall()
        samples.append(1000 * (time.perf_counter() - t))
    return len(sql), median(samples[1:]), steps


def pg_cost(log):
    # 임시 PostgreSQL의 auto_explain은 문장별 실행 시간과 실제 선택한 계획을 남긴다.
    times = re.findall(r"duration: ([\d.]+) ms\s+plan:", log)
    steps = re.findall(r"(?:^|->)\s*([A-Za-z ]+?)\s+(?:on |using |\(cost=)", log, re.M)
    return len(times), sum(map(float, times)), sorted(set(steps))


def request(client, op, payload):
    t = time.perf_counter()
    client.request("POST", "/orders/" + op, payload, {"Content-Type": "application/json"})
    response = client.getresponse()
    body = response.read()
    ms = (time.perf_counter() - t) * 1000
    if response.status != 200:
        raise RuntimeError((response.status, body[:300]))
    return ms, json.loads(body)


def signature(name, data):
    if "facts" in data:
        cells = sorted((json.dumps(f["dim_values"], sort_keys=True), int(f["values"]["amount@@SUM"])) for f in data["facts"])
        result = data["total_source_rows"], cells
        if name == "pivotSort":
            # 같은 금액의 축은 DB마다 동점 순서가 다를 수 있다.
            sums = {}
            for fact in data["facts"]:
                axis = fact["dim_values"]["region"]
                sums[axis] = sums.get(axis, 0) + int(fact["values"]["amount@@SUM"])
            assert list(sums.values()) == sorted(sums.values(), reverse=True)
    elif name == "p90":
        result = [(g["group_value"], g["count"], int(g["aggregates"]["amount"]["p90"]),
                   int(g["aggregates"]["amount"]["sum"])) for g in data["groups"]["nodes"]]
        assert len(result) == 4
    else:
        result = data["meta"]["total_count"], [row["idx"] for row in data["data"]]
        assert len(result[1]) == 50
    return hashlib.sha256(json.dumps(result).encode()).hexdigest()[:12]


def rss(pid):
    statm = Path(f"/proc/{pid}/statm")
    if statm.exists():
        return round(int(statm.read_text().split()[1]) * os.sysconf("SC_PAGE_SIZE") / 2**20, 1)
    return round(int(subprocess.check_output(["ps", "-o", "rss=", "-p", str(pid)])) / 1024, 1)


def run(runtime, pg, work, expected):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    process = start(runtime, pg, port, work)
    client = HTTPConnection("127.0.0.1", port, timeout=30)
    try:
        for _ in range(300):
            if process.poll() is not None:
                raise RuntimeError(f"{runtime} 시작 실패")
            try:
                request(client, "query", b"{}")
                break
            except ConnectionRefusedError:
                client.close()
                time.sleep(.05)
        else:
            raise TimeoutError(runtime)
        with closing(psycopg.connect(pg, autocommit=True) if pg else sqlite3.connect(work / "orders.db")) as db:
            if pg and runtime == "node":
                db.execute(f"SET search_path=conformance_node_http_{process.pid}")
            for sql in SEED:
                db.execute(sql)
            db.commit()
            assert db.execute("SELECT COUNT(*) FROM orders").fetchone()[0] == 30000
            trace = Path(db.execute("SHOW data_directory").fetchone()[0]).parent / "server.log" if pg else work / "trace"
            result = {"engine": runtime, "db": "pg" if pg else "sqlite", "rss": [rss(process.pid)]}
            for name, case in CASES.items():
                op = "pivot" if "spec" in case else "query"
                body = json.dumps(case).encode()
                http, costs = [], []
                for i in range(ROUNDS + 1):
                    offset = trace.stat().st_size if trace.exists() else 0
                    ms, data = request(client, op, body)
                    http.append(round(ms, 2))
                    sig = signature(name, data)
                    assert sig == expected.setdefault(name, sig), (runtime, name, sig, expected[name])
                    if pg or (i == ROUNDS and trace.exists()):
                        # 준비된 문장은 HTTP 응답 뒤 세션을 닫을 때 실행 계획이 찍힐 수 있다.
                        if pg:
                            time.sleep(.05)
                        with trace.open("rb") as log:
                            log.seek(offset)
                            chunk = log.read().decode()
                        count, cost, steps = pg_cost(chunk) if pg else sqlite_cost(db, chunk)
                        assert count > 0, (runtime, name, "SQL 기록 없음", len(chunk), chunk[:250])
                        costs.append(cost)
                result[name] = [http[0], min(http[1:]), round(median(http[1:]), 2), max(http[1:])]
                if costs:
                    result[name].extend([count, round(median(costs[1:] if pg else costs), 2), steps])
                result["rss"].append(rss(process.pid))
            print("DB", json.dumps(result, separators=(",", ":")), flush=True)
    finally:
        client.close()
        process.terminate()
        process.wait(timeout=10)


if __name__ == "__main__":
    if sys.argv[1:] == ["sqlite"]:
        python_sqlite()
    else:
        url = os.environ["KOKO_CONFORMANCE_PG_URL"]
        assert re.fullmatch(r"postgresql://postgres@127\.0\.0\.1:\d+/koko_conformance", url)
        with psycopg.connect(url, autocommit=True) as admin:
            admin.execute("ALTER DATABASE koko_conformance SET session_preload_libraries='auto_explain'")
            admin.execute("ALTER DATABASE koko_conformance SET auto_explain.log_min_duration=0")
        expected = {}
        for connection in [None, url]:
            for runtime in ["python", "node", "rust"]:
                with tempfile.TemporaryDirectory() as tmp:
                    run(runtime, connection, Path(tmp), expected)
        print("DB", json.dumps({"rounds": ROUNDS, "profile": PROFILE, "sqliteReplay": sqlite3.sqlite_version, "hash": expected}))
