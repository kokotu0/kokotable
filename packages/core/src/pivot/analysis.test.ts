import { describe, expect, it } from "vitest";
import { sanitizePivotSpec } from "../addons/preset";
import { orderPivotColumns, pivotColumnRefs, sanitizePivotAnalysis, withPivotColumnOrder } from "./analysis";
import { runClientPivot, type PivotSpec } from "./runClientPivot";
import { decodePivotView, encodePivotView } from "./viewUrl";

const spec: PivotSpec = {
  axes: [[{ source: "team" }], [{ source: "zone" }]],
  values: [{ source: "price", agg: "sum" }, { source: "units", agg: "sum" }],
};
const rows = [
  { team: "A", zone: 1, price: 10, units: 5 },
  { team: "A", zone: "1", price: 3, units: 6 },
  { team: "B", zone: 1, price: 10, units: 3 },
  { team: "C", zone: 1, price: 2, units: 1 },
];
const price = "price_SUM";
const units = "units_SUM";

describe("원본 경로별 집계 조건과 우선순위", () => {
  it("중복 라벨도 원본 자료형으로 구별하고 동점은 다음 기준으로 정렬한다", () => {
    const result = runClientPivot(rows, {
      ...spec,
      columnOrder: [{ zone: "1" }, { zone: 1 }],
      prioritySort: [{ valueKey: price, column: { zone: 1 }, direction: "desc" }, { valueKey: units, direction: "asc" }],
      valueFilters: [{ valueKey: price, column: { zone: 1 }, operator: "top_pct", value: 25 }],
    }, { labelOf: () => "같음" });
    expect(result.rows.map(r => r.value)).toEqual(["B", "A"]);
    expect(result.grandTotal).toEqual({ [price]: 25, [units]: 15 });
    expect(result.columns.map(c => c.value)).toEqual(["1", 1]);
    expect(result.leafKeys.map(k => result.rows[1]!.cells[k]?.[price])).toEqual([3, 10]);
  });

  it("문자열과 숫자가 같은 라벨이어도 선택한 갈래의 값만 집계한다", () => {
    const result = runClientPivot(rows, {
      ...spec, axes: [[], [{ source: "zone" }, { source: "team" }]], path: { columns: ["1"] },
    });
    expect(result.grandTotal[price]).toBe(3);
  });

  it("하위 비율은 건수와 구별하고 조건을 차례로 적용해 모수를 줄이지 않는다", () => {
    const result = runClientPivot(rows, {
      ...spec,
      valueFilters: [
        { valueKey: units, operator: "gt", value: 2 },
        { valueKey: price, operator: "bottom_pct", value: 34 },
      ],
    });
    expect(result.rows.map(r => r.value)).toEqual(["B"]);
  });

  it("빈 값과 구분자, 널을 경로에서 잃지 않고 부모를 유지한다", () => {
    const parts = [["", "a|b"], ["|a", "b"], ["", null], ["", "null"]];
    const config: PivotSpec = {
      ...spec, axes: [[], [{ source: "team" }, { source: "zone" }]],
      columnOrder: [{ team: "", zone: "null" }, { team: "|a", zone: "b" }],
    };
    const result = runClientPivot(parts.map(([team, zone], price) => ({ team, zone, price, units: 1 })), config);
    expect(result.columns.map(n => n.children?.length)).toEqual([3, 1]);
    expect(pivotColumnRefs(result, config).size).toBe(4);
    expect(result.colTotals[result.leafKeys[0]!]![price]).toBe(3);
  });

  it("링크와 프리셋을 복원하고 잘못된 조건·중복 값·사라진 축을 거른다", () => {
    const config: PivotSpec = {
      ...spec, columnOrder: [{ zone: null }, { zone: false }],
      prioritySort: [{ axis: "team", direction: "asc" }, { valueKey: units, direction: "desc" }],
      valueFilters: [{ valueKey: price, column: { zone: 1 }, operator: "gte", value: 0 }],
    };
    const link = encodePivotView({ spec: config, depth: {}, path: { rows: [], columns: [] } });
    expect(decodePivotView(link)?.spec).toEqual(config);
    expect(sanitizePivotSpec({ ...config, values: [...config.values, config.values[0]] })).toBeUndefined();
    expect(sanitizePivotSpec({ ...config, valueFilters: [
      { valueKey: units, operator: "bottom_pct", value: 101 },
      { valueKey: units, column: { zone: [] }, operator: "gt", value: 0 },
    ] })?.valueFilters).toBeUndefined();
    expect(sanitizePivotAnalysis({ ...config, axes: [[], []] })).toEqual({
      ...spec, axes: [[], []], prioritySort: [{ valueKey: units, direction: "desc" }],
    });
  });
});

describe("달력 비교", () => {
  const dates = ["2024-12-12", "2025-01-01", "2025-02-14", "2025-04-07", "2026-01-02"];
  const data = dates.map((date, i) => ({ date, price: [10, 0, 20, 30, 90][i], units: i + 1 }));
  const calendar: PivotSpec = {
    ...spec, axes: [[], [{ source: "date", transform: "year_month" }]],
    compare: { period: "month", mode: "pct" },
  };
  it("연도 경계를 넘되 건너뛴 달과 0 분모는 빈칸이다", () => {
    const result = runClientPivot(data, calendar);
    expect(result.leafKeys.map(k => result.colTotals[k]![price])).toEqual([null, -1, null, null, null]);
    expect(result.leafKeys.map(k => result.rows[0]!.cells[k]![units])).toEqual([null, 1, 0.5, null, null]);
    expect(result.formats?.[price]?.percent).toBe(true);
    expect(result.grandTotal[price]).toBeNull();
  });
  it("행 축의 전년 차이는 정렬과 독립적이다", () => {
    const result = runClientPivot(data, {
      ...calendar, axes: [[{ source: "date", transform: "year" }], []],
      compare: { period: "year", mode: "diff" }, prioritySort: [{ direction: "desc" }],
    });
    expect(result.rows.map(r => r.total[price])).toEqual([40, 40, null]);
  });
  it("비교와 특정 열의 원본 조건을 함께 적용하지 않는다", () => {
    const config = sanitizePivotAnalysis({
      ...calendar, prioritySort: [{ direction: "asc", valueKey: price, column: { date_year: 2025, date_year_month: 202501 } }],
    });
    expect(config.compare).toBeUndefined();
    expect(config.prioritySort).toHaveLength(1);
  });
});

describe("집계 뒤 상위·하위 비율", () => {
  const data = [40, 30, 30, 10, null, null].map((n, i) => ({
    team: String(i), zone: n === null ? "다른 열" : "대상", price: n ?? 0, units: i,
  }));
  const rank = (value: number, bottom = false) => ({
    column: { zone: "대상" }, valueKey: price, operator: bottom ? "bottom_pct" as const : "top_pct" as const, value,
  });
  const selected = (valueFilters: PivotSpec["valueFilters"]) =>
    runClientPivot(data, { ...spec, valueFilters }).rows.map(row => row.value);
  it("경계 동점과 빈 그룹을 포함해 순위를 정하고 100%면 전부 남긴다", () => {
    expect(selected([rank(16.6)])).toEqual(["0"]);
    expect(selected([rank(16.7)])).toEqual(["0", "1", "2"]);
    expect(selected([rank(50)])).toEqual(["0", "1", "2"]);
    expect(selected([rank(50.1)])).toEqual(["0", "1", "2", "3"]);
    expect(selected([rank(1, true)])).toEqual(["3"]);
    expect(selected([rank(70, true)])).toHaveLength(6);
    expect(selected([rank(100)])).toHaveLength(6);
  });
  it("각 값의 순위를 같은 모집단에서 따로 구해 조건 순서와 관계없이 모두 만족해야 한다", () => {
    const second = { valueKey: units, operator: "top_pct" as const, value: 60 };
    expect(selected([rank(40), second])).toEqual(["2"]);
    expect(selected([second, rank(40)])).toEqual(["2"]);
  });
  it("잘못된 비율은 저장하거나 실행하지 않는다", () => {
    for (const value of [0, -0.1, NaN, Infinity, 100.01]) {
      expect(sanitizePivotSpec({ ...spec, valueFilters: [rank(value)] })?.valueFilters).toBeUndefined();
    }
  });
});

it("열 갈래 안에서도 상위 원본 경로로 조건과 표시 순서를 구별한다", () => {
  const config: PivotSpec = {
    ...spec, axes: [[{ source: "team" }], [{ source: "zone" }, { source: "units" }]],
    path: { columns: [1] },
    columnOrder: [{ zone: 1, units: 5 }, { zone: 1, units: 1 }],
    valueFilters: [{ valueKey: price, column: { zone: 1, units: 5 }, operator: "gte", value: 10 }],
  };
  const result = runClientPivot(rows, config);
  expect(result.rows.map(row => row.label)).toEqual(["A"]);
  expect(result.leafKeys).toEqual(["5", "1", "3"]);
  expect(pivotColumnRefs(result, config).get("5")).toEqual({ zone: 1, units: 5 });
});

describe("withPivotColumnOrder — 화면에서 옮긴 열 순서를 명세에 적는다", () => {
  const nested: PivotSpec = { axes: [[{ source: "team" }], [{ source: "year" }, { source: "zone" }]], values: [{ source: "price", agg: "sum" }] };
  const data = [2025, 2026].flatMap(year => ["동", "서"].map(zone => ({ team: "A", year, zone, price: 1 })));

  it("같은 순서로 다시 그리고, 지금 보이지 않는 갈래의 자리는 지킨다", () => {
    const result = runClientPivot(data, nested);
    const reversed = [...result.leafKeys].reverse();
    const moved = withPivotColumnOrder(result, nested, reversed)!;
    expect(orderPivotColumns(result, moved).leafKeys).toEqual(reversed);
    // 2026년 안으로 들어가 그 안의 순서만 바꾼다
    const inside: PivotSpec = { ...moved, path: { columns: [2026] } };
    const branch = runClientPivot(data.filter(row => row.year === 2026), nested);
    const again = withPivotColumnOrder(branch, inside, branch.leafKeys)!;
    expect(again.columnOrder).toEqual([
      { year: 2026, zone: "동" }, { year: 2026, zone: "서" }, { year: 2025, zone: "서" }, { year: 2025, zone: "동" },
    ]);
  });

  it("결과에 없는 열이 섞이면 적지 않는다", () => {
    const result = runClientPivot(data, nested);
    expect(withPivotColumnOrder(result, nested, [...result.leafKeys, "없는 열"])).toBeUndefined();
  });
});
