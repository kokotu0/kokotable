import { describe, expect, it } from "vitest";
import { expandPivotSpec } from "./axes";
import { transposePivot, pivotSpecAtDepth, runClientPivot, type PivotSpec } from "./runClientPivot";
import { toServerSpec } from "./usePivot";
import { serverPivotResultFromLong } from "./serverPivot";

const rows = [
  { region: "서울", store: "강남", customer: "a", amount: 10 },
  { region: "서울", store: "강남", customer: "b", amount: 20 },
  { region: "서울", store: "홍대", customer: "a", amount: 30 },
  { region: "부산", store: "서면", customer: "c", amount: 40 },
];
const spec: PivotSpec = {
  axes: [[{ source: "region" }, { source: "store" }], [{ source: "customer" }]],
  values: [{ agg: "count_distinct", source: "customer", alias: "people" }, { agg: "avg", source: "amount", alias: "avg" }],
};

describe("피벗 깊이", () => {
  it("축을 그 깊이까지 자르고, 1 아래 · 축 길이 위는 맞춘다", () => {
    const cut = pivotSpecAtDepth({ ...spec, depth: { rows: 1, columns: 5 } });
    expect(cut.axes[0].map((a) => a.source)).toEqual(["region"]);
    expect(cut.axes[1].map((a) => a.source)).toEqual(["customer"]);
    expect(cut.depth).toBeUndefined();
    expect(pivotSpecAtDepth({ ...spec, depth: { rows: 0 } }).axes[0]).toHaveLength(1);
    expect(pivotSpecAtDepth(spec)).toBe(spec);
  });

  it("클라이언트는 깊이 1 에서 지역마다 한 줄, 자식 없음", () => {
    const result = runClientPivot(rows, { ...spec, depth: { rows: 1 } });
    expect(result.rows.map((r) => [r.label, r.children])).toEqual([["부산", undefined], ["서울", undefined]]);
    expect(result.rows[1]!.total).toMatchObject({ people: 2, avg: 20 });
  });

  it("서버 응답도 깊이로 자른 명세로 풀어, 접힌 지역 칸의 고유 개수가 빈칸이 아니다", () => {
    // 서버는 깊이로 자른 명세(지역 × 고객)로 센 fact 를 준다
    const facts = [["서울", "a"], ["서울", "b"], ["부산", "c"]].map(([region, customer]) => ({
      dim_values: { region, customer },
      values: { "customer@@COUNT_DISTINCT": 1, "amount@@AVG": 20, "amount@@SUM": 20, "amount@@COUNT": 1 },
    }));
    const dim = (source: string, values: string[]) => ({ source, label: source, type: "text", values: values.map((raw) => ({ raw, label: raw })) });
    const long = {
      dimensions: [dim("region", ["서울", "부산"]), dim("customer", ["a", "b", "c"])],
      values_meta: [], facts, total_source_rows: 4, total_row_groups: null,
    };
    const result = serverPivotResultFromLong(long, { ...spec, depth: { rows: 1 } });
    expect(result.rows.map((r) => r.label)).toEqual(["부산", "서울"]);
    expect(result.rows[1]!.children).toBeUndefined();
    expect(result.rows[1]!.cells["a"]).toMatchObject({ people: 1 });
  });
});

describe("피벗 들어가기 경로", () => {
  const base: PivotSpec = {
    axes: [[{ source: "region" }, { source: "store" }], [{ source: "customer" }]],
    values: [{ agg: "count_distinct", source: "customer", alias: "people" }, { agg: "sum", source: "amount", alias: "sum" }],
  };

  it("경로는 축 마지막 단계 앞까지, 깊이는 경로보다 한 단계 깊게 맞춘다", () => {
    const cut = pivotSpecAtDepth({ ...base, depth: { rows: 1 }, path: { rows: ["서울", "강남"] } });
    expect(cut.path).toEqual({ rows: ["서울"] });
    expect(cut.axes[0]).toHaveLength(2);
    expect(pivotSpecAtDepth({ ...base, path: { rows: [] } }).path).toBeUndefined();
  });

  it("클라이언트는 그 갈래의 원본 행만 세고, 행은 아래 단계부터 보인다", () => {
    const result = runClientPivot(rows, { ...base, path: { rows: ["서울"] } });
    expect(result.rows.map((r) => r.label)).toEqual(["강남", "홍대"]);
    expect(result.grandTotal).toMatchObject({ people: 2, sum: 60 });
  });

  it("서버 응답도 같은 갈래로 걸러 클라이언트와 같은 결과다(경로 단계도 GROUP BY 에 있어 갈래 숫자가 정확)", () => {
    const facts = [
      ["서울", "강남", "a", 10], ["서울", "강남", "b", 20], ["서울", "홍대", "a", 30], ["부산", "서면", "c", 40],
    ].map(([region, store, customer, amount]) => ({
      dim_values: { region, store, customer },
      values: { "customer@@COUNT_DISTINCT": 1, "amount@@SUM": amount as number },
    }));
    const dim = (source: string, values: string[]) => ({ source, label: source, type: "text", values: values.map((raw) => ({ raw, label: raw })) });
    const long = {
      dimensions: [dim("region", ["서울", "부산"]), dim("store", ["강남", "홍대", "서면"]), dim("customer", ["a", "b", "c"])],
      values_meta: [], facts, total_source_rows: 4, total_row_groups: null,
    };
    const spec: PivotSpec = { ...base, path: { rows: ["서울"] } };
    const fromServer = serverPivotResultFromLong(long, spec);
    const fromClient = runClientPivot(rows, spec);
    expect(fromServer.rows.map((r) => [r.label, r.total.sum])).toEqual(fromClient.rows.map((r) => [r.label, r.total.sum]));
    expect(fromServer.leafKeys).toEqual(fromClient.leafKeys);
    expect(fromServer.grandTotal.sum).toBe(60);
  });
});

describe("달력 축과 전체", () => {
  const calendar: PivotSpec = {
    axes: [[], [{ source: "at", transform: "year_month" }]],
    values: [{ agg: "sum", source: "amount" }],
  };
  const rows = [{ at: "2026-11-07", amount: 10 }];
  const long = {
    dimensions: [
      { source: "at_year", label: "연도", values: [{ raw: 2026, label: "2026년" }] },
      { source: "at_year_month", label: "연-월", values: [{ raw: 202611, label: "2026년 11월" }] },
    ],
    facts: [{ dim_values: { at_year: 2026, at_year_month: 202611 }, values: { "amount@@SUM": 10, "amount@@COUNT": 1 } }],
    values_meta: [],
  };

  it("같은 원본의 위 단계를 한 번만 붙이고 원래 명세는 보존한다", () => {
    const full = expandPivotSpec(calendar);
    expect(full.axes[1].map(step => step.transform)).toEqual(["year", "year_month"]);
    expect(expandPivotSpec(full)).toBe(full);
    expect(calendar.axes[1]).toHaveLength(1);
    const date: PivotSpec = { ...calendar, axes: [[{ source: "at", transform: "date" }], []] };
    expect(runClientPivot(rows, date).rows[0]?.children?.[0]?.children?.[0]?.label).toBe("7일");
    const cyclic: PivotSpec = { ...calendar, axes: [[], [{ source: "at", transform: "month" }]] };
    expect(expandPivotSpec(cyclic)).toBe(cyclic);
    const flat: PivotSpec = { ...calendar, axes: [[], [{ source: "at", transform: "year_month", hierarchy: false }]] };
    expect(runClientPivot(rows, flat).columns[0]?.label).toBe("2026년 11월");
  });

  it("한 줄로 보낸 서버 명세를 넘겨도 응답에 없는 연도를 덧붙이지 않는다", () => {
    const flat: PivotSpec = { ...calendar, axes: [[], [{ source: "at", transform: "year_month", hierarchy: false }]] };
    const response = {
      ...long, dimensions: long.dimensions.slice(1),
      facts: [{ ...long.facts[0]!, dim_values: { at_year_month: 202611 } }],
    };
    expect(serverPivotResultFromLong(response, toServerSpec(flat))).toEqual(runClientPivot(rows, flat));
  });

  it("양쪽 모드에서 깊이와 경로를 펼친 축에 적용하고 빈 쪽에 전체를 둔다", () => {
    for (const spec of [calendar, transposePivot(calendar)]) {
      const result = runClientPivot(rows, spec);
      expect(serverPivotResultFromLong(long, spec)).toEqual(result);
      expect(result.rows[0]?.label).toBe(spec.axes[0].length ? "2026년" : "전체");
      expect(result.columns[0]?.label).toBe(spec.axes[1].length ? "2026년" : "전체");
    }
    const drilled = { ...calendar, path: { columns: [2026] } };
    expect(serverPivotResultFromLong(long, drilled)).toEqual(runClientPivot(rows, drilled));
    expect(runClientPivot(rows, { ...calendar, depth: { columns: 1 } }).leafKeys).toEqual(["2026"]);
    const total: PivotSpec = { ...calendar, axes: [[], []] };
    expect(serverPivotResultFromLong({ ...long, dimensions: [], facts: [{ dim_values: {}, values: long.facts[0]!.values }] }, total))
      .toEqual(runClientPivot(rows, total));
  });
});
