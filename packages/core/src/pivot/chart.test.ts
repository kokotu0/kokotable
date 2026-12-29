import { describe, expect, it } from "vitest";
import { planChart } from "./chart";
import { runClientPivot, type PivotSpec } from "./runClientPivot";

const orders = [
  { channel: "온라인", grade: "VIP", at: "2026-01-10", amount: 10 },
  { channel: "온라인", grade: "GOLD", at: "2026-03-02", amount: 20 },
  { channel: "매장", grade: "VIP", at: "2026-03-20", amount: 30 },
  { channel: "전화", grade: "GOLD", at: "2026-06-01", amount: 5 },
];

describe("planChart — 피벗 → 차트 추천", () => {
  it("축을 바꾸면 열의 기간이 가로축, 합계 + 명목형 색이면 쌓은 막대. 빈 달은 0 으로 채운다", () => {
    const spec: PivotSpec = { axes: [[{ source: "channel" }], [{ source: "at", transform: "year_month" }]], values: [{ agg: "sum", source: "amount" }] };
    const plan = planChart(runClientPivot(orders, spec), spec, { x: "columns" });
    expect(plan.mark).toBe("stackedBar");
    expect(plan.x).toEqual({ axis: "columns", time: true });
    expect(plan.color).toEqual({ axis: "rows" });
    expect(plan.ticks.map((t) => t.label)).toEqual(["1월", "2월", "3월", "4월", "5월", "6월"]);
    expect(plan.rows.find((r) => r.x === "2026|202602" && r.color === "온라인")!.value).toBe(0);
    expect(plan.rows.find((r) => r.x === "2026|202603" && r.color === "매장")!.value).toBe(30);
  });

  it("날짜 없는 행이 있어도 빈 달을 채우고, 빈 값 눈금은 맨 뒤에 둔다", () => {
    const withNull = [...orders, { channel: "전화", grade: "VIP", at: null as unknown as string, amount: 1 }];
    const spec: PivotSpec = { axes: [[{ source: "at", transform: "year_month" }], [{ source: "channel" }]], values: [{ agg: "sum", source: "amount" }] };
    const plan = planChart(runClientPivot(withNull, spec), spec);
    expect(plan.ticks.slice(0, 6).map((t) => t.key)).toEqual(["2026|202601", "2026|202602", "2026|202603", "2026|202604", "2026|202605", "2026|202606"]);
    expect(plan.ticks).toHaveLength(7);
  });

  it("계열이 10개 넘으면 상위 9 + 기타(합계는 나머지를 더한다), 평균이면 기타 없이 뺀다", () => {
    const many = Array.from({ length: 28 }, (_, i) => ({ channel: `c${i % 14}`, grade: "VIP", at: i < 14 ? "2025-01-01" : "2026-01-01", amount: (i % 14) + 1 }));
    const spec: PivotSpec = { axes: [[{ source: "at", transform: "year" }], [{ source: "channel" }]], values: [{ agg: "sum", source: "amount" }] };
    const plan = planChart(runClientPivot(many, spec), spec);
    expect(plan.x.axis).toBe("rows");
    expect(plan.series).toHaveLength(10);
    expect(plan.series[9]).toEqual({ key: "__other__", label: "기타", other: true });
    expect(plan.folded.series).toBe(5);
    expect(plan.rows.filter((r) => r.color === "__other__").map((r) => r.value)).toEqual([15, 15]);
    const avg: PivotSpec = { ...spec, values: [{ agg: "avg", source: "amount" }] };
    const avgPlan = planChart(runClientPivot(many, avg), avg);
    expect(avgPlan.series).toHaveLength(9);
    expect(avgPlan.series.some((s) => s.other)).toBe(false);
  });

  it("두 축이 넘치면 히트맵, 막대를 고르면 양쪽 모두 기타로 접어 합계를 보존한다", () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ channel: String(i), grade: String(i), amount: 1 }));
    const spec: PivotSpec = { axes: [[{ source: "grade" }], [{ source: "channel" }]], values: [{ agg: "sum", source: "amount" }], maxPivotValues: 60 };
    const result = runClientPivot(many, spec);
    for (const x of ["rows", "columns"] as const) {
      expect(planChart(result, spec, { x })).toMatchObject({ mark: "heatmap", folded: { ticks: 0, series: 0 } });
      const plan = planChart(result, spec, { x, mark: "bar" });
      expect(plan.mark).toBe("bar");
      expect(plan.folded).toEqual({ ticks: 30, series: 51 });
      expect(plan.rows.reduce((total, row) => total + (row.value ?? 0), 0)).toBe(60);
    }
  });
});

it("비교 기간을 지나 들어간 갈래에서는 합계 차트의 나머지 계열도 기타에 포함한다", () => {
  const rows = Array.from({ length: 11 }, (_, i) => ({ at: "2025-01-01", item: "상품", category: `c${i}`, amount: i + 1 }));
  const spec: PivotSpec = { axes: [[{ source: "at", transform: "year" }, { source: "item" }], [{ source: "category" }]],
    values: [{ source: "amount", agg: "sum" }], compare: { period: "year", mode: "pct" }, path: { rows: [2025] } };
  const plan = planChart(runClientPivot(rows, spec), spec);
  expect(plan.rows.find(row => row.color === "__other__")?.value).toBe(3);
  expect(plan.rows.reduce((sum, row) => sum + (row.value ?? 0), 0)).toBe(66);
});
