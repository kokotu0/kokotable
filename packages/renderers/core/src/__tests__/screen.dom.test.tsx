import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { useMemo, useState } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../../core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../../core/src/columns/helper";
import { tableOptions } from "../../../../core/src/definition/types";
import { useClientTable } from "../../../../core/src/definition/useDefinition";
import { useDataTable, useTableData, useTableSearch } from "kokotable/engine";
import { paginationSource } from "../../../../core/src/adapters/sources";
import type { SearchMode } from "../../../../core/src/defaults";
import {
  EN_LABELS, KokoHeadlessProvider, pageRangeText, paginationItems,
  useCollapsibleFilter, useExport, usePagination, useSearchBar, useTableScreen, useVirtualColumnDialog,
  type VirtualColumnField,
} from "kokotable/renderers/core";

// 화면 키트 없이 훅만으로 그려 본다 — shadcn 같은 두 번째 키트가 이 훅만 보고 같은 화면 기능을 낼 수 있는지 확인한다

interface Row {
  idx: number;
  customer: string;
  amount: number;
}

const helper = createColumnHelper<Row>();
const columns: TableColumnDefs<Row> = buildColumns<Row>([
  helper.text({ key: "customer", header: "거래처" }),
  helper.number({ key: "amount", header: "금액" }),
]);

function makeRows(count: number): Row[] {
  return Array.from({ length: count }, (_, i) => ({ idx: i + 1, customer: `거래처 ${i + 1}`, amount: (i + 1) * 100 }));
}

afterEach(cleanup);

function useTable(options: { rows?: Row[]; pageSize?: number; searchMode?: SearchMode; debounceMs?: number } = {}) {
  const { rows = makeRows(25), pageSize = 10, searchMode, debounceMs } = options;
  const search = useTableSearch<Row>({
    columns, searchMode, debounceMs, initial: { pagination: { pageIndex: 0, pageSize } },
  });
  const data = useTableData<Row>({ columns, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns, search, data });
  return { search, data, table };
}

// ── 페이지네이션 ──

function PlainPagination() {
  const { search, data } = useTable();
  const source = useMemo(() => paginationSource(search, data), [search, data]);
  const p = usePagination({ source, pageTooltip: true });
  return (
    <nav className={p.className} data-testid="pagination">
      <span data-testid="total">{p.totalText}</span>
      <span data-testid="range">{p.rangeText}</span>
      <select aria-label={p.pageSizeLabel} value={p.pageSize} onChange={(e) => p.setPageSize(Number(e.target.value))}>
        {p.pageSizeItems.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
      <button type="button" onClick={p.prev} disabled={!p.canPrev}>prev</button>
      {p.items.filter((item) => item.type === "page").map((item) => (
        <button
          key={item.page} type="button" title={item.tooltip} aria-current={item.selected ? "page" : undefined}
          onClick={() => p.setPage(item.page!)} disabled={item.disabled}
        >
          {item.page}
        </button>
      ))}
      <button type="button" onClick={p.next} disabled={!p.canNext}>next</button>
    </nav>
  );
}

describe("usePagination", () => {
  it("다음 · 이전 · 쪽 크기 · 범위 문구 · koko-pagination class 를 낸다", () => {
    render(<PlainPagination />);
    const nav = screen.getByTestId("pagination");
    expect(nav.className).toBe("koko-pagination");
    expect(screen.getByTestId("total").textContent).toBe("1–10 / 25건");
    expect(screen.getByTestId("range").textContent).toBe("1–10");
    expect(screen.getByRole("button", { name: "prev" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "2" }).getAttribute("title")).toBe("11–20");

    fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(screen.getByTestId("range").textContent).toBe("11–20");
    expect(screen.getByRole("button", { name: "2" }).getAttribute("aria-current")).toBe("page");

    fireEvent.click(screen.getByRole("button", { name: "3" }));
    expect(screen.getByTestId("total").textContent).toBe("21–25 / 25건");
    expect(screen.getByRole("button", { name: "next" })).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("button", { name: "prev" }));
    expect(screen.getByTestId("range").textContent).toBe("11–20");

    fireEvent.change(screen.getByRole("combobox", { name: "페이지당 행 수" }), { target: { value: "30" } });
    expect(screen.getByTestId("range").textContent).toBe("1–25");
    // 쪽이 하나뿐이면 단추 줄을 끈다
    expect(screen.getByRole("button", { name: "1" })).toHaveProperty("disabled", true);
    // 후보에 없던 처음 크기로도 되돌아간다
    fireEvent.change(screen.getByRole("combobox", { name: "페이지당 행 수" }), { target: { value: "10" } });
    expect(screen.getByTestId("range").textContent).toBe("1–10");
  });

  it("쪽 단추 줄은 MUI Pagination 과 같은 칸(생략 포함)을 낸다", () => {
    const kinds = paginationItems({ count: 20, page: 10 }).map((item) => (item.type === "page" ? item.page : item.type));
    expect(kinds).toEqual(["previous", 1, "start-ellipsis", 9, 10, 11, "end-ellipsis", 20, "next"]);
    const narrow = paginationItems({ count: 20, page: 1, siblingCount: 0 }).map((item) => (item.type === "page" ? item.page : item.type));
    expect(narrow).toEqual(["previous", 1, 2, 3, "end-ellipsis", 20, "next"]);
    expect(pageRangeText(1, 30, 45)).toBe("31–45");
    expect(pageRangeText(0, 30, 0)).toBe("0");
  });
});

// ── 가상 열 다이얼로그 ──

const fields: VirtualColumnField[] = [{ key: "amount", header: "금액" }];

function PlainVirtualColumnDialog({ onSubmit, onClose }: { onSubmit: (c: unknown) => void; onClose: () => void }) {
  const d = useVirtualColumnDialog({ open: true, onClose, onSubmit: (column) => { onSubmit(column); }, fields });
  return (
    <div role="dialog" aria-label={d.title}>
      <input aria-label={d.labels.nameInput} value={d.name} onChange={(e) => d.setName(e.target.value)} />
      {d.segments.map((s, i) => <span key={i}>{s.type === "field" ? `[${s.header}]` : s.value}</span>)}
      <input
        aria-label={d.labels.formulaInput} ref={d.inputRef} value={d.textInput}
        onChange={(e) => d.setTextInput(e.target.value)} onKeyDown={d.onInputKeyDown}
      />
      {d.operators.map((op) => (
        <button key={op.label} type="button" aria-label={op.ariaLabel} onClick={() => d.addOperator(op.value)}>{op.label}</button>
      ))}
      {fields.map((f) => <button key={f.key} type="button" onClick={() => d.addField(f)}>{f.header}</button>)}
      {d.preview && <output data-testid="preview">= {d.preview}</output>}
      {d.error && <p role="alert">{d.error}</p>}
      <button type="button" onClick={d.submit} disabled={!d.canSubmit}>{d.submitLabel}</button>
    </div>
  );
}

describe("useVirtualColumnDialog", () => {
  it("잘못된 식은 문구(기본 한국어)로 막고 닫지 않는다", () => {
    const onSubmit = vi.fn();
    const onClose = vi.fn();
    render(<PlainVirtualColumnDialog onSubmit={onSubmit} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText("식 열 이름"), { target: { value: "할인" } });
    fireEvent.change(screen.getByLabelText("수식 입력"), { target: { value: "amount * )" } });
    fireEvent.click(screen.getByRole("button", { name: "추가" }));
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toMatch(/[가-힣]/);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("EN_LABELS 면 같은 오류가 영어 문구로 나온다", () => {
    render(
      <KokoHeadlessProvider labels={EN_LABELS}>
        <PlainVirtualColumnDialog onSubmit={vi.fn()} onClose={vi.fn()} />
      </KokoHeadlessProvider>,
    );
    fireEvent.change(screen.getByLabelText(EN_LABELS.ui!.virtualColumnNameInput!), { target: { value: "Discount" } });
    fireEvent.change(screen.getByLabelText(EN_LABELS.ui!.virtualColumnFormulaInput!), { target: { value: "amount * )" } });
    fireEvent.click(screen.getByRole("button", { name: EN_LABELS.ui!.virtualColumnCreate! }));
    const alert = screen.getByRole("alert");
    expect(alert.textContent).not.toMatch(/[가-힣]/);
    expect(alert.textContent!.length).toBeGreaterThan(0);
  });

  it("칩 · 연산자 · 숫자로 만든 식은 저장하고 닫는다", () => {
    const onSubmit = vi.fn();
    const onClose = vi.fn();
    render(<PlainVirtualColumnDialog onSubmit={onSubmit} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText("식 열 이름"), { target: { value: "두 배" } });
    fireEvent.click(screen.getByRole("button", { name: "금액" }));
    fireEvent.click(screen.getByRole("button", { name: "연산자 *" }));
    fireEvent.change(screen.getByLabelText("수식 입력"), { target: { value: "2" } });
    expect(screen.getByTestId("preview").textContent).toBe("= 금액 * 2");
    fireEvent.keyDown(screen.getByLabelText("수식 입력"), { key: "Enter" });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onSubmit).toHaveBeenCalledWith({ name: "두 배", expr: "{amount} * 2", type: "number" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

// ── 내보내기 ──

function PlainExport() {
  const { table } = useTable({ rows: makeRows(3) });
  const exp = useExport({ table, fileName: "sales" });
  const [text, setText] = useState("");
  return (
    <div>
      <button type="button" onClick={() => setText(exp.csvText())}>CSV</button>
      <pre data-testid="csv">{text}</pre>
      <span data-testid="caps">{`${exp.canXlsx}/${exp.busy}/${exp.selectedCount}`}</span>
    </div>
  );
}

describe("useExport", () => {
  it("Provider 포맷터로 CSV 글을 만든다", () => {
    render(<PlainExport />);
    fireEvent.click(screen.getByRole("button", { name: "CSV" }));
    const lines = screen.getByTestId("csv").textContent!.replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
    expect(lines[0]).toBe("\"거래처\",\"금액\"");
    expect(lines).toHaveLength(4);
    expect(lines[1]).toContain("거래처 1");
    expect(screen.getByTestId("caps").textContent).toBe("false/false/0");
  });
});

// ── 검색 바 · 조회 시점 ──

function PlainSearchBar({ searchMode }: { searchMode: SearchMode }) {
  const { search } = useTable({ searchMode, debounceMs: 0 });
  const bar = useSearchBar({ search });
  const applied = search.params.columnFilters.find((f) => f.id === "customer")?.value;
  return (
    <div>
      <input aria-label="거래처" onChange={(e) => search.setFilter("customer", e.target.value || undefined)} />
      <div className={bar.className} data-testid="bar" data-dirty={String(bar.dirty)}>
        {bar.showAutoHint && <span>{bar.labels.autoSearchHint}</span>}
        <button type="button" onClick={bar.reset}>{bar.labels.reset}</button>
        {bar.showSearchButton && (
          <button type="button" onClick={bar.apply} data-highlighted={String(bar.searchHighlighted)}>{bar.labels.search}</button>
        )}
      </div>
      <span data-testid="applied">{String(applied ?? "")}</span>
    </div>
  );
}

describe("useSearchBar", () => {
  it("button 방식은 검색 단추를 눌러야 조건이 나간다", () => {
    render(<PlainSearchBar searchMode="button" />);
    expect(screen.getByTestId("bar").className).toBe("koko-search-bar");
    expect(screen.queryByText("입력하면 바로 조회")).toBeNull();
    fireEvent.change(screen.getByLabelText("거래처"), { target: { value: "거래처 1" } });
    expect(screen.getByTestId("applied").textContent).toBe("");
    expect(screen.getByTestId("bar").getAttribute("data-dirty")).toBe("true");
    const button = screen.getByRole("button", { name: "검색" });
    expect(button.getAttribute("data-highlighted")).toBe("true");
    fireEvent.click(button);
    expect(screen.getByTestId("applied").textContent).toBe("거래처 1");
    expect(screen.getByTestId("bar").getAttribute("data-dirty")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "초기화" }));
    expect(screen.getByTestId("applied").textContent).toBe("");
  });

  it("auto 방식은 단추 없이 입력만으로 조건이 나간다", async () => {
    render(<PlainSearchBar searchMode="auto" />);
    expect(screen.getByText("입력하면 바로 조회")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "검색" })).toBeNull();
    fireEvent.change(screen.getByLabelText("거래처"), { target: { value: "거래처 2" } });
    await waitFor(() => expect(screen.getByTestId("applied").textContent).toBe("거래처 2"));
  });
});

// ── 필터 접기 ──

function PlainCollapsible() {
  const fold = useCollapsibleFilter({ collapsible: true, defaultCollapsed: true, activeCount: 2 });
  return (
    <section className={fold.className}>
      <button type="button" aria-expanded={!fold.collapsed} aria-label={fold.toggleLabel} onClick={fold.toggle}>
        {fold.filterTitle}
      </button>
      {fold.collapsed && <span data-testid="summary">{fold.summary}</span>}
      {fold.filterMounted && <div data-testid="body">filters</div>}
    </section>
  );
}

describe("useCollapsibleFilter", () => {
  it("접힌 채 시작하면 펼칠 때까지 편집기를 만들지 않고, 펼친 뒤로는 남긴다", () => {
    const { container } = render(<PlainCollapsible />);
    expect(container.querySelector(".koko-filter")).not.toBeNull();
    expect(screen.queryByTestId("body")).toBeNull();
    expect(screen.getByTestId("summary").textContent).toContain("2");
    fireEvent.click(screen.getByRole("button", { name: "필터 펼치기" }));
    expect(screen.getByTestId("body")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "필터 접기" }));
    expect(screen.getByTestId("body")).toBeTruthy();
  });

  // 앱이 좁은 화면에서만 접기를 켜면 폭과 접기 중 어느 쪽이 먼저 바뀔지 정해져 있지 않다
  it.each([
    ["접기가 먼저", { collapsible: true, isNarrow: false }],
    ["폭이 먼저", { collapsible: false, isNarrow: true }],
  ])("넓은 화면에서 좁아지며 접기를 켜면 접힌다 — %s", (_, between) => {
    const { result, rerender } = renderHook(useCollapsibleFilter, { initialProps: { collapsible: false, isNarrow: false } });
    rerender(between);
    rerender({ collapsible: true, isNarrow: true });
    expect(result.current.collapsed).toBe(true);
    act(() => result.current.setCollapsed(false));
    rerender({ collapsible: true, isNarrow: true });
    expect(result.current.collapsed).toBe(false);
    rerender({ collapsible: false, isNarrow: false });
    expect(result.current.collapsed).toBe(false);
    // 펼쳐 둔 채 넓혔다가 다시 좁혀도 접힌다
    rerender(between);
    rerender({ collapsible: true, isNarrow: true });
    expect(result.current.collapsed).toBe(true);
  });
});

// ── 화면 몸통 ──

function PlainTableScreen() {
  const definition = useMemo(() => tableOptions<Row>({
    key: "screen-headless", columns, data: makeRows(12),
    row: { numbers: true },
    features: { filterStatus: true, columnVisibilityMenu: true },
  }), []);
  const bundle = useClientTable(definition);
  const s = useTableScreen({
    bundle,
    applyDisplayColumns: (cols, options) => (options.rowNumber
      ? [{ id: "koko-row-number", header: "#", cell: ({ row }: { row: { index: number } }) => row.index + 1 }, ...cols] as typeof cols
      : cols),
  });
  const p = usePagination({ source: s.pagination.source, unit: s.pagination.unit });
  return (
    <div className={s.classNames.root}>
      <div className={s.classNames.toolbar} data-testid="toolbar">
        {s.toolbar.filterStatus && <span>status</span>}
        {s.toolbar.columnVisibilityMenu && <span>columns</span>}
      </div>
      <span data-testid="flags">{`${s.filter.visible}/${s.filter.direction}/${s.toolbar.globalFilter}/${s.searchBar.autoApply}`}</span>
      <span data-testid="columns">{bundle.tanstack.getAllLeafColumns().map((c) => c.id).join(",")}</span>
      <span data-testid="rows">{s.content.content.getRows().length}</span>
      <span className={p.className}>{p.totalText}</span>
    </div>
  );
}

describe("useTableScreen", () => {
  it("정의로 켜진 기능 · 표시 전용 열 · 본문 · 페이지 연결을 낸다", async () => {
    const { container } = render(<PlainTableScreen />);
    expect(container.querySelector(".koko-root .koko-toolbar")).not.toBeNull();
    expect(screen.getByTestId("toolbar").textContent).toBe("statuscolumns");
    expect(screen.getByTestId("flags").textContent).toBe("true/grid/searchBar/false");
    await waitFor(() => expect(screen.getByTestId("columns").textContent).toBe("koko-row-number,customer,amount"));
    expect(container.querySelector(".koko-pagination")!.textContent).toMatch(/12건$/);
    await act(async () => {});
    expect(Number(screen.getByTestId("rows").textContent)).toBeGreaterThan(0);
  });
});
