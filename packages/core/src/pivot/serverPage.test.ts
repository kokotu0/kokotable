import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { axisKeyOf } from "./axes";
import { pivotSpecAtDepth, type PivotSpec } from "./runClientPivot";
import { serverPivotPageFromLong } from "./serverPage";
import { serverPivotResultFromLong, type ServerPivotFact, type ServerPivotLongResponse } from "./serverPivot";
import { toServerPageSpec, toServerSpec } from "./usePivot";

// 네 서버의 공통 시험 자료에서 누락한 축은 NULL이 아니라 소계로 접은 축이다.
type Cell = { dims: ServerPivotFact["dim_values"]; values: ServerPivotFact["values"] };
const cases: { case: string; pivot: PivotSpec; expect: { pivot: Cell[] } }[] =
  JSON.parse(readFileSync(new URL("../../../../tests/conformance/cases/pivot.json", import.meta.url), "utf8")).cases;
function fixture(title: string) {
  const { pivot: spec, expect: { pivot } } = cases.find(c => c.case.startsWith(title))!;
  const names = spec.axes.flat().map(axisKeyOf);
  const response: ServerPivotLongResponse = {
    dimensions: names.map(source => ({ source, label: source,
      values: [...new Set(pivot.filter(p => Object.hasOwn(p.dims, source)).map(p => p.dims[source]))]
        .map(raw => ({ raw, label: String(raw) })),
    })),
    values_meta: spec.values.map(({ source }) => ({ source, label: source })),
    facts: pivot.map(({ dims, values }) => {
      const rolled_up = names.filter(name => !Object.hasOwn(dims, name));
      return { dim_values: dims, values, ...(rolled_up.length && { rolled_up }) };
    }),
    total_row_groups: null, total_source_rows: 14,
  };
  return { spec, response };
}
const first = { page: 0, pageSize: 1 };
const sum = fixture("지역 × 상태 — 금액 합계");
// 이 시험 자료는 주문마다 지역과 상태가 하나씩이다. DB가 보낸 원본 소계와 총계.
for (const [axis, totals] of [
  ["region", [[null, 500], ["대구", 4200], ["부산", 6800], ["서울", 28700]]],
  ["status", [["취소", 500], ["완료", 19200], ["대기", 7000], ["진행", 13500]]],
] as const) {
  for (const [value, amount] of totals) sum.response.facts.push({ dim_values: { [axis]: value },
    values: { "amount@@SUM": amount }, rolled_up: [axis === "region" ? "status" : "region"] });
}
sum.response.facts.push({ dim_values: {}, values: { "amount@@SUM": 40200 }, rolled_up: ["region", "status"] });
const distinct = fixture("지역 › 입금 × 상태 — 고유 개수");

it("전체 행에 HAVING · 열 조건 · 비율 순위 · 정렬을 적용한 뒤 한 쪽만 보낸다", () => {
  const spec: PivotSpec = {
    ...sum.spec,
    values: [...sum.spec.values, { source: "amount", agg: "sum", alias: "순위", showAs: "rank" },
      { source: "amount", agg: "sum", alias: "누계", showAs: "running" }],
    having: [{ source: "amount", agg: "SUM", operator: "gt", value: 500 }],
    valueFilters: [{ valueKey: "amount_SUM", column: { status: "완료" }, operator: "gt", value: 0 },
      { valueKey: "amount_SUM", operator: "top_pct", value: 60 }],
    prioritySort: [{ valueKey: "amount_SUM", direction: "desc" }],
  };
  const full = serverPivotResultFromLong(sum.response, spec);
  const pages = [0, 1].map(page => serverPivotPageFromLong(sum.response, spec, { page, pageSize: 1 }));
  expect(pages[1]).toMatchObject({ groupCount: 2, result: {
    rows: [{ key: "부산", total: { amount_SUM: 6800, 순위: 2, 누계: 35500 } }],
    grandTotal: { amount_SUM: 40200 }, colTotals: { 완료: { amount_SUM: 19200 }, 취소: { amount_SUM: 500 } },
  } });
  for (const [page, data] of pages.entries()) {
    expect(JSON.parse(JSON.stringify(data.result))).toEqual(JSON.parse(JSON.stringify({ ...full, rows: [full.rows[page]] })));
  }
});

it("고유 개수는 원본 소계로 집계하고 자식 행과 실제 NULL을 보존한다", () => {
  const { spec, response } = distinct;
  const data = serverPivotPageFromLong(response, spec, { page: 1, pageSize: 1 });
  expect(data).toMatchObject({ groupCount: 4, result: {
    rows: [{ key: "부산", total: { amount_COUNT_DISTINCT: 3, idx_COUNT: 4 } }],
    grandTotal: { amount_COUNT_DISTINCT: 10 }, colTotals: { 완료: { amount_COUNT_DISTINCT: 5 } },
  } });
  expect(data.result.rows[0]!.children).toHaveLength(2);
  const path = { ...spec, path: { rows: [null] } };
  expect(serverPivotPageFromLong(response, path, first)).toMatchObject({ groupCount: 1, result: {
    rows: [{ value: false }], grandTotal: { amount_COUNT_DISTINCT: 2 },
  } });
});

it("SQL에 보낸 깊이로 계산하고 쪽 밖의 동명 값과도 키를 구별한다", () => {
  const spec: PivotSpec = { ...sum.spec, depth: { rows: 1 }, axes: [[{ source: "region" }, { source: "paid" }], sum.spec.axes[1]] };
  expect(toServerSpec(pivotSpecAtDepth(spec))).toEqual(sum.spec);
  const response = structuredClone(sum.response);
  response.facts.push({ dim_values: { region: "null", status: "완료" }, values: { "amount@@SUM": 1 } });
  response.facts.push({ dim_values: { region: "null" }, rolled_up: ["status"], values: { "amount@@SUM": 1 } });
  for (const f of response.facts) if (f.rolled_up?.includes("region") && (f.dim_values.status === "완료" || f.rolled_up.includes("status"))) f.values["amount@@SUM"]!++;
  const all = serverPivotPageFromLong(response, spec, { ...first, pageSize: 100 });
  for (const value of ["null", null]) {
    const page = all.result.rows.findIndex(row => row.value === value);
    const single = serverPivotPageFromLong(response, spec, { page, pageSize: 1 });
    expect(single.result.rows[0]!.key).toBe(value === null ? "null" : "~null");
  }
});

it("쪽을 먼저 나눈 결과, 잘린 열, 누락된 축 · 집계 · 소계와 중복을 거부한다", () => {
  const { spec, response } = distinct;
  const attempt = (patch: Partial<ServerPivotLongResponse>) => () => serverPivotPageFromLong({ ...response, ...patch }, spec, first);
  expect(attempt({ total_row_groups: 5 })).toThrow(/group_pagination/);
  expect(attempt({ facts: [] })).toThrow(/전체/);
  expect(attempt({ dimensions: response.dimensions.slice(1) })).toThrow(/축/);
  expect(attempt({ facts: response.facts.slice(0, -1) })).toThrow(/총계/);
  expect(attempt({ facts: response.facts.map(f => ({ ...f, values: {} })) })).toThrow(/집계/);
  expect(attempt({ facts: response.facts.map(f => ({ ...f, dim_values: {} })) })).toThrow(/축/);
  for (const fact of [response.facts[0]!, response.facts.at(-1)!]) {
    expect(attempt({ facts: [...response.facts, fact] })).toThrow(/중복/);
  }
  expect(() => serverPivotPageFromLong(response, { ...spec, maxPivotValues: 1 }, first)).toThrow(/maxPivotValues/);
  expect(() => serverPivotPageFromLong(response, { ...spec, values: [...spec.values, ...spec.values] }, first)).toThrow(/중복/);
});

it("정상적인 빈 결과와 칸이 잘린 응답을 구별한다", () => {
  const { response, spec } = sum;
  const empty = { ...response, total_source_rows: 0, facts: [], dimensions: response.dimensions.map(d => ({ ...d, values: [] })) };
  expect(serverPivotPageFromLong(empty, spec, first)).toMatchObject({ groupCount: 0, result: { rows: [] } });
  expect(() => serverPivotPageFromLong({ ...response, facts: response.facts.slice(1) }, spec, first)).toThrow(/축 값/);
  const avg: PivotSpec = { ...spec, values: [{ source: "amount", agg: "AVG" }] };
  const facts = response.facts.map(f => ({ ...f, values: { ...f.values, "amount@@AVG": 1 } }));
  expect(() => serverPivotPageFromLong({ ...response, facts }, avg, first)).toThrow(/amount@@COUNT/);
});

it("쪽 번호와 크기는 안전한 정수만 받고 마지막 쪽을 넘으면 전체 수와 빈 행을 돌려준다", () => {
  for (const [page, pageSize] of [[-1, 1], [0.5, 1], [0, 0], [0, 1.5], [0, Infinity], [Number.MAX_SAFE_INTEGER, 2]]) {
    expect(() => serverPivotPageFromLong(sum.response, sum.spec, { page, pageSize })).toThrow(RangeError);
  }
  expect(serverPivotPageFromLong(sum.response, sum.spec, { page: 2, pageSize: 2 }))
    .toMatchObject({ groupCount: 4, result: { rows: [], grandTotal: { amount_SUM: 40200 } } });
});

it("서로 겹치는 품목의 주문 금액은 원본에서 다시 세며 상위 그룹 조건도 이 금액을 쓴다", () => {
  const spec: PivotSpec = { axes: [[{ source: "status" }], [{ source: "lines.product" }]], values: [{ source: "amount", agg: "sum" }] };
  expect(toServerPageSpec(spec)).toMatchObject({ subtotals: true });
  expect(toServerSpec(spec)).toMatchObject({ subtotals: true, subtotals_if_many: true });
  expect(toServerPageSpec(spec)).not.toHaveProperty("subtotals_if_many");
  expect(toServerPageSpec(toServerSpec(spec))).not.toHaveProperty("subtotals_if_many");
  expect(toServerPageSpec(sum.spec)).toMatchObject({ subtotals: true });
  const cell = (status: string | undefined, product: string | undefined, amount: number): ServerPivotFact => ({
    dim_values: { ...(status && { status }), ...(product && { "lines.product": product }) },
    rolled_up: [...(status ? [] : ["status"]), ...(product ? [] : ["lines.product"])], values: { "amount@@SUM": amount },
  });
  const dimension = (source: string, keys: string[]) => ({ source, label: source, values: keys.map(raw => ({ raw, label: raw })) });
  const response = { dimensions: [dimension("status", ["완료", "대기"]), dimension("lines.product", ["의자", "책상", "선반"])],
    values_meta: [{ source: "amount", label: "금액" }], total_source_rows: 3, facts: [
      cell("완료", "의자", 3), cell("완료", "책상", 1), cell("대기", "선반", 7),
      cell("완료", undefined, 3), cell("대기", undefined, 7), cell(undefined, "의자", 3),
      cell(undefined, "책상", 1), cell(undefined, "선반", 7), cell(undefined, undefined, 10),
    ] };
  expect(serverPivotPageFromLong(response, { ...spec, valueFilters: [{ valueKey: "amount_SUM", operator: "lte", value: 3 }] }, first))
    .toMatchObject({ groupCount: 1, result: { rows: [{ label: "완료", total: { amount_SUM: 3 } }], grandTotal: { amount_SUM: 10 } } });
  expect(() => serverPivotPageFromLong({ ...response, facts: response.facts.slice(0, 3) }, spec, first)).toThrow(/소계/);
  const products = ["의자", "책상", "선반"];
  const many = { ...response, total_source_rows: 1, dimensions: [dimension("status", ["완료"]), response.dimensions[1]!],
    facts: [...products.flatMap(name => [cell("완료", name, 1), cell(undefined, name, 1)]),
      cell("완료", undefined, 1), cell(undefined, undefined, 1)] };
  expect(serverPivotPageFromLong(many, spec, first).result).toMatchObject({ grandTotal: { amount_SUM: 1 }, rows: [{ count: 3 }] });
});
