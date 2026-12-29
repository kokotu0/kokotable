import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defineColumns, type PivotSpec } from "kokotable";
import { runClientPivot } from "kokotable/engine";
import { useKokoTable, usePivot } from "kokotable/table";
import { HtmlPivot, RendererProvider, type RendererComponents } from "kokotable/renderers/core";
import { renderers } from "./rendererKits";

const result = runClientPivot([
  { region: "서울", product: "배", year: "올해", month: "1월", amount: 100 },
  { region: "서울", product: "사과", year: "올해", month: "2월", amount: 200 },
], {
  axes: [[{ source: "region" }, { source: "product" }], [{ source: "year" }, { source: "month" }]],
  values: [{ source: "amount", agg: "SUM" }],
});
const viewColumns = defineColumns<{ region: string; amount: number }>([
  { type: "text", key: "region", header: "지역" }, { type: "number", key: "amount", header: "금액" },
]);
const viewSpec: PivotSpec = { axes: [[{ source: "region" }], []], values: [{ source: "amount", agg: "sum" }] };
const pivots = [...renderers.map(({ kit, view }) => ({ kit, Pivot: view.PivotTable })), { kit: "HTML", Pivot: HtmlPivot }];

const replacements = {
  Table: props => <table {...props} data-app="table" />,
  Row: props => <tr {...props} data-app="row" />,
  HeaderCell: props => <th {...props} data-app="head" />,
  Cell: ({ state, ...props }) => (
    <td {...props} data-app="cell" data-row={state.rowId} data-column={state.columnId}
      data-value={state.value} data-expanded={state.expanded} />
  ),
  Button: props => <button {...props} data-app="toggle" />,
} satisfies Partial<RendererComponents>;

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { vi.unstubAllGlobals(); });

it.each(pivots)("$kit 피벗의 교체 부품이 다단 열, 접기 동작, 셀 상태와 합계를 유지한다", ({ Pivot }) => {
  const change = vi.fn();
  const { container } = render(
    <RendererProvider components={replacements} pivotStyles={{ cell: { className: "metric" } }}>
      <Pivot result={result} corner="지역" onCollapsedChange={change}
        pivotStyles={{ cell: ({ value }) => value === 300 ? { style: { color: "red" } } : undefined }} />
    </RendererProvider>,
  );
  expect(screen.getByRole("table").dataset.app).toBe("table");
  // 키트의 피벗은 일반 표 본문이라 교체 부품도 일반 표와 같은 자리(본문 행 · 본문 칸 · 모든 머리 칸)에 든다
  expect(container.querySelector("tbody tr:not([data-app=row]), th:not([data-app=head]), tbody td:not([data-app=cell])")).toBeNull();
  expect(screen.getByText("지역")).toBeTruthy();
  const year = screen.getByText("올해").closest("th")!;
  expect(year.getAttribute("colspan")).toBe("2");
  expect(year.getAttribute("scope")).toBe("colgroup");
  const first = () => container.querySelector<HTMLElement>("tbody tr td[data-column$='1월']")!;
  expect(first().dataset.row).toBe(result.rows[0]!.key);
  expect(first().dataset.column).toBe(result.leafKeys[0]);
  expect(first().dataset.value).toBe(first().textContent);
  expect(first().dataset.expanded).toBe("true");
  const total = container.querySelector<HTMLElement>(".koko-total-row td.metric:last-child")!;
  expect(total.textContent).toBe("300");
  expect(total.style.color).toBe("red");
  const button = screen.getByRole("button", { expanded: true });
  expect(button.dataset.app).toBe("toggle");
  expect(button.getAttribute("type")).toBe("button");
  expect(button.getAttribute("aria-label")).toBeTruthy();
  fireEvent.click(button);
  expect(change).toHaveBeenCalledWith(new Set([result.rows[0]!.key]));
  expect(first().dataset.expanded).toBe("false");
  expect(screen.queryByText("사과")).toBeNull();
  fireEvent.click(screen.getByRole("button", { expanded: false }));
  expect(screen.getByText("사과")).toBeTruthy();
});

it.each(renderers)("$kit 피벗의 지역 교체는 다른 부품을 두고 빈 결과는 모든 열에 걸쳐 알린다", ({ view: { PivotTable } }) => {
  const local = { Row: props => <tr {...props} data-app="local" /> } satisfies Partial<RendererComponents>;
  const { container, rerender } = render(
    <RendererProvider components={replacements}><PivotTable result={result} components={local} /></RendererProvider>,
  );
  expect(container.querySelector("tbody tr:not([data-app=local])")).toBeNull();
  expect(container.querySelector("tbody td:not([data-app=cell])")).toBeNull();
  rerender(<RendererProvider components={replacements}><PivotTable result={{ ...result, rows: [] }} /></RendererProvider>);
  expect(container.querySelector("tbody td")?.getAttribute("colspan")).toBe("4");
  expect(container.querySelector(".koko-total-row")).toBeNull();
});

it("일반 표의 앱 기본값과 모양을 피벗도 따르고 피벗 전용 값은 표마다 바꾼다", () => {
  const { PivotTable, KokoProvider } = renderers[0].view;
  const { container, rerender } = render(
    <KokoProvider defaults={{ density: "compact", features: { columnMenu: false, sort: false }, pivot: { showRowTotal: false, subtotalPosition: "off" } }}
      styles={{ headerCell: { className: "house-head" } }}>
      <PivotTable result={result} />
    </KokoProvider>,
  );
  expect(container.querySelectorAll("thead th.house-head").length).toBeGreaterThan(0);
  expect(container.querySelector(".koko-column-menu-button, .koko-header-sort, [data-pivot-head=total]")).toBeNull();
  expect(container.querySelector("[data-pivot-role=header]")).toBeTruthy();
  rerender(<KokoProvider defaults={{ pivot: { showRowTotal: false } }}><PivotTable result={result} showRowTotal /></KokoProvider>);
  expect(container.querySelector("[data-pivot-head=total]")).toBeTruthy();
});

it("HTML 피벗의 지역 교체는 다른 부품과 가상 행 측정, 여백, 빈 결과를 보존한다", () => {
  const Pivot = HtmlPivot;
  const measured = vi.fn();
  const virtual = { items: [{ index: 1, start: 30, end: 60 }], totalSize: 90, measureElement: measured };
  const local = { Row: props => <tr {...props} data-app="local" /> } satisfies Partial<RendererComponents>;
  const { container, rerender } = render(
    <RendererProvider components={replacements}>
      <Pivot result={result} components={local} virtual={virtual} />
    </RendererProvider>,
  );
  const row = container.querySelector('tr[data-index="1"]')!;
  expect(row.getAttribute("data-app")).toBe("local");
  expect(measured).toHaveBeenCalledWith(row);
  const pads = container.querySelectorAll<HTMLElement>('tr[data-app=local][aria-hidden=true] td[data-app=cell]');
  expect(Array.from(pads, cell => [cell.style.height, cell.getAttribute("colspan")])).toEqual([["30px", "4"], ["30px", "4"]]);
  rerender(<Pivot result={{ ...result, rows: [] }} components={replacements} />);
  expect(container.querySelector('tbody tr[data-app=row] td[data-app=cell]')?.getAttribute("colspan")).toBe("4");
  expect(container.querySelector(".koko-total-row")).toBeNull();
});

const groupedSpec: import("kokotable").PivotSpec = {
  axes: [[{ source: "region" }], [{ source: "year" }, { source: "month" }]],
  values: [{ source: "amount", agg: "SUM" }, { source: "amount", agg: "COUNT" }],
};
const grouped = runClientPivot([
  { region: "서울", year: 2023, month: 1, amount: 40 },
  { region: "서울", year: 2024, month: 1, amount: 20 },
  { region: "서울", year: 2024, month: 2, amount: 60 },
], groupedSpec);

const menuOf = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name: `${name} 컬럼 메뉴` }));
  return within(await screen.findByRole("menu"));
};

it.each(renderers)("$kit 형제 머리 이동은 일반 표와 같은 끌기 · 메뉴로 하고 값·너비·고정 합계·원래 칸 키를 보존한다", async ({ view: { PivotTable } }) => {
  const change = vi.fn();
  const pick = vi.fn();
  const table = (spec: typeof groupedSpec) =>
    <PivotTable spec={spec} result={grouped} onSpecChange={change} stickyTotals showAllValues onCellClick={pick} />;
  const { container, rerender } = render(table(groupedSpec));
  const head = () => container.querySelectorAll<HTMLElement>('th[data-pivot-head="value"]');
  const widthOf = (id: string) => Number.parseInt(Array.from(container.querySelectorAll<HTMLElement>("col")).find(col => col.dataset.columnId === id)!.style.width, 10);
  const cells = () => Array.from(container.querySelectorAll<HTMLElement>("tbody tr td")).slice(1);
  const parents = container.querySelectorAll<HTMLElement>('th[data-pivot-head="group"]');
  expect(parents[0].getAttribute("colspan")).toBe("2");
  const resized = head()[0].dataset.columnId!;
  const before = widthOf(resized);
  fireEvent.keyDown(head()[0].querySelector('[role="separator"]')!, { key: "ArrowRight" });
  expect(widthOf(resized)).toBe(before + 16);
  const data = new Map<string, string>();
  const dataTransfer = { setData: (type: string, value: string) => data.set(type, value), getData: (type: string) => data.get(type) ?? "", get types() { return [...data.keys()]; } };
  fireEvent.dragStart(parents[0], { dataTransfer });
  fireEvent.dragOver(parents[1], { dataTransfer });
  fireEvent.drop(parents[1], { dataTransfer });
  const moved = change.mock.calls[0][0];
  expect(moved.columnOrder).toEqual([{ year: 2024, month: 1 }, { year: 2024, month: 2 }, { year: 2023, month: 1 }]);
  rerender(table(moved));
  expect(cells().map(c => c.textContent)).toEqual(["20", "1", "60", "1", "40", "1", "120", "3"]);
  expect(widthOf(resized)).toBe(before + 16);
  expect(cells()[7].style.right).toBe("0px");
  expect(container.querySelector<HTMLElement>("tr[data-pivot-total] td:last-child")!.style.bottom).toBe("0px");
  fireEvent.click(cells()[0].querySelector("button")!);
  expect(pick).toHaveBeenCalledWith(expect.objectContaining({ leafKey: grouped.leafKeys[1], valueKey: "amount_SUM", value: 20 }));
  fireEvent.click((await menuOf("2024 2")).getByText("왼쪽으로 이동"));
  expect(change.mock.calls[1][0].columnOrder).toEqual([{ year: 2024, month: 2 }, { year: 2024, month: 1 }, { year: 2023, month: 1 }]);
  // 값 열을 옮기면 모든 열 아래의 값 순서가 함께 바뀐다
  fireEvent.click((await menuOf("2024 1 amount_COUNT")).getByText("왼쪽으로 이동"));
  expect(change.mock.calls[2][0].values.map((value: { agg: string }) => value.agg)).toEqual(["COUNT", "SUM"]);
  expect(grouped.columns[0].value).toBe(2023);
});

it("명세를 다루지 않아도 결과만으로 열을 옮기고 합계 열은 끝에 남는다", async () => {
  const { PivotTable } = renderers[0].view;
  const { container } = render(<PivotTable result={grouped} />);
  const heads = () => Array.from(container.querySelectorAll('th[data-pivot-head="column"]'), node => node.textContent);
  expect(heads()).toEqual(["1", "1", "2"]);
  const menu = await menuOf("2024 2");
  expect(menu.queryByText("오른쪽으로 이동")).toBeNull();
  fireEvent.click(menu.getByText("왼쪽으로 이동"));
  expect(heads()).toEqual(["1", "2", "1"]);
});

it("값 머리 메뉴의 집계 조건은 라벨 대신 해당 열의 원래 숫자 경로와 값 키를 쓴다", async () => {
  const { PivotTable } = renderers[0].view;
  const change = vi.fn();
  const renderActions = vi.fn(() => null);
  render(<PivotTable spec={groupedSpec} result={grouped} onSpecChange={change} showAllValues renderHeaderActions={renderActions} />);
  expect(renderActions).toHaveBeenCalledWith(expect.objectContaining({ leafKey: null, valueKey: "amount_COUNT" }));
  fireEvent.click((await menuOf("2024 2 amount_COUNT")).getByText("집계 조건"));
  fireEvent.change(await screen.findByLabelText("집계 조건 1 기준값"), { target: { value: "3" } });
  expect(change).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  expect(change.mock.calls[0][0].valueFilters).toEqual([
    { column: { year: 2024, month: 2 }, valueKey: "amount_COUNT", operator: "gte", value: 3 },
  ]);
});

it("머리의 비율 조건을 지울 때 같은 값의 다른 열과 합계 조건 및 정렬은 건드리지 않는다", async () => {
  const { PivotTable } = renderers[0].view;
  const change = vi.fn();
  const valueKey = "amount_COUNT";
  const rest = [
    { valueKey, column: { year: 2024, month: 1 }, operator: "bottom_pct" as const, value: 45 },
    { valueKey, operator: "gte" as const, value: 1 },
  ];
  const spec = { ...groupedSpec, prioritySort: [{ valueKey, direction: "asc" as const }], valueFilters: [
    ...rest, { valueKey, column: { year: 2024, month: 2 }, operator: "top_pct" as const, value: 12.5 },
  ] };
  const { container } = render(<PivotTable spec={spec} result={grouped} onSpecChange={change} showAllValues />);
  expect(container.querySelectorAll('th [data-icon="filter"]')).toHaveLength(3);
  fireEvent.click((await menuOf("2024 2 amount_COUNT")).getByText("집계 조건 (1)"));
  const input = await screen.findByLabelText("집계 조건 1 기준값") as HTMLInputElement;
  expect(input.value).toBe("12.5");
  expect(screen.queryByLabelText("집계 조건 2 기준값")).toBeNull();
  for (const value of ["101", "0"]) {
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
    fireEvent.click(screen.getByRole("button", { name: "적용" }));
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(change).not.toHaveBeenCalled();
  }
  fireEvent.click(screen.getByRole("button", { name: "집계 조건 1 빼기" }));
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  expect(change.mock.calls[0][0].valueFilters).toEqual(rest);
  expect(change.mock.calls[0][0].prioritySort).toEqual(spec.prioritySort);
});

it("전체 화면의 Esc 는 열린 메뉴부터 닫고, 한 번 더 누르면 전체 화면에서 나온다", async () => {
  const { PivotView } = renderers[0].view;
  function View() {
    const table = useKokoTable({ rows: [{ region: "서울", amount: 100 }], columns: viewColumns });
    const pivot = usePivot(table, viewSpec);
    return <PivotView table={table} pivot={pivot} spec={viewSpec} fullscreen layoutPicker />;
  }
  render(<View />);
  fireEvent.click(screen.getByRole("button", { name: "전체 화면" }));
  const leave = () => screen.queryByRole("button", { name: "전체 화면 닫기" });
  expect(leave()).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "표 모양" }));
  const panel = await screen.findByRole("dialog");
  fireEvent.keyDown(panel, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(leave()).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(leave()).toBeNull();
});

it("열 상위 조건이 날짜를 가려도 수량 머리의 Shift 정렬은 기존 날짜를 ISO 문자열로 바꾸지 않는다", () => {
  const { PivotTable } = renderers[0].view;
  const day = new Date("2026-01-01"), iso = day.toISOString();
  const rows = [{ region: "A", day, amount: 10, qty: 2 }, { region: "B", day: iso, amount: 100, qty: 1 }];
  const spec: PivotSpec = {
    axes: [[{ source: "region" }], [{ source: "day", filter: { topN: { valueKey: "amount_SUM", count: 1 } } }]],
    values: [{ source: "amount", agg: "sum" }, { source: "qty", agg: "sum" }],
    rowSort: { direction: "desc", valueKey: "amount_SUM", leafKey: String(day), column: { day: iso } },
  };
  const filtered = runClientPivot(rows, spec);
  expect(filtered.leafKeys).toEqual([iso]);
  expect(filtered.rows.map(r => r.value)).toEqual(["A", "B"]);
  const change = vi.fn();
  const table = (valueKey: string) => <PivotTable result={filtered} spec={spec} valueKey={valueKey} onSpecChange={change} />;
  const { rerender } = render(table("amount_SUM"));
  const header = () => screen.getByText(iso);
  rerender(table("qty_SUM"));
  fireEvent.click(header(), { shiftKey: true });
  expect(change).not.toHaveBeenCalled();
  rerender(table("amount_SUM"));
  expect(header().closest("th")?.getAttribute("aria-sort")).toBeNull();
  fireEvent.click(header());
  const next = change.mock.lastCall![0] as PivotSpec;
  expect(next.rowSort).toMatchObject({ leafKey: iso, direction: "desc" });
  expect(runClientPivot(rows, next).rows[0]?.value).toBe("B");
});
