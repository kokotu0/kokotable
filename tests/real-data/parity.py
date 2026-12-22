"""독립 SQL 검산값과 실행 중인 실습 서버들의 조회·피벗 결과를 대조한다."""

import json
import math
import sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
TABLES = json.loads((ROOT / "scripts/real-data/tables.json").read_text())


def post(url, payload):
    request = Request(url, json.dumps(payload).encode(), {"Content-Type": "application/json"})
    try:
        with urlopen(request, timeout=60) as response:
            return json.load(response)
    except HTTPError as exc:
        raise AssertionError((url, payload, exc.read().decode()[:500])) from exc


def query(base, table, total, limit=5, **minimums):
    url = f"{base}/{table}/query"
    result = post(url, {
        "pagination": {"pageIndex": 0, "pageSize": limit},
        "sorting": [{"id": "idx", "desc": True}],
        "columnFilters": [{"id": k, "value": v} for k, v in minimums.items()],
        "columnFilterFns": {k: "greaterThanOrEqualTo" for k in minimums},
    })
    assert result["meta"]["total_count"] == total, (url, total, result["meta"], minimums)
    assert len(result["data"]) == (min(limit, total) if limit else total), url
    for row in result["data"]:
        for field, value in minimums.items():
            assert row[field] >= value, (url, row, minimums)
    return result["data"]


def pivot(base, table, axes, count, average, expected):
    url = f"{base}/{table}/pivot"
    facts = post(url, {"request": {}, "spec": {
        "axes": [[{"source": axis}] for axis in axes],
        "values": [{"source": count[0], "agg": count[1]}, {"source": average, "agg": "AVG"}],
    }})["facts"]
    assert len(facts) == len(expected), (url, len(facts), len(expected))
    for fact in facts:
        key = tuple(fact["dim_values"][axis] for axis in axes)
        row = expected.pop(key)
        values = fact["values"]
        assert values["@@".join(count)] == row["count"], (url, fact, row)
        assert math.isclose(values[f"{average}@@AVG"], row["mean"]), (url, fact, row)


def check_dates(base, name, data):
    for key, kind in TABLES[name].items():
        if kind != "date":
            continue
        day = data[0][key]
        url = f"{base}/{name}/query"
        counts = []
        for operator, value in (("equals", day), ("betweenInclusive", [day, day])):
            result = post(url, {
                "pagination": {"pageIndex": 0, "pageSize": 50},
                "columnFilters": [{"id": key, "value": value}],
                "columnFilterFns": {key: operator},
            })
            counts.append(result["meta"]["total_count"])
            assert result["data"] and all(r[key] == day for r in result["data"]), (url, key, operator)
        assert counts[0] == counts[1], (url, key, counts)


def check_relation(base, name, expected, size):
    sales = name == "complexes"
    relation = "transactions" if sales else "entries"
    key = "complex" if sales else "song"
    x, y = ("district", "dong") if sales else ("best", "weeks")
    field = "price" if sales else "position"
    exact = {"column": field, "operator": "equals", "value": {"complexes": 85000, "hits": 14, "weekly_hits": 24}[name]}
    first = {"column": field, "operator": "lessThan", "value": {"complexes": 100000, "hits": 20, "weekly_hits": 15}[name]}
    second = ({"column": "area", "operator": "greaterThan", "value": 80} if sales else
              {"column": "week", "operator": "equals", "value": "2025-W24" if name == "hits" else "2020-W03"})
    url = f"{base}/{name}/query"
    same = expected["same"]
    for op, groups, count in [
        ("hasChild", [], size), ("hasNotChild", [], 0),
        ("hasAny", [[exact]], expected["equals"]),
        ("hasAny", [[first], [second]], expected["either"]),
        ("hasAll", [[first], [second]], expected["both"]),
        ("hasAny", [[first, second]], len(same)),
    ]:
        value = {"groups": [{"conditions": group} for group in groups]} if groups else True
        filters = {"columnFilters": [{"id": relation, "value": value}], "columnFilterFns": {relation: op}}
        result = post(url, {**filters, "pagination": {"pageIndex": 0, "pageSize": 50}})
        data = result["data"]
        assert result["meta"]["total_count"] == count, (url, filters, count, result["meta"])
        assert len(data) == len({r[key] for r in data}) == min(50, count), (url, filters)
        assert all(relation not in row for row in data), (url, relation)
    assert {row[key] for row in data} <= {r["id"] for r in same}, url
    grouped = post(url, {**filters, "grouping": [x], "groupExpansion": {"path": [], "offset": 0, "limit": 50}})
    assert {node["group_value"]: node["count"] for node in grouped["groups"]["nodes"]} == Counter(
        r["x"] for r in same
    ), url
    matrix = post(f"{base}/{name}/pivot", {"request": filters, "spec": {
        "axes": [[{"source": x}], [{"source": y}]], "values": [{"source": "idx", "agg": "COUNT"}],
    }})
    assert {(f["dim_values"][x], f["dim_values"][y]): f["values"]["idx@@COUNT"] for f in matrix["facts"]} == Counter(
        (r["x"], r["y"]) for r in same
    ), url


def check_estate(base, sales):
    url = base + "/seoul/query"
    page = {"pagination": {"pageIndex": 0, "pageSize": 50}}
    counts = {flag: sum(r["n"] for r in sales["links"] if bool(r["linked"]) == flag) for flag in (True, False)}
    for flag in counts:
        for field, op, value in [("link", "equals", flag), ("estate", "hasChild" if flag else "hasNotChild", True)]:
            result = post(url, {
                **page, "columnFilters": [{"id": field, "value": value}], "columnFilterFns": {field: op},
            })
            assert result["meta"]["total_count"] == counts[flag], (url, field, flag)
            for row in result["data"]:
                assert row["link"] is flag and (row["complex"] is not None) == flag, row
                assert (row["complexName"] is not None) == flag and (row["matchStatus"] == "연결") == flag, row
    unlinked = post(url, {
        **page, "columnFilters": [{"id": "matchStatus", "value": ["미연결", "판별 보류"]}],
        "columnFilterFns": {"matchStatus": "inArray"},
    })
    assert unlinked["meta"]["total_count"] == counts[False], url
    assert all(row["link"] is False for row in unlinked["data"]), url
    grouped = post(url, {"grouping": ["link"], "groupExpansion": {"path": [], "offset": 0, "limit": 50}})
    nodes = grouped["groups"]["nodes"]
    assert all(type(n["group_value"]) is bool for n in nodes), (url, nodes)
    assert {n["group_value"]: n["count"] for n in nodes} == counts, (url, nodes)
    matrix = post(base + "/seoul/pivot", {"request": {}, "spec": {
        "axes": [[{"source": "link"}], [{"source": "district"}]], "values": [{"source": "idx", "agg": "COUNT"}],
    }})
    assert all(type(f["dim_values"]["link"]) is bool for f in matrix["facts"]), (url, matrix["facts"][0])
    assert {(f["dim_values"]["link"], f["dim_values"]["district"]): f["values"]["idx@@COUNT"]
            for f in matrix["facts"]} == {(bool(r["linked"]), r["district"]): r["n"] for r in sales["links"]}, url
    value = {"groups": [{"conditions": [
        {"column": "households", "operator": "greaterThanOrEqual", "value": 1000},
        {"column": "parking", "operator": "greaterThanOrEqual", "value": 1.3},
    ]}]}
    filters = {"columnFilters": [{"id": "estate", "value": value}], "columnFilterFns": {"estate": "hasAny"}}
    result = post(url, {**page, **filters})
    assert result["meta"]["total_count"] == sum(r["n"] for r in sales["estate"]), url
    assert all(r["link"] and r["households"] >= 1000 and r["parking"] >= 1.3 for r in result["data"]), url
    matrix = post(base + "/seoul/pivot", {"request": filters, "spec": {
        "axes": [[{"source": "district"}], [{"source": "dong"}]], "values": [{"source": "idx", "agg": "COUNT"}],
    }})
    assert {(f["dim_values"]["district"], f["dim_values"]["dong"]): f["values"]["idx@@COUNT"]
            for f in matrix["facts"]} == {(r["district"], r["dong"]): r["n"] for r in sales["estate"]}, url


def check_tracks(base, music):
    url = base + "/performers/query"
    value = {"groups": [{"conditions": [{"column": "best", "operator": "lessThanOrEqual", "value": 10}]}]}
    filters = {"columnFilters": [{"id": "tracks", "value": value}], "columnFilterFns": {"tracks": "hasAny"}}
    expected = music["topArtists"]
    result = post(url, {**filters, "pagination": {"pageIndex": 0, "pageSize": len(expected)}})
    assert result["meta"]["total_count"] == len(expected), url
    assert {(r["artistId"], r["songs"], r["best"]) for r in result["data"]} == {
        (r["artistId"], r["n"], r["best"]) for r in expected
    }, url
    matrix = post(base + "/performers/pivot", {"request": filters, "spec": {
        "axes": [[{"source": "songs"}], [{"source": "best"}]], "values": [{"source": "idx", "agg": "COUNT"}],
    }})
    assert {(f["dim_values"]["songs"], f["dim_values"]["best"]): f["values"]["idx@@COUNT"]
            for f in matrix["facts"]} == Counter((r["n"], r["best"]) for r in expected), url


def compare(base, scope, expected):
    sales, music = expected["sales"], expected["music"]
    totals = {
        "seoul": sales["count"], "complexes": sales["distinct"],
        "spotify": music["daily"], "gaon": music["weekly"],
        "hits": len(music["songs"]), "weekly_hits": len(music["gaon"]),
        "performers": len(music["artists"]), "agencies": 1402,
    }
    assert totals.keys() == TABLES.keys() - {"artist_tracks"}
    for name, size in totals.items():
        data = query(base, name, size, limit=5 if size > 3000 else size)
        check_dates(base, name, data)
        if name in expected["relations"]:
            check_relation(base, name, expected["relations"][name], size)
        if scope == "sample":
            topic = "sales" if name in ("seoul", "complexes") else "music"
            path = ROOT / "demo-site/public/real-data" / topic / "sample" / f"{name}.json"
            static = json.loads(path.read_text())
            assert len(static) == size, path
            for row, local in zip(data, static):
                for key in TABLES[name]:
                    value = row[key]
                    assert value == local[key] or (
                        isinstance(value, float) and math.isclose(value, local[key])
                    ), (base, name, key, row, local)
        if name == "complexes":
            prices = {r["complexId"]: r for r in sales["complexes"]}
            for row in data:
                ref = prices.pop(row["complex"])
                assert (row["lowest"], row["median"], row["highest"], row["sales"]) == (
                    ref["min"], ref["median"], ref["max"], ref["count"]
                ), (base, row, ref)
        if name in ("hits", "weekly_hits"):
            songs = {r["songId"]: r for r in music["songs" if name == "hits" else "gaon"]}
            for row in data:
                ref = songs.pop(row["song"])
                assert row["best"] == ref["best"] and row["weeks"] == ref["weeks"], (base, row, ref)
                if name == "hits":
                    assert row["days"] == ref["count"], (base, row, ref)
        if name == "performers":
            assert {r["artist"]: r["songs"] for r in data} == {
                r["artist"]: r["count"] for r in music["artists"]
            }, base
    check_estate(base, sales)
    check_tracks(base, music)
    query(base, "seoul", sales["filtered"], built=2015, households=1000, parking=1.3)
    query(base, "hits", music["long"], weeks=10)
    missing = post(base + "/seoul/query", {
        "columnFilters": [{"id": "complex", "value": True}], "columnFilterFns": {"complex": "empty"},
        "pagination": {"pageIndex": 0, "pageSize": 50},
    })
    assert missing["meta"]["total_count"] == sales["count"] - sum(row["count"] for row in sales["complexes"])
    assert all(row["complex"] is None for row in missing["data"])
    bands = ["① 60 이하", "② 60 초과~85", "③ 85 초과~115", "④ 115 초과"]
    pivot(base, "seoul", ["district", "band"], ("idx", "COUNT"), "price", {
        (r["district"], bands[r["band"] - 1]): r for r in sales["pivot"]
    })
    pivot(base, "agencies", ["agency", "yr"], ("song", "COUNT_DISTINCT"), "position", {
        (r["agency"], str(r["year"])): r for r in music["agencies"]
    })
    print(base, scope, "조회 8개 · 숫자·날짜·참거짓 필터 · 관계 5개와 그룹 · 피벗 8개 일치")


if __name__ == "__main__":
    filename, scope, *bases = sys.argv[1:]
    assert bases and scope in {"sample", "full"}
    expected = json.loads(Path(filename).read_text())[scope]
    with ThreadPoolExecutor(max_workers=len(bases)) as pool:
        list(pool.map(lambda base: compare(base, scope, expected), bases))
