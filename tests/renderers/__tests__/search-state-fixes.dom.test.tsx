// 검색 저장소·표 기억·프리셋 메뉴·자동 검색 바·가상 열 카드의 되살아남 시험
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useMemo } from "react";
import { createMemoryPresetStore, usePresets, type PresetStore, type TableColumnDefs, type TablePreset } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useTableSearch } from "kokotable/engine";
import { PresetBar, SearchBar, FormulaColumnSection } from "#kit";
import { createSearchStore, createTableMemoryStore, useSearchStore, useSearchStoreBridge, useTableMemory, useVirtualColumns, virtualColumnFields } from "kokotable/renderers/core";
import { useScreen } from "./fixture";

afterEach(() => { vi.restoreAllMocks(); });

// ── 검색 저장소: 표 하나만 잡는다 ──

describe("createSearchStore — 둘째 표를 이을 때", () => {
  interface Row { idx: number; customer: string }
  const helper = createColumnHelper<Row>();
  const columns: TableColumnDefs<Row> = buildColumns<Row>([helper.text({ key: "customer", header: "거래처" })]);

  function Side({ store, name }: { store: ReturnType<typeof createSearchStore>; name: string }) {
    const search = useTableSearch<Row>({ columns });
    useSearchStoreBridge(store, search);
    return <button onClick={() => { search.setFilter("customer", name); search.apply(); }}>{`${name} 검색`}</button>;
  }
  function Outside({ store }: { store: ReturnType<typeof createSearchStore> }) {
    const value = useSearchStore(store, (s) => `${s.bound}:${JSON.stringify(s.params.columnFilters)}`);
    return <span data-testid="store">{value}</span>;
  }

  it("나중 표가 잡고(개발 경고), 잡은 표만 싣고, 먼저 이은 표가 내려가도 연결이 남는다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const store = createSearchStore();
    function App({ showFirst }: { showFirst: boolean }) {
      return (
        <>
          {showFirst && <Side store={store} name="첫째" />}
          <Side store={store} name="둘째" />
          <Outside store={store} />
        </>
      );
    }
    const view = render(<App showFirst />);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("둘째 표"));

    // 먼저 이은 표의 검색은 저장소에 실리지 않는다 — 번갈아 싣지 않는다
    act(() => { fireEvent.click(screen.getByText("첫째 검색")); });
    expect(screen.getByTestId("store").textContent).toBe("true:[]");
    act(() => { fireEvent.click(screen.getByText("둘째 검색")); });
    expect(screen.getByTestId("store").textContent).toBe('true:[{"id":"customer","value":"둘째"}]');

    // 원격 조작은 잡은 표로 — patchImmediate 도 지나간다
    act(() => { store.patchImmediate({ globalFilter: "원격" }); });
    expect(store.getState().params.globalFilter).toBe("원격");

    // 먼저 이은 표가 내려가도 저장소는 끊기지 않는다
    view.rerender(<App showFirst={false} />);
    expect(screen.getByTestId("store").textContent!.startsWith("true:")).toBe(true);
    act(() => { store.patchParams({ columnFilters: [] }); });
    expect(screen.getByTestId("store").textContent).toBe("true:[]");
  });

  it("잡은 표가 내려가면 끊긴다 — 남은 표가 저절로 다시 잡지는 않는다", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const store = createSearchStore();
    function App({ showSecond }: { showSecond: boolean }) {
      return (
        <>
          <Side store={store} name="첫째" />
          {showSecond && <Side store={store} name="둘째" />}
          <Outside store={store} />
        </>
      );
    }
    const view = render(<App showSecond />);
    view.rerender(<App showSecond={false} />);
    expect(store.getSnapshot().bound).toBe(false);
  });
});

// ── 표 기억: 링크가 쪽을 줬으면 쪽 크기를 되살리지 않는다 ──

describe("useTableMemory — 쪽을 준 링크", () => {
  function Harness({ pageIndex, pageSize, store }: { pageIndex: number; pageSize: number; store: ReturnType<typeof createTableMemoryStore> }) {
    const { table, search } = useScreen({ pageIndex, pageSize });
    useTableMemory({ key: "link-page", table, search, store, debounceMs: 0 });
    return <span data-testid="page">{JSON.stringify(search.params.pagination)}</span>;
  }

  it("첫 쪽이 아닌 쪽으로 열리면 링크의 쪽·쪽 크기 그대로", () => {
    const store = createTableMemoryStore({ name: "link-a" });
    store.getState().patch("link-page", { pageSize: 50 });
    render(<Harness pageIndex={2} pageSize={20} store={store} />);
    expect(JSON.parse(screen.getByTestId("page").textContent!)).toEqual({ pageIndex: 2, pageSize: 20 });
  });

  it("첫 쪽이면 지금처럼 기억한 쪽 크기를 되살린다", () => {
    const store = createTableMemoryStore({ name: "link-b" });
    store.getState().patch("link-page", { pageSize: 50 });
    render(<Harness pageIndex={0} pageSize={20} store={store} />);
    expect(JSON.parse(screen.getByTestId("page").textContent!)).toEqual({ pageIndex: 0, pageSize: 50 });
  });
});

// ── 프리셋 메뉴: 고칠 수 없는 프리셋의 '기본으로 지정' ──

describe("PresetBar — 고칠 수 없는 프리셋의 기본 지정", () => {
  function Harness({ store }: { store: PresetStore }) {
    const { table } = useScreen();
    const presets = usePresets({ tableKey: "sales", store, table });
    return <PresetBar presets={presets} canModify={(preset) => preset.scope !== "shared"} />;
  }
  const shared: TablePreset = { id: "s1", tableKey: "sales", name: "팀 공용", scope: "shared", state: {} };
  const openDefaultItem = async () => {
    await waitFor(() => expect(screen.getByText("팀 공용")).toBeTruthy());
    act(() => { fireEvent.keyDown(screen.getByLabelText("팀 공용 관리"), { key: "Enter" }); });
    return screen.getByRole("menuitem", { name: /기본/ });
  };

  it("저장소가 기본 지정을 따로 받으면 남의 프리셋도 내 기본으로 고를 수 있다", async () => {
    render(<Harness store={createMemoryPresetStore({ seed: [shared] })} />);
    const item = await openDefaultItem();
    expect(item.getAttribute("aria-disabled")).not.toBe("true");
  });

  it("따로 받지 않으면 고칠 수 없는 프리셋에서는 닫힌다", async () => {
    const { setDefault: _omit, ...store } = createMemoryPresetStore({ seed: [shared] });
    render(<Harness store={store as PresetStore} />);
    const item = await openDefaultItem();
    expect(item.getAttribute("aria-disabled")).toBe("true");
  });
});

// ── 자동 검색 바의 검색 단추 ──

describe("SearchBar — auto 모드의 searchButton", () => {
  it("searchButton 을 주면 안내 문구와 함께 검색 단추가 있고 누르면 onSearch", () => {
    const onSearch = vi.fn();
    const view = render(<SearchBar autoApply onSearch={onSearch} onReset={() => {}} />);
    expect(screen.queryByRole("button", { name: "검색" })).toBeNull();
    view.rerender(<SearchBar autoApply searchButton onSearch={onSearch} onReset={() => {}} />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "검색" })); });
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "초기화" })).toBeTruthy();
  });
});

// ── 가상 열 카드 ──

describe("가상 열 카드 — 연산자·지우기·미적용 입력·이름", () => {
  interface Row { idx: number; customer: string; amount: number | null; quantity: number }
  const helper = createColumnHelper<Row>();
  const columns: TableColumnDefs<Row> = buildColumns<Row>([
    helper.text({ key: "customer", header: "거래처" }),
    helper.number({ key: "amount", header: "금액" }),
    helper.number({ key: "quantity", header: "수량" }),
  ]);

  function Harness({ initialCards = true }: { initialCards?: boolean }) {
    const fields = useMemo(() => virtualColumnFields(columns), []);
    const search = useTableSearch<Row>({
      columns,
      initial: initialCards
        ? {
          virtualColumns: { vc_1: { expr: "{amount} / {quantity}", type: "number" } },
          virtualColumnNames: { vc_1: "단가" },
          sorting: [{ id: "vc_1", desc: true }],
        }
        : undefined,
    });
    const vc = useVirtualColumns(search, { fields });
    return (
      <>
        <FormulaColumnSection virtualColumns={vc} enableFilter />
        <button onClick={() => search.apply()}>검색</button>
        <button onClick={() => vc.add({ name: "합계", expr: "{amount} + {quantity}", type: "number" })}>카드 더하기</button>
        <button onClick={() => search.setFilter("customer", "새벽")}>거래처 입력</button>
        <pre data-testid="request">{JSON.stringify({
          f: search.request.columnFilters, o: search.request.columnFilterFns, s: search.request.sorting ?? [],
          v: search.request.virtualColumns ?? null,
        })}</pre>
        <pre data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</pre>
        <pre data-testid="names">{JSON.stringify(vc.names)}</pre>
      </>
    );
  }
  const request = () => JSON.parse(screen.getByTestId("request").textContent!);

  it("처음 상태로 되살린 카드는 사용자가 붙인 이름을 쓴다", () => {
    render(<Harness />);
    expect(screen.getByTestId("virtual-column-card-vc_1").textContent).toContain("단가");
    expect(JSON.parse(screen.getByTestId("names").textContent!)).toEqual({ vc_1: "단가" });
    expect(screen.getByTestId("request").textContent).not.toContain("단가");
  });

  it("카드에 보이는 기본 연산자(≥)가 요청에 실린다 — 서버가 글자 흐림 검색으로 떨어지지 않는다", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("단가 필터"), { target: { value: "100" } });
    act(() => { fireEvent.click(screen.getByText("검색")); });
    expect(request().f).toEqual([{ id: "vc_1", value: 100 }]);
    expect(request().o).toEqual({ vc_1: "greaterThanOrEqualTo" });
  });

  it("카드를 지우면 그 슬롯의 필터·연산자·정렬이 요청에서 빠지고, 새 카드가 옛 조건을 물려받지 않는다", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("단가 필터"), { target: { value: "100" } });
    act(() => { fireEvent.click(screen.getByText("검색")); });
    expect(request().s).toEqual([{ id: "vc_1", desc: true }]);

    act(() => { fireEvent.click(screen.getByRole("button", { name: "단가 삭제" })); });
    expect(request()).toEqual({ f: [], o: {}, s: [], v: null });

    act(() => { fireEvent.click(screen.getByText("카드 더하기")); });
    expect(request().v).toEqual({ vc_1: { expr: "{amount} + {quantity}", type: "number" } });
    expect(request().f).toEqual([]);
    expect(request().s).toEqual([]);
    expect((screen.getByLabelText("합계 필터") as HTMLInputElement).value).toBe("");
  });

  it("즉시 반영에서 카드를 더해도 아직 검색하지 않은 필터 입력이 남는다", () => {
    render(<Harness initialCards={false} />);
    act(() => { fireEvent.click(screen.getByText("거래처 입력")); });
    act(() => { fireEvent.click(screen.getByText("카드 더하기")); });
    expect(request().v).toEqual({ vc_1: { expr: "{amount} + {quantity}", type: "number" } });
    expect(JSON.parse(screen.getByTestId("draft").textContent!)).toContainEqual({ id: "customer", value: "새벽" });
    expect(request().f).toEqual([]);
  });
});
