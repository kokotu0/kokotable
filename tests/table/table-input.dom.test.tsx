// 한 규칙 — 공개 부품과 renderers/core 훅은 모두 `table`(useKokoTable 이 준 표)을 받는다.
// 표 옵션 `edit`, useTableRoot 의 Root 밖 오류, 구역 함수 경고, 머리 끌기 묶기 조건도 함께 본다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryPresetStore, defineColumns, extractTableData, usePresets, type KokoTableInstance, type KokoTableOptions, type TableSettings } from "kokotable";
import {
  ExportButtons, FilterArea, KokoTable, Pagination, SortControl, TableContent, useKokoTable, useTableRoot,
} from "#kit";
import { useFilterArea, useGlobalSearch, usePagination, useTableBody, useTableScreen } from "kokotable/renderers/core";

interface Row { idx: number; name: string; qty: number }
const columns = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "name", header: "품명" },
  { type: "number", key: "qty", header: "수량" },
]);
const editable = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "name", header: "품명", edit: true },
]);
const rows = (): Row[] => Array.from({ length: 12 }, (_, i) => ({ idx: i + 1, name: `품목 ${i + 1}`, qty: i }));

type Options = Omit<TableSettings<Row>, "columns"> & { columns?: KokoTableOptions<Row>["columns"]; rows?: Row[] };
function useTable(options: Options): KokoTableInstance<Row> {
  return useKokoTable<Row>({ rows: rows(), columns, ...options } as KokoTableOptions<Row>);
}

afterEach(() => { vi.restoreAllMocks(); });

describe("부품은 표 객체를 table 로 받는다 (Root 밖)", () => {
  it("SortControl · Pagination · FilterArea · ExportButtons · TableContent 가 표 하나로 그린다", () => {
    function App() {
      const table = useTable({ key: "parts-table", initial: { sort: "-name", pageSize: 5 } });
      return (
        <>
          <div data-testid="sort"><SortControl table={table} /></div>
          <div data-testid="filters"><FilterArea table={table} /></div>
          <ExportButtons table={table} />
          <TableContent table={table} />
          <div data-testid="pages"><Pagination table={table} /></div>
        </>
      );
    }
    render(<App />);
    expect(within(screen.getByTestId("sort")).getAllByRole("button").some((b) => b.textContent?.includes("품명") || b.getAttribute("aria-label")?.includes("품명"))).toBe(true);
    expect(within(screen.getByTestId("filters")).getAllByText("품명").length).toBeGreaterThan(0);
    // 내림차순 정렬 · 5행 쪽이 본문에 걸린다
    expect(document.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(5);
    expect(screen.getByText("품목 9")).toBeTruthy();
    expect(within(screen.getByTestId("pages")).getByText(/12/)).toBeTruthy();
  });
});

describe("renderers/core 훅은 { table } 을 받는다", () => {
  it("useTableScreen · useTableBody · usePagination · useGlobalSearch · useFilterArea", () => {
    let seen: { items: number; total: string; search: string; fields: number; filterVisible: boolean } | undefined;
    function Plain() {
      const table = useTable({ key: "hooks-table", initial: { pageSize: 4, search: "품목" } });
      const screenState = useTableScreen({ table });
      const body = useTableBody({ table });
      const page = usePagination({ table });
      const search = useGlobalSearch({ table });
      const area = useFilterArea({ table });
      seen = { items: body.itemCount, total: page.totalText, search: search.value, fields: area.fields.length, filterVisible: screenState.filter.visible };
      return null;
    }
    render(<Plain />);
    expect(seen).toMatchObject({ items: 4, search: "품목", fields: 3, filterVisible: true });
    expect(seen!.total).toMatch(/12/);
  });

  it("usePresets({ table, store }) 는 표의 key 로 프리셋을 묶는다", async () => {
    const store = createMemoryPresetStore();
    const list = vi.spyOn(store, "list");
    function App() {
      const table = useTable({ key: "presets-key" });
      usePresets({ table, store });
      return null;
    }
    render(<App />);
    await waitFor(() => expect(list).toHaveBeenCalledWith("presets-key"));
  });

  it("extractTableData(table, { rows }) 는 표의 보이는 열로 뽑는다", () => {
    let headers: string[] = [];
    function App() {
      const table = useTable({ key: "extract" });
      headers = extractTableData(table, { rows: table.rows.slice(0, 2) }).headers;
      return null;
    }
    render(<App />);
    expect(headers).toEqual(["번호", "품명", "수량"]);
  });
});

describe("표 옵션 edit — 열의 edit 가 켜고, 표의 edit 가 조정한다", () => {
  it("편집 열만 있으면 KokoTable 이 칸 편집을 켠다(값은 원본에 바로 쓴다)", () => {
    const data = rows();
    function App() {
      const table = useTable({ key: "edit-auto", columns: editable, rows: data, initial: { pageSize: 3 } });
      return <KokoTable table={table} />;
    }
    render(<App />);
    act(() => { fireEvent.doubleClick(screen.getByText("품목 1")); });
    const input = screen.getByRole("textbox", { name: "값 입력" }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "연필" } });
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(screen.getByText("연필")).toBeTruthy();
  });

  it("edit.onCommit 은 원본 행(T)을 받고, TableContent 도 표에서 편집 설정을 읽는다", () => {
    const onCommit = vi.fn();
    function App() {
      const table = useTable({ key: "edit-commit", columns: editable, initial: { pageSize: 3 }, edit: { activate: "singleClick", onCommit } });
      return <TableContent table={table} />;
    }
    render(<App />);
    act(() => { fireEvent.click(screen.getByText("품목 2")); });
    const input = screen.getByRole("textbox", { name: "값 입력" }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "공책" } });
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0]![0]).toBe("공책");
    expect(onCommit.mock.calls[0]![1]).toMatchObject({ idx: 2, name: "품목 2" });
    expect(onCommit.mock.calls[0]![2]).toBe("name");
  });

  it("편집 열이 없으면 칸을 두 번 눌러도 편집기가 열리지 않는다", () => {
    function App() {
      const table = useTable({ key: "edit-none", initial: { pageSize: 3 } });
      return <KokoTable table={table} />;
    }
    render(<App />);
    act(() => { fireEvent.doubleClick(screen.getByText("품목 1")); });
    expect(screen.queryByRole("textbox", { name: "값 입력" })).toBeNull();
  });
});

describe("useTableRoot", () => {
  it("Root · KokoTable 밖에서 부르면 뜻이 분명한 말로 던진다", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    function Outside() {
      useTableRoot();
      return null;
    }
    expect(() => render(<Outside />)).toThrow(/useTableRoot\(\): <TableRoot> 이나 <KokoTable> 안에서만/);
  });
});

describe("구역 함수 경고 (개발)", () => {
  it("본문이 다른 새 함수가 오면 한 번 경고하고, 본문이 같으면 조용하다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    function App({ wrap, n }: { wrap: boolean; n: number }) {
      const table = useTable({ key: "inline-region" });
      return (
        <KokoTable table={table} components={{
          TableContent: wrap
            ? ({ Default, ...props }) => <div data-n={n}><Default {...props} /></div>
            : ({ Default, ...props }) => <Default {...props} />,
        }} />
      );
    }
    const view = render(<App wrap={false} n={1} />);
    view.rerender(<App wrap={false} n={2} />);
    expect(warn.mock.calls.some(([m]) => String(m).includes("components.TableContent"))).toBe(false);
    view.rerender(<App wrap n={3} />);
    expect(warn.mock.calls.filter(([m]) => String(m).includes("components.TableContent"))).toHaveLength(1);
  });
});

describe("머리 끌기", () => {
  const draggable = () => document.querySelectorAll('thead [draggable="true"]').length;

  it("열 끌기를 끄면 머리를 그룹 바로 끄는 것도 꺼진다", () => {
    function App({ columnDrag }: { columnDrag: boolean }) {
      const table = useTable({ key: `drag-${columnDrag}`, features: { columnDrag } });
      return <KokoTable table={table} />;
    }
    const on = render(<App columnDrag />);
    expect(draggable()).toBeGreaterThan(0);
    on.unmount();
    render(<App columnDrag={false} />);
    expect(draggable()).toBe(0);
  });
});
