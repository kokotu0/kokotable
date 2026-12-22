import { describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { buildColumns } from "../columns/ColumnBuilder";
import { createColumnHelper } from "../columns/helper";
import type { TableColumnDefs } from "../types/column";
import { useTableSearch } from "../state/useTableSearch";
import { useTableData } from "../hooks/useTableData";
import { useDataTable } from "../hooks/useDataTable";
import type { PivotSpec } from "../pivot/runClientPivot";
import { sanitizePivotSpec } from "./preset";
import { createMemoryPresetStore, type PresetStore } from "./presetStore";
import { usePresets } from "./usePresets";

interface Pick extends Record<string, unknown> { champ: string; player: string; role: string; win: number }

function columns(): TableColumnDefs<Pick> {
  const h = createColumnHelper<Pick>();
  return buildColumns([h.text({ key: "champ", header: "챔피언" }), h.text({ key: "player", header: "선수" }), h.text({ key: "role", header: "포지션" }), h.number({ key: "win", header: "승" })]);
}

const favorite: PivotSpec = { axes: [[{ source: "player" }, { source: "champ" }], [{ source: "role" }]], values: [{ agg: "count", source: "win", alias: "games" }] };
const winRate: PivotSpec = { axes: [[{ source: "champ" }], [{ source: "role" }]], values: [{ agg: "avg", source: "win", alias: "winRate" }], depth: { rows: 1 } };

function setup(store: PresetStore, first: PivotSpec = favorite, pivotOnly = false) {
  const cols = columns();
  return renderHook(() => {
    const [pivot, setPivot] = useState<PivotSpec>(first);
    const search = useTableSearch<Pick>({ columns: cols });
    const data = useTableData<Pick>({ columns: cols, request: search.request, data: [], mode: "client" });
    const table = useDataTable<Pick>({ columns: cols, search, data });
    const presets = usePresets<Pick>({ tableKey: "picks", store, table, pivotOnly, pivot, setPivot });
    return { table, presets, pivot };
  });
}

describe("프리셋 — 피벗 보기", () => {
  it("축의 라벨과 상위 조건은 저장하고 모르는 값 조건은 버린다", () => {
    const filter = { text: "가", operator: "startsWith", topN: { valueKey: "games", count: 2 } };
    const read = (input: unknown) => sanitizePivotSpec({ ...favorite, axes: [[{ source: "player", filter: input }], []] })?.axes[0][0]?.filter;
    expect(read(filter)).toEqual(filter);
    expect(read({ topN: { valueKey: "unknown", count: 1 } })).toBeUndefined();
  });

  it("피벗만 적용하면 검색 조건은 유지하고 선택과 저장에도 피벗만 쓴다", async () => {
    const store = createMemoryPresetStore();
    const saved = await store.save({ tableKey: "picks", name: "승률", scope: "user", state: { pivot: winRate, globalFilter: "다른 조건" } });
    const hook = setup(store, favorite, true);
    await waitFor(() => expect(hook.result.current.presets.presets).toHaveLength(1));
    const search = hook.result.current.table.search;
    act(() => search.setParams({ ...search.params, globalFilter: "아리" }));
    act(() => hook.result.current.presets.apply(saved.id));
    expect(hook.result.current.table.search.params.globalFilter).toBe("아리");
    expect(hook.result.current.presets.activeId).toBe(saved.id);
    expect(hook.result.current.presets.extractCurrent()).toEqual({ pivot: winRate });
    await act(async () => {
      const copy = await hook.result.current.presets.save("승률 복사");
      expect(copy.state).toEqual({ pivot: winRate });
    });
  });

  it("저장하면 지금 피벗 명세가 실리고(갈래는 빼고), 적용하면 setPivot 으로 돌아온다", async () => {
    const store = createMemoryPresetStore();
    const hook = setup(store, { ...winRate, path: { rows: ["아리"] } });
    await waitFor(() => expect(hook.result.current.presets.loading).toBe(false));
    await act(async () => { await hook.result.current.presets.save("챔피언 승률"); });
    const saved = hook.result.current.presets.presets[0]!;
    expect(saved.state.pivot).toEqual(winRate);

    await act(async () => { await store.save({ tableKey: "picks", name: "선호 챔피언", scope: "user", state: { pivot: favorite } }); });
    await act(async () => { await hook.result.current.presets.refresh(); });
    const fav = hook.result.current.presets.presets.find((p) => p.name === "선호 챔피언")!;
    act(() => hook.result.current.presets.apply(fav.id));
    expect(hook.result.current.pivot).toEqual(favorite);
    expect(hook.result.current.presets.activeId).toBe(fav.id);
  });

  it("검색 조건이 같아도 피벗이 다르면 칩이 갈린다 — 지금 보기와 같은 프리셋만 켜진다", async () => {
    const store = createMemoryPresetStore();
    await store.save({ tableKey: "picks", name: "선호", scope: "user", state: { pivot: favorite } });
    await store.save({ tableKey: "picks", name: "승률", scope: "user", state: { pivot: winRate } });
    const hook = setup(store, winRate);
    await waitFor(() => expect(hook.result.current.presets.presets).toHaveLength(2));
    expect(hook.result.current.presets.activePreset?.name).toBe("승률");
  });

  it("틀린 피벗 명세는 버리고 setPivot 을 부르지 않는다", async () => {
    const store = createMemoryPresetStore();
    await store.save({ tableKey: "picks", name: "망가진", scope: "user", state: { pivot: { axes: [[{ source: "champ" }]], values: [] } as unknown as PivotSpec } });
    const hook = setup(store);
    await waitFor(() => expect(hook.result.current.presets.presets).toHaveLength(1));
    act(() => hook.result.current.presets.apply(hook.result.current.presets.presets[0]!.id));
    expect(hook.result.current.pivot).toEqual(favorite);
  });
});

describe("sanitizePivotSpec", () => {
  it("계산 값과 정렬 · 상위 조건 · 보기 서식을 보존하고 깨진 참조는 뺀다", () => {
    const spec: PivotSpec = {
      ...favorite,
      values: [...favorite.values, {
        agg: "count", source: "win", alias: "share", ratio: { numerator: "games", denominator: "games", scope: "row" },
        format: { unit: "점", decimals: 0, percent: false }, showAs: "rank",
      }],
      rowSort: { valueKey: "share", direction: "desc", leafKey: "A", column: { role: "A" } },
      topN: { valueKey: "share", count: 2, bottom: true },
      having: [{ source: "win", agg: "count", valueKey: "share", value: 0, operator: "gt" }],
    };
    expect(sanitizePivotSpec(spec)).toEqual(spec);
    expect(sanitizePivotSpec({ ...spec, values: favorite.values })).toEqual(favorite);
  });

  it("모양이 맞는 항목만 남긴다", () => {
    expect(sanitizePivotSpec({
      axes: [[{ source: "champ", transform: "nope" }, { source: "" }, { source: "__proto__" }], [{ source: "role" }]],
      values: [{ agg: "SUM", source: "win" }, { agg: "median", source: "win" }],
      having: [{ agg: "count", source: "win", operator: "gt", value: 2 }, { agg: "count", source: "win", operator: "like", value: 1 }],
      depth: { rows: 0, columns: 1 }, maxPivotValues: -3, path: { rows: ["x"] },
    })).toEqual({
      axes: [[{ source: "champ" }], [{ source: "role" }]],
      values: [{ agg: "SUM", source: "win" }],
      having: [{ agg: "count", source: "win", operator: "gt", value: 2 }],
      depth: { columns: 1 },
    });
  });
  it("빈 축과 자동 계층 해제는 그대로 둔다", () => {
    const spec = { axes: [[{ source: "at", transform: "year_month", hierarchy: false }], []], values: [{ agg: "count", source: "a" }] };
    expect(sanitizePivotSpec(spec)).toEqual(spec);
    expect(sanitizePivotSpec({ ...spec, axes: [[], []] })?.axes).toEqual([[], []]);
  });

  it("축 배열 둘 · 값 하나가 안 되면 통째로 버린다", () => {
    expect(sanitizePivotSpec(null)).toBeUndefined();
    expect(sanitizePivotSpec({ axes: [[{ source: "a" }], null], values: [{ agg: "count", source: "a" }] })).toBeUndefined();
    expect(sanitizePivotSpec({ axes: [[{ source: "a" }], [{ source: "b" }]], values: [] })).toBeUndefined();
  });
});
