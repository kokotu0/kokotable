import { describe, expect, it } from "vitest";
import { planChart } from "./chart";
import { runClientPivot, type PivotSpec } from "./runClientPivot";
import { serverPivotResultFromLong, type ServerPivotFact } from "./serverPivot";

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
  const rows = Array.from({ length: 11 }, (_, i) => ({ at: "2025-01-01", item: "상품", category: i === 10 ? "__other__" : `c${i}`, amount: i + 1 }));
  const spec: PivotSpec = { axes: [[{ source: "at", transform: "year" }, { source: "item" }], [{ source: "category" }]],
    values: [{ source: "amount", agg: "sum" }], compare: { period: "year", mode: "pct" }, path: { rows: [2025] } };
  const plan = planChart(runClientPivot(rows, spec), spec);
  // 가장 큰 갈래의 이름이 "__other__" 여도 접은 기타와 섞이지 않는다
  expect(plan.rows.find(row => row.color === "__other__")?.value).toBe(11);
  const other = plan.series.filter(s => s.other);
  expect(other).toHaveLength(1);
  expect(plan.rows.find(row => row.color === other[0]!.key)?.value).toBe(3);
  expect(new Set(plan.series.map(s => s.key)).size).toBe(10);
  expect(plan.rows.reduce((sum, row) => sum + (row.value ?? 0), 0)).toBe(66);
});

it("눈금의 이름이 __other__ 여도 접은 기타 눈금과 섞이지 않는다", () => {
  const rows = Array.from({ length: 51 }, (_, i) => ({ item: i === 50 ? "__other__" : `c${i}`, amount: i + 1 }));
  const spec: PivotSpec = { axes: [[{ source: "item" }], []], values: [{ source: "amount", agg: "sum" }] };
  const plan = planChart(runClientPivot(rows, spec), spec);
  const other = plan.ticks.filter(t => t.other);
  expect(other).toHaveLength(1);
  expect(new Set(plan.ticks.map(t => t.key)).size).toBe(31);
  expect(plan.rows.find(r => r.x === "__other__")?.value).toBe(51);
  expect(plan.rows.find(r => r.x === other[0]!.key)?.value).toBe(231);
});

describe("관계 축 — 한 주문이 여러 갈래에 든다", () => {
  /** 2025년 주문을 상태 × 관계 축으로 센 서버 응답. 소계는 겹침 없이 원본에서 센 값 */
  const pivotOf = (source: string, groups: Record<string, number>, total: number, flip = false) => {
    const spec: PivotSpec = {
      axes: flip ? [[{ source: "at", transform: "year" }, { source }], [{ source: "status" }]]
        : [[{ source: "at", transform: "year" }, { source: "status" }], [{ source }]],
      values: [{ source: "amount", agg: "sum" }], path: { rows: [2025] },
    };
    const fact = (dims: Record<string, unknown>, amount: number, rolled_up?: string[]): ServerPivotFact =>
      ({ dim_values: { at_year: 2025, ...dims }, values: { "amount@@SUM": amount }, ...(rolled_up && { rolled_up }) });
    const names = Object.keys(groups);
    const dimension = (name: string, values: unknown[]) => ({ source: name, label: name, values: values.map(raw => ({ raw, label: String(raw) })) });
    const result = serverPivotResultFromLong({
      dimensions: [dimension("at_year", [2025]), dimension("status", ["완료"]), dimension(source, names)], values_meta: [],
      facts: [
        ...names.map(name => fact({ status: "완료", [source]: name }, groups[name]!)),
        ...names.map(name => fact({ [source]: name }, groups[name]!, ["status"])),
        fact({ status: "완료" }, total, [source]), fact({}, total, ["status", source]),
      ],
    }, spec);
    return { result, spec };
  };

  it("원본 소계보다 큰 겹친 갈래는 자동으로도, 직접 골라도 쌓지 않는다", () => {
    const { result, spec } = pivotOf("lines.product", { 의자: 100, 책상: 100 }, 100);
    expect(result.rows[0]!.total.amount_SUM).toBe(100);
    expect(planChart(result, spec)).toMatchObject({ mark: "groupedBar", noteKind: "notAdditive" });
    expect(planChart(result, spec, { mark: "stackedBar" })).toMatchObject({ mark: "groupedBar", noteKind: "notAdditive" });
    expect(planChart(result, spec, { mark: "stackedArea" })).toMatchObject({ mark: "line", noteKind: "notAdditive" });
    const mixed = pivotOf("lines.product", { 의자: 100, 반품: -100 }, 0);
    expect(planChart(mixed.result, mixed.spec, { mark: "stackedBar" }).mark).toBe("groupedBar");
    const large = pivotOf("lines.product", { 의자: 1e10, 책상: 1 }, 1e10);
    expect(planChart(large.result, large.spec).mark).toBe("groupedBar");
    // 축을 바꿔 관계 축이 행에 있어도 같다
    const flipped = pivotOf("lines.product", { 의자: 100, 책상: 100 }, 100, true);
    expect(planChart(flipped.result, flipped.spec, { x: "columns" })).toMatchObject({ mark: "groupedBar", noteKind: "notAdditive" });
  });

  it("겹치지 않는 관계 갈래(N:1)는 그대로 쌓고, 숨긴 열이 있어 확인할 수 없으면 쌓지 않는다", () => {
    const { result, spec } = pivotOf("customer.grade", { GOLD: 0.1, VIP: 0.2 }, 0.3);
    expect(planChart(result, spec)).toMatchObject({ mark: "stackedBar" });
    const stacked = { mark: "stackedBar" as const };
    expect(planChart({ ...result, partialRows: true }, spec, stacked).mark).toBe("stackedBar");
    expect(planChart({ ...result, hasHaving: true }, spec, stacked).mark).toBe("stackedBar");
    expect(planChart(result, { ...spec, topN: { count: 3, valueKey: "amount_SUM" } }, stacked).mark).toBe("stackedBar");
    expect(planChart({ ...result, rows: result.rows.map(r => ({ ...r, total: { amount_SUM: 5 } })) }, spec).mark).toBe("groupedBar");
  });

  it("일부 관계 갈래만 남으면 합이 우연히 원본 소계와 같아도 쌓지 않는다", () => {
    const { result, spec } = pivotOf("lines.product", { A: 100, B: 100 }, 200);
    const grouped = (data: typeof result, request = spec) => {
      expect(planChart(data, request, { mark: "stackedBar" }).mark).toBe("groupedBar");
    };
    grouped({ ...result, droppedColumns: 1 });
    const flipped = pivotOf("lines.product", { A: 100, B: 100 }, 200, true);
    const byRow = (data: typeof result, request = flipped.spec) =>
      planChart(data, request, { x: "columns", mark: "stackedBar" }).mark;
    expect(byRow({ ...flipped.result, partialRows: true })).toBe("groupedBar");
    expect(byRow({ ...flipped.result, hasHaving: true })).toBe("groupedBar");
    expect(byRow(flipped.result, { ...flipped.spec, topN: { count: 2, valueKey: "amount_SUM" } })).toBe("groupedBar");
    expect(byRow({ ...flipped.result, droppedColumns: 1 })).toBe("stackedBar");
    grouped(result, { ...spec, axes: [spec.axes[0], [{ source: "lines.product", filter: { text: "ABC" } }]] });
    const many = pivotOf("lines.product", Object.fromEntries(Array.from({ length: 11 }, (_, n) => [`p${n}`, 100])), 1100);
    expect(planChart({ ...many.result, droppedColumns: 1 }, many.spec).series.some(s => s.other)).toBe(false);
  });

  it("겹친 갈래가 넘치면 기타로 더하지 않고 뺀다 — 계열과 눈금 모두", () => {
    const many = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, 100]));
    const series = pivotOf("lines.product", many(11), 100);
    const plan = planChart(series.result, series.spec);
    expect(plan.series).toHaveLength(9);
    expect(plan.series.some(s => s.other)).toBe(false);
    expect(plan.folded.series).toBe(2);
    const ticks = pivotOf("lines.product", many(51), 100, true);
    const byTick = planChart(ticks.result, ticks.spec);
    expect(byTick.ticks).toHaveLength(30);
    expect(byTick.ticks.some(t => t.other)).toBe(false);
    expect(byTick.folded.ticks).toBe(21);
    // 겹치지 않으면 기타로 접어 합계를 지킨다
    const safe = pivotOf("customer.grade", many(11), 1100);
    expect(planChart(safe.result, safe.spec).rows.reduce((a, r) => a + (r.value ?? 0), 0)).toBe(1100);
  });
});
