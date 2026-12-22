// 검토에서 찾은 버그들의 회귀 시험 — 고치기 전에는 각 단언이 깨졌다
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { useEffect, useMemo } from "react";
import { defineColumns, useKokoTable, type TableColumnDefs, type TableRequest, type TableResponse } from "@koko-table/core";
import { type TableQueryFn } from "../../packages/core/src/types/data";
import { buildColumns } from "../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../packages/core/src/columns/helper";
import { defineTable, type TableBundle } from "../../packages/core/src/definition/types";
import { useTableFromDefinition } from "../../packages/core/src/definition/useDefinition";
import { aggregateValues, matchLinear } from "kokotable/engine";
import { useServerTable } from "../../packages/core/src/server/useServerTable";
import { useServerGrouping } from "../../packages/core/src/server/useServerGrouping";
import { restoreColumnOrder, tableMemoryStore, ROW_EXPAND_COLUMN_ID, ROW_SELECT_COLUMN_ID, ROW_ACTIONS_COLUMN_ID } from "kokotable/renderers/core";
import { KokoTableScreen } from "../../packages/renderers/core/src/view/KokoTable";
import { useSavePresetForm } from "../../packages/renderers/core/src/screen/presets";
import { useEditInput } from "../../packages/renderers/core/src/body/useEditInput";
import { rowCopyText } from "../../packages/renderers/core/src/menus/rowMenu";
import { makeColumns, rows, type Row } from "../renderers/__tests__/fixture";
import { renderers } from "./rendererKits";

const tick = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const COLS = makeColumns();

interface SRow { idx: number; status: string; region: string; amount: number }
const sh = createColumnHelper<SRow>();
const SCOLS: TableColumnDefs<SRow> = buildColumns<SRow>([
  sh.number({ key: "idx", header: "번호" }),
  sh.text({ key: "status", header: "상태", group: true }),
  sh.text({ key: "region", header: "지역", group: true }),
  sh.number({ key: "amount", header: "금액" }),
]);
const ALL: SRow[] = [
  { idx: 1, status: "S3", region: "서울", amount: 100 },
  { idx: 2, status: "S1", region: "부산", amount: 200 },
  { idx: 3, status: "S3", region: "대구", amount: 300 },
];

describe("주소 · 번들", () => {
  it("뒤로 가기는 주소를 상태 전체로 본다 — 주소에 없는 그룹은 지운다", () => {
    window.history.replaceState(null, "", "/review-url");
    const def = defineTable<Row>({ key: "review-url", columns: COLS, data: rows, urlSync: true, grouping: { enabled: true } });
    const { result, unmount } = renderHook(() => useTableFromDefinition(def));
    const before = window.location.href;
    act(() => result.current.search.setGrouping(["channel"]));
    expect(window.location.href).not.toBe(before);
    act(() => { window.history.replaceState(null, "", before); window.dispatchEvent(new PopStateEvent("popstate")); });
    expect(result.current.search.params.grouping).toBeUndefined();
    unmount();
  });

  it("주소 동기화 · 검색 이력을 켜도 다시 그릴 때 번들 참조가 그대로다", async () => {
    window.history.replaceState(null, "", "/review-identity");
    for (const extra of [{ urlSync: true }, { history: true }]) {
      const def = defineTable<Row>({ key: "review-identity", columns: COLS, data: rows, ...extra });
      const { result, rerender, unmount } = renderHook(() => useTableFromDefinition(def));
      await tick();
      const first = result.current;
      rerender();
      expect(result.current).toBe(first);
      unmount();
    }
  });
});

describe("그룹을 끈 정의", () => {
  const groupedResponse = (request: TableRequest): TableResponse<SRow> => ((request.grouping ?? []).length > 0
    ? {
      data: [], meta: { total_count: 2 },
      groups: { nodes: [{ group_key: "status", group_value: "S1", count: 1, aggregates: {} }] },
    } as TableResponse<SRow>
    : { data: ALL, meta: { total_count: ALL.length }, groups: null } as TableResponse<SRow>);

  for (const [label, extra] of [
    ["grouping.initial", { grouping: { enabled: false, initial: ["status"] } }],
    ["initial.grouping", { initial: { grouping: ["status"] } }],
  ] as const) {
    it(`${label} 이 있어도 묶지 않는다 — 서버 · 클라이언트 모두 행이 나온다`, async () => {
      const sent: TableRequest[] = [];
      const queryFn: TableQueryFn<SRow> = async (request) => { sent.push(request); return groupedResponse(request); };
      const server = defineTable<SRow>({ key: `review-nogroup-s-${label}`, columns: SCOLS, server: { queryFn }, row: { id: (r) => String(r.idx) }, ...extra });
      const s = renderHook(() => useServerTable(server));
      await waitFor(() => expect(s.result.current.data.isInitialLoading).toBe(false));
      expect(sent[0]?.grouping).toBeUndefined();
      expect(s.result.current.tanstack.getRowModel().rows).toHaveLength(3);

      const client = defineTable<SRow>({ key: `review-nogroup-c-${label}`, columns: SCOLS, data: ALL, row: { id: (r) => String(r.idx) }, ...extra });
      const c = renderHook(() => useTableFromDefinition(client));
      expect(c.result.current.tanstack.getRowModel().rows).toHaveLength(3);
      expect(c.result.current.search.request.grouping).toBeUndefined();
    });
  }
});

describe("서버 그룹 더 보기", () => {
  it("받는 중에 두 번 눌러도 같은 배치를 한 번만 붙인다", async () => {
    const REGIONS = ["서울", "부산", "대구"];
    const sent: TableRequest[] = [];
    const queryFn = async (request: TableRequest): Promise<TableResponse<SRow>> => {
      sent.push(request);
      await new Promise((r) => setTimeout(r, 20));
      const { offset, limit } = request.groupExpansion!;
      return {
        data: [], meta: { total_count: 3 },
        groups: { nodes: REGIONS.slice(offset, offset + limit).map((v) => ({ group_key: "region", group_value: v, count: 1, aggregates: {} })) },
      } as TableResponse<SRow>;
    };
    const request: TableRequest = { pagination: { pageIndex: 0, pageSize: 100 }, grouping: ["status", "region"], sorting: [] };
    const headers = { nodes: [{ group_key: "status", group_value: "S3", count: 3, aggregates: {} }] };
    const { result } = renderHook(
      () => useServerGrouping<SRow>({ request, queryFn, grouping: request.grouping!, columns: SCOLS, headers: headers as never, batchSize: 2 }),
    );
    const top = result.current.tree[0]!;
    act(() => result.current.expand.toggle(top.path));
    await waitFor(() => expect(result.current.tree[0]!.children).toHaveLength(2));
    act(() => result.current.loadMore(top.path));
    act(() => result.current.loadMore(top.path));
    await tick(120);
    expect(result.current.tree[0]!.children!.map((c) => c.groupValue)).toEqual(REGIONS);
    expect(sent.filter((r) => r.groupExpansion?.offset === 2)).toHaveLength(1);
  });
});

describe("프리셋 저장", () => {
  it("저장 중 Enter 를 또 눌러도 한 번만 저장한다", async () => {
    const onSave = vi.fn(() => new Promise<void>((r) => setTimeout(r, 20)));
    const { result } = renderHook(() => useSavePresetForm({ scopes: ["user"], onSave, onClose: () => {} }));
    act(() => result.current.setName("월말"));
    act(() => { result.current.onNameKeyDown({ key: "Enter", preventDefault() {} }); });
    act(() => { result.current.onNameKeyDown({ key: "Enter", preventDefault() {} }); });
    await tick(80);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("한글 조합을 끝내는 Enter 는 저장하지 않는다", async () => {
    const onSave = vi.fn(async () => {});
    const { result } = renderHook(() => useSavePresetForm({ scopes: ["user"], onSave, onClose: () => {} }));
    act(() => result.current.setName("월말"));
    act(() => { result.current.onNameKeyDown({ key: "Enter", preventDefault() {}, nativeEvent: { isComposing: true } }); });
    act(() => { result.current.onNameKeyDown({ key: "Enter", preventDefault() {}, keyCode: 229 }); });
    await tick();
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("엔진", () => {
  it("선형 필터의 수량이 NaN 이면 수량 조건이 없는 것이다(서버가 null 로 읽는 것과 같다)", () => {
    const row = { items: [{ idx: 7, quantity: 3 }] };
    const value = { terms: [{ target_idx: 7, quantity: Number("abc"), quantity_op: "gte" }], match_all: true };
    expect(matchLinear(row, "items", value, "linearContains" as never)).toBe(true);
  });

  it("최소 · 최대 집계는 행이 아주 많아도 던지지 않는다", () => {
    const values = new Array(500_000).fill(1);
    values[123] = -4;
    expect(aggregateValues(values, "min")).toBe(-4);
    expect(aggregateValues(values, "max")).toBe(1);
  });

  it("행 복사는 날짜를 내보내기와 같은 글로 — 따옴표 친 UTC JSON 이 아니다", () => {
    // 실제 TanStack 셀처럼 getContext 로 표(로캘이 실린 meta)를 낸다
    const table = { options: { meta: {} } };
    const row = { getVisibleCells: () => [
      { column: { id: "d", columnDef: {} }, getValue: () => new Date("2026-12-17T00:00:00+09:00"), getContext: () => ({ table }) },
      { column: { id: "n", columnDef: {} }, getValue: () => 5, getContext: () => ({ table }) },
    ] };
    const text = rowCopyText(row as never);
    expect(text).not.toContain("\"");
    expect(text).not.toContain("Z");
    expect(text.endsWith("\t5")).toBe(true);
  });
});

describe("칸 편집", () => {
  it("칸 편집은 고친 것 없이 확정하면 취소한다 — 빈 칸이 \"\" 로 바뀌지 않는다", () => {
    const onCommit = vi.fn();
    const onCancel = vi.fn();
    const { result } = renderHook(() => useEditInput({
      spec: { kind: "text" } as never, value: null, row: {}, onCommit, onCancel, cancelOnClickAway: true,
    }));
    act(() => result.current.commit());
    expect(onCommit).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe("기억과 표시 열", () => {
  it("기억된 순서가 비었으면 순서를 정하지 않는다", () => {
    expect(restoreColumnOrder([], [ROW_EXPAND_COLUMN_ID, ROW_SELECT_COLUMN_ID, "a", "b", ROW_ACTIONS_COLUMN_ID])).toEqual([]);
  });

  it("기억한 순서를 되살려도 선택 열은 맨 앞, 작업 열은 맨 뒤에 있다", async () => {
    const actions = [{ id: "open", label: "열기", onClick: () => {} }];
    const key = "review-remember-display";
    tableMemoryStore.getState().patch(key, { columnOrder: ["amount", "customer", "channel", "ordered_at", "memo", "ref_idx"] });
    let bundle: TableBundle<Row> | undefined;
    function Screen() {
      const definition = useMemo(() => defineTable<Row>({
        key, columns: makeColumns(), data: rows, row: { select: true, actions } as never, features: { remember: true },
      }), []);
      const b = useTableFromDefinition(definition);
      useEffect(() => { bundle = b; });
      return <KokoTableScreen bundle={b} />;
    }
    render(<Screen />);
    await tick(60);
    const visible = bundle!.tanstack.getVisibleLeafColumns().map((c) => c.id);
    expect(visible[0]).toBe(ROW_SELECT_COLUMN_ID);
    expect(visible.at(-1)).toBe(ROW_ACTIONS_COLUMN_ID);
    expect(visible.filter((id) => !id.startsWith("koko-row-"))[0]).toBe("amount");
    tableMemoryStore.getState().clear(key);
  });
});

describe("KokoTable", () => {
  it("locale · classNames 가 생기고 바뀌어도 표를 다시 마운트하지 않는다", () => {
    interface R { id: number; name: string }
    const columns = defineColumns<R>([{ type: "text", key: "name", header: "이름" }]);
    const data: R[] = [{ id: 1, name: "가" }, { id: 2, name: "나" }];
    const { KokoTable } = renderers[0]!.view;
    function Remount(look: { locale?: "en"; classNames?: Record<string, string> }) {
      const table = useKokoTable({ key: "review-remount", columns, rows: data });
      return <KokoTable table={table} {...look} />;
    }
    const pick = () => screen.getAllByRole("table")[0];
    const view = render(<Remount />);
    const first = pick();
    view.rerender(<Remount locale="en" />);
    expect(pick()).toBe(first);
    view.rerender(<Remount locale="en" classNames={{}} />);
    expect(pick()).toBe(first);
  });
});
