// EN_LABELS 아래에서 그룹 바 · 집계 칩 · 열 표시 메뉴 · 정렬 막대 · 카드 · 피벗 · 가상 열 부품에 한국어가 남지 않는다
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { planChart, useKokoTable, usePagedPivot, usePivot, type PivotSpec, type PivotState, type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource, runClientPivot, serverPivotResultFromLong, sortSource } from "kokotable/engine";
import { CardContent, ColumnVisibilityMenu, GroupingBar, KokoProvider, KokoTable, PivotChart, PivotTable, PivotView, SortControl } from "#kit";
import { AggregationChips } from "../../../packages/renderers/core/src/view/grouping/AggregationChips";
import { EN_LABELS } from "kokotable/renderers/core";
import { FormulaColumnCard } from "../../../packages/renderers/core/src/view/formulaColumns/FormulaColumnCard";
import { FormulaColumnDialog } from "../../../packages/renderers/core/src/view/formulaColumns/FormulaColumnDialog";
import { virtualColumnDefs } from "kokotable/renderers/core";

const KOREAN = /[가-힣]/;

function koreanLeft(): string[] {
  const found = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue ?? "";
    if (KOREAN.test(text)) found.add(text.trim());
  }
  for (const el of Array.from(document.body.querySelectorAll("*"))) {
    for (const attr of ["placeholder", "aria-label", "title"]) {
      const value = el.getAttribute(attr);
      if (value && KOREAN.test(value)) found.add(`${attr}="${value}"`);
    }
  }
  return [...found];
}

interface Item { idx: number; name: string; channel: string; amount: number }
const h = createColumnHelper<Item>();
const columns: TableColumnDefs<Item> = buildColumns<Item>([
  h.number({ key: "idx", header: "No" }),
  h.text({ key: "name", header: "Name" }),
  h.text({ key: "channel", header: "Channel", options: [{ label: "Web", value: "web" }, { label: "Store", value: "store" }] }),
  h.number({ key: "amount", header: "Amount" }),
]);
const items: Item[] = [
  { idx: 1, name: "Alpha", channel: "web", amount: 100 },
  { idx: 2, name: "Beta", channel: "store", amount: 200 },
];

const withEn = (node: ReactNode) => render(<KokoProvider labels={EN_LABELS}>{node}</KokoProvider>);

function Parts({ rows }: { rows: Item[] }) {
  const search = useTableSearch<Item>({ columns });
  const data = useTableData<Item>({ columns, request: search.request, data: rows });
  const table = useDataTable<Item>({ columns, search, data });
  return (
    <>
      <GroupingBar grouping={[]} onChange={() => {}} columns={columns} />
      <GroupingBar grouping={["channel", "name"]} onChange={() => {}} columns={columns} />
      <AggregationChips value={{ amount: ["sum"] }} onChange={() => {}} columns={columns} serverOnly={false} />
      <ColumnVisibilityMenu table={table} />
      <SortControl source={sortSource(search)} columns={columns} />
      <CardContent source={contentSource(data)} renderCard={(row) => <div>{row.name}</div>} />
    </>
  );
}

describe("EN_LABELS — 그룹 · 열 · 정렬 · 카드 · 피벗 · 가상 열 부품", () => {
  it("그룹 바 · 집계 칩 · 열 표시 메뉴 · 정렬 막대 · 빈 카드", () => {
    withEn(<Parts rows={[]} />);
    expect(screen.getByText("Drag a column here to group")).toBeTruthy();
    expect(screen.getByText("No sorting")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Move Name up" })).toBeTruthy();
    expect(koreanLeft()).toEqual([]);

    act(() => { fireEvent.click(screen.getByRole("button", { name: "Show/hide columns" })); });
    expect(screen.getByText("Show all")).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
    act(() => { fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" }); });

    act(() => { fireEvent.keyDown(screen.getByText("Add sort"), { key: "Enter" }); });
    expect(koreanLeft()).toEqual([]);
  });

  it("피벗 — 합계 머리, 값 없는 결과", () => {
    const result = runClientPivot(items, {
      axes: [[{ source: "channel" }], [{ source: "name" }]],
      values: [{ agg: "SUM", source: "amount" }],
    });
    const empty = runClientPivot([] as Item[], {
      axes: [[{ source: "channel" }], [{ source: "name" }]],
      values: [{ agg: "SUM", source: "amount" }],
    });
    withEn(<><PivotTable result={result} /><PivotTable result={empty} /></>);
    expect(screen.getAllByText("Total").length).toBeGreaterThan(0);
    expect(koreanLeft()).toEqual([]);
  });

  const orders = [
    { id: 1, day: "2026-05-03", amount: 150_000 },
    { id: 2, day: "2026-11-08", amount: 20_000 },
    { id: 3, day: null, amount: 150_000 },
  ];
  const orderColumns = [
    { type: "date", key: "day", header: "Day", group: true },
    { type: "number", key: "amount", header: "Amount", group: true },
  ] as const;
  const headers = () => screen.getAllByRole("columnheader").map((cell) => cell.textContent);

  it("피벗의 월 · 해와 분기 · 금액 구간 · 빈 값 · 전체 머리가 영어다 — 값과 열쇠는 그대로", () => {
    const pivotOf = (rows: PivotSpec["axes"][0], columns: PivotSpec["axes"][1]) =>
      runClientPivot(orders, { axes: [rows, columns], values: [{ agg: "SUM", source: "amount" }] });
    const month = pivotOf([{ source: "amount", transform: "range_100k" }], [{ source: "day", transform: "month" }]);
    const view = withEn(<PivotTable result={month} />);
    expect(headers()).toEqual(expect.arrayContaining(["May", "Nov", "(empty)", "Total"]));
    expect(screen.getByText("100,000–200,000")).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
    expect(month.leafKeys).toEqual(["5", "11", "null"]);
    expect(month.leafLabels["5"]).toEqual(["5월"]);
    view.unmount();

    withEn(<PivotTable result={pivotOf([], [{ source: "day", transform: "year_quarter" }])} />);
    expect(headers()).toEqual(expect.arrayContaining(["2026", "Q2", "Q4"]));
    expect(screen.getByText("All")).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
  });

  it("묶은 표의 분기 · 금액 그룹 이름이 영어다", () => {
    function Grouped() {
      const table = useKokoTable({
        key: "i18n-groups", columns: orderColumns, rows: orders,
        initial: { groupBy: [{ id: "day", transform: "year_quarter" }, { id: "amount", transform: "range_100k" }], expand: 1 },
      } as never);
      return <KokoTable table={table} locale="en" />;
    }
    render(<Grouped />);
    expect(screen.getAllByText("Q2 2026").length).toBeGreaterThan(0);
    expect(koreanLeft().filter((text) => /년|분기|만|비어/.test(text))).toEqual([]);
  });

  it("서버가 나눈 그룹의 분기 이름도 영어다", async () => {
    function Grouped() {
      const table = useKokoTable({
        key: "i18n-server-groups", columns: orderColumns,
        getRows: async () => ({ data: [], groups: { nodes: [{ group_key: "day", group_value: 20262, count: 1 }] }, meta: { total_count: 1 } }),
        initial: { groupBy: [{ id: "day", transform: "year_quarter" }] },
      } as never);
      return <KokoTable table={table} locale="en" />;
    }
    render(<Grouped />);
    expect((await screen.findAllByText("Q2 2026")).length).toBeGreaterThan(0);
  });

  it("usePivot — 이름 조건은 보이는 영어 이름으로 걸리고, 이름순은 시간 순서다. 차트의 빈 달도 영어다", () => {
    const spec: PivotSpec = {
      axes: [[{ source: "day", transform: "year_month", hierarchy: false }], []],
      values: [{ agg: "sum", source: "amount" }], rowSort: { direction: "asc" },
    };
    const seen: string[][] = [];
    function Analysis({ text }: { text?: string }) {
      const table = useKokoTable({ key: "i18n-pivot", columns: orderColumns, rows: orders } as never);
      const [axis] = spec.axes[0];
      const pivot = usePivot(table, { ...spec, axes: [[{ ...axis!, ...(text && { filter: { text } }) }], []] });
      seen.push(pivot.result?.rows.map((row) => row.label) ?? []);
      return <><PivotTable pivot={pivot} /><PivotChart pivot={pivot} /></>;
    }
    const view = render(<KokoProvider locale="en" defaults={{ locale: "en-US" }}><Analysis /></KokoProvider>);
    // 이름순 — 영어 알파벳이 아니라 한국어 화면과 같은 순서
    expect(seen.at(-1)).toEqual(["(empty)", "May 2026", "Nov 2026"]);
    expect(koreanLeft()).toEqual([]);
    view.unmount();
    for (const text of ["May", "5월"]) {
      withEn(<Analysis text={text} />).unmount();
      expect(seen.at(-1)).toEqual(["May 2026"]);
    }
  });

  it("서버가 따로 정한 구간 이름은 그대로 둔다", () => {
    const spec: PivotSpec = { axes: [[{ source: "day", transform: "month" }], []], values: [{ agg: "SUM", source: "amount" }] };
    const result = serverPivotResultFromLong({
      dimensions: [{ source: "day_month", label: "Day", values: [{ raw: 5, label: "5월" }, { raw: 11, label: "성수기" }] }],
      values_meta: [],
      facts: [5, 11].map((month) => ({ dim_values: { day_month: month }, values: { "amount@@SUM": 1 } })),
    }, spec, { bucketLabel: EN_LABELS.ui!.bucketLabel });
    expect(result.rows.map((row) => row.label)).toEqual(["May", "성수기"]);
  });

  it("서버가 정한 이름은 해 아래의 달 단계에서도 남는다 — 행과 열 모두", () => {
    const steps: PivotSpec["axes"][0] = [{ source: "day", transform: "year" }, { source: "day", transform: "year_month" }];
    const response = {
      dimensions: [
        { source: "day_year", label: "Day", values: [{ raw: 2026, label: "2026년" }] },
        { source: "day_year_month", label: "Day", values: [{ raw: 202605, label: "성수기" }, { raw: 202606, label: "2026년 6월" }] },
      ],
      values_meta: [],
      facts: [202605, 202606].map((month) => ({ dim_values: { day_year: 2026, day_year_month: month }, values: { "amount@@SUM": 1 } })),
    };
    const { bucketLabel } = EN_LABELS.ui!;
    const of = (axes: PivotSpec["axes"]) => serverPivotResultFromLong(response, { axes, values: [{ agg: "SUM", source: "amount" }] }, { bucketLabel });
    expect(of([steps, []]).rows[0]!.children!.map((row) => row.label)).toEqual(["성수기", "Jun"]);
    expect(Object.values(of([[], steps]).leafLabels)).toEqual([["2026", "성수기"], ["2026", "Jun"]]);
  });

  it("영어 이름을 엔진에 바로 넘겨도 빈 값은 0 구간과 다른 이름이고, 빈 축은 전체다", () => {
    const spec: PivotSpec = { axes: [[], [{ source: "amount", transform: "range_100k" }]], values: [{ agg: "COUNT", source: "id" }] };
    const result = runClientPivot([{ id: 1, amount: 0 }, { id: 2, amount: null }], spec, EN_LABELS.ui!);
    expect(result.leafLabels).toEqual({ 0: ["0–100,000"], null: ["(empty)"] });
    expect(result.rows[0]!.label).toBe("All");
  });

  it("쪽을 받는 피벗 — 단위 칸이 없는 옛 응답도 물은 축으로 읽어 영어로 보인다", async () => {
    const spec: PivotSpec = {
      axes: [[{ source: "day", transform: "year_month" }], [{ source: "amount", transform: "range_100k" }]],
      values: [{ agg: "SUM", source: "amount" }], path: { rows: [2026] },
    };
    type Node = { transform?: unknown; children?: Node[] };
    const strip = <N extends Node>(nodes: N[]): N[] => nodes.map(({ transform: _, ...node }) => ({ ...node, children: node.children && strip(node.children) }) as unknown as N);
    const full = runClientPivot(orders, spec);
    const old = { ...full, rows: strip(full.rows), columns: strip(full.columns) };
    let state!: PivotState;
    function Paged() {
      state = usePagedPivot({ key: "i18n", spec, onSpecChange: () => {}, getPage: async () => ({ result: old, groupCount: 2 }), getAll: async () => ({ result: old, groupCount: 2 }) }).pivot;
      return <PivotTable pivot={state} />;
    }
    withEn(<Paged />);
    expect(await screen.findByText("May 2026")).toBeTruthy();
    expect(headers()).toEqual(expect.arrayContaining(["0–100,000", "100,000–200,000"]));
    const all = await state.paging!.fetchAll!(new AbortController().signal);
    expect(all.rows.map((row) => row.label)).toEqual(["May 2026", "Nov 2026"]);
  });

  it("갈래에 들어간 뒤 언어를 바꾸면 경로 이름도 바뀐다 — 서버가 정한 이름은 남는다", () => {
    const spec: PivotSpec = { axes: [[{ source: "day", transform: "date" }], []], values: [{ agg: "sum", source: "amount" }] };
    let state!: PivotState;
    function Analysis() {
      const table = useKokoTable({ key: "i18n-crumb", columns: orderColumns, rows: orders } as never);
      state = usePivot(table, spec);
      return <PivotTable pivot={state} />;
    }
    const screenIn = (locale: "ko" | "en") => <KokoProvider locale={locale}><Analysis /></KokoProvider>;
    const crumbs = () => state.path.rows.map((step) => step.label);
    const view = render(screenIn("ko"));
    const year = state.result!.rows.find((row) => row.value === 2026)!;
    act(() => state.setPath("rows", [year, year.children![0]!]));
    expect(crumbs()).toEqual(["2026년", "5월"]);
    view.rerender(screenIn("en"));
    expect(crumbs()).toEqual(["2026", "May"]);
    act(() => state.setPath("rows", [{ value: 2026, label: "성수기" }]));
    view.rerender(screenIn("ko"));
    expect(crumbs()).toEqual(["성수기"]);
  });

  it("피벗 파일의 행 머리도 영어다", async () => {
    const written: string[] = [];
    function Analysis() {
      const table = useKokoTable({ key: "i18n-output", columns: orderColumns, rows: orders } as never);
      const pivot = usePivot(table, { axes: [[{ source: "day", transform: "month" }], []], values: [{ agg: "sum", source: "amount" }] });
      return <PivotView pivot={pivot} table={table} output={{ csv: ({ csv }) => { written.push(csv); } }} />;
    }
    withEn(<Analysis />);
    fireEvent.keyDown(screen.getByRole("button", { name: EN_LABELS.ui!.pivotExport }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "CSV" }));
    await vi.waitFor(() => expect(written).toHaveLength(1));
    expect(written[0]).toContain("Day(Month)");
    expect(written[0]).not.toMatch(KOREAN);
  });

  it("차트가 채운 기간도 준 이름으로 부른다", () => {
    const spec: PivotSpec = { axes: [[{ source: "day", transform: "year_quarter" }], []], values: [{ agg: "SUM", source: "amount" }] };
    const { bucketLabel } = EN_LABELS.ui!;
    const plan = planChart(runClientPivot(orders.slice(0, 2), spec, { bucketLabel }), spec, { bucketLabel });
    expect(plan.ticks.map((tick) => `${tick.band} ${tick.label}`)).toEqual(["2026 Q2", "2026 Q3", "2026 Q4"]);
  });

  it("가상 열 — 추가 대화 상자, 카드와 그 필터, 참/거짓 셀", () => {
    withEn(
      <>
        <FormulaColumnDialog open onClose={() => {}} onSubmit={() => {}} fields={[{ key: "amount", header: "Amount" }]} />
        <FormulaColumnCard
          column={{ slotKey: "vc_1", name: "Double", expr: "{amount} * 2", type: "number" }}
          onEdit={() => {}} onRemove={() => {}}
          filter={{ value: undefined, operator: "greaterThanOrEqualTo", onChange: () => {} }}
        />
        <FormulaColumnCard
          column={{ slotKey: "vc_2", name: "Label", expr: "{name}", type: "string" }}
          onEdit={() => {}} onRemove={() => {}}
          filter={{ value: undefined, operator: "contains", onChange: () => {} }}
        />
      </>,
    );
    expect(screen.getByText("Add formula column")).toBeTruthy();
    // 모달 대화 상자가 바깥을 aria-hidden 으로 가리므로 숨은 요소까지 찾는다
    expect(screen.getByRole("button", { name: "Edit Double", hidden: true })).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
  });

  it("가상 열 대화 상자의 수식 오류도 EN 문구로 — 괄호 짝 · 모르는 열", () => {
    withEn(<FormulaColumnDialog open onClose={() => {}} onSubmit={() => {}} fields={[{ key: "amount", header: "Amount" }]} />);
    fireEvent.change(screen.getByLabelText("Formula column name"), { target: { value: "Double" } });
    const formula = screen.getByLabelText("Formula input");
    fireEvent.change(formula, { target: { value: "(amount + 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText(/Parentheses do not match/)).toBeTruthy();
    fireEvent.change(formula, { target: { value: "nope * 2" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText(/Unknown column: 'nope'\. Available columns: amount/)).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
  });

  it("EN 수식 오류 문구는 코드마다 있고 한국어가 없다", () => {
    const format = EN_LABELS.ui!.virtualColumnExpressionError!;
    const codes = [
      "empty", "unknownChar", "unknownIdentifier", "unknownFunction", "literalOutsideFunction", "invalidPrecision",
      "invalidExtractField", "unknownOperator", "parenExtraClose", "parenExtraOpen", "parenMismatch", "functionArgs",
      "commaMisplaced", "missingOperand", "notSingleResult", "templateNoField", "unknownTemplateField", "dateResult",
    ] as const;
    for (const code of codes) {
      const text = format(code, { char: "&", pos: 2, name: "x", allowed: "a, b", value: "v", op: "+", fn: "EXTRACT", expected: 2 });
      expect(text, code).toBeTruthy();
      expect(KOREAN.test(text), code).toBe(false);
    }
  });

  it("가상 참/거짓 열의 셀은 Provider 문구를 따른다 — 셀 문맥이 없으면 한국어 기본", () => {
    const [def] = virtualColumnDefs<Item>([{ slotKey: "vc_1", name: "Big", expr: "{amount} > 150", type: "boolean" }]);
    const cell = def!.cell as (ctx: unknown) => unknown;
    expect(cell({ getValue: () => true })).toBe("참");
    expect(cell({ getValue: () => null })).toBe("");
  });
});
