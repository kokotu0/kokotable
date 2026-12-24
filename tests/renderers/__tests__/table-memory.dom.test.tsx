// 사용자 설정 기억 — 컬럼 폭·순서·표시·고정·페이지 크기를 표 key 별로 남기고 다음 마운트에 되살린다 (프리셋과 별개)
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { StrictMode, useEffect, useMemo } from "react";
import { configureTableDefaults } from "../../../packages/core/src/defaults";
import { defineTable } from "../../../packages/core/src/definition/types";
import { useTableFromDefinition } from "../../../packages/core/src/definition/useDefinition";
import { encodeUrlSearchState, type TableBundle } from "kokotable/engine";
import { renderToString } from "react-dom/server";
import { createTableMemoryStore, useTableMemory, reconcileTableMemory, restoreColumnOrder, forgetDisplayColumns, tableMemoryStore, ROW_EXPAND_COLUMN_ID, ROW_SELECT_COLUMN_ID, ROW_ACTIONS_COLUMN_ID, type TableMemoryStore } from "kokotable/renderers/core";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { VirtualKokoTable } from "#kit/virtual";
import { useKokoTable } from "kokotable";
import { bundleOf } from "kokotable/engine";
import { helper, makeColumns, rows, type Row } from "./fixture";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";

/** 렌더 사이 참조가 같은 컬럼 배열 — 루프 테스트에서 "컬럼은 그대로, 나머지는 새 참조" 를 만들 때 쓴다 */
const stableColumns = makeColumns();

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    dump: () => Object.fromEntries(map),
  };
}

function Harness({ store, onBundle, tableKey = "sales" }: { store: TableMemoryStore; onBundle?: (b: TableBundle<Row>) => void; tableKey?: string }) {
  const definition = useMemo(() => defineTable<Row>({ key: tableKey, columns: makeColumns(), data: rows }), [tableKey]);
  const bundle = useTableFromDefinition(definition);
  useTableMemory<Row>({ key: tableKey, table: bundle.tanstack, search: bundle.search, store, debounceMs: 0 });
  useEffect(() => { onBundle?.(bundle); });
  return (
    <>
      <span data-testid="sizing">{JSON.stringify(bundle.tanstack.getState().columnSizing)}</span>
      <span data-testid="order">{JSON.stringify(bundle.tanstack.getState().columnOrder)}</span>
      <span data-testid="pageSize">{bundle.search.params.pagination.pageSize}</span>
    </>
  );
}

/**
 * 영구 숨김(`visibility: "never"`) 열의 표시 여부는 **구조**다 — 선언이 정하지, 사용자가 정하지 않는다.
 *
 * `never` 열은 TanStack 상태에서 늘 `false` 라, 사용자가 **다른 것**(폭·순서…)을 건드려 기억이 쓰이는 순간
 * 그 `false` 까지 같이 박힌다. 나중에 선언이 바뀌어 그 열이 보여야 할 때 복원이 그 값으로 덮어써서
 * 코드로 켠 열이 안 보인다.
 */
describe("useTableMemory — 영구 숨김 열", () => {
  function NeverHarness({ store, never, tableKey, onBundle }: {
    store: TableMemoryStore; never: boolean; tableKey: string; onBundle?: (b: TableBundle<Row>) => void;
  }) {
    const definition = useMemo(() => defineTable<Row>({
      key: tableKey,
      columns: buildColumns<Row>([
        helper.text({ key: "customer", header: "거래처" }),
        helper.number({ key: "amount", header: "금액" }),
        ...(never
          ? [helper.text({ key: "memo", header: "메모" }).setVisibility({ column: "never" })]
          : [helper.text({ key: "memo", header: "메모" })]),
      ]),
      data: rows,
    }), [never, tableKey]);
    const bundle = useTableFromDefinition(definition);
    useTableMemory<Row>({ key: tableKey, table: bundle.tanstack, search: bundle.search, store, debounceMs: 0 });
    useEffect(() => { onBundle?.(bundle); });
    return <span data-testid="visibility">{JSON.stringify(bundle.tanstack.getState().columnVisibility)}</span>;
  }

  it("never 열의 false 는 기억에 안 들어간다 — 선언을 되돌리면 다시 보인다", () => {
    vi.useFakeTimers();
    const storage = fakeStorage();
    const store = createTableMemoryStore({ storage, name: "n" });
    let bundle: TableBundle<Row> | undefined;

    // ① memo 가 never 인 표. 사용자가 **폭**을 건드려 기억이 쓰이게 한다
    const first = render(<NeverHarness store={store} never tableKey="never-table" onBundle={(b) => { bundle = b; }} />);
    act(() => { vi.runAllTimers(); });
    expect(JSON.parse(screen.getByTestId("visibility").textContent!).memo).toBe(false); // 화면 상태에는 있다
    act(() => { bundle!.tanstack.setColumnSizing({ customer: 200 }); });
    act(() => { vi.runAllTimers(); });

    const saved = store.getState().tables["never-table"];
    expect(saved?.columnSizing).toEqual({ customer: 200 });   // 기억은 쓰였고
    expect(saved?.columnVisibility?.memo).toBeUndefined();    // 구조는 안 담겼다
    first.unmount();

    // ② 선언에서 never 를 걷는다 — 옛 false 가 없으니 그대로 보인다
    const store2 = createTableMemoryStore({ storage, name: "n" });
    render(<NeverHarness store={store2} never={false} tableKey="never-table" />);
    act(() => { vi.runAllTimers(); });
    expect(JSON.parse(screen.getByTestId("visibility").textContent!).memo).not.toBe(false);
    vi.useRealTimers();
  });

  /**
   * **이미 쓰인 기억은 못 살린다** — 여기서 고친 것은 "앞으로 안 박히게" 뿐이다.
   *
   * `never` 가 풀린 뒤에는 기억 속 `false` 가 "구조라서 박힌 것" 인지 "사용자가 끈 것" 인지
   * 구별할 길이 없다. 그래서 복원 쪽에는 아무것도 걸지 않았다. 옛 기억은 소비 앱이 한 번 지워야 한다.
   */
  it("이미 박혀 있던 false 는 그대로 적용된다 — 옛 기억은 한 번 지워야 한다", () => {
    vi.useFakeTimers();
    const storage = fakeStorage();
    const store = createTableMemoryStore({ storage, name: "n2" });
    // 옛 버전이 never 일 때 써 둔 기억. 지금은 선언에서 never 가 빠졌다
    act(() => { store.getState().patch("mix", { columnVisibility: { memo: false } }); });

    render(<NeverHarness store={store} never={false} tableKey="mix" />);
    act(() => { vi.runAllTimers(); });
    expect(JSON.parse(screen.getByTestId("visibility").textContent!).memo).toBe(false);
    vi.useRealTimers();
  });
});

describe("useTableMemory", () => {
  it("컬럼 폭·순서·페이지 크기를 바꾸면 스토어(저장소)에 남고, 다시 마운트하면 되살아난다", async () => {
    vi.useFakeTimers();
    const storage = fakeStorage();
    const store = createTableMemoryStore({ storage, name: "t" });
    let bundle: TableBundle<Row> | undefined;
    const first = render(<Harness store={store} onBundle={(b) => { bundle = b; }} />);
    act(() => { vi.runAllTimers(); });
    act(() => { bundle!.tanstack.setColumnSizing({ customer: 240 }); });
    act(() => { bundle!.tanstack.setColumnOrder(["amount", "customer"]); });
    act(() => { bundle!.search.setPageSize(50); });
    act(() => { vi.runAllTimers(); });
    expect(store.getState().tables.sales).toMatchObject({ columnSizing: { customer: 240 }, columnOrder: ["amount", "customer"], pageSize: 50 });
    expect(storage.dump().t).toContain('"customer":240');
    first.unmount();

    // 같은 저장소에서 새 스토어(새 세션) 를 만들어도 복원된다
    const store2 = createTableMemoryStore({ storage, name: "t" });
    render(<Harness store={store2} />);
    act(() => { vi.runAllTimers(); });
    expect(screen.getByTestId("sizing").textContent).toBe(JSON.stringify({ customer: 240 }));
    expect(screen.getByTestId("order").textContent).toBe(JSON.stringify(["amount", "customer"]));
    expect(screen.getByTestId("pageSize").textContent).toBe("50");
    vi.useRealTimers();
  });

  it("key 가 다르면 서로 섞이지 않고, clear(key) 는 그 표만 지운다", () => {
    const store = createTableMemoryStore({ storage: fakeStorage(), name: "t" });
    store.getState().patch("a", { pageSize: 10 });
    store.getState().patch("b", { pageSize: 20 });
    store.getState().clear("a");
    expect(store.getState().tables.a).toBeUndefined();
    expect(store.getState().tables.b).toEqual({ pageSize: 20 });
  });

  // reset*(true) 는 빈 상태라 hidden 기본 컬럼이 전부 살아났다
  it("clear() 는 정의 기본값으로 되돌린다 — 기본 숨김 컬럼은 숨김으로 남고, 스토어의 그 key 는 비어 있다", () => {
    vi.useFakeTimers();
    const store = createTableMemoryStore({ storage: fakeStorage(), name: "t" });
    let bundle: TableBundle<Row> | undefined;
    let clearFn: (() => void) | undefined;
    function WithHidden() {
      const definition = useMemo(() => defineTable<Row>({
        key: "hid",
        columns: makeColumns().map((c) => c.id === "memo" ? { ...c, meta: { ...c.meta, visibility: "hidden" as const } } : c),
        data: rows,
      }), []);
      const b = useTableFromDefinition(definition);
      const { clear } = useTableMemory<Row>({ key: "hid", table: b.tanstack, search: b.search, store, debounceMs: 0 });
      useEffect(() => { bundle = b; clearFn = clear; });
      return null;
    }
    render(<WithHidden />);
    act(() => { vi.runAllTimers(); });
    expect(bundle!.tanstack.getState().columnVisibility.memo).toBe(false);
    act(() => { bundle!.tanstack.setColumnVisibility((prev) => ({ ...prev, memo: true, customer: false })); });
    act(() => { bundle!.tanstack.setColumnOrder(["amount", "customer"]); });
    act(() => { bundle!.tanstack.setColumnSizing({ customer: 240 }); });
    act(() => { vi.runAllTimers(); });
    expect(store.getState().tables.hid).toMatchObject({ columnOrder: ["amount", "customer"] });

    act(() => { clearFn!(); });
    const state = bundle!.tanstack.getState();
    expect(state.columnVisibility.memo).toBe(false);      // 정의의 hidden 은 그대로 숨김
    expect(state.columnVisibility.customer).not.toBe(false); // 사용자가 숨긴 것은 돌아온다
    expect(state.columnOrder).toEqual([]);
    expect(state.columnSizing).toEqual({});
    act(() => { vi.runAllTimers(); });
    expect(store.getState().tables.hid ?? {}).not.toHaveProperty("columnOrder", ["amount", "customer"]);
    vi.useRealTimers();
  });

  it("include 로 항목을 고른다 — 빼놓은 항목은 저장되지 않는다", () => {
    vi.useFakeTimers();
    const store = createTableMemoryStore({ storage: fakeStorage(), name: "t" });
    let bundle: TableBundle<Row> | undefined;
    function Only() {
      const definition = useMemo(() => defineTable<Row>({ key: "only", columns: makeColumns(), data: rows }), []);
      const b = useTableFromDefinition(definition);
      useTableMemory<Row>({ key: "only", table: b.tanstack, search: b.search, store, include: ["columnSizing"], debounceMs: 0 });
      useEffect(() => { bundle = b; });
      return null;
    }
    render(<Only />);
    act(() => { vi.runAllTimers(); });
    act(() => { bundle!.tanstack.setColumnSizing({ customer: 100 }); bundle!.search.setPageSize(50); });
    act(() => { vi.runAllTimers(); });
    expect(store.getState().tables.only).toEqual({ columnSizing: { customer: 100 } });
    vi.useRealTimers();
  });

  it("TableScreen features.remember 로 켠다 (정의 key 가 기억 key)", () => {
    function Screen() {
      const definition = useMemo(() => defineTable<Row>({ key: "screen-remember", columns: makeColumns(), data: rows, features: { remember: true } }), []);
      const bundle = useTableFromDefinition(definition);
      return <KokoTableScreen bundle={bundle} />;
    }
    render(<Screen />);
    expect(screen.getAllByRole("columnheader").length).toBeGreaterThan(0);
  });
});

describe("컬럼 구성이 바뀐 뒤의 기억", () => {
  it("지금 없는 컬럼은 순서·표시·폭·고정에서 버리고, 새 컬럼은 손대지 않는다", () => {
    const before = {
      columnOrder: ["amount", "gone", "customer"],
      columnVisibility: { gone: false, customer: true },
      columnSizing: { gone: 120, customer: 240 },
      columnPinning: { left: ["gone"], right: ["customer"] },
      pageSize: 50,
    };
    // 지금 컬럼: gone 은 사라지고 fresh 가 생겼다
    const after = reconcileTableMemory(before, ["amount", "customer", "fresh"]);

    expect(after.columnOrder).toEqual(["amount", "customer"]);   // 죽은 id 제거, 새 id 는 TanStack 기본 자리로
    expect(after.columnVisibility).toEqual({ customer: true });  // 새 컬럼을 숨기지 않는다
    expect(after.columnSizing).toEqual({ customer: 240 });
    expect(after.columnPinning).toEqual({ left: [], right: ["customer"] });
    expect(after.pageSize).toBe(50);                             // 컬럼과 무관한 기억은 그대로
  });

  it("바뀐 것이 없으면 저장된 값을 그대로 쓴다", () => {
    const memory = { columnOrder: ["amount", "customer"], columnSizing: { customer: 240 } };
    const same = reconcileTableMemory(memory, ["amount", "customer", "region"]);
    expect(same.columnOrder).toEqual(memory.columnOrder);
    expect(same.columnSizing).toBe(memory.columnSizing);
  });

  it("같은 key 로 컬럼이 바뀌어도 남은 열의 폭은 지켜진다", () => {
    vi.useFakeTimers();
    const storage = fakeStorage();
    const store = createTableMemoryStore({ storage, name: "t" });
    // 없어진 열(gone)이 섞인 기억을 미리 심는다
    store.getState().patch("sales", { columnSizing: { customer: 240, gone: 99 }, columnOrder: ["gone", "customer"] });

    render(<Harness store={store} />);
    act(() => { vi.runAllTimers(); });
    expect(screen.getByTestId("sizing").textContent).toBe(JSON.stringify({ customer: 240 }));
    expect(screen.getByTestId("order").textContent).toBe(JSON.stringify(["customer"]));
    vi.useRealTimers();
  });
});

// 가상화 화면에서 `features.remember` 가 조용히 무시된다는 보고.
// 배선은 `VirtualKokoTable` 이 아니라 둘이 공유하는 `KokoTableScreen` 에 있다 — 여기서 못 박는다.
describe("VirtualTableScreen — features.remember", () => {
  const KEY = "table-virtual-remember";
  const headerTexts = () => Array.from(document.querySelectorAll("thead th")).map((th) => th.textContent);

  afterEach(() => { tableMemoryStore.getState().clear(KEY); });

  const virtualColumns = makeColumns();
  function VirtualHarness({ remember, onBundle }: { remember: boolean; onBundle?: (b: TableBundle<Row>) => void }) {
    const table = useKokoTable<Row>({ key: KEY, columns: virtualColumns, rows: rows, remember });
    useEffect(() => { onBundle?.(bundleOf(table)); });
    return <VirtualKokoTable table={table} />;
  }

  it("저장된 컬럼 표시·페이지 크기를 되살린다", () => {
    tableMemoryStore.getState().patch(KEY, { columnVisibility: { memo: false }, pageSize: 50 });
    let bundle: TableBundle<Row> | undefined;
    render(<VirtualHarness remember onBundle={(b) => { bundle = b; }} />);

    expect(headerTexts()).toContain("거래처");
    expect(headerTexts()).not.toContain("메모");
    expect(bundle!.search.params.pagination.pageSize).toBe(50);
  });

  it("사용자가 바꾼 컬럼 폭이 다시 저장된다", () => {
    vi.useFakeTimers();
    let bundle: TableBundle<Row> | undefined;
    render(<VirtualHarness remember onBundle={(b) => { bundle = b; }} />);
    act(() => { vi.runAllTimers(); });
    act(() => { bundle!.tanstack.setColumnSizing({ customer: 240 }); });
    act(() => { vi.runAllTimers(); });
    expect(tableMemoryStore.getState().tables[KEY]).toMatchObject({ columnSizing: { customer: 240 } });
    vi.useRealTimers();
  });

  it("remember 를 끄면 아무것도 남기지 않는다", () => {
    vi.useFakeTimers();
    let bundle: TableBundle<Row> | undefined;
    render(<VirtualHarness remember={false} onBundle={(b) => { bundle = b; }} />);
    act(() => { vi.runAllTimers(); });
    act(() => { bundle!.tanstack.setColumnSizing({ customer: 240 }); });
    act(() => { vi.runAllTimers(); });
    expect(tableMemoryStore.getState().tables[KEY]).toBeUndefined();
    vi.useRealTimers();
  });
});

// remember 는 렌더 기능 토글이 아니라 "상태를 어디에 남기나" 축이라 최상위로 올렸다.
// features.remember 는 과도기 호환으로 계속 받는다.
describe("remember 자리 — 최상위 · features 양립", () => {
  const KEY = "table-remember-placement";
  const headerTexts = () => Array.from(document.querySelectorAll("thead th")).map((th) => th.textContent);

  afterEach(() => { tableMemoryStore.getState().clear(KEY); });

  function Screen({ definition }: { definition: ReturnType<typeof defineTable<Row>> }) {
    return <KokoTableScreen bundle={useTableFromDefinition(definition)} />;
  }

  /** 저장된 "메모 열 숨김" 이 되살아났나 = remember 가 켜졌나 */
  const restored = () => !headerTexts().includes("메모");

  const render1 = (definition: ReturnType<typeof defineTable<Row>>) => {
    tableMemoryStore.getState().patch(KEY, { columnVisibility: { memo: false } });
    render(<Screen definition={definition} />);
  };

  it("최상위 remember 로 켜진다", () => {
    render1(defineTable<Row>({ key: KEY, columns: makeColumns(), data: rows, remember: true }));
    expect(restored()).toBe(true);
  });

  it("features.remember 도 그대로 동작한다 (과도기)", () => {
    render1(defineTable<Row>({ key: KEY, columns: makeColumns(), data: rows, features: { remember: true } }));
    expect(restored()).toBe(true);
  });

  it("둘 다 있으면 최상위가 이긴다 — 최상위 false 가 features true 를 끈다", () => {
    render1(defineTable<Row>({
      key: KEY, columns: makeColumns(), data: rows,
      remember: false, features: { remember: true },
    }));
    expect(restored()).toBe(false);
  });

  it("최상위 include 가 features 쪽 include 를 대신한다", () => {
    tableMemoryStore.getState().patch(KEY, { columnVisibility: { memo: false }, pageSize: 50 });
    let bundle: TableBundle<Row> | undefined;
    function Probe() {
      const definition = useMemo(() => defineTable<Row>({
        key: KEY, columns: makeColumns(), data: rows,
        remember: { include: ["pageSize"] },
        features: { remember: { include: ["columnVisibility"] } },
      }), []);
      bundle = useTableFromDefinition(definition);
      return <KokoTableScreen bundle={bundle} />;
    }
    render(<Probe />);
    // pageSize 만 되살아난다 — 컬럼 표시는 그대로 (메모 열이 보인다)
    expect(bundle!.search.params.pagination.pageSize).toBe(50);
    expect(restored()).toBe(false);
  });

  // 앱 기본으로 remember 를 켠다 (표 71곳에 같은 줄을 적지 않게)
  it("configureTableDefaults({ remember }) 가 정의에 없을 때의 기본이고, 정의의 false 가 이긴다", () => {
    configureTableDefaults({ remember: true });
    try {
      render1(defineTable<Row>({ key: KEY, columns: makeColumns(), data: rows }));
      expect(restored()).toBe(true);
      cleanup();
      render1(defineTable<Row>({ key: KEY, columns: makeColumns(), data: rows, remember: false }));
      expect(restored()).toBe(false);
    } finally {
      configureTableDefaults({ remember: undefined });
    }
  });

  it("아무 데도 안 주면 기억하지 않는다", () => {
    render1(defineTable<Row>({ key: KEY, columns: makeColumns(), data: rows }));
    expect(restored()).toBe(false);
  });
});

describe("무한 렌더 루프 방어 (kalendar K6)", () => {
  /** 렌더 도중 React 가 뱉는 "Maximum update depth" 를 붙잡는다 — 예외로 던져지기도, console.error 로만 남기도 한다 */
  function withDepthGuard(run: () => void): { depthError: boolean } {
    let depthError = false;
    const spy = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      if (args.some((a) => String(a).includes("Maximum update depth"))) depthError = true;
    });
    try { run(); } catch (e) { if (/Maximum update depth|복원 루프/.test(String(e))) depthError = true; else throw e; }
    finally { spy.mockRestore(); }
    return { depthError };
  }

  it("부모가 렌더마다 새 table 래퍼·data 참조를 넘겨도 렌더 횟수가 유계다 (기억이 이미 있을 때)", () => {
    vi.useFakeTimers();
    const store = createTableMemoryStore({ storage: fakeStorage(), name: "t" });
    store.getState().patch("loop", { columnSizing: { customer: 240 }, columnOrder: ["amount", "customer"], columnPinning: { left: ["customer"] }, pageSize: 50 });
    let renders = 0;
    function Harness({ tick }: { tick: number }) {
      // 루프가 나면 멈추지 말고 실패해야 한다 — 옛 코드는 여기서 끝없이 돌았다
      if (++renders > 100) throw new Error("렌더 100회 초과 — 복원 루프");
      // 정의·data 를 렌더마다 새로 만든다(소비 앱이 useMemo 를 못 지키는 경우). 컬럼 배열은 유지 — 그건 3층 등록 문제라 별개다
      const definition = defineTable<Row>({ key: "loop", columns: stableColumns, data: [...rows] });
      const bundle = useTableFromDefinition(definition);
      // table 정체성도 렌더마다 바뀐다 — 예전 코드는 이것만으로 복원 → 리렌더 → 복원 … 이 끝나지 않았다
      const wrapped = new Proxy(bundle.tanstack, {});
      useTableMemory<Row>({ key: "loop", table: wrapped, search: bundle.search, store, debounceMs: 0 });
      return <span data-testid="sizing">{JSON.stringify(bundle.tanstack.getState().columnSizing)}{tick}</span>;
    }
    const { depthError } = withDepthGuard(() => {
      const r = render(<Harness tick={0} />);
      act(() => { vi.runAllTimers(); });
      for (let i = 1; i <= 10; i++) { r.rerender(<Harness tick={i} />); act(() => { vi.runAllTimers(); }); }
    });
    expect(depthError).toBe(false);
    // 마운트 1 + 복원 1 + 부모 리렌더 10 정도 — 복원이 다시 돌지 않는다
    expect(renders).toBeLessThanOrEqual(15);
    expect(screen.getByTestId("sizing").textContent).toContain('"customer":240');
    expect(store.getState().tables.loop).toMatchObject({ columnSizing: { customer: 240 }, columnOrder: ["amount", "customer"] });
    vi.useRealTimers();
  });

  it("TableScreen features.remember + 기억이 있는 상태에서 부모가 렌더마다 새 정의(data)를 넘겨도 죽지 않는다", () => {
    vi.useFakeTimers();
    const store = createTableMemoryStore({ storage: fakeStorage(), name: "t" });
    store.getState().patch("screen-loop", { columnSizing: { customer: 240 }, columnOrder: ["amount", "customer"], columnVisibility: { memo: false }, pageSize: 50 });
    let renders = 0;
    function Screen({ tick }: { tick: number }) {
      if (++renders > 100) throw new Error("렌더 100회 초과 — 복원 루프");
      const definition = defineTable<Row>({ key: "screen-loop", columns: stableColumns, data: [...rows], features: { remember: true } });
      const bundle = useTableFromDefinition(definition);
      useTableMemory<Row>({ key: "screen-loop", table: bundle.tanstack, store, include: [] }); // 스토어만 공유하려고 — 저장·복원은 KokoTableScreen 몫
      return <KokoTableScreen bundle={bundle} components={{ Pagination: () => null }} />;
    }
    const { depthError } = withDepthGuard(() => {
      const r = render(<Screen tick={0} />);
      act(() => { vi.runAllTimers(); });
      for (let i = 1; i <= 10; i++) { r.rerender(<Screen tick={i} />); act(() => { vi.runAllTimers(); }); }
    });
    expect(depthError).toBe(false);
    expect(renders).toBeLessThanOrEqual(20);
    vi.useRealTimers();
  });

  it("저장된 기억이 지금 상태와 같으면 복원은 상태를 바꾸지 않는다 (no-op)", () => {
    vi.useFakeTimers();
    const store = createTableMemoryStore({ storage: fakeStorage(), name: "t" });
    // TanStack 기본 상태와 똑같은 기억 — 한 번 다녀간 표가 아무것도 안 바꾸고 나간 경우
    store.getState().patch("noop", { columnSizing: {}, columnOrder: [], columnVisibility: {}, columnPinning: { left: [], right: [] }, pageSize: 20 });
    const stateChanges = vi.fn();
    let renders = 0;
    function Harness() {
      renders++;
      const definition = useMemo(() => defineTable<Row>({
        key: "noop", columns: makeColumns(), data: rows,
        initial: { pagination: { pageIndex: 0, pageSize: 20 } },
        tableOptions: { onStateChange: stateChanges },
      }), []);
      const bundle = useTableFromDefinition(definition);
      useTableMemory<Row>({ key: "noop", table: bundle.tanstack, search: bundle.search, store, debounceMs: 0 });
      return null;
    }
    render(<Harness />);
    act(() => { vi.runAllTimers(); });
    expect(stateChanges).not.toHaveBeenCalled();
    expect(renders).toBe(1);
    vi.useRealTimers();
  });

  it("복원이 같은 (store, key) 로 두 번 불려도(StrictMode) 상태를 한 번만 바꾼다", () => {
    vi.useFakeTimers();
    const store = createTableMemoryStore({ storage: fakeStorage(), name: "t" });
    store.getState().patch("strict", { columnSizing: { customer: 240 } });
    const stateChanges = vi.fn();
    let bundle: TableBundle<Row> | undefined;
    function Harness() {
      const definition = useMemo(() => defineTable<Row>({ key: "strict", columns: makeColumns(), data: rows, tableOptions: { onStateChange: stateChanges } }), []);
      const b = useTableFromDefinition(definition);
      useTableMemory<Row>({ key: "strict", table: b.tanstack, store, include: ["columnSizing"], debounceMs: 0 });
      useEffect(() => { bundle = b; });
      return <span data-testid="sizing">{JSON.stringify(b.tanstack.getState().columnSizing)}</span>;
    }
    render(<StrictMode><Harness /></StrictMode>);
    act(() => { vi.runAllTimers(); });
    expect(screen.getByTestId("sizing").textContent).toBe(JSON.stringify({ customer: 240 }));
    expect(stateChanges).toHaveBeenCalledTimes(1);
    // 이펙트 정리·재실행 뒤에도 저장 게이트가 열린다 — 사용자 조작이 스토어에 남아야 한다
    act(() => { bundle!.tanstack.setColumnSizing({ customer: 300 }); });
    act(() => { vi.runAllTimers(); });
    expect(store.getState().tables.strict).toEqual({ columnSizing: { customer: 300 } });
    vi.useRealTimers();
  });
});

// 표시 전용 열은 사용자가 정한 순서가 아니라 구조다. 기억에서 빼 두고 복원 때 지금 자리에 끼운다.
// 안 그러면 복원이 표시 열 등록보다 먼저 돌아 `koko-row-expand` 가 "지금 없는 열"로 걸러지고,
// TanStack 이 순서에 없는 열을 뒤로 흘려 "모두 펼치기" 열이 마지막 칸으로 간다.
describe("기억 복원과 표시 전용 열", () => {
  const CURRENT = [ROW_EXPAND_COLUMN_ID, ROW_SELECT_COLUMN_ID, "amount", "customer", "region", ROW_ACTIONS_COLUMN_ID];

  it("표시 열이 기억에 없어도 지금 자리(앞·뒤)에 끼워 복원한다", () => {
    // 사용자는 데이터 열 순서만 바꿨다
    const order = restoreColumnOrder(["customer", "amount"], CURRENT);
    expect(order.slice(0, 2)).toEqual([ROW_EXPAND_COLUMN_ID, ROW_SELECT_COLUMN_ID]);
    expect(order).toContain(ROW_ACTIONS_COLUMN_ID);
    expect(order.filter((id) => !id.startsWith("koko-row-"))).toEqual(["customer", "amount"]);
    // 펼침 열이 마지막이 아니다
    expect(order[order.length - 1]).not.toBe(ROW_EXPAND_COLUMN_ID);
  });

  it("기억에 옛 표시 열 id 가 들어 있어도 지금 자리로 다시 놓는다", () => {
    const order = restoreColumnOrder(["amount", ROW_EXPAND_COLUMN_ID, "customer"], CURRENT);
    expect(order.indexOf(ROW_EXPAND_COLUMN_ID)).toBe(0);
    expect(order.filter((id) => id === ROW_EXPAND_COLUMN_ID)).toHaveLength(1);
  });

  it("표시 열이 없는 표는 예전 그대로 — 지금 없는 id 만 걸러 낸다", () => {
    expect(restoreColumnOrder(["amount", "gone", "customer"], ["amount", "customer", "fresh"]))
      .toEqual(["amount", "customer"]);
  });

  it("저장할 때는 표시 열을 순서에서 뺀다 — 표시 열을 켜고 꺼도 기억이 깨지지 않는다", () => {
    expect(forgetDisplayColumns([ROW_EXPAND_COLUMN_ID, "amount", ROW_ACTIONS_COLUMN_ID, "customer"]))
      .toEqual(["amount", "customer"]);
    expect(forgetDisplayColumns(undefined)).toBeUndefined();
  });

  it("reconcileTableMemory 가 같은 규칙을 쓴다", () => {
    const memory = { columnOrder: ["customer", "amount"], columnSizing: { customer: 240 } };
    const after = reconcileTableMemory(memory, CURRENT);
    expect(after.columnOrder!.slice(0, 2)).toEqual([ROW_EXPAND_COLUMN_ID, ROW_SELECT_COLUMN_ID]);
    expect(after.columnSizing).toEqual({ customer: 240 });
  });
});

// `clear` 만 쓰는 화면이 저장마다 다시 그려지지 않게 구독을 끌 수 있다
describe("기억 구독", () => {
  function Counter({ store, watch }: { store: TableMemoryStore; watch?: boolean }) {
    const definition = useMemo(() => defineTable<Row>({ key: "sales", columns: makeColumns(), data: rows }), []);
    const bundle = useTableFromDefinition(definition);
    useTableMemory<Row>({ key: "sales", table: bundle.tanstack, store, debounceMs: 0, watch });
    renders += 1;
    return <span data-testid="renders">{renders}</span>;
  }
  let renders = 0;

  const run = (watch: boolean | undefined) => {
    vi.useFakeTimers();
    renders = 0;
    const store = createTableMemoryStore({ storage: fakeStorage(), name: `watch-${String(watch)}` });
    render(<Counter store={store} watch={watch} />);
    act(() => { vi.runAllTimers(); });
    const before = renders;
    // 바깥에서 저장이 일어난다 (다른 표·다른 탭·이 표의 저장 debounce)
    act(() => { store.getState().patch("sales", { columnSizing: { customer: 321 } }); });
    act(() => { vi.runAllTimers(); });
    const after = renders;
    cleanup();
    vi.useRealTimers();
    return after - before;
  };

  it("기본(watch 생략)은 구독한다 — 저장이 화면에 반영된다", () => {
    expect(run(undefined)).toBeGreaterThan(0);
  });

  it("watch:false 면 저장이 재렌더를 부르지 않는다", () => {
    expect(run(false)).toBe(0);
  });
});

// 그룹 컬럼 배치는 기억되는데 집계 방식은 새로 열면 컬럼 정의 기본값으로 돌아갔다
describe("집계 방식도 기억한다", () => {
  const KEY = "agg-remember";
  afterEach(() => { tableMemoryStore.getState().clear(KEY); });

  function Harness({ store }: { store: TableMemoryStore }) {
    const definition = useMemo(() => defineTable<Row>({ key: KEY, columns: makeColumns(), data: rows }), []);
    const bundle = useTableFromDefinition(definition);
    useTableMemory<Row>({ key: KEY, table: bundle.tanstack, search: bundle.search, store, debounceMs: 0 });
    return <span data-testid="agg">{JSON.stringify(bundle.search.params.aggregation ?? null)}</span>;
  }

  it("바꾼 집계가 저장되고 다시 마운트하면 되살아난다", () => {
    vi.useFakeTimers();
    const storage = fakeStorage();
    const store = createTableMemoryStore({ storage, name: "agg" });
    let search: ReturnType<typeof useTableFromDefinition<Row>>["search"] | undefined;
    function First() {
      const definition = useMemo(() => defineTable<Row>({ key: KEY, columns: makeColumns(), data: rows }), []);
      const bundle = useTableFromDefinition(definition);
      useTableMemory<Row>({ key: KEY, table: bundle.tanstack, search: bundle.search, store, debounceMs: 0 });
      search = bundle.search;
      return null;
    }
    const first = render(<First />);
    act(() => { vi.runAllTimers(); });
    act(() => { search!.patchParams({ aggregation: { amount: ["avg"] } }); });
    act(() => { vi.runAllTimers(); });
    expect(store.getState().tables[KEY]).toMatchObject({ aggregation: { amount: ["avg"] } });
    first.unmount();

    render(<Harness store={store} />);
    act(() => { vi.runAllTimers(); });
    expect(screen.getByTestId("agg").textContent).toBe(JSON.stringify({ amount: ["avg"] }));
    vi.useRealTimers();
  });

  it("include 에서 빼면 저장되지 않는다", () => {
    vi.useFakeTimers();
    const store = createTableMemoryStore({ storage: fakeStorage(), name: "agg2" });
    let search: ReturnType<typeof useTableFromDefinition<Row>>["search"] | undefined;
    function Only() {
      const definition = useMemo(() => defineTable<Row>({ key: KEY, columns: makeColumns(), data: rows }), []);
      const bundle = useTableFromDefinition(definition);
      useTableMemory<Row>({ key: KEY, table: bundle.tanstack, search: bundle.search, store, debounceMs: 0, include: ["pageSize"] });
      search = bundle.search;
      return null;
    }
    render(<Only />);
    act(() => { vi.runAllTimers(); });
    act(() => { search!.patchParams({ aggregation: { amount: ["avg"] } }); });
    act(() => { vi.runAllTimers(); });
    expect(store.getState().tables[KEY] ?? {}).not.toHaveProperty("aggregation");
    vi.useRealTimers();
  });
});

it("서버가 그린 화면에서 링크를 열어도 기억한 쪽 크기가 링크의 쪽을 지우지 않는다", async () => {
  const storage = fakeStorage();
  const store = createTableMemoryStore({ storage, name: "n" });
  store.getState().patch("ssr", { pageSize: 50 });
  function App() {
    const table = useKokoTable<Row>({ key: "ssr", rows: Array.from({ length: 30 }, () => rows[0]!), columns: stableColumns, rowId: (_row, index) => String(index), initial: { pageSize: 5 }, urlSync: true });
    const bundle = bundleOf(table);
    useTableMemory<Row>({ key: "ssr", table: bundle.tanstack, search: bundle.search, store, debounceMs: 0 });
    return <p>{JSON.stringify(table.page)}</p>;
  }
  const { window: w } = globalThis;
  const container = document.body.appendChild(document.createElement("div"));
  vi.stubGlobal("window", undefined);
  try { container.innerHTML = renderToString(<App />); } finally { vi.stubGlobal("window", w); }
  window.history.replaceState(null, "", `/?tp=${encodeUrlSearchState({ pagination: { pageIndex: 2, pageSize: 5 } })}`);
  await act(async () => { render(<App />, { container, hydrate: true }); });
  expect(JSON.parse(container.textContent!)).toMatchObject({ index: 2, size: 5 });
  window.history.replaceState(null, "", "/");
});
