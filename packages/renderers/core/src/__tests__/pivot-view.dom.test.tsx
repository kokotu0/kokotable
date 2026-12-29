// 피벗 결과 보기 — 쌓으면 안 되는 값(음수 · 평균)의 차트, 소계와 접기, 칸을 눌러 여는 원본 행, 값 고르기, 서버 모드
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineColumns, type PivotSpec, type TableResponse } from "kokotable";
import { runClientPivot } from "kokotable/engine";
import { DEFAULT_LABELS, usePivotChartModel } from "kokotable/renderers/core";
import { PivotChart, PivotView, planChart, useKokoTable, usePivot, type PivotViewProps } from "kokotable/table";
import type { ServerPivotLongResponse } from "../../../../core/src/pivot/serverPivot";
import { pick } from "../../../../../tests/table/selectMenu";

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

describe("planChart", () => {
  it("평균은 더할 수 없어 나란히 — notAdditive", () => {
    const plan = planOf(SALES, { ...BY_REGION, values: [{ source: "amount", agg: "avg" }] });
    expect(plan.mark).toBe("groupedBar");
    expect(plan.noteKind).toBe("notAdditive");
  });
});

describe("PivotChart", () => {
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

  it("계열이 넘치면 기타로 접고 접은 수를 알린다", () => {
    // 채널 12 × 지역 12 — 가로축도 색도 열 갈래를 넘는다(가로축은 명목형 50 이하라 접지 않는다)
    const rows: Sale[] = [];
    for (let c = 0; c < 12; c++) for (let r = 0; r < 12; r++) {
      rows.push({ channel: `채널${String(c).padStart(2, "0")}`, region: `지역${String(r).padStart(2, "0")}`, kind: "온라인", ordered_at: "2026-01-01", amount: (c + 1) * (r + 1) });
    }
    const plan = planOf(rows, BY_REGION);
    expect(plan.folded).toEqual({ ticks: 0, series: 3 });
    expect(plan.series).toHaveLength(10);
    const { container, rerender } = render(<PivotChart plan={plan} />);
    expect(notes(container)).toContain(`작은 갈래 ${plan.folded.series}개는 기타로 접었습니다`);
    expect(container.querySelector("[data-koko-chart-legend]")!.textContent).toContain("기타");
    rerender(<PivotChart plan={planOf(rows, { ...BY_REGION, values: [{ source: "amount", agg: "avg" }] })} />);
    expect(notes(container)).toContain("작은 갈래 3개는 합산할 수 없어 차트에서 제외했습니다");
    expect(notes(container)).not.toContain("기타로 접었습니다");
  });
});

describe("usePivotChartModel", () => {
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

  it("이름이 __other__ 인 눈금은 그 이름으로, 접은 눈금만 기타로 보인다", () => {
    const rows = Array.from({ length: 51 }, (_, i): Sale => ({ channel: i === 50 ? "__other__" : `c${i}`, region: "서울", kind: "온라인", ordered_at: "2026-01-01", amount: i + 1 }));
    const { ticks } = renderHook(() => usePivotChartModel({ plan: planOf(rows, BY_REGION) })).result.current;
    expect(ticks.find((t) => t.key === "__other__")).toMatchObject({ label: "__other__", total: 51 });
    expect(ticks.filter((t) => t.label === "기타").map((t) => t.total)).toEqual([231]);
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

describe("PivotView — 중첩", () => {
  const month = [{ source: "ordered_at", transform: "year_month" as const }];
  const region = [{ source: "channel" }, { source: "region" }];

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
    fireEvent.click(body.getByRole("button", { name: `${parent} 자세히 보기` }));
    await waitFor(() => expect(container.querySelector('[data-pivot-path="rows"]')?.textContent).toContain(parent));
    expect(container.querySelector('[data-pivot-depth="columns"]')).toBeTruthy();
  });
});

describe("PivotView — 원본 행과 값 고르기", () => {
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

describe("PivotView — 서버 모드", () => {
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

