// 선언형 API의 화면 쪽 동작 —
// features 끄기, 조회 오류, 선택 행, 바꾼 구역, 기억 · 주소에서 버리는 상태.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { defineColumns, type KokoTableInstance, type KokoTableOptions, type TableSettings } from "kokotable";
import { encodeUrlSearchState } from "kokotable/engine";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { useClientTable } from "../../../packages/core/src/definition/useDefinition";
import { KokoTable, KokoProvider, TableContent, TableRoot, FilterModalButton, SortControl, useKokoTable, useTableRoot, type EmptyStateProps, type KokoRegionProps } from "#kit";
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

describe("features.multiSort 끄기", () => {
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
});

describe("features 끄기 — 화면 구역", () => {
  // useKokoTable 은 page=false 면 전부 가져온다 — 서버가 덜 준 경우를 정의로 흉내 낸다(쪽 크기가 남은 정의)
  const cappedDefinition = tableOptions<Row>({
    key: "no-page", columns, data: rows, features: { page: false },
    initial: { pagination: { pageIndex: 0, pageSize: 10 } },
  });
  function Capped({ title }: { title?: string }) {
    return <KokoTableScreen bundle={useClientTable(cappedDefinition)} title={title} />;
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

describe("인라인 구역", () => {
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
