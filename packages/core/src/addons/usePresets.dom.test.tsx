import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { buildColumns } from "../columns/ColumnBuilder";
import { createColumnHelper } from "../columns/helper";
import type { TableColumnDefs } from "../types/column";
import { useTableSearch } from "../state/useTableSearch";
import { useTableData } from "../hooks/useTableData";
import { useDataTable } from "../hooks/useDataTable";
import type { PresetDensity } from "./preset";
import {
  createLocalStoragePresetStore, createMemoryPresetStore, loadDefaultPreset, type PresetStore, type TablePreset,
} from "./presetStore";
import { usePresets } from "./usePresets";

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

function setup(store: PresetStore, options: { autoApplyDefault?: boolean; tableKey?: string } = {}) {
  const cols = columns();
  return renderHook(() => {
    const [density, setDensity] = useState<PresetDensity>("comfortable");
    const search = useTableSearch<Row>({ columns: cols });
    const data = useTableData<Row>({ columns: cols, request: search.request, data: [], mode: "client" });
    const table = useDataTable<Row>({ columns: cols, search, data });
    const presets = usePresets<Row>({
      tableKey: options.tableKey ?? "items", store, table, density, setDensity,
      autoApplyDefault: options.autoApplyDefault,
    });
    return { table, presets, density };
  });
}

describe("usePresets — 메모리 저장소", () => {
  it("저장하면 목록에 생기고 활성이 된다 · 현재 표 상태가 state 로 실린다", async () => {
    const store = createMemoryPresetStore();
    const hook = setup(store);
    await waitFor(() => expect(hook.result.current.presets.loading).toBe(false));
    expect(hook.result.current.presets.presets).toEqual([]);

    act(() => {
      hook.result.current.table.search.patchParams({ columnFilters: [{ id: "name", value: "샤워" }] });
      hook.result.current.table.setColumnVisibility({ code: false });
    });
    let saved: TablePreset | undefined;
    await act(async () => { saved = await hook.result.current.presets.save("샤워만", { scope: "shared" }); });
    expect(saved?.id).toBeTruthy();
    expect(saved?.state.columnFilters).toEqual([{ id: "name", value: "샤워" }]);
    expect(saved?.state.columnVisibility).toEqual({ code: false });
    expect(saved?.state.density).toBe("comfortable");
    await waitFor(() => expect(hook.result.current.presets.presets.map((p) => p.name)).toEqual(["샤워만"]));
    expect(hook.result.current.presets.activeId).toBe(saved!.id);
    expect(hook.result.current.presets.activePreset?.scope).toBe("shared");
    expect(store.dump()[0]!.tableKey).toBe("items");
  });

  it("apply 가 표에 되돌리고, overwrite 가 현재 상태로 덮어쓴다", async () => {
    const store = createMemoryPresetStore({
      seed: [{
        id: "p1", tableKey: "items", name: "저장됨",
        state: { columnFilters: [{ id: "code", value: "X" }], columnFilterFns: { code: "equals" }, density: "compact", sorting: [{ id: "idx", desc: true }] },
      }],
    });
    const hook = setup(store);
    await waitFor(() => expect(hook.result.current.presets.loading).toBe(false));
    act(() => hook.result.current.presets.apply("p1"));
    expect(hook.result.current.table.search.params.columnFilters).toEqual([{ id: "code", value: "X" }]);
    expect(hook.result.current.table.search.operators.code).toBe("equals");
    expect(hook.result.current.table.search.params.sorting).toEqual([{ id: "idx", desc: true }]);
    expect(hook.result.current.density).toBe("compact");
    expect(hook.result.current.presets.activeId).toBe("p1");

    act(() => hook.result.current.table.search.patchParams({ columnFilters: [{ id: "name", value: "새값" }] }));
    await act(async () => { await hook.result.current.presets.overwrite("p1"); });
    await waitFor(() =>
      expect(hook.result.current.presets.presets[0]!.state.columnFilters).toEqual([{ id: "name", value: "새값" }]),
    );
    expect(store.dump()[0]!.updatedAt).toBeTruthy();
  });

  it("setDefault 는 표당 하나만 남기고, autoApplyDefault 가 첫 로드에 기본 프리셋을 적용한다", async () => {
    const store = createMemoryPresetStore({
      seed: [
        { id: "a", tableKey: "items", name: "A", state: { globalFilter: "a" }, isDefault: true },
        { id: "b", tableKey: "items", name: "B", state: { globalFilter: "b" } },
        { id: "other", tableKey: "other", name: "다른 표", state: {}, isDefault: true },
      ],
    });
    const hook = setup(store, { autoApplyDefault: true });
    await waitFor(() => expect(hook.result.current.table.search.params.globalFilter).toBe("a"));
    expect(hook.result.current.presets.activeId).toBe("a");
    expect(hook.result.current.presets.defaultPreset?.id).toBe("a");

    await act(async () => { await hook.result.current.presets.setDefault("b"); });
    await waitFor(() => expect(hook.result.current.presets.defaultPreset?.id).toBe("b"));
    expect(hook.result.current.presets.presets.find((p) => p.id === "a")?.isDefault).toBe(false);
    // 다른 표의 기본은 건드리지 않는다
    expect(store.dump().find((p) => p.id === "other")?.isDefault).toBe(true);
    // 자동 적용은 한 번뿐 — 기본이 바뀌어도 표 상태가 따라가지 않는다
    expect(hook.result.current.table.search.params.globalFilter).toBe("a");

    await act(async () => { await hook.result.current.presets.setDefault(null); });
    await waitFor(() => expect(hook.result.current.presets.defaultPreset).toBeNull());
    expect(await loadDefaultPreset(store, "items")).toBeNull();
  });

  it("remove 가 목록과 활성을 지우고, update 가 이름·범위를 바꾼다 · 오류는 error 로 남는다", async () => {
    const store = createMemoryPresetStore({
      seed: [{ id: "p1", tableKey: "items", name: "이전", state: {}, scope: "user" }],
    });
    const hook = setup(store);
    await waitFor(() => expect(hook.result.current.presets.loading).toBe(false));
    act(() => hook.result.current.presets.apply("p1"));
    await act(async () => { await hook.result.current.presets.update("p1", { name: "이후", scope: "shared" }); });
    await waitFor(() => expect(hook.result.current.presets.presets[0]).toMatchObject({ name: "이후", scope: "shared" }));

    await act(async () => { await hook.result.current.presets.remove("p1"); });
    await waitFor(() => expect(hook.result.current.presets.presets).toEqual([]));
    expect(hook.result.current.presets.activeId).toBeNull();

    const onError = vi.fn();
    const failing: PresetStore = {
      ...store,
      save: async () => { throw new Error("서버 오류"); },
    };
    const cols = columns();
    const broken = renderHook(() => usePresets<Row>({ tableKey: "items", store: failing, onError }));
    void cols;
    await waitFor(() => expect(broken.result.current.loading).toBe(false));
    await act(async () => {
      await expect(broken.result.current.save("x")).rejects.toThrow("서버 오류");
    });
    expect(onError).toHaveBeenCalledTimes(1);
    expect((broken.result.current.error as Error).message).toBe("서버 오류");
    expect(broken.result.current.busy).toBe(false);
  });

  it("setDefault 가 없는 저장소는 save 로 기본 플래그를 맞춘다 · 지연 저장소는 loading 을 올린다", async () => {
    const memory = createMemoryPresetStore({
      seed: [
        { id: "a", tableKey: "items", name: "A", state: {}, isDefault: true },
        { id: "b", tableKey: "items", name: "B", state: {} },
      ],
      delayMs: 20,
    });
    const store: PresetStore = { list: memory.list, save: memory.save, remove: memory.remove };
    const hook = setup(store);
    expect(hook.result.current.presets.loading).toBe(true);
    await waitFor(() => expect(hook.result.current.presets.loading).toBe(false));
    await act(async () => { await hook.result.current.presets.setDefault("b"); });
    await waitFor(() => expect(hook.result.current.presets.defaultPreset?.id).toBe("b"));
    expect(memory.dump().map((p) => [p.id, p.isDefault ?? false])).toEqual([["a", false], ["b", true]]);
  });
});

describe("createLocalStoragePresetStore", () => {
  it("표별 키에 저장하고 id 로 지우며, 기본 지정이 표 안에서 하나만 남는다", async () => {
    const backing = new Map<string, string>();
    const storage = {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => { backing.set(k, v); },
      removeItem: (k: string) => { backing.delete(k); },
    };
    const store = createLocalStoragePresetStore({ namespace: "t", storage });
    const a = await store.save({ tableKey: "items", name: "A", state: { globalFilter: "a" }, isDefault: true });
    const b = await store.save({ tableKey: "items", name: "B", state: {}, isDefault: true });
    await store.save({ tableKey: "other", name: "C", state: {} });
    expect(backing.has("t:items")).toBe(true);
    expect(backing.has("t:other")).toBe(true);
    let list = await store.list("items");
    expect(list.map((p) => [p.name, p.isDefault])).toEqual([["A", false], ["B", true]]);
    expect((await loadDefaultPreset(store, "items"))?.id).toBe(b.id);

    // 같은 id 로 다시 저장하면 덮어쓴다
    await store.save({ ...a, name: "A2" });
    list = await store.list("items");
    expect(list.find((p) => p.id === a.id)?.name).toBe("A2");

    await store.setDefault!("items", null);
    expect(await loadDefaultPreset(store, "items")).toBeNull();

    await store.remove(a.id);
    await store.remove(b.id);
    expect(await store.list("items")).toEqual([]);
    expect(backing.has("t:items")).toBe(false);
    expect((await store.list("other")).length).toBe(1);
  });

  it("storage 가 깨져도 빈 목록으로 동작한다", async () => {
    const storage = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
      removeItem: () => {},
    };
    const store = createLocalStoragePresetStore({ storage });
    expect(await store.list("x")).toEqual([]);
    const saved = await store.save({ tableKey: "x", name: "n", state: {} });
    // 메모리 폴백이 세션 안에서는 버틴다
    expect((await store.list("x")).map((p) => p.id)).toEqual([saved.id]);
  });
});
