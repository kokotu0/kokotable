// 피벗 결과 보기 — PivotView 의 표 / 차트 전환(비제어 · 제어 · 키보드), PivotChart 의 모양별 그리기
// (막대 · 쌓은 막대 · 묶은 막대 · 선 · 면적 · 쌓은 면적 · 히트맵 대신 표 · 빈 차트 · 음수면 나란히),
// usePivotChartModel · niceTicks · planChart 의 noteKind, 클라이언트 · 서버 모드, PivotTable 의 묶음 행 · 합계 줄 모양
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineColumns, type PivotChartPlan, type PivotSpec, type PivotState, type TableResponse } from "kokotable";
import { runClientPivot } from "kokotable/engine";
import { DEFAULT_LABELS, EN_LABELS, KokoHeadlessProvider, niceTicks, pivotChartColor, usePivotChartModel } from "kokotable/renderers/core";
import {
  KokoProvider, PivotChart, PivotTable, PivotView, planChart, useKokoTable, usePivot, type PivotViewProps,
} from "kokotable/table";
import type { ServerPivotLongResponse } from "../../../../core/src/server/serverPivot";
import { pick, selectedLabel } from "../../../../../tests/renderers/__tests__/selectMenu";

afterEach(cleanup);

interface Sale { channel: string; region: string; kind: string; ordered_at: string; amount: number }

const SALES: Sale[] = [
  { channel: "쿠팡", region: "서울", kind: "온라인", ordered_at: "2025-11-03", amount: 100 },
  { channel: "쿠팡", region: "부산", kind: "온라인", ordered_at: "2025-12-10", amount: 200 },
  { channel: "네이버", region: "서울", kind: "온라인", ordered_at: "2026-01-05", amount: 300 },
  { channel: "네이버", region: "부산", kind: "온라인", ordered_at: "2026-02-05", amount: 400 },
  { channel: "자사몰", region: "서울", kind: "온라인", ordered_at: "2026-02-15", amount: 500 },
];

const columns = defineColumns<Sale>([
  { type: "text", key: "channel", header: "채널" },
  { type: "text", key: "region", header: "지역" },
  { type: "text", key: "kind", header: "구분" },
  { type: "date", key: "ordered_at", header: "주문일" },
  { type: "number", key: "amount", header: "금액" },
]);

const sum = [{ source: "amount", agg: "sum" as const }];
const BY_REGION: PivotSpec = { axes: [[{ source: "channel" }], [{ source: "region" }]], values: sum };

/** 그 명세로 센 결과의 차트 추천 */
const planOf = (rows: Sale[], spec: PivotSpec) => planChart(runClientPivot(rows, spec), spec);

/** 2026-01-01 부터 n 일 — 지역을 번갈아 */
const daily = (n: number, amount: (i: number) => number = (i) => 10 + i): Sale[] => Array.from({ length: n }, (_, i) => {
  const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
  return { channel: "쿠팡", region: i % 2 ? "부산" : "서울", kind: "온라인", ordered_at: d, amount: amount(i) };
});

const chartOf = (container: HTMLElement) => container.querySelector<HTMLElement>("[data-koko-pivot-chart]")!;
const bars = (container: HTMLElement) => container.querySelectorAll("[data-koko-chart-bar]");
const paths = (container: HTMLElement) => container.querySelectorAll("svg path");
const notes = (container: HTMLElement) => container.querySelector("[data-koko-chart-notes]")?.textContent ?? "";

describe("planChart — 쌓지 않은 까닭(noteKind)", () => {
  it("합계 · 명목형 색은 쌓고 까닭이 없다", () => {
    const plan = planOf(SALES, BY_REGION);
    expect(plan.mark).toBe("stackedBar");
    expect(plan.noteKind).toBeUndefined();
    expect(plan.note).toBeUndefined();
  });

  it("평균은 더할 수 없어 나란히 — notAdditive", () => {
    const plan = planOf(SALES, { ...BY_REGION, values: [{ source: "amount", agg: "avg" }] });
    expect(plan.mark).toBe("groupedBar");
    expect(plan.noteKind).toBe("notAdditive");
  });

  it("색이 순서 있는 갈래(연도)면 견주어 — ordered", () => {
    const plan = planOf(SALES, { axes: [[{ source: "ordered_at", transform: "year_month" }], [{ source: "ordered_at", transform: "year" }]], values: sum });
    expect(plan.mark).toBe("line");
    expect(plan.noteKind).toBe("ordered");
  });
});

describe("PivotChart — 모양마다", () => {
  it("bar — 기본은 세로 막대, 가로 방향도 고를 수 있다", () => {
    const plan = planOf(SALES, { axes: [[{ source: "channel" }], [{ source: "kind" }]], values: sum });
    const { container, rerender } = render(<PivotChart plan={plan} />);
    expect(chartOf(container).dataset.kokoPivotChart).toBe("bar");
    expect(container.querySelector("[data-koko-chart-bars=vertical]")).toBeTruthy();
    expect(Array.from(bars(container)).some((bar) => (bar as HTMLElement).style.height === "100%")).toBe(true);
    expect(screen.getByTitle("쿠팡").className).toContain("truncate");
    expect(container.querySelectorAll("[data-koko-chart-row]")).toHaveLength(3);
    expect(bars(container)).toHaveLength(3);
    expect(container.querySelector("[data-koko-chart-legend]")).toBeNull();
    expect(container.querySelector("[data-koko-chart-notes]")).toBeNull();
    // 막대 끝 값
    expect(container.textContent).toContain("500");
    rerender(<PivotChart plan={plan} orientation="horizontal" />);
    expect(container.querySelector("[data-koko-chart-bars=horizontal]")).toBeTruthy();
    expect(Array.from(bars(container)).some((bar) => (bar as HTMLElement).style.width === "100%")).toBe(true);
  });

  it("stackedBar — 눈금마다 값이 있는 계열만 조각, 범례와 합계 값", () => {
    const { container } = render(<PivotChart plan={planOf(SALES, BY_REGION)} />);
    expect(chartOf(container).dataset.kokoPivotChart).toBe("stackedBar");
    expect(container.querySelectorAll("[data-koko-chart-row]")).toHaveLength(3);
    expect(bars(container)).toHaveLength(5);
    const legend = container.querySelector("[data-koko-chart-legend]")!;
    expect(within(legend as HTMLElement).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["부산", "서울"]);
    // 쿠팡 = 100 + 200
    expect(container.textContent).toContain("300");
  });

  it("groupedBar — 평균은 나란히, 까닭 문구", () => {
    const { container } = render(<PivotChart plan={planOf(SALES, { ...BY_REGION, values: [{ source: "amount", agg: "avg" }] })} />);
    expect(chartOf(container).dataset.kokoPivotChart).toBe("groupedBar");
    expect(bars(container)).toHaveLength(5);
    expect(notes(container)).toContain("이 값은 더할 수 없어 쌓지 않고 나란히 그립니다");
  });

  it("line — 순서 있는 색이면 선, 계열마다 선 하나, 까닭 문구", () => {
    const spec: PivotSpec = { axes: [[{ source: "ordered_at", transform: "year_month" }], [{ source: "ordered_at", transform: "year" }]], values: sum };
    const { container } = render(<PivotChart plan={planOf(SALES, spec)} height={200} />);
    expect(chartOf(container).dataset.kokoPivotChart).toBe("line");
    expect(container.querySelector("svg")!.getAttribute("height")).toBe("200");
    expect(paths(container)).toHaveLength(2);
    expect(bars(container)).toHaveLength(0);
    expect(notes(container)).toContain("색이 순서 있는 갈래(기간 · 구간)라 쌓지 않고 견주어 그립니다");
  });

  it("area — 눈금이 많은 순서형 가로축 · 계열 하나면 면적 + 선", () => {
    const spec: PivotSpec = { axes: [[{ source: "ordered_at", transform: "date" }], [{ source: "kind" }]], values: sum };
    const plan = planOf(daily(35), spec);
    expect(plan.mark).toBe("area");
    const { container } = render(<PivotChart plan={plan} />);
    expect(chartOf(container).dataset.kokoPivotChart).toBe("area");
    expect(paths(container)).toHaveLength(2);
    // 면적 경로는 닫힌다
    expect(Array.from(paths(container)).some((p) => p.getAttribute("d")!.endsWith("Z"))).toBe(true);
  });

  it("선 · 면적 차트의 가로축 이름은 넓은 영문이나 앱이 그린 이름이어도 겹치지 않는다", () => {
    const wide = ["MMMMMMMMMM", "WWWWWWWWWWW", "WMS-MAMMOTH", "OFFICE-GOODS"];
    const plan: PivotChartPlan = {
      mark: "line", x: { axis: "rows", time: false }, folded: { ticks: 0, series: 0 }, series: [{ key: "v", label: "금액" }],
      ticks: Array.from({ length: 12 }, (_, i) => ({ key: `t${i}`, label: wide[i % 4]! })),
      rows: Array.from({ length: 12 }, (_, i) => ({ x: `t${i}`, value: i })),
    };
    const { container, rerender } = render(<PivotChart plan={plan} />);
    // 11px 글꼴의 M · W 는 한 글자가 11px 쯤이다. 640px 에 48px 간격으로 놓인 눈금은 건너뛰어야 한다
    const at = Array.from(container.querySelectorAll("svg text")).filter((el) => el.querySelector("title")).map((el) => Number(el.getAttribute("x")));
    expect(Math.min(...at.slice(1).map((x, i) => x - at[i]!))).toBeGreaterThan(100);
    // 짧은 이름을 앱이 길게 바꿔 그려도 상자끼리 떨어진다
    rerender(<PivotChart plan={{ ...plan, ticks: plan.ticks.map((tick, i) => ({ ...tick, label: `${i}` })) }} renderLabel={({ label }) => `${label}번 창고 위탁 보관`} />);
    const boxes = Array.from(container.querySelectorAll("foreignObject")).map((el) => [Number(el.getAttribute("x")), Number(el.getAttribute("width"))] as const);
    expect(boxes.length).toBeGreaterThan(3);
    for (let i = 1; i < boxes.length; i++) expect(boxes[i]![0]).toBeGreaterThanOrEqual(boxes[i - 1]![0] + boxes[i - 1]![1]);
  });

  it("stackedArea — 눈금이 많고 색이 명목형이면 쌓은 면적(계열마다 면적 + 선)", () => {
    const spec: PivotSpec = { axes: [[{ source: "ordered_at", transform: "date" }], [{ source: "region" }]], values: sum };
    const plan = planOf(daily(35), spec);
    expect(plan.mark).toBe("stackedArea");
    const { container } = render(<PivotChart plan={plan} />);
    expect(chartOf(container).dataset.kokoPivotChart).toBe("stackedArea");
    expect(paths(container)).toHaveLength(4);
    expect(container.querySelector("[data-koko-chart-legend]")).toBeTruthy();
  });

  it("음수가 섞이면 쌓지 않는다 — stackedBar → groupedBar, stackedArea → line", () => {
    const negative = SALES.map((s, i) => (i === 1 ? { ...s, amount: -250 } : s));
    const barPlan = planOf(negative, BY_REGION);
    expect(barPlan.mark).toBe("stackedBar");
    const onResolvedMark = vi.fn();
    const one = render(<PivotChart plan={barPlan} onResolvedMark={onResolvedMark} />);
    expect(chartOf(one.container).dataset.kokoPivotChart).toBe("groupedBar");
    expect(onResolvedMark).toHaveBeenLastCalledWith("groupedBar");
    one.rerender(<PivotChart onResolvedMark={onResolvedMark} />);
    expect(onResolvedMark).toHaveBeenLastCalledWith(undefined);
    one.unmount();

    const areaPlan = planOf(daily(35, (i) => (i === 3 ? -50 : 10 + i)), { axes: [[{ source: "ordered_at", transform: "date" }], [{ source: "region" }]], values: sum });
    expect(areaPlan.mark).toBe("stackedArea");
    const two = render(<PivotChart plan={areaPlan} />);
    expect(chartOf(two.container).dataset.kokoPivotChart).toBe("line");
    expect(paths(two.container)).toHaveLength(2);
  });

  it("직접 고른 누적 막대는 음수가 있어도 양수와 음수를 따로 쌓고 평균이면 안내한다", () => {
    const spec: PivotSpec = { ...BY_REGION, values: [{ source: "amount", agg: "avg" }] };
    const rows = SALES.map((s, i) => i === 1 ? { ...s, amount: -200 } : s);
    const plan = planChart(runClientPivot(rows, spec), spec, { mark: "stackedBar" });
    const { container } = render(<PivotChart plan={plan} />);
    expect(chartOf(container).dataset.kokoPivotChart).toBe("stackedBar");
    expect(notes(container)).toContain("누적 높이를 합계로 읽을 수 없습니다");
    const parts = container.querySelectorAll<HTMLElement>('[data-koko-chart-row="쿠팡"] [data-koko-chart-bar]');
    expect(parts[0]!.style.bottom).toBe("0%");
    expect(parts[0]!.style.height).toBe(parts[1]!.style.bottom);
  });

  it("누적을 골라도 주문이 없는 달의 평균은 0으로 그리지 않는다", () => {
    const spec: PivotSpec = {
      axes: [[{ source: "ordered_at", transform: "year_month" }], [{ source: "region" }]],
      values: [{ source: "amount", agg: "avg" }],
    };
    const result = runClientPivot([SALES[0]!, SALES[2]!], spec);
    const { container, rerender } = render(<PivotChart plan={planChart(result, spec, { mark: "stackedBar" })} />);
    expect(container.querySelector('[data-koko-chart-row="2025|202512"]')?.textContent).toContain("—");
    rerender(<PivotChart plan={planChart(result, spec, { mark: "stackedArea" })} />);
    expect(container.querySelectorAll("circle")).toHaveLength(2);
  });

  it("직접 고른 히트맵은 차트 계획만 있어도 가로축을 바꾸어 그린다", () => {
    const result = runClientPivot(SALES, BY_REGION);
    const { container, rerender } = render(<PivotChart plan={planChart(result, BY_REGION, { mark: "heatmap" })} />);
    expect(container.querySelector("thead")!.textContent).toContain("쿠팡");
    expect(notes(container)).toBe("");
    rerender(<PivotChart plan={planChart(result, BY_REGION, { mark: "heatmap", x: "columns" })} />);
    expect(container.querySelector("thead")!.textContent).toContain("서울");
    expect(container.querySelector("tbody")!.textContent).toContain("쿠팡");
  });

  it("계열이 넘치면 기타로 접고 접은 수를 알린다", () => {
    // 채널 12 × 지역 12 — 가로축도 색도 열 갈래를 넘는다(가로축은 명목형 50 이하라 접지 않는다)
    const rows: Sale[] = [];
    for (let c = 0; c < 12; c++) for (let r = 0; r < 12; r++) {
      rows.push({ channel: `채널${String(c).padStart(2, "0")}`, region: `지역${String(r).padStart(2, "0")}`, kind: "온라인", ordered_at: "2026-01-01", amount: (c + 1) * (r + 1) });
    }
    const plan = planOf(rows, BY_REGION);
    expect(plan.folded).toEqual({ ticks: 0, series: 3 });
    expect(plan.series).toHaveLength(10);
    const { container } = render(<PivotChart plan={plan} />);
    expect(notes(container)).toContain(`작은 갈래 ${plan.folded.series}개는 기타로 접었습니다`);
    expect(container.querySelector("[data-koko-chart-legend]")!.textContent).toContain("기타");
  });

  it("empty — 추천이 없거나 값이 하나도 없으면 「그릴 값이 없습니다」", () => {
    const { container, rerender } = render(<PivotChart />);
    expect(chartOf(container).dataset.kokoPivotChart).toBe("empty");
    expect(screen.getByRole("status").textContent).toBe("그릴 값이 없습니다");
    const blank: PivotChartPlan = {
      mark: "bar", x: { axis: "rows", time: false }, ticks: [{ key: "a", label: "가" }], series: [],
      rows: [{ x: "a", value: null }], folded: { ticks: 0, series: 0 },
    };
    rerender(<PivotChart plan={blank} />);
    expect(chartOf(container).dataset.kokoPivotChart).toBe("empty");
  });

  it("손으로 쓴 추천도 그린다 — formatValue · seriesColor 를 쓴다", () => {
    const plan: PivotChartPlan = {
      mark: "groupedBar", x: { axis: "rows", time: false }, color: { axis: "columns" },
      ticks: [{ key: "a", label: "가" }, { key: "b", label: "나", band: "2026년" }],
      series: [{ key: "s1", label: "하나" }, { key: "s2", label: "둘" }],
      rows: [{ x: "a", color: "s1", value: 1 }, { x: "a", color: "s2", value: 2 }, { x: "b", color: "s1", value: 3 }, { x: "b", color: "s2", value: null }],
      folded: { ticks: 0, series: 0 },
    };
    const { container } = render(
      <PivotChart plan={plan} formatValue={(v) => `${v}점`} seriesColor={(s) => (s.key === "s1" ? "red" : "blue")} />,
    );
    expect(bars(container)).toHaveLength(3);
    expect(container.textContent).toContain("3점");
    // 위 단계 이름까지 붙인 눈금 이름
    expect(container.textContent).toContain("2026년 나");
    expect((bars(container)[0] as HTMLElement).style.backgroundColor).toBe("red");
  });

  it("영문 라벨이면 빈 차트 · 까닭 문구도 영어다", () => {
    const { container, rerender } = render(<KokoProvider labels={EN_LABELS}><PivotChart /></KokoProvider>);
    expect(screen.getByRole("status").textContent).toBe("No values to draw");
    rerender(<KokoProvider labels={EN_LABELS}><PivotChart plan={planOf(SALES, { ...BY_REGION, values: [{ source: "amount", agg: "avg" }] })} /></KokoProvider>);
    expect(notes(container)).toBe("This value cannot be added up, so the series are drawn side by side");
    expect(chartOf(container).getAttribute("aria-label")).toBe("Pivot chart");
  });
});

describe("usePivotChartModel · niceTicks · pivotChartColor", () => {
  it("niceTicks 는 0 을 포함한 깔끔한 눈금", () => {
    expect(niceTicks(0, 95)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(-30, 70)).toEqual([-50, -25, 0, 25, 50, 75]);
    expect(niceTicks(5, 5)).toEqual([5]);
  });

  it("pivotChartColor — 여덟 색은 --koko-chart-N, 그 뒤는 회색", () => {
    expect(pivotChartColor(0)).toContain("--koko-chart-1");
    expect(pivotChartColor(7)).toContain("--koko-chart-8");
    expect(pivotChartColor(8)).toContain("--koko-chart-other");
  });

  it("모델 — 쌓으면 눈금 합으로 범위, 값 글 · 없는 값, 범례, 위치(span)", () => {
    const { result } = renderHook(() => usePivotChartModel({ plan: planOf(SALES, BY_REGION) }));
    const model = result.current;
    expect(model.mark).toBe("stackedBar");
    expect(model.series.map((s) => s.label)).toEqual(["부산", "서울"]);
    expect(model.legend).toBe(true);
    expect(model.domain).toEqual([0, 700]);
    const tick = (key: string) => model.ticks.find((t) => t.key === key)!;
    expect([tick("쿠팡").total, tick("네이버").total, tick("자사몰").total]).toEqual([300, 700, 500]);
    expect(tick("자사몰").values).toEqual([null, 500]);
    expect(model.format(null)).toBe("—");
    expect(model.format(1234.5)).toBe("1,235");
    expect(model.format(1.234)).toBe("1.23");
    expect(model.formatAxis(5)).toBe("5");
    expect(model.span(350)).toEqual([0, 0.5]);
    expect(model.notes).toEqual([]);
  });

  it("모델 — 음수가 있으면 범위가 0 아래로, 쌓은 막대는 묶은 막대로", () => {
    const negative = SALES.map((s, i) => (i === 1 ? { ...s, amount: -200 } : s));
    const { result } = renderHook(() => usePivotChartModel({ plan: planOf(negative, BY_REGION) }));
    expect(result.current.mark).toBe("groupedBar");
    expect(result.current.domain[0]).toBe(-200);
    const [a, b] = result.current.span(-200);
    expect(a).toBe(0);
    expect(b).toBeGreaterThan(0);
  });

  it("모델 — 까닭 문구는 noteKind 로 라벨에서, 영문 라벨이면 영어", () => {
    const plan = planOf(SALES, { axes: [[{ source: "ordered_at", transform: "year_month" }], [{ source: "ordered_at", transform: "year" }]], values: sum });
    const wrapper = ({ children }: { children: ReactNode }) => <KokoHeadlessProvider labels={EN_LABELS}>{children}</KokoHeadlessProvider>;
    const { result } = renderHook(() => usePivotChartModel({ plan }), { wrapper });
    expect(result.current.notes).toEqual(["The colours are ordered groups (periods or ranges), so they are compared instead of stacked"]);
    // noteKind 가 없고 note 만 있는 (예전) 추천은 note 를 그대로
    const old = renderHook(() => usePivotChartModel({ plan: { ...plan, noteKind: undefined, note: "앱 문구" } }));
    expect(old.result.current.notes).toEqual(["앱 문구"]);
    // 추천이 없으면 빈 모델
    const none = renderHook(() => usePivotChartModel({ plan: undefined }));
    expect(none.result.current.mark).toBe("empty");
  });
});

// ── PivotView ──

const TWO_VALUES: PivotSpec = { ...BY_REGION, values: [{ source: "amount", agg: "sum" }, { source: "amount", agg: "count" }] };
const COUNT_LABEL = `금액 ${DEFAULT_LABELS.aggregations.count}`;

function ClientView({ spec = BY_REGION, ...props }: Partial<PivotViewProps<Sale>> & { spec?: PivotSpec }) {
  const table = useKokoTable({ rows: SALES, columns });
  const pivot = usePivot(table, spec);
  return <PivotView pivot={pivot} spec={spec} table={table} {...props} />;
}

const radio = (name: string) => screen.getByRole("radio", { name });
const shownView = (container: HTMLElement) => container.querySelector("[data-koko-pivot-view]")!.getAttribute("data-koko-pivot-view");

describe("PivotView — 중첩과 빈 축", () => {
  const month = [{ source: "ordered_at", transform: "year_month" as const }];
  const region = [{ source: "channel" }, { source: "region" }];

  it.each([
    { labels: DEFAULT_LABELS, rows: month, columns: region, rowLabel: "주문일 연도 › 월", columnLabel: "채널 › 지역" },
    { labels: EN_LABELS, rows: region, columns: month, rowLabel: "채널 › 지역", columnLabel: "주문일 Year › Month" },
  ])("깊이 선택에서 같은 필드 이름은 한 번만 쓴다 — $rowLabel / $columnLabel", async ({ labels, rows, columns, rowLabel, columnLabel }) => {
    render(<KokoProvider labels={labels}><ClientView spec={{ axes: [rows, columns], values: sum }} /></KokoProvider>);
    expect(selectedLabel(await screen.findByLabelText(labels === EN_LABELS ? "Rows" : "행"))).toBe(rowLabel);
    expect(selectedLabel(screen.getByLabelText(labels === EN_LABELS ? "Columns" : "열"))).toBe(columnLabel);
  });

  it.each([
    { rows: month, columns: region, group: "쿠팡", leaf: "서울", parent: "2025년", child: "11월" },
    { rows: region, columns: month, group: "2025년", leaf: "11월", parent: "쿠팡", child: "서울" },
  ])("$parent 소계와 $group 열 띠", async ({ rows, columns, group, leaf, parent, child }) => {
    const { container } = render(<ClientView spec={{ axes: [rows, columns], values: sum }} />);
    const table = await screen.findByRole("table");
    const band = within(table.querySelector("thead")!).getByText(group);
    expect(band.closest("th")?.colSpan).toBe(2);
    expect(Array.from(table.querySelectorAll('[data-pivot-head="column"]'), (el) => el.textContent)).toContain(leaf);
    const body = within(table.querySelector("tbody")!);
    const subtotal = body.getByText(parent).closest("tr")!;
    expect(subtotal.lastElementChild?.textContent).toBe("300");
    const toggle = subtotal.querySelector("[aria-expanded]")!;
    const count = body.getAllByText(child).length;
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(body.queryAllByText(child)).toHaveLength(count - 1);
    fireEvent.click(toggle);
    fireEvent.click(body.getByText(parent));
    await waitFor(() => expect(container.querySelector('[data-pivot-path="rows"]')?.textContent).toContain(parent));
    expect(container.querySelector('[data-pivot-depth="columns"]')).toBeTruthy();
  });

  it("값만 있으면 전체 한 칸만 보이고 영문 차트도 All 이다", async () => {
    const { container } = render(<KokoProvider labels={EN_LABELS}><ClientView spec={{ axes: [[], []], values: sum }} /></KokoProvider>);
    const table = await screen.findByRole("table");
    expect(within(table).getAllByText("All")).toHaveLength(2);
    expect(table.querySelectorAll("tbody tr")).toHaveLength(1);
    expect(table.querySelectorAll("tbody td")).toHaveLength(2);
    expect(table.textContent).toContain("1,500");
    fireEvent.click(radio("Chart"));
    expect(bars(container)).toHaveLength(1);
    expect(chartOf(container).textContent).toContain("All");
    expect(container.querySelector("[data-koko-chart-legend]")).toBeNull();
  });
});

describe("PivotView — 표 / 차트 전환", () => {
  it("비제어: 처음엔 표, 「차트」 를 누르면 차트 — 전환은 「보기」 라디오 묶음", async () => {
    const onViewChange = vi.fn();
    const { container } = render(<ClientView onViewChange={onViewChange} />);
    await screen.findByRole("table");
    expect(screen.getByRole("radiogroup", { name: "보기" })).toBeTruthy();
    expect(radio("표").getAttribute("aria-checked")).toBe("true");
    expect(radio("차트").getAttribute("aria-checked")).toBe("false");
    expect(radio("표").tabIndex).toBe(0);
    expect(radio("차트").tabIndex).toBe(-1);
    expect(screen.getByRole("region", { name: "집계 결과" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "집계 결과" })).toBeNull();
    // 모서리 칸 — 행 ＼ 열
    expect(container.querySelector("[data-pivot-head='corner']")!.textContent).toBe("채널 ＼ 지역");
    fireEvent.click(radio("차트"));
    expect(onViewChange).toHaveBeenCalledWith("chart");
    expect(shownView(container)).toBe("chart");
    expect(screen.queryByRole("table")).toBeNull();
    expect(chartOf(container).dataset.kokoPivotChart).toBe("stackedBar");
    expect(radio("차트").getAttribute("aria-checked")).toBe("true");
  });

  it("defaultView=\"chart\" 로 시작할 수 있다", async () => {
    const { container } = render(<ClientView defaultView="chart" />);
    await waitFor(() => expect(chartOf(container)?.dataset.kokoPivotChart).toBe("stackedBar"));
  });

  it("차트일 때만 종류와 축을 고르고, 표에 다녀와도 유지한다", async () => {
    const { container } = render(<ClientView />);
    await screen.findByRole("table");
    expect(screen.queryByLabelText("차트 종류")).toBeNull();
    fireEvent.click(radio("차트"));
    expect(screen.queryByText("차트 종류")).toBeNull();
    expect(screen.getByLabelText("차트 종류").textContent).toBe("자동 · 누적 막대");
    const legend = chartOf(container).querySelector<HTMLElement>("[data-koko-chart-legend]")!;
    const swap = within(legend).getByRole("button", { name: "가로축과 색 바꾸기" });
    expect(legend.textContent).toMatch(/가로 채널\s*색 지역:/);
    expect(swap.getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelectorAll("[data-koko-chart-row]")).toHaveLength(3);
    await pick("차트 종류", "막대");
    expect(screen.getByLabelText("차트 종류").textContent).toBe("막대");
    expect(chartOf(container).dataset.kokoPivotChart).toBe("bar");
    expect(bars(container)).toHaveLength(5);
    expect(notes(container)).toContain("계열이 여럿");
    fireEvent.click(swap);
    expect(swap.getAttribute("aria-pressed")).toBe("true");
    expect(legend.textContent).toMatch(/가로 지역\s*색 채널:/);
    expect(container.querySelectorAll("[data-koko-chart-row]")).toHaveLength(2);
    fireEvent.click(radio("표"));
    fireEvent.click(radio("차트"));
    expect(chartOf(container).dataset.kokoPivotChart).toBe("bar");
    expect(container.querySelectorAll("[data-koko-chart-row]")).toHaveLength(2);
    await pick("차트 종류", "자동");
    expect(chartOf(container).dataset.kokoPivotChart).toBe("stackedBar");
    expect(screen.getByLabelText("차트 종류").textContent).toBe("자동 · 누적 막대");
  });

  it("제어: 종류와 축을 주면 콜백으로만 알린다", async () => {
    const onChartMarkChange = vi.fn();
    const onChartXChange = vi.fn();
    const { container } = render(
      <ClientView defaultView="chart" chartMark="line" chartX="columns"
        onChartMarkChange={onChartMarkChange} onChartXChange={onChartXChange} />,
    );
    await waitFor(() => expect(chartOf(container)?.dataset.kokoPivotChart).toBe("line"));
    await pick("차트 종류", "면적");
    expect(onChartMarkChange).toHaveBeenCalledWith("area");
    expect(chartOf(container).dataset.kokoPivotChart).toBe("line");
    const swap = screen.getByRole("button", { name: "가로축과 색 바꾸기" });
    fireEvent.click(swap);
    expect(onChartXChange).toHaveBeenCalledWith("rows");
    expect(swap.getAttribute("aria-pressed")).toBe("true");
  });

  it("제어: view 를 주면 누름은 onViewChange 로 알리기만 한다", async () => {
    const onViewChange = vi.fn();
    const { container, rerender } = render(<ClientView view="table" onViewChange={onViewChange} />);
    await screen.findByRole("table");
    fireEvent.click(radio("차트"));
    expect(onViewChange).toHaveBeenCalledWith("chart");
    expect(shownView(container)).toBe("table");
    rerender(<ClientView view="chart" onViewChange={onViewChange} />);
    expect(shownView(container)).toBe("chart");
  });

  it("키보드: 화살표로 전환하고 초점이 고른 단추로 간다", async () => {
    const { container } = render(<ClientView />);
    await screen.findByRole("table");
    radio("표").focus();
    fireEvent.keyDown(radio("표"), { key: "ArrowRight" });
    expect(shownView(container)).toBe("chart");
    expect(document.activeElement).toBe(radio("차트"));
    fireEvent.keyDown(radio("차트"), { key: "ArrowLeft" });
    expect(shownView(container)).toBe("table");
    expect(document.activeElement).toBe(radio("표"));
    // 다른 키는 무시
    fireEvent.keyDown(radio("표"), { key: "Enter" });
    expect(shownView(container)).toBe("table");
  });

  it("원본 표를 누른 칸으로 좁히고 칩으로 닫는다", async () => {
    const { container } = render(<ClientView detailTable={{ rows: SALES, columns }} />);
    await screen.findByText("1,500");
    const button = Array.from(container.querySelectorAll("button[data-pivot-cell]")).find(b => b.textContent === "100")!;
    fireEvent.click(button);
    const detail = screen.getByRole("region", { name: "원본 행" });
    await within(detail).findByText("100");
    expect(within(detail).queryByText("200")).toBeNull();
    fireEvent.click(within(detail).getByRole("button", { name: /집계 셀/ }));
    expect(screen.queryByRole("region", { name: "원본 행" })).toBeNull();
  });

  it("식 열로 거른 표의 칸을 눌러도 원본 행이 같은 식으로 걸러진다 — 앞 식 열을 지워 vc_2 만 남아도", async () => {
    function Screen() {
      const table = useKokoTable({ rows: SALES, columns });
      const pivot = usePivot(table, BY_REGION);
      return <>
        <button onClick={() => table.restore({
          ...table.state, virtualColumns: { vc_2: { expr: "{amount} * 2", type: "number" } }, virtualColumnNames: { vc_2: "두 배" },
          columnFilters: [{ id: "vc_2", value: 500 }], columnFilterFns: { vc_2: "greaterThan" },
        })}>거르기</button>
        <PivotView pivot={pivot} spec={BY_REGION} table={table} detailTable={{ rows: SALES, columns }} />
      </>;
    }
    const { container } = render(<Screen />);
    await screen.findByText("1,500");
    fireEvent.click(screen.getByText("거르기"));
    await screen.findByText("1,200");
    fireEvent.click(Array.from(container.querySelectorAll("button[data-pivot-cell]")).find(b => b.textContent === "300")!);
    const detail = screen.getByRole("region", { name: "원본 행" });
    await within(detail).findByText("300");
    expect(within(detail).getByText("두 배")).toBeTruthy();
    expect(within(detail).getByText("600")).toBeTruthy();
  });

  /** 식 열을 `table.restore` 로 바꾸는 단추와 피벗 — 단추 이름마다 그 상태 조각을 얹는다 */
  function FormulaView({ patches, spec = BY_REGION, ...props }: Partial<PivotViewProps<Sale>> & { patches: Record<string, object> }) {
    const table = useKokoTable({ rows: SALES, columns });
    const pivot = usePivot(table, spec);
    return <>
      {Object.entries(patches).map(([name, patch]) => <button key={name} onClick={() => table.restore({ ...table.state, ...patch })}>{name}</button>)}
      <PivotView pivot={pivot} spec={spec} table={table} detailTable={{ rows: SALES, columns }} {...props} />
    </>;
  }
  const openCell = (container: HTMLElement, text: string) => {
    fireEvent.click(Array.from(container.querySelectorAll("button[data-pivot-cell]")).find(b => b.textContent === text)!);
    return screen.getByRole("region", { name: "원본 행" });
  };
  const over500 = (slot: string, name = "두 배") => ({
    virtualColumns: { [slot]: { expr: "{amount} * 2", type: "number" } }, virtualColumnNames: { [slot]: name },
    columnFilters: [{ id: slot, value: 500 }], columnFilterFns: { [slot]: "greaterThan" },
  });

  it.each(["calc_1", "vc_100"])("원본 행 표는 vc_1 ~ vc_99 밖의 식 열(%s)로도 거른다 — 이름을 바꾸면 머리도 바뀐다", async (slot) => {
    const { container } = render(<FormulaView patches={{ 거르기: over500(slot), "이름 바꾸기": over500(slot, "곱절") }} />);
    await screen.findByText("1,500");
    fireEvent.click(screen.getByText("거르기"));
    await screen.findByText("1,200");
    await within(openCell(container, "300")).findByText("600");
    fireEvent.click(screen.getByText("이름 바꾸기"));
    const detail = screen.getByRole("region", { name: "원본 행" });
    await within(detail).findByText("곱절");
    expect(within(detail).queryByText("두 배")).toBeNull();
  });

  it("조건이 쓰지 않는 식 열은 원본 행 표에 넘기지 않는다 — 그 식이 읽는 열이 없는 표도 행을 보이고, 열린 표가 닫히지 않는다", async () => {
    const unused = { virtualColumns: { vc_1: { expr: "{amount} * 2" } }, virtualColumnNames: { vc_1: "두 배" } };
    const { container } = render(<FormulaView patches={{ 더하기: unused }} detailTable={{ rows: SALES, columns: columns.slice(0, 2) }} />);
    await screen.findByText("1,500");
    await within(openCell(container, "300")).findByText("네이버");
    fireEvent.click(screen.getByText("더하기"));
    const detail = screen.getByRole("region", { name: "원본 행" });
    expect(within(detail).getByText("네이버")).toBeTruthy();
    expect(within(detail).queryByRole("alert")).toBeNull();
    expect(within(detail).queryByText("두 배")).toBeNull();
  });

  it("식 열이 피벗의 축이면 거르는 조건이 없어도 그 식으로 칸의 행을 찾는다", async () => {
    const formulas = { virtualColumns: { vc_3: { expr: "{amount} * 2" } }, virtualColumnNames: { vc_3: "두 배" } };
    const { container } = render(<FormulaView patches={{ 더하기: formulas }} spec={{ axes: [[{ source: "vc_3" }], []], values: sum }} />);
    fireEvent.click(await screen.findByText("더하기"));
    await screen.findByText("600");
    const detail = openCell(container, "300");
    await within(detail).findByText("600");
    expect(within(detail).queryByText("400")).toBeNull();
  });

  it("원본 행 표가 둔 식 열과 그 식을 쓰는 단계는 기준 표의 식 열과 함께 남는다", async () => {
    const own = { formulaColumns: [{ name: "세 배", expr: "{amount} * 3", type: "number" as const }],
      filterStages: [{ columnFilters: [{ id: "vc_1", value: 1000 }], columnFilterFns: { vc_1: "greaterThan" as const } }] };
    const { container } = render(<FormulaView patches={{ 거르기: over500("vc_1") }} detailTable={{ rows: SALES, columns, initial: own }} />);
    await screen.findByText("1,500");
    fireEvent.click(screen.getByText("거르기"));
    await screen.findByText("1,200");
    // 네이버 부산 400 — 세 배 1,200 은 남고, 네이버 서울 300 은 세 배 900 이라 원본 행 표의 단계에서 빠진다
    const detail = openCell(container, "400");
    await within(detail).findByText("800");
    expect(within(detail).getByText("1,200")).toBeTruthy();
    expect(within(detail).getByText("세 배")).toBeTruthy();
    openCell(container, "300");
    await waitFor(() => expect(within(screen.getByRole("region", { name: "원본 행" })).queryByText("900")).toBeNull());
  });

  it("식을 고친 뒤 피벗을 다시 받지 못하면 앞 결과의 칸은 원본 행을 열지 않는다 — 칸의 수와 행이 다른 식으로 갈린다", async () => {
    const ask = vi.fn(async () => SERVER_LONG);
    function Screen() {
      const table = useKokoTable<Sale>({
        getRows: async () => ({ data: SALES, meta: { total_count: SALES.length }, groups: null }) as TableResponse<Sale>, columns,
      });
      const pivot = usePivot(table, BY_REGION, { getPivot: ask });
      return <>
        <button onClick={() => table.restore({ ...table.state, ...over500("vc_1") })}>거르기</button>
        <button onClick={() => table.restore({ ...table.state, virtualColumns: undefined, columnFilters: [], columnFilterFns: {} })}>되돌리기</button>
        <PivotView pivot={pivot} spec={BY_REGION} table={table} detailTable={{ rows: SALES, columns }} />
      </>;
    }
    const { container } = render(<Screen />);
    const cells = () => container.querySelectorAll("button[data-pivot-cell]").length;
    await waitFor(() => expect(cells()).toBeGreaterThan(0));
    const before = cells();
    ask.mockRejectedValueOnce(new Error("끊김"));
    fireEvent.click(screen.getByText("거르기"));
    await screen.findByText(/끊김/);
    expect(screen.getByText("600")).toBeTruthy();
    expect(cells()).toBe(0);
    fireEvent.click(screen.getByText("되돌리기"));
    await waitFor(() => expect(cells()).toBe(before));
  });

  it("값마다 보기를 바꾸고 나란히 읽는다", async () => {
    const { container } = render(<ClientView spec={TWO_VALUES} showAsPicker />);
    await screen.findByText("1,500");
    await pick("표시 방식", "행 대비 %");
    await waitFor(() => expect(container.querySelector("table")?.textContent).toContain("100%"));
    await pick("집계값", "값 나란히");
    expect(container.querySelector("table")?.textContent).toContain(COUNT_LABEL);
  });

  it("값이 하나면 값 이름을 제목으로, 둘 이상이면 「집계값」 고르기 — 고르면 표가 그 값으로", async () => {
    const one = render(<ClientView />);
    await screen.findByRole("table");
    expect(screen.queryByLabelText("집계값")).toBeNull();
    expect(screen.getByRole("heading", { level: 3, name: "금액 합계" })).toBeTruthy();
    expect(one.container.querySelector("[data-pivot-total]")!.textContent).toContain("1,500");
    one.unmount();

    const onValueKeyChange = vi.fn();
    const { container } = render(<ClientView spec={TWO_VALUES} onValueKeyChange={onValueKeyChange} />);
    await screen.findByRole("table");
    expect(screen.getByLabelText("집계값").textContent).toBe("금액 합계");
    await pick("집계값", COUNT_LABEL);
    expect(screen.getByLabelText("집계값").textContent).toBe(COUNT_LABEL);
    expect(onValueKeyChange).toHaveBeenCalledWith("amount_COUNT");
    // 개수 — 전체 5건
    const total = container.querySelector("[data-pivot-total]")!;
    expect(total.lastElementChild!.textContent).toBe("5");
  });

  it("valueKey 를 주면 제어 — 없는 키면 첫 값", async () => {
    const { container, rerender } = render(<ClientView spec={TWO_VALUES} valueKey="amount_COUNT" />);
    await screen.findByRole("table");
    expect(container.querySelector("[data-pivot-total]")!.lastElementChild!.textContent).toBe("5");
    rerender(<ClientView spec={TWO_VALUES} valueKey="없음" />);
    expect(container.querySelector("[data-pivot-total]")!.lastElementChild!.textContent).toBe("1,500");
  });

  it("제목 · actions · formatValue · tableProps 를 받는다", async () => {
    const { container } = render(
      <ClientView title="채널별 매출" actions={<button type="button">내보내기</button>} formatValue={(v) => `${v}원`}
        tableProps={{ totalLabel: "총계" }} />,
    );
    await screen.findByRole("table");
    expect(screen.getByRole("heading", { name: "채널별 매출" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "내보내기" })).toBeTruthy();
    expect(container.querySelector("[data-pivot-total]")!.textContent).toContain("총계");
    expect(container.querySelector("[data-pivot-total]")!.lastElementChild!.textContent).toBe("1500원");
    fireEvent.click(radio("차트"));
    expect(container.textContent).toContain("700원");
  });

  it("영문 라벨이면 「View」 · 「Table」 · 「Chart」", async () => {
    render(<KokoProvider labels={EN_LABELS}><ClientView /></KokoProvider>);
    await screen.findByRole("table");
    expect(screen.getByRole("radiogroup", { name: "View" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Table" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Result" })).toBeTruthy();
    fireEvent.click(radio("Chart"));
    expect(screen.getByRole("button", { name: "Swap X axis and color" })).toBeTruthy();
    expect(screen.getByRole("figure").textContent).toMatch(/X axis 채널\s*Color 지역:/);
  });
});

/** 서버의 긴 꼴 응답 — 채널 × 지역 · 금액 합계 */
const SERVER_LONG: ServerPivotLongResponse = {
  dimensions: [
    { source: "channel", label: "채널", values: [{ raw: "쿠팡", label: "쿠팡" }, { raw: "네이버", label: "네이버" }] },
    { source: "region", label: "지역", values: [{ raw: "서울", label: "서울" }, { raw: "부산", label: "부산" }] },
  ],
  values_meta: [{ source: "amount", label: "금액" }],
  facts: [
    { dim_values: { channel: "쿠팡", region: "서울" }, values: { "amount@@SUM": 100 } },
    { dim_values: { channel: "쿠팡", region: "부산" }, values: { "amount@@SUM": 200 } },
    { dim_values: { channel: "네이버", region: "서울" }, values: { "amount@@SUM": 300 } },
  ],
};

describe("PivotChart — 다시 세다 실패", () => {
  it("앞 결과가 있으면 그 차트 위에 오류와 「다시 시도」 를 보인다", () => {
    const result = runClientPivot(SALES, BY_REGION);
    const refetch = vi.fn();
    const pivot = {
      result, status: "error", error: new Error("서버 고장"), refetch,
      levels: { rows: ["채널"], columns: ["지역"] },
      chart: () => planChart(result, BY_REGION),
    } as unknown as PivotState;
    const { container } = render(<PivotChart pivot={pivot} />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("서버 고장");
    expect(chartOf(container).dataset.kokoPivotChart).not.toBe("empty");
    fireEvent.click(within(alert).getByRole("button"));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe("PivotView — 클라이언트 · 서버 모드", () => {
  it("히트맵 추천이면 차트 자리에 칸을 색칠한 표와 안내를 그린다", async () => {
    // 행 51 갈래 × 열 11 갈래 — 명목형 눈금도 계열도 넘친다
    const many: Sale[] = [];
    for (let a = 0; a < 51; a++) for (let r = 0; r < 11; r++) {
      many.push({ channel: `c${String(a).padStart(2, "0")}`, region: `r${String(r).padStart(2, "0")}`, kind: "온라인", ordered_at: "2026-01-01", amount: a + r + 1 });
    }
    function Many() {
      const table = useKokoTable({ rows: many, columns });
      const pivot = usePivot(table, BY_REGION);
      return <PivotView pivot={pivot} spec={BY_REGION} table={table} defaultView="chart" />;
    }
    const { container } = render(<Many />);
    await waitFor(() => expect(chartOf(container)?.dataset.kokoPivotChart).toBe("heatmap"));
    const figure = chartOf(container);
    expect(within(figure).getByRole("table")).toBeTruthy();
    expect(figure.querySelector("[data-koko-chart-legend]")).toBeNull();
    expect(notes(container)).toContain("갈래가 많아 차트 대신 표의 칸 색칠로 보여 줍니다");
  });

  it("서버 모드 — getPivot 의 긴 꼴 응답을 표와 차트로 그린다", async () => {
    const posts: PivotSpec[] = [];
    function ServerView() {
      const table = useKokoTable<Sale>({
        columns,
        getRows: async () => ({ data: SALES, meta: { total_count: SALES.length }, groups: null }) as TableResponse<Sale>,
      });
      const pivot = usePivot(table, BY_REGION, { getPivot: async (body) => { posts.push(body.spec); return SERVER_LONG; } });
      return <PivotView pivot={pivot} spec={BY_REGION} table={table} />;
    }
    const { container } = render(<ServerView />);
    await screen.findByRole("table");
    expect(posts[0]!.axes).toEqual(BY_REGION.axes);
    expect(posts[0]!.values.map((v) => [v.source, v.agg.toUpperCase()])).toEqual([["amount", "SUM"]]);
    const total = container.querySelector("[data-pivot-total]")!;
    expect(total.lastElementChild!.textContent).toBe("600");
    fireEvent.click(radio("차트"));
    expect(chartOf(container).dataset.kokoPivotChart).toBe("stackedBar");
    expect(container.querySelectorAll("[data-koko-chart-row]")).toHaveLength(2);
    expect(bars(container)).toHaveLength(3);
  });

  it("서버가 실패하면 차트 자리에 오류와 「다시 시도」", async () => {
    let fail = true;
    function Failing() {
      const table = useKokoTable<Sale>({
        columns,
        getRows: async () => ({ data: SALES, meta: { total_count: SALES.length }, groups: null }) as TableResponse<Sale>,
      });
      const pivot = usePivot(table, BY_REGION, {
        getPivot: async () => {
          if (fail) throw new Error("서버 고장");
          return SERVER_LONG;
        },
      });
      return <PivotView pivot={pivot} spec={BY_REGION} table={table} defaultView="chart" />;
    }
    const original = console.error;
    console.error = () => {};
    try {
      const { container } = render(<Failing />);
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("서버 고장");
      fail = false;
      await act(async () => { fireEvent.click(within(alert).getByRole("button")); });
      await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
      expect(chartOf(container).dataset.kokoPivotChart).toBe("stackedBar");
    } finally {
      console.error = original;
    }
  });
});

describe("PivotTable — 묶음 행 · 합계 줄 모양", () => {
  it("묶음 행은 굵은 글과 바탕, 합계 줄은 data-pivot-total 과 위 2px 선 — 잎 행과 다르게 보인다", () => {
    const result = runClientPivot(SALES, {
      axes: [[{ source: "channel" }, { source: "region" }], [{ source: "kind" }]], values: sum,
    });
    const { container } = render(<PivotTable result={result} />);
    const bodyRows = Array.from(container.querySelectorAll("tbody tr"));
    const group = bodyRows.find((tr) => tr.querySelector("[aria-expanded]"))!;
    const leaf = bodyRows.find((tr) => !tr.querySelector("[aria-expanded]") && !tr.hasAttribute("data-pivot-total"))!;
    const total = container.querySelector<HTMLElement>("[data-pivot-total]")!;
    expect(group && leaf && total).toBeTruthy();
    const firstCell = (tr: Element) => tr.firstElementChild as HTMLElement;
    // 묶음 행 — 굵게, 잎 행 — 보통
    expect(firstCell(group).style.fontWeight).toBe("600");
    expect(firstCell(group).className).toContain("font-semibold");
    expect(firstCell(leaf).style.fontWeight).toBe("");
    expect(firstCell(leaf).className).not.toContain("font-semibold");
    expect((group.children[1] as HTMLElement).style.fontWeight).toBe("600");
    // 합계 줄 — 더 굵고, 위에 2px 선
    expect(firstCell(total).style.fontWeight).toBe("700");
    expect(firstCell(total).style.borderTop).toMatch(/^2px solid/);
    expect(firstCell(leaf).style.borderTop).toBe("");
    // 합계 열 — 왼쪽 선
    const totalHead = container.querySelector<HTMLElement>("[data-pivot-head='total']")!;
    expect(totalHead.style.borderLeft).toMatch(/^1px solid/);
    expect((leaf.lastElementChild as HTMLElement).style.borderLeft).toMatch(/^1px solid/);
  });
});
