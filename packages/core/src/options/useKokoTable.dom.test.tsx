import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { defineColumns, type TableRequest, type TableResponse } from "@koko-table/core";
import { KokoAppContext, type KokoAppContextValue } from "kokotable/engine";
import { runClientQuery } from "kokotable/engine";
import { useKokoTable } from "./useKokoTable";
import { applyPresetState } from "../addons/preset";
import { flattenColumnDefs } from "../columns/read";
import { resolveFeatures, toDefinition } from "./normalize";

interface Row {
  idx: number;
  name: string;
}

const columns = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "name", header: "이름" },
]);

const ALL: Row[] = [
  { idx: 11, name: "가" },
  { idx: 12, name: "나" },
  { idx: 13, name: "다" },
];

function answer(request: TableRequest): TableResponse<Row> {
  const result = runClientQuery(ALL, columns, request);
  return { data: result.rows, meta: { total_count: result.total }, groups: null };
}

function wrapper(app?: KokoAppContextValue) {
  return ({ children }: { children: ReactNode }) => (app ? createElement(KokoAppContext.Provider, { value: app }, children) : children);
}

afterEach(() => vi.restoreAllMocks());

describe("표 묶기 기본값", () => {
  it("기본으로 묶기만 끈다", () => {
    const defaults = resolveFeatures(undefined, undefined);
    expect(Object.keys(defaults)).toHaveLength(11);
    expect(Object.keys(defaults).filter(key => !defaults[key as keyof typeof defaults])).toEqual(["group"]);
  });

  it("같은 중첩 열을 양쪽 정책에서 재사용하고 선택 필터와 명시한 원시 열을 보존한다", () => {
    const shared = defineColumns<Row>([{ header: "묶음", columns: [
      { type: "text", key: "name", header: "이름", options: ["가", "나"] },
      { type: "number", key: "idx", header: "번호", group: { transform: "range:10" } },
      { accessorKey: "name", id: "raw", enableGrouping: false },
      { accessorKey: "name", id: "allowed", enableGrouping: true },
      { id: "actions", header: "작업" },
    ] }]);
    const resolve = (group?: boolean) => toDefinition<Row>({
      rows: ALL, columns: shared, columnDefaults: group === undefined ? undefined : { group },
    }, { key: "same", source: { mode: "client", data: ALL }, app: { columnDefaults: { group: true } } }).columns;
    const positive = resolve(false);
    const negative = resolve();
    expect(resolve(true)).toBe(negative);
    expect(resolve(false)).toBe(positive);
    expect(flattenColumnDefs(positive).map(c => c.enableGrouping)).toEqual([false, true, false, true, false]);
    expect(flattenColumnDefs(negative).map(c => c.enableGrouping)).toEqual([true, true, false, true, false]);
    expect(flattenColumnDefs(shared)[0]!.enableGrouping).toBeUndefined();
    expect(flattenColumnDefs(positive)[0]!.filter).toBe(flattenColumnDefs(shared)[0]!.filter);
  });

  it.each(["client", "server"])("%s — 프리셋과 저장 상태는 허용한 열만 복원하며 잠긴 처음 묶기는 그대로 둔다", async mode => {
    const source = mode === "client" ? { rows: ALL } : { getRows: async () => ({ groups: [] }) };
    const allowed = defineColumns<Row>([
      { type: "text", key: "name", header: "이름", group: true },
      { type: "number", key: "idx", header: "번호", agg: "sum" },
    ]);
    const { result } = renderHook(() => useKokoTable<Row>({
      ...source, columns: allowed, features: { group: true }, tanstack: { enableGrouping: false },
    }));
    act(() => applyPresetState(result.current.tanstack, { grouping: ["idx", "name"] }));
    expect(result.current.group.by).toEqual(["name"]);
    expect(result.current.request.grouping).toEqual(["name"]);
    expect(result.current.request.aggregation).toEqual({ idx: ["sum"] });
    const saved = result.current.state;
    const locked = renderHook(() => useKokoTable<Row>({ ...source, columns: allowed, initial: { groupBy: ["idx"] } }));
    act(() => result.current.restore(locked.result.current.state));
    expect(result.current.group.by).toEqual([]);
    act(() => locked.result.current.restore(saved));
    act(() => applyPresetState(locked.result.current.tanstack, { grouping: ["name"] }));
    expect(locked.result.current.group.by).toEqual(["idx"]);
    await waitFor(() => expect(locked.result.current.request.grouping).toEqual(["idx"]));
  });
});

describe("useKokoTable — 자료 칸이 모드를 정한다", () => {
  it("배열이면 클라이언트 — 행 · 건수 · 상태가 표 객체 맨 위에 있다", () => {
    const { result } = renderHook(() => useKokoTable({ rows: ALL, columns }));
    expect(result.current.mode).toBe("client");
    expect(result.current.rows).toHaveLength(3);
    expect(result.current.total).toBe(3);
    expect(result.current.status).toBe("ready");
  });

  it("rows 가 undefined 면 받는 중이다", () => {
    const { result } = renderHook(() => useKokoTable<Row>({ rows: undefined, columns }));
    expect(result.current.status).toBe("loading");
    expect(result.current.rows).toEqual([]);
  });

  it("getRows 면 서버 — 조건마다 부르고, 렌더마다 새 함수여도 다시 부르지 않는다", async () => {
    const log: TableRequest[] = [];
    const { result, rerender } = renderHook(
      () => useKokoTable<Row>({ getRows: async (request) => { log.push(request); return answer(request); }, columns }),
    );
    expect(result.current.mode).toBe("server");
    await waitFor(() => expect(result.current.rows).toHaveLength(3));
    expect(result.current.status).toBe("ready");
    rerender();
    rerender();
    expect(log).toHaveLength(1);
    act(() => result.current.sort.set("-idx"));
    await waitFor(() => expect(result.current.rows[0]?.idx).toBe(13));
    expect(log).toHaveLength(2);
    expect(log[1]!.sorting).toEqual([{ id: "idx", desc: true }]);
  });

  it("서버가 실패하면 status 가 error 이고 error 에 원인이 있다", async () => {
    const { result } = renderHook(
      () => useKokoTable<Row>({ getRows: async () => { throw new Error("서버 다운"); }, columns }),
    );
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.error?.message).toBe("서버 다운");
  });

  it("rows · getRows 는 둘 중 하나만 — 둘 다 · 둘 다 없음 · 함수 아닌 getRows 는 던진다", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const run = (options: object) => () => renderHook(() => useKokoTable<Row>({ columns, ...options } as never));
    expect(run({ rows: ALL, getRows: async () => ({ rows: ALL }) })).toThrow("둘 중 하나만");
    expect(run({})).toThrow("자료 칸이 없습니다");
    expect(run({ getRows: "/api/rows/query" })).toThrow("함수여야 합니다");
    expect(run({ data: ALL })).toThrow("자료 칸이 없습니다");
  });

  it("마운트 뒤 자료 칸이 바뀌면 던진다", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = renderHook(
      ({ server }) => useKokoTable<Row>(server ? { getRows: async (r) => answer(r), columns } : { rows: ALL, columns }),
      { initialProps: { server: false } },
    );
    expect(() => rerender({ server: true })).toThrow(/자료 칸이 rows → getRows/);
  });

  it("remember 는 key 가 없으면 던지고, urlSync 는 key 없이 주소 파라미터 tp 를 쓴다", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useKokoTable({ rows: ALL, columns, remember: true })))
      .toThrow(/remember 는 저장할 이름이 필요합니다/);
    const { result } = renderHook(() => useKokoTable({ rows: ALL, columns, urlSync: true }));
    expect(result.current.urlSync).toBeDefined();
  });
});

describe("useKokoTable — 말하듯 적는 처음 상태와 나눠진 조작", () => {
  it("initial 의 sort · pageSize · filters 가 처음 조건이 된다", () => {
    const { result } = renderHook(
      () => useKokoTable({ rows: ALL, columns, initial: { sort: "-idx", pageSize: 2, filters: { name: "가" }, operators: { name: "equals" } } }),
    );
    expect(result.current.sort.by).toEqual(["-idx"]);
    expect(result.current.page.size).toBe(2);
    expect(result.current.filters.values).toEqual({ name: "가" });
    expect(result.current.request.columnFilterFns).toMatchObject({ name: "equals" });
    expect(result.current.rows.map((r) => r.idx)).toEqual([11]);
  });

  it("initial.filters 의 빈 값(undefined · null · \"\")은 조건으로 넣지 않는다", () => {
    const status: string | undefined = undefined;
    const { result } = renderHook(
      () => useKokoTable({ rows: ALL, columns, initial: { filters: { name: status, idx: null } } }),
    );
    expect(result.current.filters.values).toEqual({});
    expect(result.current.rows).toHaveLength(3);
    const definition = toDefinition(
      { rows: ALL, columns, initial: { filters: { name: undefined, idx: null, other: "", kept: 0 } } },
      { key: "t", source: { mode: "client", data: ALL } },
    );
    expect(definition.initial?.columnFilters).toEqual([{ id: "kept", value: 0 }]);
  });

  it("page.set · filters.set · filters.clear 가 조건을 바꾼다", async () => {
    const { result } = renderHook(() => useKokoTable({ rows: ALL, columns, apply: "instant", initial: { pageSize: 2 } }));
    expect(result.current.pageCount).toBe(2);
    act(() => result.current.page.set({ index: 1 }));
    expect(result.current.rows.map((r) => r.idx)).toEqual([13]);
    act(() => result.current.filters.set({ name: "나" }));
    await waitFor(() => expect(result.current.rows.map((r) => r.idx)).toEqual([12]));
    act(() => result.current.filters.clear());
    await waitFor(() => expect(result.current.total).toBe(3));
  });

  it("apply: button 이면 입력은 unapplied 로 남고 apply 로 걸린다", () => {
    const { result } = renderHook(() => useKokoTable({ rows: ALL, columns, apply: "button" }));
    act(() => result.current.filters.set("name", "다"));
    expect(result.current.unapplied).toBe(true);
    expect(result.current.total).toBe(3);
    act(() => result.current.apply());
    expect(result.current.total).toBe(1);
    expect(result.current.unapplied).toBe(false);
  });

  it("state · restore 로 조건을 저장했다 되돌린다", () => {
    const { result } = renderHook(() => useKokoTable({ rows: ALL, columns, apply: "instant" }));
    const saved = result.current.state;
    act(() => result.current.sort.set("-idx"));
    expect(result.current.rows[0]!.idx).toBe(13);
    act(() => result.current.restore(saved));
    expect(result.current.sort.by).toEqual([]);
  });

  it("바꾸는 함수는 렌더가 바뀌어도 같은 함수다", () => {
    const { result, rerender } = renderHook(() => useKokoTable({ rows: ALL, columns }));
    const first = result.current;
    rerender();
    expect(result.current.sort.set).toBe(first.sort.set);
    expect(result.current.filters.set).toBe(first.filters.set);
    expect(result.current.refetch).toBe(first.refetch);
  });

  it("select 를 켜면 selection 이 고른 id · 행을 보인다", () => {
    const { result } = renderHook(
      () => useKokoTable({ rows: ALL, columns, select: true, rowId: (row) => String(row.idx) }),
    );
    act(() => result.current.selection.set(["12"]));
    expect(result.current.selection.ids).toEqual(["12"]);
    expect(result.current.selection.rows.map((r) => r.name)).toEqual(["나"]);
    act(() => result.current.selection.clear());
    expect(result.current.selection.ids).toEqual([]);
  });

  it("features.page: false 면 조건에 맞는 행 전부다", () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ idx: i, name: "x" + i }));
    const { result } = renderHook(() => useKokoTable({ rows: many, columns, features: { page: false } }));
    expect(result.current.rows).toHaveLength(80);
  });
});

describe("useKokoTable — getRows 결과 꼴", () => {
  it("{ rows, total } — total 이 전체 건수, 없으면 받은 수", async () => {
    const withTotal = renderHook(() => useKokoTable<Row>({ getRows: async () => ({ rows: ALL.slice(0, 2), total: 40 }), columns }));
    await waitFor(() => expect(withTotal.result.current.rows).toHaveLength(2));
    expect(withTotal.result.current.total).toBe(40);
    const noTotal = renderHook(() => useKokoTable<Row>({ getRows: async () => ({ rows: ALL }), columns }));
    await waitFor(() => expect(noTotal.result.current.total).toBe(3));
  });

  it("계약 응답 본문 그대로도 받는다", async () => {
    const { result } = renderHook(() => useKokoTable<Row>({ getRows: async (r) => answer(r), columns }));
    await waitFor(() => expect(result.current.total).toBe(3));
  });

  it("{ groups } — 묶음 단계는 짧은 꼴, 행 단계는 { rows } 로 답해도 묶음 펼치기 · 더 보기가 돈다", async () => {
    interface Item { idx: number; name: string; region: string; amount: number }
    const itemColumns = defineColumns<Item>([
      { type: "text", key: "region", header: "지역" },
      { type: "text", key: "name", header: "이름" },
      { type: "number", key: "amount", header: "금액" },
    ]);
    const items: Item[] = [
      { idx: 1, name: "가", region: "서울", amount: 10 },
      { idx: 2, name: "나", region: "서울", amount: 20 },
      { idx: 3, name: "다", region: "부산", amount: 30 },
    ];
    const log: TableRequest[] = [];
    const getRows = async (request: TableRequest) => {
      log.push(request);
      const path = request.groupExpansion?.path ?? [];
      if (path.length === 0) {
        const regions = [...new Set(items.map((i) => i.region))];
        return {
          groups: regions.map((region) => ({
            key: "region", value: region, count: items.filter((i) => i.region === region).length,
            aggregates: { amount: { sum: items.filter((i) => i.region === region).reduce((n, i) => n + i.amount, 0) } },
          })),
          total: regions.length,
        };
      }
      const inGroup = items.filter((i) => i.region === path[0]!.value);
      const { offset = 0, limit = 100 } = request.groupExpansion!;
      return { rows: inGroup.slice(offset, offset + limit), total: inGroup.length };
    };
    const { result } = renderHook(() => useKokoTable<Item>({ getRows, columns: itemColumns, initial: { groupBy: ["region"] } }));
    await waitFor(() => expect(result.current.group.items).toHaveLength(2));
    const seoul = result.current.group.items[0]!;
    expect(seoul).toMatchObject({ type: "group", node: { groupValue: "서울", count: 2, aggregates: { amount: { sum: 30 } } } });
    expect(result.current.total).toBe(2);

    act(() => { if (seoul.type === "group") result.current.group.expand!.toggle(seoul.node.path); });
    await waitFor(() => expect(result.current.group.items.filter((i) => i.type === "leaf")).toHaveLength(2));
    expect(log.at(-1)!.groupExpansion).toMatchObject({ path: [{ key: "region", value: "서울" }], offset: 0 });
  });
});

describe("useKokoTable — searchIn", () => {
  it("요청에 searchIn 을 싣고, 글자 열이 아니면 · 빈 목록이면 던진다", async () => {
    const log: TableRequest[] = [];
    const { result } = renderHook(
      () => useKokoTable<Row>({ getRows: async (r) => { log.push(r); return answer(r); }, columns, searchIn: ["name"], initial: { search: "가" } }),
    );
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect((log[0] as TableRequest & { globalFilterFields?: string[] }).globalFilterFields).toEqual(["name"]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useKokoTable({ rows: ALL, columns, searchIn: ["idx"] })))
      .toThrow(/"idx" 는 number 열이라/);
    expect(() => renderHook(() => useKokoTable({ rows: ALL, columns, searchIn: [] })))
      .toThrow(/searchIn: \[\] 은 쓰지 않습니다/);
  });

  it("렌더마다 새 searchIn 배열이어도 요청 · 거른 행은 같은 참조다 — 효과 의존성에 넣어도 돌지 않는다", async () => {
    const server = renderHook(
      () => useKokoTable<Row>({ getRows: async (r) => answer(r), columns, searchIn: ["name"] }),
    );
    await waitFor(() => expect(server.result.current.status).toBe("ready"));
    const request = server.result.current.request;
    server.rerender();
    expect(server.result.current.request).toBe(request);
    const client = renderHook(() => useKokoTable({ rows: ALL, columns, searchIn: ["name"] }));
    const rows = client.result.current.rows;
    client.rerender();
    expect(client.result.current.rows).toBe(rows);
    expect(client.result.current.request).toBe(client.result.current.request);
  });
});

describe("useKokoTable — 앱 debounceMs", () => {
  it("입력 즉시 조회에만 싣고, 버튼 방식에는 싣지 않는다", () => {
    const definitionWith = (apply: "instant" | "button") => toDefinition({ rows: ALL, columns }, {
      key: "t", source: { mode: "client", data: ALL }, app: { debounceMs: 900, apply },
    });
    expect(definitionWith("instant").search).toEqual({ mode: "auto", debounceMs: 900 });
    expect(definitionWith("button").search).toEqual({ mode: "button" });
  });
});
