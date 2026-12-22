import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { buildColumns } from "../columns/ColumnBuilder";
import { createColumnHelper } from "../columns/helper";
import { PAGE_SIZE_ALL } from "../defaults";
import type { TableColumnDefs } from "../types/column";
import type { SearchState } from "../state/search";
import { useTableSearch } from "../state/useTableSearch";
import { useTableData } from "../hooks/useTableData";
import { useDataTable } from "../hooks/useDataTable";
import { applyPresetState, presetToSearchInitial, presetToSearchState, type PresetState } from "./preset";
import { createLocalStoragePresetStore, loadDefaultPreset, type PresetStore, type TablePreset } from "./presetStore";
import { searchStateKey, usePresets } from "./usePresets";

/**
 * 프리셋은 저장소(localStorage·서버·다른 사람이 만든 공유 프리셋)에서 온다 — 손상·조작된 값이
 * 표를 죽이거나 정의 밖의 조건을 서버로 보내지 않아야 한다.
 */

interface Row extends Record<string, unknown> {
  idx: number;
  name: string;
  code: string;
}

function columns(): TableColumnDefs<Row> {
  const h = createColumnHelper<Row>();
  return buildColumns([
    h.number({ key: "idx", header: "번호" }),
    h.text({ key: "name", header: "품명" }),
    h.text({ key: "code", header: "코드" }),
  ]);
}

function setupTable() {
  const cols = columns();
  return renderHook(() => {
    const search = useTableSearch<Row>({ columns: cols });
    const data = useTableData<Row>({ columns: cols, request: search.request, data: [], mode: "client" });
    return useDataTable<Row>({ columns: cols, search, data });
  });
}

describe("applyPresetState — 모양이 틀린 프리셋", () => {
  it.each(["topPercent", "bottomPercent"])("프리셋의 %s와 값만 함께 버린다", (operator) => {
    const hook = setupTable();
    const name = { id: "name", value: "샤워" };
    const preset = {
      columnFilters: [name, { id: "idx", value: 10 }],
      columnFilterFns: { name: "equals", idx: operator },
      sorting: [{ id: "idx", desc: true }],
    };
    expect(presetToSearchInitial(preset).columnFilters).toEqual([name]);
    act(() => applyPresetState(hook.result.current, preset));
    expect(hook.result.current.search.request.columnFilters).toEqual([name]);
    expect(hook.result.current.search.request.columnFilterFns).toEqual({ name: "equals" });
    expect(hook.result.current.search.request.sorting).toEqual(preset.sorting);
  });

  it("throw 하지 않고 맞는 부분만 적용한다", () => {
    const hook = setupTable();
    const setDensity = vi.fn();
    const broken = {
      columnOrder: "abc",
      columnVisibility: "x",
      columnSizing: { name: "wide", code: -1, idx: 120, __proto__: 1 },
      columnPinning: "x",
      columnFilters: [null, 1, { id: "name", value: "샤워" }, { id: "password_hash", value: "x" }],
      columnFilterFns: { name: "equals", idx: "fuzzy", password_hash: "equals" },
      sorting: { a: 1 },
      grouping: "abc",
      globalFilter: { a: 1 },
      density: "huge",
      pagination: { pageIndex: -1, pageSize: 1e9 },
    } as unknown as PresetState;
    expect(() => act(() => applyPresetState(hook.result.current, broken, { setDensity }))).not.toThrow();
    const table = hook.result.current;
    expect(table.search.params.columnFilters).toEqual([{ id: "name", value: "샤워" }]);
    expect(table.search.params.columnFilterFns.name).toBe("equals");
    expect(table.search.params.columnFilterFns.idx).toBe("betweenInclusive"); // 숫자 열의 fuzzy 는 버리고 기본값
    expect(table.search.params.sorting).toEqual([]);
    expect(table.search.params.globalFilter).toBe("");
    expect(table.search.params.pagination).toEqual({ pageIndex: 0, pageSize: 1000 });
    expect(table.getState().columnSizing).toEqual({ idx: 120 });
    expect(setDensity).not.toHaveBeenCalled();
    expect(table.search.request.columnFilters).toEqual([{ id: "name", value: "샤워" }]);
  });

  it("상태 자체가 null·문자열이어도 throw 하지 않는다", () => {
    const hook = setupTable();
    expect(() => act(() => applyPresetState(hook.result.current, null as unknown as PresetState))).not.toThrow();
    expect(() => act(() => applyPresetState(hook.result.current, "x" as unknown as PresetState))).not.toThrow();
  });
});

describe("presetToSearchInitial / presetToSearchState", () => {
  it("columns 를 주면 정의 밖의 조건을 버린다", () => {
    const initial = presetToSearchInitial({
      columnFilters: [{ id: "name", value: "a" }, { id: "password_hash", value: "x" }],
      columnFilterFns: { name: "equals", password_hash: "equals" },
      sorting: [{ id: "password_hash", desc: true }],
    }, columns());
    expect(initial.columnFilters).toEqual([{ id: "name", value: "a" }]);
    expect(initial.columnFilterFns).toEqual({ name: "equals" });
    expect(initial.sorting).toEqual([]);
  });

  it("현재 상태의 가상 열 슬롯 조건은 살린다 (프리셋에는 가상 열 정의가 없다)", () => {
    const current: SearchState = {
      columnFilters: [], columnFilterFns: {}, globalFilter: "", sorting: [],
      pagination: { pageIndex: 0, pageSize: 30 },
      virtualColumns: { vc_1: { expr: "{idx} * 2" } },
    };
    const next = presetToSearchState(
      { columnFilters: [{ id: "vc_1", value: [1, 2] }, { id: "vc_9", value: 1 }], columnFilterFns: { vc_1: "greaterThan" } },
      current, current.columnFilterFns, columns(),
    );
    expect(next.columnFilters).toEqual([{ id: "vc_1", value: [1, 2] }]);
    expect(next.columnFilterFns).toEqual({ vc_1: "greaterThan" });
    expect(next.virtualColumns).toEqual(current.virtualColumns);
  });

  it("지금 걸린 상태는 믿는다 — 선언 안 된 범위 조건·전체 행 크기를 프리셋이 지우지 않는다 (0.100.0 회귀)", () => {
    const current: SearchState = {
      columnFilters: [{ id: "warehouse_idx", value: 3 }], columnFilterFns: { warehouse_idx: "equals" }, globalFilter: "", sorting: [],
      pagination: { pageIndex: 0, pageSize: PAGE_SIZE_ALL },
    };
    const next = presetToSearchState(
      {
        columnFilters: [{ id: "warehouse_idx", value: 3 }, { id: "password_hash", value: 1 }],
        columnFilterFns: { warehouse_idx: "equals", password_hash: "equals" },
        pagination: { pageIndex: 0, pageSize: PAGE_SIZE_ALL },
      },
      current, current.columnFilterFns, columns(),
    );
    expect(next.columnFilters).toEqual([{ id: "warehouse_idx", value: 3 }]);
    expect(next.columnFilterFns.password_hash).toBeUndefined();
    expect(next.pagination.pageSize).toBe(PAGE_SIZE_ALL);
  });

  it("presetToSearchInitial 도 trusted 를 받는다 — 마운트 때 기본 프리셋이 정의의 범위 조건·전체 행을 지우지 않게", () => {
    const preset = {
      columnFilters: [{ id: "warehouse_idx", value: 3 }, { id: "password_hash", value: 1 }],
      columnFilterFns: { warehouse_idx: "equals", password_hash: "equals" },
      pagination: { pageIndex: 0, pageSize: PAGE_SIZE_ALL },
    };
    const trusted = { columnFilters: [{ id: "warehouse_idx", value: 3 }], columnFilterFns: { warehouse_idx: "equals" as const }, pagination: { pageIndex: 0, pageSize: PAGE_SIZE_ALL } };
    const initial = presetToSearchInitial(preset, columns(), trusted);
    expect(initial.columnFilters).toEqual([{ id: "warehouse_idx", value: 3 }]);
    expect(initial.columnFilterFns).toEqual({ warehouse_idx: "equals" });
    expect(initial.pagination?.pageSize).toBe(PAGE_SIZE_ALL);
    expect(presetToSearchInitial(preset, columns()).pagination?.pageSize).toBe(1000);
  });
});

describe("usePresets / 저장소 — 손상된 목록", () => {
  it("저장소가 null·문자열 항목, 객체가 아닌 state·name 을 돌려줘도 렌더가 죽지 않는다", async () => {
    const garbage = [
      null, "x", 3,
      { id: "a", tableKey: "items", name: { evil: true }, state: null, isDefault: true },
      { id: "b", tableKey: "items", name: "정상", state: { columnFilters: "abc", sorting: { a: 1 } } },
    ];
    const store: PresetStore = {
      list: async () => garbage as unknown as TablePreset[],
      save: async (p) => ({ ...p, id: p.id ?? "new" }) as TablePreset,
      remove: async () => {},
    };
    const cols = columns();
    const hook = renderHook(() => {
      const search = useTableSearch<Row>({ columns: cols });
      const data = useTableData<Row>({ columns: cols, request: search.request, data: [], mode: "client" });
      const table = useDataTable<Row>({ columns: cols, search, data });
      return usePresets<Row>({ tableKey: "items", store, table, autoApplyDefault: true });
    });
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    expect(hook.result.current.presets.map((p) => [p.id, p.name, p.state])).toEqual([
      ["a", "[object Object]", {}],
      ["b", "정상", { columnFilters: "abc", sorting: { a: 1 } }],
    ]);
    expect(() => act(() => hook.result.current.apply("b"))).not.toThrow();
  });

  it("목록이 배열이 아니어도 빈 목록", async () => {
    const store = { list: async () => ({ nope: true }), save: async () => ({}), remove: async () => {} } as unknown as PresetStore;
    const hook = renderHook(() => usePresets({ tableKey: "t", store }));
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    expect(hook.result.current.presets).toEqual([]);
    await expect(loadDefaultPreset(store, "t")).resolves.toBeNull();
  });

  it("searchStateKey 는 모양이 틀린 상태에도 throw 하지 않는다", () => {
    for (const state of [null, "x", { columnFilters: "abc" }, { columnFilters: [null, { id: 1 }] }, { sorting: { a: 1 } }]) {
      expect(() => searchStateKey(state as unknown as PresetState)).not.toThrow();
    }
    const cyclic: Record<string, unknown> = { id: "name" };
    cyclic.value = cyclic;
    expect(() => searchStateKey({ columnFilters: [cyclic as never] })).not.toThrow();
  });

  it("localStorage 의 손상된 항목·색인은 건너뛰고 저장·삭제가 계속 된다", async () => {
    const backing = new Map<string, string>([
      ["koko-table:presets:items", JSON.stringify([null, "x", { id: "a", tableKey: "items", name: "A", state: {} }])],
      ["koko-table:presets:__index", "null"],
    ]);
    const store = createLocalStoragePresetStore({
      storage: {
        getItem: (k) => backing.get(k) ?? null,
        setItem: (k, v) => { backing.set(k, v); },
        removeItem: (k) => { backing.delete(k); },
      },
    });
    expect((await store.list("items")).map((p) => p.id)).toEqual(["a"]);
    const saved = await store.save({ tableKey: "items", name: "B", state: {} });
    expect((await store.list("items")).map((p) => p.id)).toEqual(["a", saved.id]);
    await store.remove(saved.id);
    expect((await store.list("items")).map((p) => p.id)).toEqual(["a"]);
  });
});
