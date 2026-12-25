import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { Activity, createElement, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { defineColumns, load, type TableRequest, type TableResponse } from "kokotable";
import { KokoAppContext, type KokoAppContextValue } from "kokotable/engine";
import { runClientQuery } from "kokotable/engine";
import { useKokoTable } from "./useKokoTable";
import { toSelectionSource } from "../sources";
import { bundleOf } from "./instance";
import type { KokoTableInstance, KokoTableOptions } from "./types";
import { applyPresetState } from "../addons/preset";
import { cellText } from "../columns/cellDecor";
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

describe("선택지 load(fn) — 표마다 한 번만 부른다", () => {
  type Names = Array<{ value: string; label: string }>;
  const columnsWith = (options: ReturnType<typeof load<Names[number]>>) => defineColumns<Row>([
    { type: "number", key: "idx", header: "번호" },
    { type: "text", key: "name", header: "이름", options },
  ]);
  type Columns = ReturnType<typeof columnsWith>;
  const namesOf = async (team: string): Promise<Names> => [{ value: "가", label: `${team} 과일` }];
  const shown = (table: KokoTableInstance<Row>, value: string) => cellText(table.tanstack.getColumn("name")!.columnDef, value);
  /** 끝없이 다시 그리면 시험도 끝나지 않는다 */
  function stopAt50() {
    let renders = 0;
    return () => { if (++renders > 50) throw new Error("다시 그리기가 끝나지 않습니다"); };
  }

  it.each(["client", "server"])("열을 컴포넌트 안에서 렌더마다 만들어도 한 번만 부르고 이름이 남는다 — %s", async (mode) => {
    const fetchNames = vi.fn(namesOf);
    const count = stopAt50();
    const { result, rerender } = renderHook(() => {
      count();
      const inline = columnsWith(load(() => fetchNames("A")));
      const table = useKokoTable<Row>(mode === "client" ? { rows: ALL, columns: inline } : { getRows: async (request) => answer(request), columns: inline });
      const pivotColumn = flattenColumnDefs(bundleOf(table).definition.columns)[1]!;
      // 목록에 없는 값은 받은 뒤에 값 그대로 보인다. 마지막은 피벗이 읽는 열이다
      return [shown(table, "가"), shown(table, "나"), cellText(pivotColumn, "가")];
    });
    await waitFor(() => expect(result.current).toEqual(["A 과일", "나", "A 과일"]));
    rerender();
    expect(result.current).toEqual(["A 과일", "나", "A 과일"]);
    expect(fetchNames).toHaveBeenCalledTimes(1);
  });

  it.each<[string, (team: string, fetchNames: typeof namesOf, sameFunction: () => Promise<Names>) => Columns]>([
    ["useMemo 로 붙든 열", (team, fetchNames) => useMemo(() => columnsWith(load(() => fetchNames(team))), [team])],
    ["useMemo 로 붙든 열, 늘 같은 함수", (team, _, sameFunction) => useMemo(() => columnsWith(load(sameFunction)), [team])],
    ["useMemo 로 붙든 열, 렌더 중에 맞추는 상태", (team, fetchNames) => {
      const [saved, setSaved] = useState("");
      if (saved !== team) setSaved(team);
      return useMemo(() => columnsWith(load(() => fetchNames(team))), [team, saved]);
    }],
    ["렌더마다 만든 열, useCallback 으로 붙든 함수", (team, fetchNames) => columnsWith(load(useCallback(() => fetchNames(team), [team])))],
    ["렌더마다 만든 열, useMemo 로 붙든 load", (team, _, sameFunction) => columnsWith(useMemo(() => load(sameFunction), [team]))],
    ["붙든 열에서 렌더마다 만드는 열로", (team, fetchNames) => {
      const [kept] = useState(() => columnsWith(load(() => fetchNames("A"))));
      return team === "A" ? kept : columnsWith(load(() => fetchNames(team)));
    }],
    ["렌더마다 만드는 열에서 붙든 열로", (team, fetchNames) => {
      const [kept] = useState(() => columnsWith(load(() => fetchNames("B"))));
      return team === "B" ? kept : columnsWith(load(() => fetchNames(team)));
    }],
  ])("앱이 붙든 것이 바뀌면 새로 부르고, 받는 동안 앞의 이름을 보이지 않는다 — %s", async (_, useColumns) => {
    let team = "A";
    const fetchNames = vi.fn(namesOf);
    const sameFunction = () => fetchNames(team);
    const count = stopAt50();
    const { result, rerender } = renderHook(() => {
      count();
      return shown(useKokoTable<Row>({ rows: ALL, columns: useColumns(team, fetchNames, sameFunction) }), "가");
    });
    await waitFor(() => expect(result.current).toBe("A 과일"));
    team = "B";
    rerender();
    expect(result.current).toBe("");
    await waitFor(() => expect(result.current).toBe("B 과일"));
    expect(fetchNames.mock.calls).toEqual([["A"], ["B"]]);
  });

  it("앞서 쓰던 열로 돌아오면 다시 부른다 — 처음에 실패한 목록도 그때 온다", async () => {
    const fetchNames = vi.fn(namesOf).mockRejectedValueOnce(new Error("끊김"));
    const kept = { A: columnsWith(load(() => fetchNames("A"))), B: columnsWith(load(() => fetchNames("B"))) };
    const { result, rerender } = renderHook(({ team }: { team: "A" | "B" }) => shown(useKokoTable<Row>({ rows: ALL, columns: kept[team] }), "가"), { initialProps: { team: "A" } });
    await waitFor(() => expect(result.current).toBe("가"));
    rerender({ team: "B" });
    await waitFor(() => expect(result.current).toBe("B 과일"));
    rerender({ team: "A" });
    await waitFor(() => expect(result.current).toBe("A 과일"));
    expect(fetchNames.mock.calls).toEqual([["A"], ["B"], ["A"]]);
  });

  it("불러오는 열을 뺐다가 다시 넣어도 다시 부른다 — 처음에 실패했어도", async () => {
    const fetchNames = vi.fn(namesOf).mockRejectedValueOnce(new Error("끊김"));
    const loading = columnsWith(load(() => fetchNames("A")));
    const { result, rerender } = renderHook(({ given }: { given: typeof loading }) => shown(useKokoTable<Row>({ rows: ALL, columns: given }), "가"), { initialProps: { given: loading } });
    await waitFor(() => expect(result.current).toBe("가"));
    rerender({ given: columns });
    rerender({ given: loading });
    await waitFor(() => expect(result.current).toBe("A 과일"));
    expect(fetchNames).toHaveBeenCalledTimes(2);
  });

  it("불러오는 동안 숨었다가(<Activity>) 다시 보여도 이름이 나온다", async () => {
    let finish!: (names: Names) => void;
    const fetchNames = vi.fn(() => new Promise<Names>((done) => { finish = done; }));
    const kept = columnsWith(load(fetchNames));
    const Table = () => {
      const table = useKokoTable<Row>({ rows: ALL, columns: kept });
      // 화면의 칸처럼 열이 바뀔 때만 다시 그린다
      return useMemo(() => shown(table, "가"), [table.tanstack.options.columns]);
    };
    const at = (mode: "visible" | "hidden") => createElement(Activity, { mode, children: createElement(Table) });
    const { container, rerender } = render(at("visible"));
    rerender(at("hidden"));
    await act(async () => finish(await namesOf("A")));
    rerender(at("visible"));
    await waitFor(() => expect(container.textContent).toBe("A 과일"));
    expect(fetchNames).toHaveBeenCalledTimes(1);
  });

  it.each(["client", "server"])("머리 묶음(tanstack.columns)에 같은 열을 넣어도 칸에 이름이 보인다 — %s", async (mode) => {
    const fetchNames = vi.fn(namesOf);
    const count = stopAt50();
    const { result } = renderHook(() => {
      count();
      const inline = columnsWith(load(() => fetchNames("A")));
      const tanstack = { columns: [{ id: "group", header: "묶음", columns: inline }] } as KokoTableOptions<Row>["tanstack"];
      return shown(useKokoTable<Row>(mode === "client" ? { rows: ALL, columns: inline, tanstack } : { getRows: async (request) => answer(request), columns: inline, tanstack }), "가");
    });
    await waitFor(() => expect(result.current).toBe("A 과일"));
    expect(fetchNames).toHaveBeenCalledTimes(1);
  });

  it("한 컴포넌트의 표 둘 가운데 하나가 다른 표의 선택지를 기다려 열을 더해도 그리기가 끝난다", async () => {
    const fetchNames = vi.fn(namesOf);
    const count = stopAt50();
    const { result } = renderHook(() => {
      count();
      const first = useKokoTable<Row>({ rows: ALL, columns: columnsWith(load(() => fetchNames("A"))) });
      const ready = shown(first, "가") === "A 과일";
      return [first, useKokoTable<Row>({ rows: ALL, columns: ready ? columnsWith(load(() => fetchNames("B"))) : columns })].map((table) => shown(table, "가"));
    });
    await waitFor(() => expect(result.current).toEqual(["A 과일", "B 과일"]));
    expect(fetchNames.mock.calls).toEqual([["A"], ["B"]]);
  });

  it("그리자마자 열이 바뀌면 나중 것을 부른다", async () => {
    const fetchNames = vi.fn(namesOf);
    const { result } = renderHook(() => {
      const [team, setTeam] = useState("A");
      useEffect(() => setTeam("B"), []);
      const table = useKokoTable<Row>({ rows: ALL, columns: useMemo(() => columnsWith(load(() => fetchNames(team))), [team]) });
      return shown(table, "가");
    });
    await waitFor(() => expect(result.current).toBe("B 과일"));
    expect(fetchNames.mock.calls).toEqual([["B"]]);
  });

  it("그리자마자 열이 몇 번이고 바뀌어도 마지막 것을 부른다 — 앞의 목록이 오지 않아도", async () => {
    const fetchNames = vi.fn((team: string) => (team === "4" ? namesOf(team) : new Promise<Names>(() => {})));
    const { result } = renderHook(() => {
      const [team, setTeam] = useState(1);
      useEffect(() => { if (team < 4) setTeam(team + 1); }, [team]);
      const table = useKokoTable<Row>({ rows: ALL, columns: useMemo(() => columnsWith(load(() => fetchNames(String(team)))), [team]) });
      return shown(table, "가");
    });
    await waitFor(() => expect(result.current).toBe("4 과일"));
  });

  it("렌더마다 만든 열을 자식의 표와 같이 써도 부르기가 끝나고 둘 다 이름이 보인다", async () => {
    const fetchNames = vi.fn(namesOf);
    const count = stopAt50();
    const Child = ({ columns: given }: { columns: Columns }) => shown(useKokoTable<Row>({ rows: ALL, columns: given }), "가");
    function Parent() {
      count();
      const inline = columnsWith(load(() => fetchNames("A")));
      return [shown(useKokoTable<Row>({ rows: ALL, columns: inline }), "가"), createElement(Child, { key: "child", columns: inline })];
    }
    const { container } = render(createElement(Parent));
    await waitFor(() => expect(container.textContent).toBe("A 과일A 과일"));
    expect(fetchNames.mock.calls.length).toBeLessThan(5);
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

  it("getRows 가 200 으로 온 오류 본문을 돌려주면 '자료 없음' 이 아니라 오류고, refetch 로 되살아난다", async () => {
    let body: unknown = { error: "권한이 없습니다" };
    const { result } = renderHook(() => useKokoTable<Row>({ getRows: async () => body as { rows: Row[] }, columns }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.error?.message).toContain("getRows 의 결과를 읽을 수 없습니다");
    body = { rows: ALL };
    await act(async () => { await result.current.refetch(); });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.rows).toHaveLength(3);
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

  it("앱이 넘긴 전체 자료에서 지워진 행은 다른 쪽에서 골랐어도 선택과 일괄 작업에서 빠진다", () => {
    const { result, rerender } = renderHook(
      ({ rows }: { rows: Row[] | undefined }) => useKokoTable<Row>({ rows, columns, select: true, initial: { pageSize: 1 } }),
      { initialProps: { rows: ALL as Row[] | undefined } },
    );
    act(() => result.current.selection.set(["11"]));
    act(() => result.current.page.set({ index: 1 }));
    // 다른 쪽 · 거른 행은 자료에 있으므로 선택에 남는다
    act(() => result.current.selection.set(["11", "12", "없던 id"]));
    act(() => result.current.filters.set({ name: "다" }));
    const picked = () => toSelectionSource<Row>(result.current.tanstack).getSelectedRows().map((row) => row.idx);
    expect(picked()).toEqual([11, 12]);
    // 다시 받는 동안(rows 가 undefined)은 지워진 것이 아니다
    rerender({ rows: undefined });
    expect(result.current.selection.ids).toEqual(["11", "12", "없던 id"]);
    rerender({ rows: ALL.slice(1).map((row) => ({ ...row })) });
    expect(result.current.selection.ids).toEqual(["12", "없던 id"]);
    expect(picked()).toEqual([12]);
    rerender({ rows: [] });
    expect(result.current.selection.ids).toEqual(["없던 id"]);
    expect(picked()).toEqual([]);
  });

  it("접은 행을 빼고 넘기는 표는 exists 가 참인 행을 고른 채로 두고, 정말 없어진 행만 뺀다", () => {
    let all = new Set(["11", "12", "13"]);
    const { result, rerender } = renderHook(({ rows }) => useKokoTable<Row>({
      rows, columns, select: { exists: (id) => all.has(id) },
    }), { initialProps: { rows: ALL } });
    act(() => result.current.selection.set(["11", "12"]));
    rerender({ rows: ALL.slice(0, 1) });
    expect(result.current.selection.ids).toEqual(["11", "12"]);
    // 접힌 채로 없어져도 뺀다
    all = new Set(["11", "13"]);
    rerender({ rows: ALL.slice(0, 1).map((row) => ({ ...row })) });
    expect(result.current.selection.ids).toEqual(["11"]);
  });

  it("보이는 행 배열이 그대로여도 exists 의 답이 바뀌면 없어진 행을 뺀다", () => {
    const shown = ALL.slice(0, 1);
    const { result, rerender } = renderHook(({ rows, all }) => useKokoTable<Row>({
      rows, columns, select: { exists: (id) => all.includes(id) },
    }), { initialProps: { rows: ALL, all: ["11", "12"] } });
    act(() => result.current.selection.set(["11", "12"]));
    rerender({ rows: shown, all: ["11", "12"] });
    expect(result.current.selection.ids).toEqual(["11", "12"]);
    rerender({ rows: shown, all: ["11"] });
    expect(result.current.selection.ids).toEqual(["11"]);
  });

  it("선택을 잠시 끈 동안 비운 자료로는 선택을 풀지 않고, 다시 켰을 때 없어진 행만 뺀다", () => {
    const { result, rerender } = renderHook(({ rows, on }) => useKokoTable<Row>({
      rows, columns, select: on, tanstack: { enableSorting: true },
    }), { initialProps: { rows: ALL, on: true } });
    act(() => result.current.selection.set(["11", "12"]));
    rerender({ rows: [], on: false });
    expect(result.current.selection.ids).toEqual(["11", "12"]);
    rerender({ rows: ALL.slice(1), on: true });
    expect(result.current.selection.ids).toEqual(["12"]);
  });

  it("지워진 하위 행도 선택에서 빠진다", () => {
    type Tree = Row & { children?: Row[] };
    const tree = (children: Row[]): Tree[] => [{ idx: 1, name: "부모", children }];
    const { result, rerender } = renderHook(({ rows }) => useKokoTable<Tree>({
      rows, columns: columns as never, select: true, tanstack: { getSubRows: (row) => row.children as Tree[] | undefined },
    }), { initialProps: { rows: tree([ALL[0]!, ALL[1]!]) } });
    act(() => result.current.selection.set(["11", "12"]));
    rerender({ rows: tree([ALL[1]!]) });
    expect(result.current.selection.ids).toEqual(["12"]);
  });

  it("행 id 를 지금 배열의 자리로 찾는 표도, id 없는 행이 섞인 표도 지워진 행을 뺀다", () => {
    const byPlace = renderHook(({ rows }) => useKokoTable<Row>({
      rows, columns, select: true, rowId: (_row, index) => rows[index]!.name,
    }), { initialProps: { rows: ALL } });
    act(() => byPlace.result.current.selection.set(["가", "다"]));
    byPlace.rerender({ rows: ALL.slice(0, 2) });
    expect(byPlace.result.current.selection.ids).toEqual(["가"]);

    const noId = { name: "번호 없음" } as Row;
    const mixed = renderHook(({ rows }) => useKokoTable<Row>({ rows, columns, select: true }), { initialProps: { rows: [...ALL, noId] } });
    act(() => mixed.result.current.selection.set(["11", "12"]));
    mixed.rerender({ rows: [...ALL.slice(1), noId] });
    expect(mixed.result.current.selection.ids).toEqual(["12"]);
  });

  it("고른 행이 지워지면 앱이 쥔 선택(selected)에도 알린다", () => {
    const changed: string[][] = [];
    const { rerender } = renderHook(({ rows }) => useKokoTable<Row>({
      rows, columns, select: { selected: ["11", "12"], onSelectedChange: (ids) => { changed.push(ids); } },
    }), { initialProps: { rows: ALL } });
    rerender({ rows: ALL.slice(1) });
    expect(changed).toEqual([["12"]]);
  });

  it("features.page: false 면 조건에 맞는 행 전부다", () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ idx: i, name: "x" + i }));
    const { result } = renderHook(() => useKokoTable({ rows: many, columns, features: { page: false } }));
    expect(result.current.rows).toHaveLength(80);
  });
});

describe("useKokoTable — 정한 순서로 정렬", () => {
  type Order = { idx: number; status: string };
  const ORDER: Record<string, number> = { 대기: 0, 진행: 1, 완료: 2 };
  const rows: Order[] = ["완료", "보류", "대기", "진행", "완료", "대기"].map((status, idx) => ({ idx, status }));
  // 정렬 안내서의 예와 같은 선언
  const ordered = defineColumns<Order>([
    { type: "text", key: "status", header: "상태", group: true, sort: { expandsTo: ["status_order"] } },
    { type: "number", id: "status_order", header: "상태 순서", hidden: "always", filter: false,
      value: (row) => ORDER[row.status] ?? null },
  ]);

  it("순서를 계산하는 숨긴 열로 정렬하고, 목록에 없는 값은 맨 뒤다", () => {
    const { result } = renderHook(() => useKokoTable({ rows, columns: ordered, initial: { sort: "status" } }));
    expect(result.current.rows.map((row) => row.status)).toEqual(["대기", "대기", "진행", "완료", "완료", "보류"]);
    act(() => result.current.sort.set("-status"));
    expect(result.current.rows.map((row) => row.status)).toEqual(["완료", "완료", "진행", "대기", "대기", "보류"]);
    expect(result.current.request.sorting).toEqual([{ id: "status_order", desc: true }]);
    expect(result.current.sort.by).toEqual(["-status"]);
  });

  it("그룹의 순서는 값의 순서 그대로다", () => {
    const { result } = renderHook(() => useKokoTable({ rows, columns: ordered, initial: { sort: "status", groupBy: ["status"] } }));
    expect(result.current.group.items.map((item) => item.type === "group" && item.node.path[0]!.value)).toEqual(["대기", "보류", "완료", "진행"]);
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
