import { createColumnHelper } from "../columns/helper";
import { defineColumns } from "../columns/defineColumns";
import { planChart } from "./chart";
import { expect, it } from "vitest";
import { runClientPivot, type PivotShowAs, type PivotSpec } from "./runClientPivot";
import { serverPivotResultFromLong } from "../server/serverPivot";
import { toServerSpec } from "../server/usePivot";

const data = [
  { g: "a", r: "1", c: "x", v: 2 },
  { g: "a", r: "2", c: "x", v: 6 },
  { g: "a", r: "2", c: "y", v: 4 },
  { g: "b", r: "3", c: "x", v: 8 },
];
const columns = [createColumnHelper<typeof data[number]>().number({ key: "v", header: "값", cell: { format: { unit: "원" } } }).build()];
const server = (spec: PivotSpec) => serverPivotResultFromLong({
  dimensions: ["g", "r", "c"].map(source => ({ source, label: source, values: [] })),
  values_meta: [],
  facts: data.map(({ v, ...dim_values }) => ({ dim_values, values: { "v@@SUM": v, "v@@COUNT": 1 } })),
}, spec, { columns });
const base: PivotSpec = {
  axes: [[{ source: "g" }, { source: "r" }], [{ source: "c" }]],
  values: [{ source: "v", agg: "sum" }],
};
it.each<[PivotShowAs, number, number | null, number | null]>([
  ["value", 6, 12, 20], ["row", .6, 1, 1], ["column", 6/16, .6, 1],
  ["grand", .3, .6, 1], ["parent", .75, .6, 1], ["running", 8, 12, 20],
  ["difference", 4, null, null], ["rank", 1, 1, 1],
])("두 모드의 값 보기와 합계 %s", (showAs, cell, subtotal, grand) => {
  const spec = { ...base, values: [{ ...base.values[0]!, showAs }] };
  expect(toServerSpec(spec)).toEqual(toServerSpec(base));
  for (const result of [runClientPivot(data, spec), server(spec)]) {
    expect(result.rows[0]!.children![1]!.cells.x!.v_SUM).toBe(cell);
    expect(result.rows[0]!.total.v_SUM).toBe(subtotal);
    expect(result.grandTotal.v_SUM).toBe(grand);
  }
});

function ratioSpec(scope: "cell" | "row" | "column" | "grand"): PivotSpec {
  return { ...base, values: [
    ...base.values, { source: "v", agg: "count" },
    { source: "v", agg: "sum", alias: "rate", ratio: { numerator: "v_SUM", denominator: "v_COUNT", scope } },
  ] };
}
it.each([["cell", 6], ["row", 3], ["column", 2], ["grand", 1.5]] as const)(
  "비율 분모 %s", (scope, expected) => {
    const spec = ratioSpec(scope);
    for (const result of [runClientPivot(data, spec), server(spec)]) {
      expect(result.rows[0]!.children![1]!.cells.x!.rate).toBe(expected);
      expect(result.grandTotal.rate).toBe(5);
      expect(result.rows[0]!.total.rate).toBe(scope === "grand" || scope === "column" ? 3 : 4);
    }
  },
);
it("비율의 조건과 정렬은 받은 결과에 적용한다", () => {
  const spec: PivotSpec = {
    ...ratioSpec("cell"),
    having: [{ valueKey: "rate", source: "v", agg: "sum", operator: "gt", value: 3 }],
    rowSort: { valueKey: "rate", direction: "desc" },
  };
  expect(toServerSpec(spec)).toEqual(toServerSpec({ ...base, values: spec.values.slice(0, 2) }));
  for (const result of [runClientPivot(data, spec), server(spec)]) {
    expect(result.rows.map(r => r.key)).toEqual(["b", "a"]);
    expect(result.rows[1]!.children!.map(r => r.total.rate)).toEqual([5]);
    expect(result.grandTotal.rate).toBe(5);
  }
});

it("열 단위를 물려받고 계산 값에는 지정한 서식을 우선한다", () => {
  const spec = ratioSpec("grand");
  spec.values[2]!.format = { percent: true, decimals: 1 };
  for (const result of [runClientPivot(data, spec, { columns }), server(spec)]) {
    expect(result.formatValue?.("v_SUM", 10)).toBe("10원");
    expect(result.formatValue?.("v_COUNT", 10)).toBeUndefined();
    expect(result.formatValue?.("rate", .25, "ko-KR")).toBe("25.0%");
    expect(planChart(result, spec, { valueKey: "rate", mark: "stackedBar" }).mark).toBe("groupedBar");
  }
});

it("날짜 열의 최대는 칸과 같은 날짜로 적는다 — 개수와 순위는 숫자 그대로", () => {
  const rows = [
    { r: "a", at: new Date(2026, 10, 2, 8, 5) }, { r: "a", at: new Date(2026, 10, 30, 23, 49) },
  ];
  const dated = defineColumns<{ r: string; at: Date }>([
    { type: "text", key: "r", header: "행" },
    { type: "date", key: "at", header: "주문시각", withTime: true },
  ]);
  const result = runClientPivot(rows, {
    axes: [[{ source: "r" }], []],
    values: [{ source: "at", agg: "max" }, { source: "at", agg: "count" }],
  }, { columns: dated });
  const [max, count] = result.valueKeys as [string, string];
  expect(result.formatValue?.(max, result.grandTotal[max])).toBe("2026-11-30 23:49");
  expect(result.formatValue?.(max, "2026-01-02T08:05:00")).toBe("2026-01-02 08:05");
  expect(result.formatValue?.(count, 2)).toBeUndefined();
});

it("열 값 정렬만 서버로 보내고, 상위와 하위 행은 첫 단계에서 고른다", () => {
  const spec: PivotSpec = {
    ...base, rowSort: { valueKey: "v_SUM", direction: "asc", leafKey: "y", column: { c: "y" } },
    topN: { valueKey: "v_SUM", count: 1 },
  };
  expect(toServerSpec(spec)).toEqual({
    ...toServerSpec(base), sort: { value: "v", agg: "SUM", direction: "asc", column: { c: "y" } },
  });
  for (const run of [(s: PivotSpec) => runClientPivot(data, s), server]) {
    expect(run(spec).rows.map(r => r.key)).toEqual(["a"]);
    expect(run({ ...spec, topN: { ...spec.topN!, bottom: true } }).rows.map(r => r.key)).toEqual(["b"]);
    expect(run({ ...spec, topN: undefined }).rows.map(r => r.key)).toEqual(["a", "b"]);
    expect(run({ ...base, rowSort: { direction: "desc" } }).rows.map(r => r.key)).toEqual(["b", "a"]);
  }
});
it("열 키만 적은 정렬은 서버로 보내지 않고 받은 결과에 적용한다 — 날짜가 빈 열의 키 \"null\" 을 보내면 서버가 400 으로 막는다", () => {
  const rows = [{ g: "a", c: "2026-02-01", v: 9 }, { g: "a", c: null, v: 1 }, { g: "b", c: null, v: 3 }];
  const flat: PivotSpec = { ...base, axes: [[{ source: "g" }], [{ source: "c" }]] };
  const spec: PivotSpec = { ...flat, rowSort: { valueKey: "v_SUM", direction: "desc", leafKey: "null" } };
  expect(toServerSpec(spec)).toEqual(toServerSpec(flat));
  const response = {
    dimensions: ["g", "c"].map(source => ({ source, label: source, values: [] })), values_meta: [],
    facts: rows.map(({ v, ...dim_values }) => ({ dim_values, values: { "v@@SUM": v } })),
  };
  for (const result of [runClientPivot(rows, spec), serverPivotResultFromLong(response, spec)]) {
    expect(result.rows.map(r => r.key)).toEqual(["b", "a"]);
  }
});
it("연도 차트의 상위 행은 시간순으로 되돌리거나 빈 기간을 채우지 않는다", () => {
  const spec: PivotSpec = {
    ...base, axes: [[{ source: "d", transform: "year" }], []], topN: { valueKey: "v_SUM", count: 2 },
  };
  const result = runClientPivot([{ d: "2020-01-01", v: 1 }, { d: "2023-01-01", v: 2 }], spec);
  expect(planChart(result, spec).ticks.map(t => t.key)).toEqual(["2023", "2020"]);
});

it("두 축의 라벨과 형제별 상위 행을 고른 뒤에도 전체 합계는 보존한다", () => {
  const spec: PivotSpec = {
    ...base, axes: [
      [{ source: "g", filter: { operator: "startsWith", text: "A" } },
       { source: "r", filter: { topN: { count: 1, valueKey: "v_SUM" } } }],
      [{ source: "c", filter: { operator: "contains", text: "Y" } }],
    ],
  };
  expect(toServerSpec(spec)).toEqual(toServerSpec(base));
  for (const result of [runClientPivot(data, spec), server(spec)]) {
    expect(result.rows.map(r => r.key)).toEqual(["a"]);
    expect(result.rows[0]!.children!.map(r => r.key)).toEqual(["a|2"]);
    expect(result.leafKeys).toEqual(["y"]);
    expect(result.grandTotal.v_SUM).toBe(20);
  }
});

it("열 묶음과 말단 열마다 합계로 상위와 하위를 고른다", () => {
  const spec: PivotSpec = {
    ...base, axes: [[{ source: "r" }], [
      { source: "g", filter: { topN: { valueKey: "v_SUM", count: 1 } } },
      { source: "c", filter: { topN: { valueKey: "v_SUM", bottom: true, count: 1 } } },
    ]],
  };
  for (const result of [runClientPivot(data, spec), server(spec)]) {
    expect(result.leafKeys).toEqual(["a|y"]);
    expect(result.colTotals).toEqual({ "a|y": { v_SUM: 4 } });
    expect(result.grandTotal.v_SUM).toBe(20);
  }
});

it("선택지 라벨로 두 모드의 행을 정렬하고 열을 거르며, 선택지에 없으면 서버 라벨을 쓴다", () => {
  const helper = createColumnHelper<typeof data[number]>();
  const labels = [
    helper.text({ key: "g", header: "그룹", options: [{ value: "a", label: "Zulu" }, { value: "b", label: "Alpha" }] }).build(),
    helper.text({ key: "c", header: "채널", options: [{ value: "x", label: "온라인" }] }).build(),
  ];
  const spec: PivotSpec = {
    ...base, axes: [[{ source: "g" }], [{ source: "c", filter: { text: "온" } }]],
    rowSort: { direction: "asc" },
  };
  const response = {
    dimensions: [
      { source: "g", label: "그룹", values: [] },
      { source: "c", label: "채널", values: [{ raw: "x", label: "채널 X" }, { raw: "y", label: "채널 Y" }] },
    ],
    values_meta: [],
    facts: data.map(({ v, g, c }) => ({ dim_values: { g, c }, values: { "v@@SUM": v } })),
  };
  for (const result of [runClientPivot(data, spec, { columns: labels }), serverPivotResultFromLong(response, spec, { columns: labels })]) {
    expect(result.rows.map(row => row.label)).toEqual(["Alpha", "Zulu"]);
    expect(result.leafLabels).toEqual({ x: ["온라인"] });
  }
  const unfiltered = serverPivotResultFromLong(response, { ...spec, axes: [spec.axes[0], [{ source: "c" }]] }, { columns: labels });
  expect(unfiltered.leafLabels.y).toEqual(["채널 Y"]);
});
