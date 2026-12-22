import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { buildColumns } from "../columns/ColumnBuilder";
import { createColumnHelper } from "../columns/helper";
import type { TableColumnDefs } from "../types/column";
import type { SearchState } from "../state/search";
import { useTableSearch } from "../state/useTableSearch";
import { useTableData } from "../hooks/useTableData";
import { useDataTable } from "../hooks/useDataTable";
import { presetToSearchState } from "./preset";
import { createMemoryPresetStore, type PresetStore, type TablePreset } from "./presetStore";
import { usePresets } from "./usePresets";
import { sanitizeSearchState } from "../state/sanitizeSearchState";
import { validateExpression } from "../formulaColumns/expression";

/**
 * 프리셋·표 기억·가상 열 계약의 되살아남 시험 — 쪽 정보 없는 프리셋, 저장의 기본 지정, 기본 지정을 따로 받는지,
 * 가상 열 이름의 정규화, 결과가 날짜인 식.
 */

interface Row extends Record<string, unknown> {
  idx: number;
  name: string;
  ordered_at: string;
}

function columns(): TableColumnDefs<Row> {
  const h = createColumnHelper<Row>();
  return buildColumns([
    h.number({ key: "idx", header: "번호" }),
    h.text({ key: "name", header: "품명" }),
    h.text({ key: "ordered_at", header: "주문일" }),
  ]);
}

function setup(store: PresetStore) {
  const cols = columns();
  return renderHook(() => {
    const search = useTableSearch<Row>({ columns: cols });
    const data = useTableData<Row>({ columns: cols, request: search.request, data: [], mode: "client" });
    const table = useDataTable<Row>({ columns: cols, search, data });
    const presets = usePresets<Row>({ tableKey: "items", store, table });
    return { table, presets };
  });
}

const base: SearchState = {
  columnFilters: [], columnFilterFns: {}, globalFilter: "", sorting: [],
  pagination: { pageIndex: 3, pageSize: 50 },
};

describe("쪽 정보가 없는 프리셋", () => {
  it("지금 쪽 크기를 두고 첫 쪽으로 간다 — 앱 기본 쪽 크기로 돌아가지 않는다", () => {
    const next = presetToSearchState({ columnFilters: [{ id: "name", value: "샤워" }] }, base, {}, columns());
    expect(next.pagination).toEqual({ pageIndex: 0, pageSize: 50 });
  });

  it("쪽 정보가 있으면 그것을 쓴다", () => {
    const next = presetToSearchState({ pagination: { pageIndex: 1, pageSize: 20 } }, base, {}, columns());
    expect(next.pagination).toEqual({ pageIndex: 1, pageSize: 20 });
  });
});

describe("프리셋 저장의 기본 지정", () => {
  it("기본 지정을 따로 받는 저장소는 저장 때도 setDefault 를 부른다 (update 와 같은 길)", async () => {
    const memory = createMemoryPresetStore();
    const setDefault = vi.fn(memory.setDefault!);
    const store: PresetStore = { ...memory, setDefault };
    const hook = setup(store);
    await waitFor(() => expect(hook.result.current.presets.loading).toBe(false));
    expect(hook.result.current.presets.separateDefault).toBe(true);

    let saved: TablePreset | undefined;
    await act(async () => { saved = await hook.result.current.presets.save("기본", { isDefault: true }); });
    expect(setDefault).toHaveBeenCalledWith("items", saved!.id);
    expect(saved!.isDefault).toBe(true);
    await waitFor(() => expect(hook.result.current.presets.defaultPreset?.id).toBe(saved!.id));
  });

  it("기본으로 저장하지 않으면 setDefault 를 부르지 않는다", async () => {
    const memory = createMemoryPresetStore();
    const setDefault = vi.fn(memory.setDefault!);
    const hook = setup({ ...memory, setDefault });
    await waitFor(() => expect(hook.result.current.presets.loading).toBe(false));
    await act(async () => { await hook.result.current.presets.save("보통"); });
    expect(setDefault).not.toHaveBeenCalled();
  });

  it("setDefault 가 없는 저장소는 separateDefault 가 false — 기본 표시는 프리셋 자체에 실린다", async () => {
    const memory = createMemoryPresetStore();
    const { setDefault: _omit, ...store } = memory;
    const hook = setup(store as PresetStore);
    await waitFor(() => expect(hook.result.current.presets.loading).toBe(false));
    expect(hook.result.current.presets.separateDefault).toBe(false);
    let saved: TablePreset | undefined;
    await act(async () => { saved = await hook.result.current.presets.save("기본", { isDefault: true }); });
    expect((await store.list("items")).find((p) => p.id === saved!.id)?.isDefault).toBe(true);
  });
});

describe("가상 열 이름 — sanitizeSearchState", () => {
  it("남은 가상 열 슬롯의 이름만, 글자로, 길이 상한까지 둔다", () => {
    const safe = sanitizeSearchState({
      virtualColumns: { vc_1: { expr: "{idx} * 2", type: "number" } },
      virtualColumnNames: { vc_1: "  두 배  ", vc_9: "없는 슬롯", vc_2: 3 },
    }, columns());
    expect(safe.virtualColumnNames).toEqual({ vc_1: "두 배" });

    const long = sanitizeSearchState({
      virtualColumns: { vc_1: { expr: "{idx}" } },
      virtualColumnNames: { vc_1: "가".repeat(500) },
    }, columns());
    expect(long.virtualColumnNames?.vc_1).toHaveLength(100);
  });

  it("프리셋처럼 이미 믿는 슬롯(knownVirtualColumns)의 이름도 둔다", () => {
    const safe = sanitizeSearchState(
      { virtualColumnNames: { vc_1: "마진율" } },
      columns(),
      { knownVirtualColumns: { vc_1: { expr: "{idx}" } } },
    );
    expect(safe.virtualColumnNames).toEqual({ vc_1: "마진율" });
  });
});

describe("결과가 날짜인 식", () => {
  it("DATE_TRUNC 가 맨 바깥이면 거절하고, EXTRACT 나 안쪽의 DATE_TRUNC 는 그대로", () => {
    const rejected = validateExpression("DATE_TRUNC('month', {ordered_at})");
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.message).toContain("날짜");
    expect(validateExpression("EXTRACT('year', {ordered_at})").ok).toBe(true);
    expect(validateExpression("EXTRACT('month', DATE_TRUNC('month', {ordered_at}))").ok).toBe(true);
  });

  it("링크로 들어온 날짜 결과 식은 정규화에서 빠진다", () => {
    const safe = sanitizeSearchState({
      virtualColumns: { vc_1: { expr: "DATE_TRUNC('month', {ordered_at})" } },
    }, columns());
    expect(safe.virtualColumns).toBeUndefined();
  });
});
