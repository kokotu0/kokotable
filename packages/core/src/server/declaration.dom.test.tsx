// 선언의 표 옵션 · 표 객체 규칙 — 열 pin · 처음 식 열 · 이전 행 유지 ·
// 연산자 맵 · cellErrors · select.actions(rows, table) · initial.expand 깊이 · usePivot
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, isValidElement, type ReactNode } from "react";
import { conditions, defineColumns, invalidateTables, load, type KokoTableInstance, type PivotSpec, type TableConditions, type TableRequest, type TableResponse } from "kokotable";
import { KokoAppContext, type FlatItem, type KokoAppContextValue } from "kokotable/engine";
import { decodePivotView, encodePivotView, runClientPivot, runClientQuery } from "kokotable/engine";
import { useKokoTable } from "../options/useKokoTable";
import { usePivot } from "../pivot/usePivot";
import { bundleOf } from "../options/instance";
import { toDefinition } from "../options/normalize";
import { notifyRowEdited } from "../client/rowEdits";
import type { ServerPivotLongResponse } from "../pivot/serverPivot";

interface Row { idx: number; kind: string; name: string; amount: number }

const columns = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호", pin: "right" },
  { type: "text", key: "kind", header: "종류" },
  { type: "text", key: "name", header: "이름", pin: "left" },
  { type: "number", key: "amount", header: "금액" },
]);

const ALL: Row[] = [
  { idx: 1, kind: "가", name: "a", amount: 10 },
  { idx: 2, kind: "가", name: "b", amount: 20 },
  { idx: 3, kind: "나", name: "a", amount: 30 },
  { idx: 4, kind: "나", name: "c", amount: 40 },
];

/** 같은 행으로 서버처럼 답한다 — 묶었으면 `groupExpansion.path` 깊이마다 묶음 노드, 끝 깊이면 행 */
function answer(request: TableRequest): TableResponse<Row> {
  const grouping = request.grouping ?? [];
  const expansion = request.groupExpansion;
  if (!grouping.length || !expansion) {
    const result = runClientQuery(ALL, columns, request);
    return { data: result.rows, meta: { total_count: result.total }, groups: null };
  }
  const within = ALL.filter((row) => expansion.path.every((step) => String(row[step.key as keyof Row]) === String(step.value)));
  const depth = expansion.path.length;
  if (depth === grouping.length) return { data: within, meta: { total_count: within.length }, groups: null };
  const key = grouping[depth]!;
  const values = [...new Set(within.map((row) => String(row[key as keyof Row])))].sort();
  return {
    data: [], meta: { total_count: values.length },
    groups: { nodes: values.map((value) => ({
      group_key: key, group_value: value, count: within.filter((row) => String(row[key as keyof Row]) === value).length, aggregates: {},
    })) },
  } as TableResponse<Row>;
}

function wrapper(app?: KokoAppContextValue) {
  return ({ children }: { children: ReactNode }) => (app ? createElement(KokoAppContext.Provider, { value: app }, children) : children);
}

const serverFn = async (request: TableRequest) => answer(request);

describe("열 pin — 처음 열 고정", () => {
  it("두 모드 모두 열의 pin 을 선언 순서대로 모은다", async () => {
    const client = renderHook(() => useKokoTable({ rows: ALL, columns }));
    const server = renderHook(() => useKokoTable<Row>({ getRows: serverFn, columns }));
    await waitFor(() => expect(server.result.current.status).toBe("ready"));
    for (const table of [client.result.current, server.result.current]) {
      expect(table.tanstack.getState().columnPinning).toEqual({ left: ["name"], right: ["idx"] });
    }
    // 처음으로 되돌리면 열의 pin 으로 돌아간다
    act(() => client.result.current.tanstack.setColumnPinning({ left: [], right: [] }));
    act(() => client.result.current.tanstack.resetColumnPinning());
    expect(client.result.current.tanstack.getState().columnPinning).toEqual({ left: ["name"], right: ["idx"] });
  });

  it("tanstack.initialState.columnPinning 을 주면 그쪽이 이긴다", () => {
    const { result } = renderHook(
      () => useKokoTable({ rows: ALL, columns, tanstack: { initialState: { columnPinning: { left: ["kind"] } } } }),
    );
    expect(result.current.tanstack.getState().columnPinning).toEqual({ left: ["kind"] });
  });
});

describe("initial.formulaColumns — 처음 식 열", () => {
  it("순서대로 vc_1 · vc_2 자리에 놓여 첫 요청부터 실리고, 한 번만 부른다", async () => {
    const log: TableRequest[] = [];
    const { result } = renderHook(() => useKokoTable<Row>({
      getRows: async (request) => { log.push(request); return answer(request); },
      columns, formulaColumns: true,
      initial: { formulaColumns: [{ name: "두 배", expr: "{amount} * 2", type: "number" }, { name: "번호", expr: "{idx}" }] },
    }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(log).toHaveLength(1);
    expect(log[0]!.virtualColumns).toEqual({ vc_1: { expr: "{amount} * 2", type: "number" }, vc_2: { expr: "{idx}" } });
    expect((result.current.state as Record<string, unknown>).virtualColumnNames).toEqual({ vc_1: "두 배", vc_2: "번호" });
  });

  it("클라이언트 모드에도 싣는다 — 엔진이 같은 뜻으로 계산한다", () => {
    const definition = toDefinition({ rows: ALL, columns, initial: { formulaColumns: [{ name: "x", expr: "{idx}" }] } }, {
      key: "t", source: { mode: "client", data: ALL },
    });
    expect(definition.initial?.virtualColumns).toEqual({ vc_1: { expr: "{idx}" } });
    expect(definition.initial?.virtualColumnNames).toEqual({ vc_1: "x" });
  });
});

describe("서버 모드 이전 행 유지 — 조건이 바뀔 때만", () => {
  it("요청이 바뀌면 행을 둔 채 refreshing, 표 key 가 바뀌면 비운 채 loading", async () => {
    const pending: Array<() => void> = [];
    const getRows = (request: TableRequest) => new Promise<TableResponse<Row>>((resolve) => pending.push(() => resolve(answer(request))));
    const { result, rerender } = renderHook(
      ({ branch }) => useKokoTable<Row>({ getRows, key: branch, columns }),
      { initialProps: { branch: "a" } },
    );
    await waitFor(() => expect(pending).toHaveLength(1));
    act(() => pending.shift()!());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.rows).toHaveLength(4);

    act(() => result.current.sort.set("-idx"));
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(result.current.status).toBe("refreshing");
    expect(result.current.rows).toHaveLength(4);
    act(() => pending.shift()!());
    await waitFor(() => expect(result.current.status).toBe("ready"));

    rerender({ branch: "b" });
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(result.current.status).toBe("loading");
    expect(result.current.rows).toEqual([]);
    act(() => pending.shift()!());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.rows).toHaveLength(4);
  });
});

describe("filters.operators — 기본과 다른 것만", () => {
  it("처음엔 비고, 바꾼 연산자만 남으며 initial.operators 에 그대로 돌려줄 수 있다", () => {
    const { result } = renderHook(() => useKokoTable({ rows: ALL, columns }));
    expect(result.current.filters.operators).toEqual({});
    act(() => result.current.filters.set("name", "a", "equals"));
    expect(result.current.filters.operators).toEqual({ name: "equals" });

    const again = renderHook(() => useKokoTable({ rows: ALL, columns, initial: { operators: { name: "equals" } } }));
    expect(again.result.current.filters.operators).toEqual({ name: "equals" });
  });
});

describe("cellErrors — 행 id → 열 id → 문구", () => {
  it("안쪽 칸 오류({ message })로 바뀌고, 같은 객체면 같은 결과다", () => {
    const cellErrors = { "2": { amount: "금액 오류" } };
    const make = () => toDefinition({ rows: ALL, columns, cellErrors }, { key: "t", source: { mode: "client", data: ALL } });
    expect(make().fieldErrors).toEqual({ "2": { amount: { message: "금액 오류" } } });
    expect(make().fieldErrors).toBe(make().fieldErrors);
  });
});

describe("select.actions — 고른 행과 표 객체", () => {
  it("일괄 작업은 둘째 인자로 그 표 객체를 받는다", () => {
    let seen: { rows: Row[]; table: KokoTableInstance<Row> } | undefined;
    const { result } = renderHook(() => useKokoTable({
      rows: ALL, columns, rowId: (row) => String(row.idx),
      select: { actions: (rows, table) => { seen = { rows, table }; return null; } },
    }));
    const select = bundleOf(result.current).definition.row?.select;
    if (typeof select !== "object" || !select.actions) throw new Error("select.actions 가 없다");
    const node = select.actions([ALL[0]!]);
    expect(node === null || isValidElement(node)).toBe(true);
    expect(seen!.rows).toEqual([ALL[0]]);
    expect(seen!.table).toBe(result.current);
  });
});

describe("initial.expand — 두 모드 같은 깊이", () => {
  const groups = (items: ReadonlyArray<FlatItem<Row>>) => items.map((item) =>
    item.type === "group" ? `${item.depth}:${item.node.path.map((step) => step.value).join("/")}` : item.type);

  it("expand: 1 이면 맨 위 묶음만 펼쳐 둘째 묶음까지 보이고 행은 접혀 있다", async () => {
    const options = { columns, initial: { groupBy: ["kind", "name"], expand: 1 } } as const;
    const client = renderHook(() => useKokoTable({ rows: ALL, ...options }));
    const server = renderHook(() => useKokoTable<Row>({ getRows: serverFn, ...options }));
    const expected = ["0:가", "1:가/a", "1:가/b", "0:나", "1:나/a", "1:나/c"];
    expect(groups(client.result.current.group.items)).toEqual(expected);
    await waitFor(() => expect(groups(server.result.current.group.items)).toEqual(expected));
  });
});

describe("usePivot — 표와 같은 조건의 교차표", () => {
  const spec: PivotSpec = { axes: [[{ source: "kind" }], [{ source: "name" }]], values: [{ agg: "SUM", source: "amount" }] };

  it("원본 조건까지 여덟 단계인 합계만 열 수 있다", async () => {
    const stage = { columnFilters: [{ id: "kind", value: "가" }], columnFilterFns: { kind: "equals" } };
    const { result } = renderHook(() => usePivot(useKokoTable({ rows: ALL, columns,
      initial: { filterStages: Array(7).fill(stage) } }), spec));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.cellFilter("가", "a")).toBeNull();
    expect(result.current.cellFilter("가", null)).toHaveLength(1);
  });

  it("클라이언트 모드는 조건에 맞는 전체 행을 브라우저가 센다", async () => {
    const { result } = renderHook(() => {
      const table = useKokoTable({ rows: ALL, columns, initial: { pageSize: 1, filters: { kind: ["가"] } } });
      return usePivot(table, spec);
    });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.result).toEqual(runClientPivot(ALL.filter((row) => row.kind === "가"), spec, { columns }));
  });

  it("차트는 같은 결과에서도 축과 종류별로 따로 기억한다", async () => {
    const { result } = renderHook(() => usePivot(useKokoTable({ rows: ALL, columns }), spec));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const { chart } = result.current;
    const first = chart();
    expect(first?.x.axis).toBe("rows");
    expect(chart(undefined, { mark: "line" })).toMatchObject({ mark: "line", x: { axis: "rows" } });
    expect(chart(undefined, { mark: "line", x: "columns" })).toMatchObject({ mark: "line", x: { axis: "columns" } });
    expect(chart(undefined, { x: "rows" })).toBe(first);
  });

  it("서버 모드는 getPivot 에 { request: 조건, spec } 을 넘기고 긴 꼴 응답을 편다", async () => {
    const posts: Array<{ url: string; body: { request: Record<string, unknown>; spec: PivotSpec } }> = [];
    const long: ServerPivotLongResponse = {
      dimensions: [
        { source: "kind", label: "종류", values: [{ raw: "가", label: "가" }] },
        { source: "name", label: "이름", values: [{ raw: "a", label: "a" }] },
      ],
      values_meta: [{ source: "amount", label: "금액" }],
      facts: [{ dim_values: { kind: "가", name: "a" }, values: { "amount@@SUM": 10 } }],
    };
    const fetchImpl = (async (url: string, init: RequestInit) => {
      posts.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(long), { status: 200 });
    }) as unknown as typeof fetch;
    const { result } = renderHook(() => {
      const table = useKokoTable<Row>({ getRows: serverFn, columns, initial: { sort: "-idx", page: 0 } });
      return usePivot(table, spec, {
        getPivot: (body, { signal }) => fetchImpl("/api/rows/pivot", { method: "POST", body: JSON.stringify(body), signal }).then((r) => r.json()),
      });
    }, { wrapper: wrapper({ fetch: fetchImpl }) });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(posts).toHaveLength(1);
    expect(posts[0]!.url).toBe("/api/rows/pivot");
    expect(posts[0]!.body.spec).toEqual(spec);
    // 쪽 · 정렬은 싣지 않는다 — 조건만
    expect(posts[0]!.body.request).not.toHaveProperty("sorting");
    expect(posts[0]!.body.request).not.toHaveProperty("pagination");
    expect(result.current.result?.grandTotal.amount_SUM).toBe(10);
  });

  it("깊이 — 단계 이름을 주고, setDepth 로 줄이면 그 깊이로 다시 센다. 서버에는 자른 축이 실린다", async () => {
    const deep: PivotSpec = { ...spec, axes: [[{ source: "kind" }, { source: "name" }], [{ source: "idx", transform: "none" }]] };
    const { result } = renderHook(() => usePivot(useKokoTable({ rows: ALL, columns }), deep));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.levels).toEqual({ rows: ["종류", "이름"], columns: ["번호"] });
    expect(result.current.depth).toEqual({ rows: 2, columns: 1 });
    expect(result.current.result!.rows[0]!.children).toBeDefined();
    act(() => result.current.setDepth({ rows: 1 }));
    await waitFor(() => expect(result.current.result!.rows[0]!.children).toBeUndefined());
    expect(result.current.depth).toEqual({ rows: 1, columns: 1 });

    const posts: PivotSpec[] = [];
    const server = renderHook(() => usePivot(useKokoTable<Row>({ getRows: serverFn, columns }), { ...deep, depth: { rows: 1 } }, {
      getPivot: async (body) => { posts.push(body.spec); return { dimensions: [], values_meta: [], facts: [] }; },
    }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]!.axes[0]).toEqual([{ source: "kind" }]);
    expect(posts[0]).not.toHaveProperty("depth");
    expect(server.result.current.depth.rows).toBe(1);
  });

  it("들어가기 — setPath 로 갈래에 들어가면 그 행만 세고 깊이가 한 단계 깊어진다. 경로보다 얕은 깊이를 고르면 거슬러 오른다. 서버에는 경로를 싣지 않는다", async () => {
    const deep: PivotSpec = { ...spec, axes: [[{ source: "kind" }, { source: "name" }], [{ source: "idx", transform: "none" }]], depth: { rows: 1 } };
    const { result } = renderHook(() => usePivot(useKokoTable({ rows: ALL, columns }), deep));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    act(() => result.current.setPath("rows", [{ value: "가", label: "가" }]));
    await waitFor(() => expect(result.current.path.rows).toEqual([{ value: "가", label: "가" }]));
    expect(result.current.depth.rows).toBe(2);
    await waitFor(() => expect(result.current.result!.rows.map((r) => r.value)).toEqual([...new Set(ALL.filter((r) => r.kind === "가").map((r) => r.name))].sort()));
    act(() => result.current.setDepth({ rows: 1 }));
    await waitFor(() => expect(result.current.path.rows).toEqual([]));
    expect(result.current.depth.rows).toBe(1);

    const posts: PivotSpec[] = [];
    renderHook(() => usePivot(useKokoTable<Row>({ getRows: serverFn, columns }), { ...deep, path: { rows: ["가"] } }, {
      getPivot: async (body) => { posts.push(body.spec); return { dimensions: [], values_meta: [], facts: [] }; },
    }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]!.axes[0]).toEqual([{ source: "kind" }, { source: "name" }]);
    expect(posts[0]).not.toHaveProperty("path");
  });

  it("링크 — 표 정의에 urlSync 가 켜져 있으면 바꾼 깊이 · 갈래를 pv 로 쓰고, 그 링크로 열면 같은 보기로 시작한다", async () => {
    const deep: PivotSpec = { ...spec, axes: [[{ source: "kind" }, { source: "name" }], [{ source: "idx", transform: "none" }]], depth: { rows: 1 } };
    window.history.replaceState(null, "", "/");
    const first = renderHook(() => usePivot(useKokoTable({ rows: ALL, columns, urlSync: true }), deep));
    await waitFor(() => expect(first.result.current.status).toBe("ready"));
    // 처음 보기(명세 그대로)는 싣지 않는다
    expect(new URLSearchParams(window.location.search).get("pv")).toBeNull();
    act(() => first.result.current.setPath("rows", [{ value: "가", label: "가" }]));
    await waitFor(() => expect(decodePivotView(new URLSearchParams(window.location.search).get("pv") ?? "")?.path.rows)
      .toEqual([{ value: "가", label: "가" }]));
    first.unmount();

    // 같은 링크로 다시 열기
    const again = renderHook(() => usePivot(useKokoTable({ rows: ALL, columns, urlSync: true }), deep));
    expect(again.result.current.path.rows).toEqual([{ value: "가", label: "가" }]);
    expect(again.result.current.depth.rows).toBe(2);
    again.unmount();

    // urlSync 가 없으면 주소를 읽지도 쓰지도 않는다
    const off = renderHook(() => usePivot(useKokoTable({ rows: ALL, columns }), deep));
    expect(off.result.current.path.rows).toEqual([]);
    off.unmount();
    // 망가진 링크는 버린다
    expect(decodePivotView("@@@")).toBeUndefined();
    const b64 = (v: unknown) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(v))));
    expect(decodePivotView(b64({ r: -1, pr: [[{ x: 1 }, "x"], ["가", "가"]] }))).toEqual({ depth: {}, path: { rows: [], columns: [] } }); // 틀린 첫 단계에서 끊는다
    window.history.replaceState(null, "", "/");
  });

  it("새 갈래를 세는 동안 — 경로 · 칸 조건은 보이는 (앞) 결과의 것이다", async () => {
    // 서버 모드: 답을 붙잡아 두고 그 사이를 본다
    const deep: PivotSpec = { ...spec, axes: [[{ source: "kind" }, { source: "name" }], [{ source: "idx", transform: "none" }]], depth: { rows: 1 } };
    const longOf = (rows: Row[]): ServerPivotLongResponse => ({
      dimensions: (["kind", "name", "idx"] as const).map((d) => ({ source: d, label: d, values: [...new Set(rows.map((r) => r[d]))].map((v) => ({ raw: v, label: String(v) })) })),
      values_meta: [],
      facts: rows.map((r) => ({ dim_values: { kind: r.kind, name: r.name, idx: r.idx }, values: { "amount@@SUM": r.amount } })),
    });
    let release: (() => void) | undefined;
    const { result } = renderHook(() => usePivot(useKokoTable<Row>({ getRows: serverFn, columns }), deep, {
      getPivot: async () => {
        if (release === undefined) return longOf(ALL);
        await new Promise<void>((resolve) => { release = resolve; });
        return longOf(ALL);
      },
    }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    release = () => {};
    act(() => result.current.setPath("rows", [{ value: "가", label: "가" }]));
    await waitFor(() => expect(result.current.status).toBe("refreshing"));
    // 아직 앞 결과(종류 행)가 보인다 — 경로도 앞 것이고, '나' 칸 조건은 kind=나 하나뿐(kind=가 ∧ name=나 가 아니다)
    expect(result.current.path.rows).toEqual([]);
    const stages = result.current.cellFilter("나", null)!;
    expect(stages.flatMap((stage) => stage.columnFilters)).toEqual([{ id: "kind", value: "나" }]);
    act(() => release!());
    await waitFor(() => expect(result.current.path.rows).toEqual([{ value: "가", label: "가" }]));
  });

  it("'전체' 로 돌아오면 고른 깊이로 — 들어가며 깊어진 깊이를 남기지 않는다", async () => {
    const deep: PivotSpec = { ...spec, axes: [[{ source: "kind" }, { source: "name" }], [{ source: "idx", transform: "none" }]], depth: { rows: 1 } };
    const { result } = renderHook(() => usePivot(useKokoTable({ rows: ALL, columns }), deep));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    act(() => result.current.setPath("rows", [{ value: "가", label: "가" }]));
    await waitFor(() => expect(result.current.depth.rows).toBe(2));
    act(() => result.current.setPath("rows", []));
    await waitFor(() => expect(result.current.depth.rows).toBe(1));
  });

  it("링크의 축 지문이 다르거나 usePivot urlSync: false 면 링크를 쓰지 않고, 이름은 값으로 다시 만든다", async () => {
    const deep: PivotSpec = { ...spec, axes: [[{ source: "kind" }, { source: "name" }], [{ source: "idx", transform: "none" }]], depth: { rows: 1 } };
    window.history.replaceState(null, "", "/");
    const first = renderHook(() => usePivot(useKokoTable({ rows: ALL, columns, urlSync: true }), deep));
    await waitFor(() => expect(first.result.current.status).toBe("ready"));
    act(() => first.result.current.setPath("rows", [{ value: "가", label: "가" }]));
    await waitFor(() => expect(new URLSearchParams(window.location.search).get("pv")).not.toBeNull());
    first.unmount();
    // 이름을 바꾼 링크 — '가' 값에 '나' 이름
    const linked = decodePivotView(new URLSearchParams(window.location.search).get("pv")!)!;
    window.history.replaceState(null, "", `/?pv=${encodePivotView({ ...linked, path: { rows: [{ value: "가", label: "나" }], columns: [] } })}`);
    const same = renderHook(() => usePivot(useKokoTable({ rows: ALL, columns, urlSync: true }), deep));
    expect(same.result.current.path.rows).toEqual([{ value: "가", label: "가" }]);
    same.unmount();
    // 다른 축의 피벗 — 같은 링크를 쓰지 않는다
    const other: PivotSpec = { ...deep, axes: [[{ source: "name" }, { source: "kind" }], deep.axes[1]] };
    const otherHook = renderHook(() => usePivot(useKokoTable({ rows: ALL, columns, urlSync: true }), other));
    expect(otherHook.result.current.path.rows).toEqual([]);
    otherHook.unmount();
    // 끈 피벗
    const off = renderHook(() => usePivot(useKokoTable({ rows: ALL, columns, urlSync: true }), deep, { urlSync: false }));
    expect(off.result.current.path.rows).toEqual([]);
    off.unmount();
    window.history.replaceState(null, "", "/");
  });

  /** 종류 하나 · 이름 하나인 서버 응답 — 합계가 `amount` 다 */
  const longOf = (amount: number, kind = "가"): ServerPivotLongResponse => ({
    dimensions: [
      { source: "kind", label: "종류", values: [{ raw: kind, label: kind }] },
      { source: "name", label: "이름", values: [{ raw: "a", label: "a" }] },
    ],
    values_meta: [],
    facts: [{ dim_values: { kind, name: "a" }, values: { "amount@@SUM": amount } }],
  });

  it("클라이언트 모드는 행이 바뀌면 다시 센다 — 새 rows 배열, 제자리에서 고친 칸", async () => {
    const { result, rerender } = renderHook(
      ({ rows }) => usePivot(useKokoTable({ rows, columns }), spec), { initialProps: { rows: ALL as Row[] | undefined } },
    );
    const total = () => result.current.result?.grandTotal.amount_SUM;
    await waitFor(() => expect(total()).toBe(100));
    const rows = [{ ...ALL[0]!, amount: 1000 }, ...ALL.slice(1)];
    rerender({ rows });
    await waitFor(() => expect(total()).toBe(1090));
    // 저장 콜백 없는 편집 — 배열은 그대로고 행만 고쳐진다
    act(() => {
      rows[0]!.amount = 5;
      notifyRowEdited(rows[0]!);
    });
    await waitFor(() => expect(total()).toBe(95));
    expect(result.current.status).toBe("ready");
    // 앱이 새 행을 받는 동안 — 앞 결과를 두되 다 센 것으로 보이지 않는다
    rerender({ rows: undefined });
    expect(result.current.status).toBe("refreshing");
    expect(total()).toBe(95);
  });

  it("조건이 틀려 표가 실패하면 피벗도 오류로 알린다 — 앞 조건의 합계를 다 센 것으로 두지 않는다", async () => {
    const { result } = renderHook(() => {
      const table = useKokoTable({ rows: ALL, columns });
      return { table, pivot: usePivot(table, spec) };
    });
    await waitFor(() => expect(result.current.pivot.status).toBe("ready"));
    act(() => { result.current.table.filters.set("kind", "가 ∨ "); result.current.table.apply(); });
    expect(result.current.table.status).toBe("error");
    await waitFor(() => expect(result.current.pivot).toMatchObject({ status: "error", error: result.current.table.error, result: { grandTotal: { amount_SUM: 100 } } }));
    act(() => { result.current.table.filters.set("kind", "가"); result.current.table.apply(); });
    await waitFor(() => expect(result.current.pivot).toMatchObject({ status: "ready", result: { grandTotal: { amount_SUM: 30 } } }));
  });

  it("rows 를 렌더마다 새로 만들어도 다시 그리기를 되풀이하지 않는다", async () => {
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return usePivot(useKokoTable({ rows: ALL.map((row) => ({ ...row })), columns }), spec);
    });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const settled = renders;
    await act(() => new Promise((resolve) => { setTimeout(resolve, 50); }));
    expect(renders).toBe(settled);
    expect(result.current.result?.grandTotal.amount_SUM).toBe(100);
  });

  it("서버 모드에서 식 열로 거르면 그 식도 getPivot 에 싣고, 식을 고치면 다시 묻는다 — 식 열이 없으면 싣지 않는다", async () => {
    const getPivot = vi.fn(async (_body: { request: TableConditions }) => longOf(10));
    const { result } = renderHook(() => {
      const table = useKokoTable<Row>({ getRows: serverFn, columns, initial: {
        formulaColumns: [{ name: "두 배", expr: "{amount} * 2", type: "number" }], filters: { vc_1: 50 }, operators: { vc_1: "greaterThan" },
      } });
      return { table, pivot: usePivot(table, spec, { getPivot }) };
    });
    await waitFor(() => expect(result.current.pivot.status).toBe("ready"));
    expect(getPivot.mock.calls[0]![0].request).toMatchObject({
      columnFilters: [{ id: "vc_1", value: 50 }], virtualColumns: { vc_1: { expr: "{amount} * 2", type: "number" } },
    });
    const { state, restore } = result.current.table;
    act(() => restore({ ...state, virtualColumns: { vc_1: { expr: "{amount} * 3", type: "number" } } }));
    await waitFor(() => expect(getPivot).toHaveBeenCalledTimes(2));
    expect(getPivot.mock.calls[1]![0].request.virtualColumns).toEqual({ vc_1: { expr: "{amount} * 3", type: "number" } });
    expect(conditions({ virtualColumns: {} })).not.toHaveProperty("virtualColumns");
  });

  it("서버 모드는 표를 다시 받으면 피벗도 다시 묻는다 — table.refetch · invalidateTables. 쪽 · 정렬만 바꾸면 묻지 않는다", async () => {
    let amount = 10;
    let broken = false;
    const getPivot = vi.fn(async () => longOf(amount));
    const { result } = renderHook(() => {
      const table = useKokoTable<Row>({
        key: "pivot-orders", columns, initial: { pageSize: 2 },
        getRows: async (request) => { if (broken) throw new Error("목록 고장"); return answer(request); },
      });
      return { table, pivot: usePivot(table, spec, { getPivot }) };
    });
    const total = () => result.current.pivot.result?.grandTotal.amount_SUM;
    await waitFor(() => expect(total()).toBe(10));
    act(() => { result.current.table.sort.set("-idx"); result.current.table.page.set({ index: 1 }); });
    await waitFor(() => expect(result.current.table.rows.map((row) => row.idx)).toEqual([2, 1]));
    expect(getPivot).toHaveBeenCalledTimes(1);

    amount = 999;
    act(() => result.current.table.refetch());
    // 답이 올 때까지 앞 결과를 둔 채 세는 중이다
    expect(result.current.pivot).toMatchObject({ status: "refreshing", result: { grandTotal: { amount_SUM: 10 } } });
    await waitFor(() => expect(total()).toBe(999));
    amount = 5;
    act(() => { expect(invalidateTables("pivot-orders")).toBe(1); });
    await waitFor(() => expect(total()).toBe(5));
    expect(getPivot).toHaveBeenCalledTimes(3);

    // 목록만 고장 나도 피벗은 옛 합계로 남지 않는다
    amount = 7;
    broken = true;
    act(() => result.current.table.refetch());
    await waitFor(() => expect(result.current.table.status).toBe("error"));
    await waitFor(() => expect(total()).toBe(7));
  });

  it.each(["value", "grand", "rank"] as const)("결과 조건 없이도 쪽으로 자른 응답을 전체로 쓰지 않는다 — %s", async showAs => {
    const { result } = renderHook(() => {
      const table = useKokoTable<Row>({ getRows: serverFn, columns });
      return usePivot(table, { ...spec, values: [{ ...spec.values[0]!, showAs }] }, {
        getPivot: async () => ({ ...longOf(20), total_row_groups: 2 }),
      });
    });
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.error?.message).toContain("usePagedPivot");
    expect(result.current.result).toBeUndefined();
  });

  it("같은 표에 명세가 같은 피벗이 둘이어도 저마다 자기 getPivot 의 답을 보인다", async () => {
    const { result } = renderHook(() => {
      const table = useKokoTable<Row>({ getRows: serverFn, columns });
      return [usePivot(table, spec, { getPivot: async () => longOf(1) }), usePivot(table, spec, { getPivot: async () => longOf(2) })];
    });
    await waitFor(() => expect(result.current.map((pivot) => pivot.result?.grandTotal.amount_SUM)).toEqual([1, 2]));
  });

  it.each(["client", "server"])("늦게 온 선택지(load)의 이름으로 축을 다시 적는다 — %s", async (mode) => {
    let release!: (items: Array<{ value: string; label: string }>) => void;
    const loaded = new Promise<Array<{ value: string; label: string }>>((resolve) => { release = resolve; });
    const late = defineColumns<Row>([
      { type: "text", key: "kind", header: "종류", options: load(() => loaded) },
      { type: "text", key: "name", header: "이름" },
      { type: "number", key: "amount", header: "금액" },
    ]);
    const getPivot = vi.fn(async () => longOf(10));
    const rows = ALL.slice(0, 1);
    const { result } = renderHook(() => usePivot(
      useKokoTable<Row>(mode === "client" ? { rows, columns: late } : { getRows: serverFn, columns: late }), spec, { getPivot },
    ));
    const label = () => result.current.result?.rows[0]?.label;
    await waitFor(() => expect(label()).toBe("가"));
    await act(async () => { release([{ value: "가", label: "과일" }]); await loaded; });
    await waitFor(() => expect(label()).toBe("과일"));
    expect(getPivot).toHaveBeenCalledTimes(mode === "client" ? 0 : 1);
  });

  it("이름이 오기 전에 들어간 갈래도, 이름이 오면 빵 부스러기에 그 이름으로 보인다", async () => {
    let release!: (items: Array<{ value: string; label: string }>) => void;
    const loaded = new Promise<Array<{ value: string; label: string }>>((resolve) => { release = resolve; });
    const late = defineColumns<Row>([
      { type: "text", key: "kind", header: "종류", options: load(() => loaded) },
      { type: "text", key: "name", header: "이름" },
      { type: "number", key: "amount", header: "금액" },
    ]);
    const deep: PivotSpec = { ...spec, axes: [[{ source: "kind" }, { source: "name" }], []] };
    const { result } = renderHook(() => usePivot(useKokoTable<Row>({ rows: ALL, columns: late }), deep));
    act(() => result.current.setPath("rows", [{ value: "가", label: "가" }]));
    expect(result.current.path.rows).toEqual([{ value: "가", label: "가" }]);
    await act(async () => { release([{ value: "가", label: "과일" }]); await loaded; });
    await waitFor(() => expect(result.current.path.rows).toEqual([{ value: "가", label: "과일" }]));
  });

  it.each(["client", "server"])("labelOf 가 내는 이름이 바뀌면 다시 적고, 렌더마다 새 함수여도 이름이 같으면 다시 세지 않는다 — %s", async (mode) => {
    const named: PivotSpec = { ...spec, axes: [[{ source: "kind", filter: { text: "과일" } }], spec.axes[1]] };
    const { result, rerender } = renderHook(({ label }) => usePivot(
      useKokoTable<Row>(mode === "client" ? { rows: ALL, columns } : { getRows: serverFn, columns }), named,
      { getPivot: async () => longOf(10), labelOf: (_source, value) => (value === "가" ? label : undefined) },
    ), { initialProps: { label: "과일" } });
    await waitFor(() => expect(result.current.result?.rows.map((row) => row.label)).toEqual(["과일"]));
    const before = result.current.result;
    rerender({ label: "과일" });
    expect(result.current.result).toBe(before);
    rerender({ label: "농산물" });
    expect(result.current.result?.rows).toEqual([]);
  });

  it("서버 모드에서 getPivot 이 없으면 던진다", () => {
    const run = () => renderHook(() => usePivot(useKokoTable<Row>({ getRows: serverFn, columns }), spec));
    const original = console.error;
    console.error = () => {};
    try {
      expect(run).toThrow(/usePivot: 서버 모드에서는/);
    } finally {
      console.error = original;
    }
  });
});
