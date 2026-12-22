import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import type { TableOptions } from "@tanstack/react-table";
import { buildColumns } from "../columns/ColumnBuilder";
import { createColumnHelper } from "../columns/helper";
import type { TableColumnDefs } from "../types/column";
import { useTableSearch } from "../state/useTableSearch";
import { useTableData } from "../hooks/useTableData";
import { useDataTable } from "../hooks/useDataTable";
import {
  applyPresetState, extractPresetState, presetToSearchInitial, presetToSearchState,
  reconcileColumnOrder, type PresetDensity, type PresetState,
} from "./preset";

interface Row extends Record<string, unknown> {
  idx: number;
  name: string;
  code: string;
  created_at: string;
  sourcing_type: string;
}

function columns(): TableColumnDefs<Row> {
  const h = createColumnHelper<Row>();
  return buildColumns([
    h.text({ key: "name", header: "품명" }),
    h.text({ key: "code", header: "코드" }),
    h.number({ key: "idx", header: "번호" }),
    h.date({ key: "created_at", header: "생성일" }),
    h.text({
      key: "sourcing_type", header: "소싱",
      options: [{ label: "구매", value: "BUY" }, { label: "생산", value: "MAKE" }],
    }),
  ]);
}

/** 저장된 프리셋 JSON 예시 */
const preset: PresetState = {
  columnVisibility: { code: false },
  columnOrder: ["name", "idx", "code", "created_at", "sourcing_type"],
  columnSizing: { name: 320 },
  columnPinning: { left: ["name"], right: [] },
  columnFilters: [
    { id: "name", value: "샤워" },
    { id: "idx", value: [1, 100] },
  ],
  columnFilterFns: { name: "equals", idx: "betweenInclusive" },
  globalFilter: "",
  sorting: [{ id: "idx", desc: true }],
  grouping: [],
  density: "compact",
  pagination: { pageIndex: 2, pageSize: 50 },
};

function setup(cols = columns(), tableOptions?: Partial<TableOptions<Row>>) {
  return renderHook(() => {
    const [density, setDensity] = useState<PresetDensity>("comfortable");
    const search = useTableSearch<Row>({ columns: cols });
    const data = useTableData<Row>({ columns: cols, request: search.request, data: [], mode: "client" });
    const table = useDataTable<Row>({ columns: cols, search, data, tableOptions });
    return { table, density, setDensity };
  });
}

describe("extractPresetState / applyPresetState 왕복", () => {
  it("apply → extract 가 저장 JSON 과 같다 (density 포함, 연산자는 컬럼 기본값 위에 얹힌다)", () => {
    const hook = setup();
    act(() => {
      applyPresetState(hook.result.current.table, preset, { setDensity: hook.result.current.setDensity });
    });
    const extracted = extractPresetState(hook.result.current.table, { density: hook.result.current.density });

    expect(extracted).toEqual({
      ...preset,
      columnFilterFns: {
        name: "equals",
        idx: "betweenInclusive",
        code: "fuzzy",
        created_at: "betweenInclusive",
        sourcing_type: "inArray",
      },
    });
    expect(hook.result.current.density).toBe("compact");
    // 검색 부분은 request 에도 실린다
    expect(hook.result.current.table.search.request).toMatchObject({
      columnFilters: preset.columnFilters,
      sorting: preset.sorting,
      pagination: { pageIndex: 2, pageSize: 50 },
      grouping: [],
    });
  });

  it("extract → apply → extract 가 같다 (두 번째 왕복은 고정점)", () => {
    const a = setup();
    act(() => applyPresetState(a.result.current.table, preset, { setDensity: a.result.current.setDensity }));
    const first = extractPresetState(a.result.current.table, { density: a.result.current.density });

    const b = setup();
    act(() => applyPresetState(b.result.current.table, first, { setDensity: b.result.current.setDensity }));
    const second = extractPresetState(b.result.current.table, { density: b.result.current.density });
    expect(second).toEqual(first);
  });

  it("density 는 extras 가 없으면 필드 자체가 빠지고, handlers 가 없으면 무시된다", () => {
    const hook = setup();
    act(() => applyPresetState(hook.result.current.table, preset));
    expect(hook.result.current.density).toBe("comfortable");
    const extracted = extractPresetState(hook.result.current.table);
    expect("density" in extracted).toBe(false);
  });

  it("initialState 로 들어간 컬럼 UI 도 그대로 추출된다", () => {
    const hook = setup(columns(), {
      initialState: {
        columnVisibility: preset.columnVisibility,
        columnOrder: preset.columnOrder,
        columnSizing: preset.columnSizing,
        columnPinning: preset.columnPinning,
      },
    });
    const extracted = extractPresetState(hook.result.current.table);
    expect(extracted.columnVisibility).toEqual({ code: false });
    expect(extracted.columnOrder).toEqual(preset.columnOrder);
    expect(extracted.columnSizing).toEqual({ name: 320 });
    expect(extracted.columnPinning).toEqual({ left: ["name"], right: [] });
  });

  it("프리셋 저장 후 추가된 컬럼은 정의 순서상 앵커 뒤에 끼워진다", () => {
    const h = createColumnHelper<Row>();
    const cols = buildColumns([
      h.text({ key: "name", header: "품명" }),
      h.text({ key: "code", header: "코드" }),
      h.text({ key: "memo", header: "메모" }), // 새 컬럼
      h.number({ key: "idx", header: "번호" }),
      h.date({ key: "created_at", header: "생성일" }),
      h.text({ key: "sourcing_type", header: "소싱" }),
    ]);
    const hook = setup(cols);
    act(() => applyPresetState(hook.result.current.table, preset));
    expect(hook.result.current.table.getState().columnOrder).toEqual([
      "name", "idx", "code", "memo", "created_at", "sourcing_type",
    ]);
  });

  it("sorting[].key(가상 열 sortKey) 도 왕복한다", () => {
    const hook = setup();
    act(() =>
      applyPresetState(hook.result.current.table, {
        ...preset,
        sorting: [{ id: "name", desc: false, key: "name_sort" }],
      }),
    );
    expect(extractPresetState(hook.result.current.table).sorting).toEqual([
      { id: "name", desc: false, key: "name_sort" },
    ]);
  });
});

describe("reconcileColumnOrder", () => {
  it("저장 순서를 유지하고 사라진 id 는 제거, 새 id 는 앞 컬럼 뒤에 끼운다", () => {
    expect(reconcileColumnOrder(["a", "b", "c", "d"], ["d", "a", "x"])).toEqual(["d", "a", "b", "c"]);
    expect(reconcileColumnOrder(["a", "b", "c"], [])).toEqual(["a", "b", "c"]);
    expect(reconcileColumnOrder(["a", "b", "c"], ["c", "b", "a"])).toEqual(["c", "b", "a"]);
  });
});

describe("presetToSearchState / presetToSearchInitial", () => {
  it("presetToSearchState 는 현재 params 위에 완전한 상태를 만든다", () => {
    const current = {
      columnFilters: [{ id: "code", value: "X" }],
      columnFilterFns: { code: "fuzzy" as const, name: "fuzzy" as const },
      globalFilter: "g",
      pagination: { pageIndex: 0, pageSize: 30 },
      sorting: [],
      virtualColumns: { v: { expr: "1" } },
    };
    const next = presetToSearchState(preset, current);
    expect(next).toEqual({
      columnFilters: preset.columnFilters,
      columnFilterFns: { code: "fuzzy", name: "equals", idx: "betweenInclusive" },
      globalFilter: "",
      pagination: { pageIndex: 2, pageSize: 50 },
      sorting: preset.sorting,
      grouping: [],
      virtualColumns: { v: { expr: "1" } },
    });
    // 빈 프리셋은 기본값으로
    expect(presetToSearchState({}, current)).toMatchObject({
      columnFilters: [], sorting: [], grouping: [], globalFilter: "",
      pagination: { pageIndex: 0, pageSize: 30 },
    });
  });

  it("presetToSearchInitial 은 useTableSearch({ initial }) 에 바로 들어간다", () => {
    const initial = presetToSearchInitial(preset);
    const { result } = renderHook(() => useTableSearch<Row>({ columns: columns(), initial }));
    expect(result.current.params).toMatchObject({
      columnFilters: preset.columnFilters,
      columnFilterFns: {
        name: "equals", idx: "betweenInclusive", code: "fuzzy",
        created_at: "betweenInclusive", sourcing_type: "inArray",
      },
      sorting: preset.sorting,
      grouping: [],
      pagination: { pageIndex: 2, pageSize: 50 },
    });
  });
});
