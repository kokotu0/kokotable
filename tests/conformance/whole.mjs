// 같은 DB의 서버끼리는 숫자도 정확히 대조한다. DB 사이에서는 실수 집계의 오차만 별도로 센다.
import { invalidSorting } from "./sorting.mjs";
import Decimal from "decimal.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadCases, sameValue } from "./compare.mjs";

const [dir, ...urls] = process.argv.slice(2);
// JS에서 같은 실수가 되는 서로 다른 십진수도 원본 토큰으로 대조한다.
const tokens = new WeakMap();
function parse(text) {
  return JSON.parse(text, function (key, value, context) {
    if (typeof value === "number") {
      if (!tokens.has(this)) tokens.set(this, new Map());
      tokens.get(this).set(key, context.source);
    }
    return value;
  });
}
const read = file => parse(readFileSync(`${dir}/${file}.json`, "utf8"));
const engines = ["python", "node", "rust", "java"];
const responses = {};
const filter = (id, value, fn = "equals") => ({
  columnFilters: [{ id, value }], columnFilterFns: { [id]: fn },
});
const pivot = extra => ({
  request: {}, spec: { axes: [[{ source: "region" }], [{ source: "status" }]],
    values: [{ source: "amount", agg: "SUM" }], ...extra },
});
const probes = [
  ["customers/query", filter("name", ["zzq"], "contains"), 200],
  ["orders/query", { pagination: { pageSize: "1" } }, 400],
  ["orders/query", { globalFilter: "x".repeat(1001) }, 400],
  ["orders/query", filter("paid", "yes"), 400],
  ["orders/query", filter("created_at", "abc"), 400],
  ["orders/pivot", pivot({ max_pivot_values: -1 }), 400],
  ["orders/pivot", pivot({ row_grouping: "bad" }), 400],
  ["orders/query", { pagination: { pageSize: -1 } }, 400],
  ["orders/query", { pagination: { pageSize: JSON.rawJSON("1e0") } }, 200],
  ["orders/pivot", pivot({ max_pivot_values: JSON.rawJSON("1.0") }), 200],
  ["orders/pivot", pivot({ max_pivot_values: 1.5 }), 400],
  ["orders/query", { pagination: { pageIndex: false } }, 400],
  ["orders/pivot", pivot({ row_grouping: { enabled: true, group_columns: ["status"] } }), 400],
  ["orders/pivot", pivot({ max_pivot_values: 0, row_grouping: { enabled: true, group_columns: ["region"] } }), 200],
];
for (const op of ["topPercent", "bottomPercent", "unknownOperator", null, 10]) {
  if (typeof op === "string") probes.push(["orders/query", { globalfilterFns: op }, 400]);
  const condition = filter("amount", 10, op);
  for (const request of [condition, { filterStages: [condition] }, { columnFilterFns: condition.columnFilterFns }]) {
    probes.push(["orders/query", request, 400], ["orders/pivot", { ...pivot({}), request }, 400]);
  }
}
const regression = [
  ...invalidSorting.map(([body, error]) => [body, 400, undefined, error]),
  [{ sorting: [{ id: "status", desc: false, key: null }] }, 200, 10],
  [{ sorting: [{ id: "status", desc: true }] }, 200, 10],
  [{ grouping: ["status"], aggregation: { amount: ["avg"] } }, 200],
  [{ sorting: [{ id: " amount " }] }, 400],
  [{ sorting: [{ id: "status", key: "" }] }, 200, 10],
  [{ sorting: [{ id: "secret", key: "" }] }, 400],
  [{ sorting: [{ id: "status", key: "secret" }] }, 400],
  [{ pagination: { pageSize: 1e16 } }, 200, 14],
  [{ pagination: { pageSize: 1e19 } }, 200, 14],
  [{ pagination: { pageSize: 0, pageIndex: 1e19 } }, 200, 0],
  [{ pagination: { pageSize: 1e19, pageIndex: 1 } }, 400],
  [{ groupExpansion: { limit: 1e19 } }, 400],
  [{ grouping: ["status"], pagination: { pageSize: 1e16 } }, 200],
  [{ pagination: { pageSize: 1, pageIndex: 2 ** 53 } }, 200, 0],
  [{ pagination: { pageSize: 1, pageIndex: 2 ** 53 + 2 } }, 400],
  [{ groupExpansion: { limit: 2 ** 53, offset: 2 ** 53 } }, 200, 10],
  [{ groupExpansion: "1" }, 400],
  [{ pagination: { pageSize: 1e16, pageIndex: 1 } }, 400],
  ...[null, [], false, "1"].map(pagination => [{ pagination }, 400]),
  ...[null, false, "1", -1, 1.5, 1e16].flatMap(value => ["limit", "offset"].map(
    key => [{ groupExpansion: { [key]: value } }, 400])),
  [{ groupExpansion: { limit: JSON.rawJSON("1.0") } }, 200, 10],
  [{ filterStages: [{ columnFilters: [{ id: "amount", value: 2 }, { id: "amount", value: 3 }] }] }, 400],
];
probes.push(...regression.map(args => ["orders/query", ...args]));

async function probe(base, [path, body, expected, count = 1, error], index) {
  const result = await fetch(`${base}/${path}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  const json = parse(await result.text());
  const name = `추가 요청 ${index + 1} ${path}`;
  if (error) assert.deepEqual(json, error, base + " " + JSON.stringify(body));
  if (body.aggregation?.amount?.includes("avg")) {
    const amounts = json.groups.nodes.map(node => node.aggregates.amount);
    const pending = amounts.find(amount => amount.avg === 7000 / 3);
    assert.ok(pending, base + " 대기 주문 평균");
    assert.ok(new Decimal(tokens.get(pending).get("avg")).eq("2333.3333333333335"), base + " 대기 주문 평균 원문");
  }
  let valid;
  if (expected === 400) valid = typeof json.detail === "string" && json.detail.length > 0;
  else if (path.endsWith("/pivot")) valid = json.facts?.length === 8;
  else if (path === "customers/query") valid = json.meta?.total_count === 0 && json.data?.length === 0;
  else if (body.grouping) valid = json.groups?.nodes?.length > 0;
  else valid = json.data?.length === count && json.meta?.total_count === 14;
  if (result.status !== expected || !valid) {
    console.error(base, name, result.status, json.detail ?? json.meta);
    process.exitCode = 1;
  }
  return { name, status: result.status, json };
}

let errors = 0, precision = 0, decimals = 0, decimalErrors = 0;
function compare(a, b, path, crossDB) {
  if (Object.is(a, b)) return;
  if (a && b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b)) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!crossDB && typeof a[key] === "number" && typeof b[key] === "number") {
        const x = tokens.get(a)?.get(key), y = tokens.get(b)?.get(key);
        if (x !== undefined || y !== undefined) {
          decimals++;
          if (!new Decimal(x).eq(y) && ++decimalErrors <= 10) console.error("십진수 불일치", path, key, x, y);
        }
      }
      compare(a[key], b[key], path + "." + key, crossDB);
    }
    return;
  }
  if (crossDB && /\.(aggregates\.rate\.(avg|sum)|values\.rate@@(AVG|SUM))$/.test(path)
    && Number.isFinite(a) && Number.isFinite(b) && sameValue(a, b)) {
    console.log("실수 집계 오차", path, a, b);
    precision++;
  } else if (++errors <= 30) console.error("응답 불일치", path, a, b);
}

// 고정 공통 시험을 모두 거친 뒤 피벗 응답 원문만 따로 대조할 수 있다.
const pivotOnly = process.env.KOKO_COMPARE_PIVOT === "1";
const pivotNames = new Set(loadCases().filter(c => c.pivot).map(c => c.case));
// 목록 기능이 있는 서버는 Python 뿐이다 — 나머지는 400 이라 서로 견줄 답이 없다
const lists = new Set(loadCases().filter(c => c.needs).map(c => c.case));
const checks = pivotOnly ? probes.filter(([path]) => path.endsWith("/pivot")) : probes;
for (const db of ["sqlite", "postgres"]) {
  const pivotRows = read(`pivot-${db}`);
  assert.equal(pivotRows.length, 45);
  await Promise.all(engines.map(async engine => {
    const key = db + "-" + engine;
    const url = urls.find(arg => arg.startsWith(key + "="))?.split("=")[1];
    assert.ok(url, key);
    const rows = read(key).filter(row => !pivotOnly || pivotNames.has(row.name));
    const extra = await Promise.all(checks.map((item, i) => probe(url, item, i)));
    responses[key] = [...rows, ...extra, ...pivotRows.map(({ name, responses }) => {
      const { status, raw } = responses[engine];
      return { name, status, json: parse(raw) };
    })];
  }));
  const baseline = responses[db + "-python"];
  console.log(db, "서버별 공통·추가·피벗 응답", baseline.length - checks.length - pivotRows.length, checks.length, pivotRows.length, "회귀", pivotOnly ? 0 : regression.length);
  for (const engine of engines) {
    const key = db + "-" + engine;
    const rows = responses[key];
    assert.equal(rows.length, baseline.length);
    rows.forEach((row, i) => {
      if (engine !== "python" && !lists.has(row.name)) compare(baseline[i], row, key + " " + row.name, false);
      if (db === "postgres") compare(responses["sqlite-" + engine][i], row, key + " " + row.name, true);
    });
  }
}
console.log("실수 집계 오차", precision, "불일치", errors);
console.log("같은 DB 원본 십진수 비교", decimals, "불일치", decimalErrors);
assert.ok(decimals > 0);
if (errors || decimalErrors) process.exitCode = 1;
