import { describe, expect, it } from "vitest";
import { pivotCellStages } from "./cellFilter";
import { expandPivotSpec, PIVOT_SEPARATOR } from "./axes";
import { runClientPivot, type PivotSpec } from "./runClientPivot";
import { filterAndSortRows } from "../client/runClientQuery";
import { defineColumns } from "../columns/defineColumns";

const rows = [
  { channel: "온라인", ordered_at: "2025-12-31", amount: 15_000 },
  { channel: "온라인", ordered_at: "2026-01-01", amount: 25_000 },
  { channel: "매장", ordered_at: "2026-03-05", amount: 9_000 },
  { channel: "온라인", ordered_at: "2026-11-30", amount: 12_000 },
];

const columns = defineColumns<(typeof rows)[number]>([
  { type: "text", key: "channel", header: "채널" },
  { type: "date", key: "ordered_at", header: "주문일" },
  { type: "number", key: "amount", header: "금액" },
]);

describe("pivotCellStages — 칸 하나의 원본 행 조건", () => {
  it("변환 없는 값은 같음, 연도 · 연-월 · 구간은 이상 · 미만, 겹치는 범위는 좁은 쪽만", () => {
    const axes = [[{ source: "channel" }], [{ source: "ordered_at", transform: "year" }, { source: "ordered_at", transform: "year_month" }]] as const;
    expect(pivotCellStages(axes, ["온라인"], [2026, 202611])).toEqual([
      { columnFilters: [{ id: "channel", value: "온라인" }], columnFilterFns: { channel: "equals" } },
      { columnFilters: [{ id: "ordered_at", value: "2026-11-01" }], columnFilterFns: { ordered_at: "greaterThanOrEqualTo" } },
      { columnFilters: [{ id: "ordered_at", value: "2026-12-01" }], columnFilterFns: { ordered_at: "lessThan" } },
    ]);
    expect(pivotCellStages([[{ source: "amount", transform: "range_10k" }], []], [10_000], [])).toEqual([
      { columnFilters: [{ id: "amount", value: 10_000 }], columnFilterFns: { amount: "greaterThanOrEqualTo" } },
      { columnFilters: [{ id: "amount", value: 20_000 }], columnFilterFns: { amount: "lessThan" } },
    ]);
  });

  it("해 없는 월 · 빈 값 · 아무 값도 없는 총계 칸은 null", () => {
    expect(pivotCellStages([[{ source: "ordered_at", transform: "month" }], []], [11], [])).toBeNull();
    expect(pivotCellStages([[{ source: "channel" }], []], [null], [])).toBeNull();
    expect(pivotCellStages([[{ source: "channel" }], []], [], [])).toBeNull();
  });

  it("그 조건으로 거른 원본 행을 다시 세면 칸 값과 같다(연-분기 12월 말 · 1월 초 경계 포함)", () => {
    const spec: PivotSpec = {
      axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "year_quarter" }]],
      values: [{ agg: "sum", source: "amount" }],
    };
    const result = runClientPivot(rows, spec);
    for (const row of result.rows) {
      for (const leaf of result.leafKeys) {
        const value = row.cells[leaf]?.amount_SUM;
        if (value === undefined) continue;
        const stages = pivotCellStages(expandPivotSpec(spec).axes, [row.value], leaf.split(PIVOT_SEPARATOR).map(Number))!;
        const kept = filterAndSortRows(rows, columns, { filterStages: stages });
        expect(kept.reduce((s, r) => s + r.amount, 0)).toBe(value);
      }
    }
  });
});
