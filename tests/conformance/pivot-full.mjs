// node tests/conformance/pivot-full.mjs python=URL node=URL rust=URL [java=URL]
// KOKO_PIVOT_OUTPUT에 요청, HTTP 원문과 차이를 남긴다. 숫자 표기만 다른 경우도 따로 센다.
import { writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const servers = new Map();
for (const arg of process.argv.slice(2)) {
  const [, name, url] = /^(python|node|rust|java)=(.+)$/.exec(arg) ?? [];
  if (!name || servers.has(name)) throw Error(`서버 설정 오류: ${arg}`);
  servers.set(name, new URL(url.replace(/\/?$/, "/")));
}
for (const name of ["python", "node", "rust"]) {
  if (!servers.has(name)) throw Error(`${name}=URL 필요`);
}

const region = { source: "region" };
const status = { source: "status" };
const paid = { source: "paid" };
const amount = { source: "amount", agg: "SUM" };
const axes = [[region], [status]];
const values = [amount];
const cases = [];
function valid(name, spec = {}, request = {}) {
  cases.push({ name, body: { request, spec: { axes, values, ...spec } }, expected: 200 });
}
function invalid(name, spec) {
  cases.push({ name, body: { request: {}, spec }, expected: 400 });
}
const filter = (id, value, fn = "equals") => ({
  columnFilters: [{ id, value }], columnFilterFns: { [id]: fn },
});

valid("none", { axes: [[{ ...region, transform: "none" }], [status]] });
for (const transform of ["month", "quarter", "year", "week", "day_of_week", "date", "year_month", "year_quarter"]) {
  valid(transform, { axes: [[{ source: "created_at", transform }], [status]] });
}
for (const transform of ["range_10k", "range_100k", "range_1m", "range_10m", "range_100m"]) {
  valid(transform, { axes: [[{ source: "amount", transform }], [status]] });
}
// 연 › 연-월 한 축 — 해를 넘는 달(2025-12 · 2026-01)이 섞이지 않는다
valid("year-drill", {
  axes: [[{ source: "created_at", transform: "year" }, { source: "created_at", transform: "year_month" }],
    [{ source: "due_date", transform: "year_quarter" }]],
});
valid("nullable-date", { axes: [[{ source: "due_date", transform: "month" }], [paid]] });
valid("datetime", { axes: [[{ source: "created_at" }], [paid]] });
valid("aliases", {
  axes: [[{ ...region, alias: "지역" }], [{ source: "created_at", transform: "year", alias: "연도" }]],
  values: [
    { ...amount, alias: "주문액", aggs: ["SUM", "COUNT", "AVG", "MIN", "MAX", "COUNT_DISTINCT"] },
    { source: "rate", agg: "AVG", aggs: ["AVG", "SUM"], alias: "비율" },
    { source: "idx", agg: "COUNT_DISTINCT", aggs: ["COUNT_DISTINCT"] },
  ],
});
valid("multi-axis", {
  axes: [[region, paid], [status, { source: "created_at", transform: "month" }]],
  values: [amount, { source: "idx", agg: "COUNT" }],
});
valid("label-limit", {
  axes: [[{ source: "created_at", transform: "year" }], [{ source: "amount", transform: "range_10k" }]],
  max_pivot_values: 1,
});
valid("float-dimension", { axes: [[{ source: "rate" }], [paid]] });
valid("count-text", { values: [{ source: "region", agg: "COUNT" }] });
valid("non-first-group", {
  axes: [[{ ...paid, alias: "region" }, { ...region, alias: "지역" }], [status]],
  group_pagination: { enabled: true, page: 1, page_size: 3, group_column: "region" },
  sort: { value: "amount", agg: "SUM", direction: "desc", column: { status: "완료" } },
});
valid("source", {}, filter("status", "완료"));
valid("stages", {}, { filterStages: [filter("status", "완료"), filter("amount", 1000, "greaterThanOrEqualTo")] });
valid("empty", {}, filter("idx", -99999));
valid("having", { axes: [[{ ...region, transform: "none" }], [status]], having: [{ ...amount, operator: "gt", value: 1500 }] });
valid("sort", { sort: { value: "amount", agg: "SUM", direction: "desc" } });
valid("sort-column", { sort: { value: "amount", agg: "COUNT", direction: "asc", column: { status: "완료" } } });
for (const page of [1, 2, 99]) {
  valid(`page-${page}`, {
    axes: [[region, paid], [status]],
    group_pagination: { enabled: true, page, page_size: 2, group_column: "region" },
    sort: { value: "amount", agg: "SUM", direction: "desc" },
  });
}
// 소계 꼭짓점 — 맨 아래 칸 뒤에 (r, c) 큰 것부터, 꼭짓점 안은 축 값 오름차순(NULL 뒤). 행 쪽 조건도 꼭짓점에 걸린다
const allAggs = { ...amount, aggs: ["SUM", "COUNT", "AVG", "MIN", "MAX", "COUNT_DISTINCT"] };
valid("subtotals", {
  axes: [[region, paid], [status, { source: "created_at", transform: "month" }]],
  values: [allAggs, { source: "region", agg: "COUNT_DISTINCT" }],
  subtotals: true,
});
valid("subtotals-page", {
  axes: [[region, paid], [status]],
  values: [allAggs],
  group_pagination: { enabled: true, page: 1, page_size: 2, group_column: "region" },
  sort: { value: "amount", agg: "SUM", direction: "desc" },
  subtotals: true,
});
invalid("missing-spec");
invalid("missing-axes", { values });
invalid("missing-values", { axes });
invalid("bad-transform", { axes: [[{ ...region, transform: "bogus" }], [status]], values });
invalid("bad-agg", { axes, values: [{ ...amount, agg: "MEDIAN" }] });
invalid("invalid-column", { axes: [[{ source: "missing" }], [status]], values });
invalid("incompatible-transform", { axes: [[{ ...region, transform: "year" }], [status]], values });
invalid("incompatible-agg", { axes, values: [{ source: "region", agg: "SUM" }] });
invalid("invalid-sort", { axes, values, sort: { value: "missing", agg: "SUM" } });
invalid("invalid-page", { axes, values, group_pagination: { enabled: true, page: 0, page_size: 2 } });
invalid("invalid-subtotals", { axes, values, subtotals: "yes" });

const tokens = new WeakMap();
async function post(url, body) {
  const response = await fetch(new URL("orders/pivot", url), {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  const raw = await response.text();
  let data;
  try {
    data = JSON.parse(raw, function (key, value, context) {
      if (typeof value === "number") {
        if (!tokens.has(this)) tokens.set(this, new Map());
        tokens.get(this).set(key, context.source);
      }
      return value;
    });
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  return { status: response.status, raw, data };
}

// 순서가 다른 배열도 같은 좌표끼리 비교해야 값의 차이를 따로 셀 수 있다.
function identity(path, item) {
  if (path.endsWith(".facts") && item?.dim_values) return JSON.stringify(Object.entries(item.dim_values).sort());
  if (path.endsWith(".dimensions")) return JSON.stringify([item?.source, item?.transform, item?.label]);
  if (path.endsWith(".values_meta")) return item?.source;
  if (path.endsWith(".values")) return JSON.stringify(item?.raw);
  return JSON.stringify(item);
}

function compare(a, b, path, add) {
  if (Array.isArray(a) && Array.isArray(b)) {
    const left = a.map((item) => identity(path, item));
    const right = b.map((item) => identity(path, item));
    if (!isDeepStrictEqual(left, right)) {
      const sameKeys = isDeepStrictEqual([...left].sort(), [...right].sort());
      add(sameKeys ? "order" : "semantic", path, left, right);
    }
    const used = new Set();
    left.forEach((key, i) => {
      const j = right.findIndex((other, k) => key === other && !used.has(k));
      if (j < 0) return;
      used.add(j);
      compare(a[i], b[j], `${path}[${i}]`, add);
    });
    return;
  }
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const field = `${path}.${key}`;
      if (typeof a[key] === "number" && Object.is(a[key], b[key])) {
        const x = tokens.get(a)?.get(key), y = tokens.get(b)?.get(key);
        if (x !== y) add("notation", field, x, y);
      } else {
        compare(a[key], b[key], field, add);
      }
    }
    return;
  }
  if (!Object.is(a, b)) {
    add(typeof a === "number" && typeof b === "number" ? "numeric" : "semantic", path, a, b);
  }
}

const report = [];
const totals = { semantic: 0, order: 0, numeric: 0, notation: 0 };
for (const item of cases) {
  const results = await Promise.all([...servers].map(async ([name, url]) => [name, await post(url, item.body)]));
  const responses = Object.fromEntries(results);
  const differences = [];
  for (const [name, { status, data }] of results) {
    function add(kind, path, left, right) {
      totals[kind]++;
      differences.push({ name, kind, path, left, right });
    }
    if (status !== item.expected) add("semantic", "status", item.expected, status);
    if (item.expected === 400) {
      if (!data?.detail) add("semantic", "detail", "오류 내용", data?.detail);
    } else {
      for (const key of ["dimensions", "values_meta", "facts"]) {
        if (!Array.isArray(data?.[key])) add("semantic", key, "배열", data?.[key]);
      }
      for (const key of ["total_source_rows", "total_row_groups"]) {
        if (data?.[key] === undefined) add("semantic", key, "필수 필드", undefined);
      }
    }
    // 세 구현이 모두 원본 씨앗만 읽거나 필터 단계를 건너뛴 경우도 잡는다.
    if (item.name === "none" && data?.total_source_rows !== 54) {
      add("semantic", "total_source_rows", 54, data?.total_source_rows);
    }
    if (item.name === "stages") {
      const source = report.find((entry) => entry.name === "source").responses[name].data;
      if (!(0 < data?.total_source_rows && data.total_source_rows < source?.total_source_rows && source.total_source_rows < 54)) {
        add("semantic", "total_source_rows", "두 단계마다 감소", [source?.total_source_rows, data?.total_source_rows]);
      }
    }
    if (item.name === "having") {
      const baseline = report.find((entry) => entry.name === "none");
      compare(baseline.responses[name].data?.facts, data?.facts, "원본.facts", add);
    }
    if (item.name === "empty" && data?.facts?.length) add("semantic", "facts", [], data.facts);
    if (name !== "python") compare(responses.python.data, data, "body", add);
  }
  const failures = differences.filter((d) => d.kind !== "notation");
  if (failures.length) {
    process.exitCode = 1;
    const sample = failures.slice(0, 3).map(({ name, kind, path, left, right }) =>
      `${name} ${kind} ${path} ${String(JSON.stringify(left)).slice(0, 52)} → ${String(JSON.stringify(right)).slice(0, 52)}`);
    console.error(`${item.name} (${failures.length}) ${sample.join(" · ")}`);
  }
  report.push({ ...item, responses, differences });
}
if (process.env.KOKO_PIVOT_OUTPUT) writeFileSync(process.env.KOKO_PIVOT_OUTPUT, JSON.stringify(report));
console.log(`피벗 ${cases.length}건 · ${[...servers.keys()].join(", ")}`, totals);
