import assert from "node:assert/strict";

const urls = process.argv.slice(2);
assert.equal(urls.length, 2);

// 객체의 키 순서만 무시한다. 축 값과 셀의 배열 순서, null과 키 누락은 구분한다.
function same(a, b, path) {
  if (typeof a === "number" && typeof b === "number") {
    assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)), path + ": " + a + " ≠ " + b);
  } else if (a && b && typeof a === "object" && typeof b === "object") {
    assert.equal(Array.isArray(a), Array.isArray(b), path);
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), path);
    for (const k of Object.keys(a)) same(a[k], b[k], path + "." + k);
  } else assert.equal(a, b, path);
}

async function both(route, request, status = 200) {
  const body = JSON.stringify(request);
  const responses = await Promise.all(urls.map(async url => {
    const res = await fetch(url + route, {
      method: "POST", body, headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(30000),
    });
    const result = await res.json();
    assert.equal(res.status, status, url + route + " " + body + " " + (result.detail ?? ""));
    if (status === 400) assert.ok(result.detail);
    return result;
  }));
  same(...responses, route + " " + body);
  return responses[0];
}

const values = [{ source: "amount", agg: "SUM", alias: "금액" }];
const pivot = (axis, options = {}, status) => both("/orders/pivot", {
  request: {}, spec: { axes: [[axis], [{ source: "status" }]], values, ...options },
}, status);
const region = { source: "region", alias: "지역" };
const transforms = ["none", "date", "year", "quarter", "month", "week", "day_of_week", "year_month", "year_quarter",
  "range_10k", "range_100k", "range_1m", "range_10m", "range_100m"];
for (const transform of transforms) {
  const range = transform.startsWith("range");
  const source = range ? "amount" : transform === "none" ? "region" : "created_at";
  const result = await pivot({ source, transform, alias: "축" });
  assert.equal(result.total_source_rows, 14);
  assert.equal(result.total_row_groups, null);
  const [dim, status] = result.dimensions;
  assert.equal(status.source, "status");
  assert.equal(dim.transform, transform);
  assert.equal(dim.source, "축");
  assert.equal(dim.label, "축");
  assert.equal(dim.type, range ? "number" : transform === "none" ? "text" : "datetime");
  const raw = [...new Set(result.facts.map(f => f.dim_values.축))];
  assert.ok(raw.length && !raw.includes(undefined));
  assert.deepEqual(dim.values.map(v => v.raw), raw);
  assert.ok(dim.values.every(v => typeof v.label === "string"));
  if (range || transform === "none") assert.ok(raw.includes(null));
  const [meta] = result.values_meta;
  assert.equal(meta.label, "금액");
  assert.equal(meta.source, "amount");
  assert.ok(meta.available_aggs.includes("SUM"));
  for (const fact of result.facts) {
    for (const agg of meta.available_aggs) assert.equal(typeof fact.values["amount@@" + agg], "number");
  }
}

const all = await pivot(region);
const having = [{ source: "amount", agg: "SUM", operator: "gt", value: 2000 }];
// 화면이 합계를 계산하므로 long 응답에는 HAVING 조건을 통과하지 못한 셀도 남긴다.
assert.ok(all.facts.some(f => f.values["amount@@SUM"] <= 2000));
assert.ok(all.facts.some(f => f.values["amount@@SUM"] > 2000));
same(await pivot(region, { having }), all, "HAVING");
await pivot(region, { having: [{ ...having[0], source: "secret", agg: "COUNT" }] }, 400);
const sort = { value: "amount", agg: "SUM", direction: "desc" };
const ranked = (await pivot(region, { sort })).dimensions[0].values;
const sums = ranked.map(({ raw }) => all.facts
  .filter(f => f.dim_values.지역 === raw).reduce((n, f) => n + f.values["amount@@SUM"], 0));
assert.deepEqual(sums, [...sums].sort((a, b) => b - a));
const page = await pivot(region, { sort, group_pagination: { enabled: true, page: 2, page_size: 1 } });
assert.equal(page.total_row_groups, ranked.length);
assert.equal(page.total_source_rows, 14);
assert.deepEqual(page.dimensions[0].values, ranked.slice(1, 2));
await pivot({ source: "secret" }, {}, 400);
await pivot(region, { values: [{ source: "secret", agg: "COUNT" }] }, 400);

const squared = await both("/order_items/query", {
  virtualColumns: { squared: { expr: "{unit_price} * {unit_price}", type: "number" } },
  sorting: [{ id: "squared", desc: true }], pagination: { pageSize: 1 },
});
assert.equal(squared.data[0].squared, 9999800001);
for (const key of ["amount", "created_at"]) {
  const opened = await both("/orders/query", { grouping: [key], groupExpansion: { path: [{ key, value: "bad" }] } });
  assert.equal(opened.meta.total_count, 0);
}
await both("/orders/query", {
  grouping: ["items"], groupExpansion: { path: [], limit: 1 }, pagination: { pageSize: 3 },
}, 400);
console.log("SQLite · PostgreSQL 전체 응답 일치 — 변환 12종, HAVING, 정렬·쪽, 오류, 가상 열과 그룹 회귀");
