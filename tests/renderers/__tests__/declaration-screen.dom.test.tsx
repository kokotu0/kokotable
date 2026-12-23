// 선언형 API의 화면 쪽 동작 —
// Provider 기본값이 코어 문맥으로 가는 것, features 끄기, 구역 바꾸기, 화면 props, TableRoot 부품.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useContext } from "react";
import { defineColumns, type KokoTableInstance, type KokoTableOptions, type TableSettings } from "kokotable";
import { KokoAppContext, encodeUrlSearchState, type KokoAppContextValue } from "kokotable/engine";
import { defineTable } from "../../../packages/core/src/definition/types";
import { useTableFromDefinition } from "../../../packages/core/src/definition/useDefinition";
import { GroupingSettingsButton, KokoTable, KokoProvider, SelectionBar, TableContent, TableRoot, FilterModalButton, SortControl, useKokoTable, useTableRoot, type EmptyStateProps, type KokoRegionProps, type LoadingFallbackProps } from "#kit";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { tableMemoryStore } from "kokotable/renderers/core";
import { HtmlTable } from "kokotable/renderers/core";

interface Row { idx: number; name: string; channel: string }
const columns = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "name", header: "품명" },
  { type: "text", key: "channel", header: "채널", group: true, options: ["쿠팡", "네이버"] },
]);
const rows: Row[] = Array.from({ length: 25 }, (_, i) => ({ idx: i + 1, name: `품목 ${i + 1}`, channel: i % 2 ? "네이버" : "쿠팡" }));

function Screen({ options, ...props }: { options: Omit<TableSettings<Row>, "columns"> & { rows?: Row[] } } & Omit<Parameters<typeof KokoTable<Row>>[0], "table" | "options">) {
  const table = useKokoTable<Row>({ columns, rows, ...options } as KokoTableOptions<Row>);
  return <KokoTable<Row> table={table} {...(props as object)} />;
}
const bodyRows = () => Array.from(document.querySelectorAll("tbody tr[data-row-id]"));

afterEach(() => { vi.restoreAllMocks(); });

describe("KokoProvider defaults · fetch — 코어 문맥으로 간다", () => {
  it("defaults.pageSize 가 표의 기본 쪽 크기가 된다", () => {
    render(<KokoProvider defaults={{ pageSize: 5 }}><Screen options={{ key: "app-page" }} /></KokoProvider>);
    expect(bodyRows()).toHaveLength(5);
  });

  it("defaults.features.columnMenu=false 면 열 메뉴 단추가 없다 — 표의 features 가 이긴다", () => {
    const off = render(<KokoProvider defaults={{ features: { columnMenu: false } }}><Screen options={{ key: "app-menu" }} /></KokoProvider>);
    expect(document.querySelector(".koko-column-menu-button")).toBeNull();
    off.unmount();
    render(
      <KokoProvider defaults={{ features: { columnMenu: false } }}>
        <Screen options={{ key: "app-menu-on", features: { columnMenu: true } }} />
      </KokoProvider>,
    );
    expect(document.querySelector(".koko-column-menu-button")).not.toBeNull();
  });

  it.each(["KokoTable", "TableRoot", "HtmlTable"] as const)("%s: features.multiSort=false 면 Shift 로도 메뉴로도 한 열로만 정렬한다", (kind) => {
    let sort: readonly string[] = [];
    function Probe({ multiSort }: { multiSort: boolean }) {
      const table = useKokoTable<Row>({ columns, rows, key: `multi-${kind}-${multiSort}`, features: { multiSort } });
      sort = table.sort.by;
      if (kind === "HtmlTable") return <HtmlTable table={table} />;
      return kind === "TableRoot" ? <TableRoot table={table}><TableContent /></TableRoot> : <KokoTable table={table} />;
    }
    const press = (name: string, shiftKey = false) => fireEvent.click(within(screen.getByRole("columnheader", { name })).getByRole("button", { name }), { shiftKey });
    const on = render(<Probe multiSort />);
    press("번호");
    press("품명", true);
    expect(sort).toEqual(["idx", "name"]);
    on.unmount();
    render(<Probe multiSort={false} />);
    press("번호");
    press("품명", true);
    expect(sort).toEqual(["name"]);
    if (kind === "HtmlTable") return;
    expect(screen.queryByTitle(/Shift/)).toBeNull();
    fireEvent.contextMenu(screen.getByRole("columnheader", { name: "번호" }));
    expect(screen.getByRole("menuitem", { name: "오름차순 정렬" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /정렬 추가/ })).toBeNull();
  });

  it("fetch 와 defaults 가 코어 KokoAppContext 로 가고, 안쪽 Provider 는 키마다 덮는다", () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    let seen: KokoAppContextValue | null = null;
    function Probe() { seen = useContext(KokoAppContext); return null; }
    render(
      <KokoProvider fetch={fetchImpl} defaults={{ pageSize: 30, features: { columnDrag: false } }}>
        <KokoProvider defaults={{ debounceMs: 50, features: { columnMenu: false } }}><Probe /></KokoProvider>
      </KokoProvider>,
    );
    expect(seen!.fetch).toBe(fetchImpl);
    expect(seen!.defaults).toMatchObject({ pageSize: 30, debounceMs: 50, features: { columnDrag: false, columnMenu: false } });
  });
});

describe("features 끄기 — 화면 구역", () => {
  it("filters=false 면 필터 칸이 없고 검색 줄은 남는다", () => {
    render(<Screen options={{ key: "no-filters", features: { filters: false } }} />);
    expect(document.querySelector(".koko-filter-field, [data-filter-field]")).toBeNull();
    expect(screen.queryByRole("textbox", { name: "품명" })).toBeNull();
    expect(screen.getByPlaceholderText("검색어를 입력하세요")).toBeTruthy();
  });

  // useKokoTable 은 page=false 면 전부 가져온다 — 서버가 덜 준 경우를 정의로 흉내 낸다(쪽 크기가 남은 정의)
  const cappedDefinition = defineTable<Row>({
    key: "no-page", columns, data: rows, features: { page: false },
    initial: { pagination: { pageIndex: 0, pageSize: 10 } },
  });
  function Capped({ title }: { title?: string }) {
    return <KokoTableScreen bundle={useTableFromDefinition(cappedDefinition)} title={title} />;
  }

  it("page=false 면 쪽 나눔 대신 'N / 전체' 줄을 보이고, 행이 잘리면 개발 경고를 표마다 한 번 낸다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const view = render(<Capped />);
    expect(screen.queryByLabelText("페이지당 행 수")).toBeNull();
    const line = document.querySelector("[data-koko-partial-rows]")!;
    expect(line.textContent).toBe("10 / 전체 25건");
    view.rerender(<Capped title="다시" />);
    expect(warn.mock.calls.filter((c) => String(c[0]).includes("no-page"))).toHaveLength(1);
  });

  it("page=false 인 useKokoTable 은 모든 행을 보이고 줄도 경고도 없다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<Screen options={{ key: "no-page-all", features: { page: false } }} />);
    expect(bodyRows()).toHaveLength(25);
    expect(document.querySelector("[data-koko-partial-rows]")).toBeNull();
    expect(warn.mock.calls.filter((c) => String(c[0]).includes("no-page-all"))).toHaveLength(0);
  });

  it("앱에서 켠 도구와 열 기본값을 중첩 Provider와 표에서 따로 덮는다", async () => {
    render(
      <KokoProvider defaults={{ features: { group: true }, columnDefaults: { group: true } }}>
        <KokoProvider defaults={{ features: { search: false }, columnDefaults: { group: false } }}>
          <Screen options={{ key: "inner" }} showEmptyGroupingBar />
          <Screen options={{ key: "override", columnDefaults: { group: true } }} showEmptyGroupingBar />
          <Screen options={{ key: "locked", features: { group: false } }} showEmptyGroupingBar />
        </KokoProvider>
      </KokoProvider>,
    );
    const bars = screen.getAllByTestId("grouping-bar");
    expect(bars).toHaveLength(2);
    for (const [index, bar] of bars.entries()) {
      fireEvent.keyDown(within(bar).getByRole("button", { name: "열을 골라 묶기" }), { key: "Enter" });
      const channel = await screen.findByRole("menuitem", { name: "채널" });
      expect(!!screen.queryByRole("menuitem", { name: "품명" })).toBe(index === 1);
      fireEvent.click(channel);
      expect(await within(bar).findByText("1. 채널")).toBeTruthy();
    }
  });

  it("묶기 막대는 묶음이 있을 때만 보인다", () => {
    const plain = render(<Screen options={{ key: "group-empty" }} />);
    expect(screen.queryByTestId("grouping-bar")).toBeNull();
    plain.unmount();
    render(<Screen options={{ key: "group-on", features: { group: true }, initial: { groupBy: ["channel"] } }} />);
    expect(screen.getByTestId("grouping-bar")).toBeTruthy();
  });

  it.each(["client", "server"])("%s — 빈 막대에서 첫 열을 묶고 해제하면 다시 고를 수 있다", async (mode) => {
    function Example() {
      const source = mode === "client" ? { rows } : { getRows: async () => ({ rows: [] }) };
      const table = useKokoTable<Row>({ ...source, columns, key: `empty-bar-${mode}`, features: { group: true, columnDrag: false } });
      return <KokoTable table={table} showEmptyGroupingBar />;
    }
    render(<Example />);
    const bar = within(screen.getByTestId("grouping-bar"));
    const choose = () => bar.getByRole("button", { name: "열을 골라 묶기" });
    expect(bar.queryByText("열을 드래그하여 그룹핑")).toBeNull();
    fireEvent.keyDown(choose(), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "채널" }));
    expect(await bar.findByText("1. 채널")).toBeTruthy();
    fireEvent.click(bar.getByRole("button", { name: "해제" }));
    expect(choose()).toBeTruthy();
  });

  it("group=false 면 빈 막대 옵션보다 우선한다", () => {
    render(<Screen options={{ key: "empty-off", features: { group: false } }} showEmptyGroupingBar />);
    expect(screen.queryByTestId("grouping-bar")).toBeNull();
  });

  it("group=false 면 처음 묶기는 걸리지만 막대도 열 메뉴의 묶기 항목도 없다", () => {
    render(<Screen options={{ key: "group-off", features: { group: false }, initial: { groupBy: ["channel"] } }} />);
    expect(screen.queryByTestId("grouping-bar")).toBeNull();
    // 묶음 행이 그려진다 — 처음 묶기는 적용된다
    expect(screen.getAllByText(/쿠팡|네이버/).length).toBeGreaterThan(0);
    const th = document.querySelector('th[data-column-id="name"]') as HTMLElement;
    act(() => { fireEvent.contextMenu(th, { clientX: 10, clientY: 10 }); });
    const menu = screen.getByRole("menu");
    expect(within(menu).queryByRole("menuitem", { name: /그룹/ })).toBeNull();
  });
});

describe("화면 props", () => {
  it("select.actions 가 선택 막대에 선택 행을 넘긴다", () => {
    const onApprove = vi.fn();
    render(
      <Screen options={{
        key: "select-actions", rowId: (row) => String(row.idx),
        select: { actions: (picked) => <button onClick={() => onApprove(picked.map((r) => r.idx))}>승인</button> },
      }} />,
    );
    act(() => { fireEvent.click(screen.getAllByRole("checkbox", { name: "행 선택" })[1]!); });
    const bar = screen.getByRole("toolbar", { name: "선택 액션" });
    fireEvent.click(within(bar).getByRole("button", { name: "승인" }));
    expect(onApprove).toHaveBeenCalledWith([2]);
  });

  it("components.LoadingFallback 이 불러오는 동안의 본문을 바꾼다", () => {
    function Loading({ columnCount }: LoadingFallbackProps<Row>) {
      return <tr><td colSpan={columnCount} data-testid="my-loading">불러오는 중</td></tr>;
    }
    function Pending() {
      const table = useKokoTable<Row>({ key: "loading", columns, rows: undefined });
      return <KokoTable table={table} components={{ LoadingFallback: Loading }} />;
    }
    render(<Pending />);
    expect(screen.getByTestId("my-loading")).toBeTruthy();
  });

  it("density 하나가 본문과 둘레에 같이 간다", () => {
    render(<Screen options={{ key: "density" }} density="compact" />);
    expect(getComputedStyle(document.querySelector(".koko-pagination") as HTMLElement).paddingBlock).toBe("4px");
  });

  it("묶은 열은 기본으로 본문에서 빠진다(groupedColumnMode 기본 remove)", () => {
    render(<Screen options={{ key: "grouped-default", features: { group: true }, initial: { groupBy: ["channel"] } }} />);
    fireEvent.click(within(screen.getByTestId("grouping-bar")).getByRole("button", { name: "그룹 설정" }));
    expect(screen.getByRole("radio", { name: /빼기/ }).getAttribute("aria-checked")).toBe("true");
  });

  it("본문에서 빠진 묶은 열의 폭은 표 최소 폭에 세지 않는다", () => {
    const width = (container: HTMLElement) => container.querySelector<HTMLElement>("table")!.style.minWidth;
    const flat = render(<Screen options={{ key: "min-width-flat" }} />);
    const all = parseFloat(width(flat.container));
    flat.unmount();
    const grouped = render(<Screen options={{ key: "min-width-grouped", features: { group: true }, initial: { groupBy: ["channel"] } }} />);
    expect(all - parseFloat(width(grouped.container))).toBe(150);
  });

  it("groupedColumnMode prop 이 묶기 설정의 처음 값이 된다", () => {
    render(<Screen options={{ key: "grouped-mode", features: { group: true }, initial: { groupBy: ["channel"] } }} groupedColumnMode="reorder" />);
    fireEvent.click(within(screen.getByTestId("grouping-bar")).getByRole("button", { name: "그룹 설정" }));
    expect(screen.getByRole("radio", { name: /모으기/ }).getAttribute("aria-checked")).toBe("true");
  });

  it("직렬화할 수 있는 options 모양으로도 그린다", () => {
    render(
      <KokoTable options={{
        key: "json", rows: rows.slice(0, 3),
        columns: [{ type: "text", key: "name", header: "품명" }],
        initial: { sort: "-name" },
      }} />,
    );
    expect(bodyRows().map((tr) => tr.textContent)).toEqual(["품목 3", "품목 2", "품목 1"]);
  });

  it("options.data 가 주소면 Provider fetch 로 POST 하고, 400 이면 조건 오류 화면을 그린다", async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, method: init.method });
      return new Response("bad filter", { status: 400 });
    }) as unknown as typeof fetch;
    render(
      <KokoProvider fetch={fetchImpl}>
        <KokoTable options={{ key: "json-url", endpoint: "/api/rows/query", columns: [{ type: "text", key: "name", header: "품명" }] }} />
      </KokoProvider>,
    );
    expect(await screen.findByText("필터를 해석할 수 없습니다", {}, { timeout: 3000 })).toBeTruthy();
    expect(calls[0]).toEqual({ url: "/api/rows/query", method: "POST" });
  });
});

describe("TableRoot — 새 부품 기본값", () => {
  it("선택 막대는 select.actions, 묶기 설정 단추는 열을 Root 에서 받는다", () => {
    const onApprove = vi.fn();
    function Root() {
      const table = useKokoTable<Row>({
        key: "root-parts", features: { group: true }, columns, rows: rows, rowId: (row) => String(row.idx),
        initial: { groupBy: [] },
        select: { actions: (picked) => <button onClick={() => onApprove(picked.length)}>승인</button> },
      });
      return (
        <TableRoot table={table}>
          <SelectionBar />
          <GroupingSettingsButton onGroupedColumnModeChange={() => {}} />
          <TableContent />
        </TableRoot>
      );
    }
    render(<Root />);
    act(() => { fireEvent.click(screen.getAllByRole("checkbox", { name: "행 선택" })[0]!); });
    fireEvent.click(within(screen.getByRole("toolbar", { name: "선택 액션" })).getByRole("button", { name: "승인" }));
    expect(onApprove).toHaveBeenCalledWith(1);
    expect(screen.getByRole("button", { name: "그룹 설정" })).toBeTruthy();
  });
});

describe("components.TableContent — Default 로 감싸기", () => {
  it("바꾼 본문이 같은 props 와 기본 본문을 받는다", () => {
    function Own({ Default, ...props }: KokoRegionProps<"TableContent", Row>) {
      return <section data-testid="own"><Default {...props} /></section>;
    }
    render(<Screen options={{ key: "own-content" }} components={{ TableContent: Own }} />);
    expect(within(screen.getByTestId("own")).getByRole("table")).toBeTruthy();
  });
});

describe("HtmlTable — useKokoTable 의 표를 받는다", () => {
  it("table 을 넘기면 그 표를 그리고, page=false 면 쪽 이동이 없다", () => {
    function Html() {
      const table = useKokoTable<Row>({ key: "html-table", columns, rows: rows, features: { page: false }, initial: { pageSize: 50 } });
      return <HtmlTable table={table} />;
    }
    render(<Html />);
    expect(screen.getByText("품목 25")).toBeTruthy();
    expect(screen.queryByLabelText("다음 페이지")).toBeNull();
  });
});

describe("KokoProvider 하나로 첫 화면 — 조회 도구를 따로 두지 않는다", () => {
  it("Provider 아래에서 바로 useKokoTable(불러오기 함수) 을 부른다", async () => {
    function App() {
      const table = useKokoTable<Row>({ key: "first-app", columns, getRows: async () => ({ rows: rows.slice(0, 2) }) });
      return <KokoTable table={table} />;
    }
    render(<KokoProvider><App /></KokoProvider>);
    expect(await screen.findByText("품목 2")).toBeTruthy();
  });
});

describe("KokoTable 안의 바꾼 부품 — 화면의 표에 닿는다", () => {
  it("useTableRoot() 가 KokoTable 에 넘긴 표 객체를 돌려주고, 부품은 prop 없이 쓴다", () => {
    let seen: KokoTableInstance<Row> | null = null;
    const given = new Set<KokoTableInstance<Row>>();
    function Empty(_: EmptyStateProps<Row>) {
      seen = useTableRoot<Row>();
      return <tr><td data-testid="my-empty">없음</td></tr>;
    }
    function MyFilters({ Default, ...props }: KokoRegionProps<"FilterArea", Row>) {
      return (
        <div data-testid="my-filters">
          <FilterModalButton search={props.source} label="조건 창" />
          <SortControl />
          <Default {...props} />
        </div>
      );
    }
    function App() {
      const table = useKokoTable<Row>({ key: "reach-root", columns, rows: [] });
      given.add(table);
      return <KokoTable table={table} components={{ EmptyState: Empty, FilterArea: MyFilters }} />;
    }
    render(<App />);
    expect(screen.getByTestId("my-empty")).toBeTruthy();
    // 화면이 새로 만든 표가 아니라 앱이 넘긴 표 객체(그 렌더의 것)다
    expect(given.has(seen!)).toBe(true);
    expect(within(screen.getByTestId("my-filters")).getByText("조건 창")).toBeTruthy();
  });
});

describe("끈 기능의 상태 — 기억 · 주소에서 버린다", () => {
  afterEach(() => { window.history.replaceState(null, "", "/"); tableMemoryStore.getState().clear("mem-page-off"); });

  it("page=false 면 기억한 쪽 크기를 되살리지 않는다", () => {
    tableMemoryStore.getState().patch("mem-page-off", { pageSize: 5 });
    render(<Screen options={{ key: "mem-page-off", remember: true, features: { page: false } }} />);
    expect(bodyRows()).toHaveLength(25);
  });

  it("주소에서 허용한 열만 복원하고 숫자 열은 표의 허용 범위를 따른다", () => {
    window.history.replaceState(null, "", `/?tp=${encodeUrlSearchState({ grouping: ["idx", "channel", "name"] })}`);
    let table: KokoTableInstance<Row> | undefined;
    function App() {
      table = useKokoTable<Row>({
        columns, rows, urlSync: true, features: { group: true },
      });
      return null;
    }
    render(<App />);
    expect(table!.group.by).toEqual(["channel"]);
  });

  it("group=false 면 주소의 묶기는 버리고 처음 묶기는 남긴다", () => {
    window.history.replaceState(null, "", `/?tp=${encodeUrlSearchState({ grouping: ["name"], globalFilter: "품목 1" })}`);
    let table: KokoTableInstance<Row> | undefined;
    function App() {
      table = useKokoTable<Row>({
        key: "url-group-off", columns, rows: rows, urlSync: true,
        features: { group: false }, initial: { groupBy: ["channel"] },
      });
      return <KokoTable table={table} />;
    }
    render(<App />);
    expect(table!.group.by).toEqual(["channel"]);
    // 켜진 기능(검색)의 주소 값은 그대로 읽는다
    expect(table!.search.text).toBe("품목 1");
  });
});

describe("searchPlacement · 폭 조절 방식", () => {
  it('searchPlacement="toolbar" 면 검색창이 검색 막대가 아니라 위 툴바에 있다', () => {
    render(<Screen options={{ key: "placement" }} searchPlacement="toolbar" title="주문" />);
    const input = screen.getByPlaceholderText("검색어를 입력하세요");
    expect(input.closest(".koko-search-bar")).toBeNull();
    expect(input.closest(".koko-toolbar")).not.toBeNull();
  });

  it('contentProps.columnResizeMode="guide" 하나로 TanStack 쪽도 onEnd 가 된다', () => {
    let table: KokoTableInstance<Row> | undefined;
    function App({ mode }: { mode: "guide" | "onChange" }) {
      table = useKokoTable<Row>({ key: "resize-mode", columns, rows: rows, features: { columnResize: true } });
      return <KokoTable table={table} contentProps={{ columnResizeMode: mode }} />;
    }
    const view = render(<App mode="onChange" />);
    expect(table!.tanstack.options.columnResizeMode).toBe("onChange");
    view.rerender(<App mode="guide" />);
    expect(table!.tanstack.options.columnResizeMode).toBe("onEnd");
  });
});

describe("선언 API 빈틈 — 묶기 끌기 · 묶음 머리 · 인라인 구역", () => {
  it("머리를 그룹 바로 끄는 것은 group 과 columnDrag 가 둘 다 켜졌을 때다 — tanstack.enableGrouping 은 필요 없다", () => {
    const on = render(<Screen options={{ key: "drag-group-on", features: { group: true, columnDrag: true } }} />);
    expect(document.querySelector('th[data-column-id="name"]')!.getAttribute("draggable")).toBe("true");
    on.unmount();
    const noDrag = render(<Screen options={{ key: "drag-group-nodrag", features: { group: true, columnDrag: false } }} />);
    expect(document.querySelector('th[data-column-id="name"]')!.getAttribute("draggable")).toBeNull();
    noDrag.unmount();
    render(<Screen options={{ key: "drag-group-off", features: { columnDrag: false, group: false } }} />);
    expect(document.querySelector('th[data-column-id="name"]')!.getAttribute("draggable")).toBeNull();
  });

  it("defineColumns 의 묶음만 columns 에 주면 묶음 머리를 그리고 필터는 잎 열을 본다", () => {
    const grouped = defineColumns<Row>([
      { type: "number", key: "idx", header: "번호" },
      { id: "goods", header: "상품 정보", columns: [
        { type: "text", key: "name", header: "품명" },
        { type: "text", key: "channel", header: "채널", options: ["쿠팡", "네이버"] },
      ] },
    ]);
    function App() {
      return <KokoTable<Row> table={useKokoTable<Row>({ key: "header-groups", columns: grouped, rows: rows })} />;
    }
    render(<App />);
    expect(screen.getByRole("columnheader", { name: /상품 정보/ })).toBeTruthy();
    expect(document.querySelector('th[data-column-id="name"]')).not.toBeNull();
    const fields = Array.from(document.querySelectorAll("[data-filter-field]")).map((el) => el.getAttribute("data-filter-field"));
    expect(fields).toEqual(["idx", "name", "channel"]);
    expect(bodyRows()).toHaveLength(rows.length);
  });

  it("렌더마다 새로 만든 components.FilterArea 도 구역을 다시 마운트하지 않는다 — 입력 값과 포커스가 남는다", () => {
    function App({ tick }: { tick: number }) {
      const table = useKokoTable<Row>({ key: "inline-region", columns, rows: rows });
      return (
        <KokoTable<Row>
          table={table}
          components={{ FilterArea: () => <div data-tick={tick}><input aria-label="내 입력" /></div> }}
        />
      );
    }
    const view = render(<App tick={1} />);
    const input = screen.getByLabelText("내 입력") as HTMLInputElement;
    act(() => { input.focus(); fireEvent.change(input, { target: { value: "남아라" } }); });
    view.rerender(<App tick={2} />);
    const after = screen.getByLabelText("내 입력") as HTMLInputElement;
    expect(after).toBe(input);
    expect(after.value).toBe("남아라");
    expect(document.activeElement).toBe(after);
    expect(document.querySelector("[data-tick]")!.getAttribute("data-tick")).toBe("2");
  });
});
