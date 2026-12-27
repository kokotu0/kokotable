import { toggleAllRows } from "../rows/rowModel";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { defineColumns } from "../columns/defineColumns";
import { configureTableDefaults } from "../defaults";
import { useClientTable } from "../definition/useDefinition";
import { tableOptions } from "../definition/types";
import type { TableColumnDefs, TableRequest, TableResponse } from "kokotable";
import type { TableQueryFn } from "../types/data";
import { groupRows, runClientQuery } from "kokotable/engine";
import { useKokoTable } from "../options/useKokoTable";
import { useServerTable } from "./useServerTable";

interface Row {
  idx: number;
  status: string;
  amount: number;
  vc_1?: number;
}

const columns: TableColumnDefs<Row> = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  {
    type: "text", key: "status", header: "상태",
    options: [{ label: "완료", value: "S3" }, { label: "대기", value: "S1" }],
  },
  { type: "number", key: "amount", header: "금액", agg: "sum" },
]);

const ALL: Row[] = [
  { idx: 1, status: "S3", amount: 100 },
  { idx: 2, status: "S1", amount: 200 },
  { idx: 3, status: "S3", amount: 300 },
  { idx: 4, status: "S1", amount: 400 },
  { idx: 5, status: "S3", amount: 500 },
];

/**
 * 가짜 서버 — 백엔드 `GroupMixin` 규칙 그대로: `grouping` 이 있으면 `groupExpansion`(없으면
 * pagination 기본값)으로 path 깊이별 노드/말단을 돌려준다.
 * 목록·가상 열(`{amount} * 2` 만)도 처리한다.
 */
function fakeServer(log: TableRequest[]): TableQueryFn<Row> {
  return async (request) => {
    log.push(request);
    const grouping = request.grouping ?? [];
    const { filtered } = runClientQuery(ALL, columns, { ...request, pagination: undefined });
    const aggregation = request.aggregation as Record<string, ("sum")[]> | undefined;

    if (grouping.length > 0) {
      const { pageIndex, pageSize } = request.pagination ?? { pageIndex: 0, pageSize: 10 };
      const { path, offset, limit } = request.groupExpansion
        ?? { path: [], offset: pageIndex * pageSize, limit: pageSize };
      const matched = filtered.filter((row) => path.every((s) => String((row as unknown as Record<string, unknown>)[s.key]) === String(s.value)));
      const nextKey = grouping[path.length];
      if (nextKey) {
        const tree = groupRows(matched, { grouping: [nextKey], columns, aggregation });
        return {
          data: [],
          meta: { total_count: tree.length },
          groups: {
            nodes: tree.slice(offset, offset + limit).map((node) => ({
              group_key: node.groupKey, group_value: node.groupValue, count: node.count,
              aggregates: (node.aggregates ?? {}) as Record<string, Record<string, unknown>>,
            })),
          },
        };
      }
      return { data: matched.slice(offset, offset + limit), meta: { total_count: matched.length }, groups: null };
    }
    const result = runClientQuery(ALL, columns, request);
    const withVirtual = request.virtualColumns?.vc_1
      ? result.rows.map((row) => ({ ...row, vc_1: row.amount * 2 }))
      : result.rows;
    return { data: withVirtual, meta: { total_count: result.total }, groups: null };
  };
}

describe("useServerTable — 서버 모드 조립", () => {
  it("정의의 queryFn 으로 조회하고 2·3층에 응답이 실린다. 클라이언트 훅은 서버 정의를 거부한다", async () => {
    const log: TableRequest[] = [];
    const definition = tableOptions<Row>({
      key: "srv",
      columns,
      server: { queryFn: fakeServer(log), queryKey: ["v1"] },
      initial: { pagination: { pageIndex: 0, pageSize: 2 } },
      row: { id: (row) => String(row.idx) },
    });
    const { result, rerender } = renderHook(() => useServerTable(definition));

    expect(result.current.mode).toBe("server");
    expect(result.current.data.isInitialLoading).toBe(true);
    await waitFor(() => expect(result.current.data.isInitialLoading).toBe(false));

    expect(log).toHaveLength(1);
    expect(log[0]!.pagination).toEqual({ pageIndex: 0, pageSize: 2 });
    expect(result.current.data.rows.map((r) => r.idx)).toEqual([1, 2]);
    expect(result.current.data.total).toBe(5);
    expect(result.current.tanstack.getRowModel().rows.map((r) => r.id)).toEqual(["1", "2"]);
    expect(result.current.data.meta?.total_count).toBe(5);
    expect(result.current.grouping).toBeUndefined();

    const before = result.current;
    rerender();
    expect(result.current).toBe(before);

    // 페이지 이동 → 재조회
    act(() => result.current.search.setPageIndex(1));
    await waitFor(() => expect(result.current.data.rows.map((r) => r.idx)).toEqual([3, 4]));
    expect(log).toHaveLength(2);

    expect(() => renderHook(() => useClientTable(definition))).toThrow(/useKokoTable 에 getRows 를 주면/);
  });

  it("그룹핑: 최상위 groupExpansion(path []) 으로 노드를 먼저 받고 펼칠 때 경로 groupExpansion 으로 하위를 받는다 (aggregation 포함)", async () => {
    const log: TableRequest[] = [];
    const definition = tableOptions<Row>({
      key: "grp",
      columns,
      server: { queryFn: fakeServer(log) },
      grouping: { enabled: true, initial: ["status"], batchSize: 2 },
      row: { id: (row) => String(row.idx) },
    });
    const { result } = renderHook(() => useServerTable(definition));

    await waitFor(() => expect(result.current.grouping!.items.length).toBe(2));
    // wire: 최상위 groupExpansion 이 실린다
    expect(log[0]!.groupExpansion).toEqual({ path: [], offset: 0, limit: 30 });
    expect(log[0]!.pagination).toEqual({ pageIndex: 0, pageSize: 30 });
    expect(log[0]!.grouping).toEqual(["status"]);
    expect(log[0]!.aggregation).toEqual({ amount: ["sum"] });
    // 노드만 받았으니 3층 행은 비어 있다. 응답은 groups.nodes 이고 total 은 그룹 수다
    expect(result.current.data.rows).toEqual([]);
    expect(result.current.data.groups?.nodes).toHaveLength(2);
    expect(result.current.data.total).toBe(2);

    const items = result.current.grouping!.items;
    expect(items.map((i) => i.type)).toEqual(["group", "group"]);
    // 그룹은 값 순서(S1 → S3) 이고 라벨은 컬럼 선택지에서 해석된다
    expect(items.map((i) => (i.type === "group" ? i.node.label : null))).toEqual(["대기", "완료"]);
    const done = items[1]!;
    if (done.type !== "group") throw new Error("group 이어야 한다");
    expect(done.node.count).toBe(3);
    expect(done.node.aggregates?.amount?.sum).toBe(900);

    act(() => result.current.grouping!.expand.toggle(done.node.path));
    await waitFor(() => expect(result.current.grouping!.items.some((i) => i.type === "leaf")).toBe(true));
    const expansion = log.find((r) => (r.groupExpansion?.path.length ?? 0) > 0);
    expect(expansion?.groupExpansion).toEqual({ path: [{ key: "status", value: "S3" }], offset: 0, limit: 2 });

    // 배치 2 → 3건 중 2건 + "더 보기"
    const types = result.current.grouping!.items.map((i) => i.type);
    expect(types).toEqual(["group", "group", "leaf", "leaf", "loadMore"]);
    // 펼쳐서 받은 행이 3층에 실린다
    expect(result.current.data.rows.map((r) => r.idx)).toEqual([1, 3]);
    expect(result.current.tanstack.getRowModel().rows.map((r) => r.id)).toEqual(["1", "3"]);

    const more = result.current.grouping!.items.find((i) => i.type === "loadMore");
    if (more?.type !== "loadMore") throw new Error("loadMore 이어야 한다");
    act(() => result.current.grouping!.loadMore!(more.path));
    await waitFor(() => expect(result.current.data.rows.map((r) => r.idx)).toEqual([1, 3, 5]));
    expect(result.current.grouping!.items.map((i) => i.type)).toEqual(["group", "group", "leaf", "leaf", "leaf"]);
    expect(result.current.grouping!.batchSize).toBe(2);
  });

  it("그룹을 50개 넘게 모두 펼쳐도 같은 요청을 되풀이하지 않는다", async () => {
    const seen: string[] = [];
    const definition = tableOptions<Row>({
      key: "many-groups",
      columns,
      server: { queryFn: async (request) => {
        const path = request.groupExpansion?.path ?? [];
        seen.push(path.map((p) => p.value).join("/") || "맨 위");
        if (path.length) return { data: [{ idx: Number(path[0]!.value), status: "S1", amount: 1 }], meta: { total_count: 1 } };
        return {
          data: [], meta: { total_count: 60 },
          groups: { nodes: Array.from({ length: 60 }, (_, i) => ({ group_key: "status", group_value: String(i + 1), count: 1 })) },
        } as unknown as TableResponse<Row>;
      } },
      grouping: { enabled: true, initial: ["status"], initialExpandDepth: 1 },
      row: { id: (row) => String(row.idx) },
    });
    const { result } = renderHook(() => useServerTable(definition));
    await waitFor(() => expect(result.current.data.rows).toHaveLength(60), { timeout: 5000 });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)); });
    expect(seen).toHaveLength(61);
    expect(new Set(seen).size).toBe(61);
  });

  it("가상 열: 요청에 virtualColumns 가 실리고 응답 값이 행에 들어온다", async () => {
    const log: TableRequest[] = [];
    const definition = tableOptions<Row>({
      key: "vc",
      columns,
      server: { queryFn: fakeServer(log) },
      initial: { pagination: { pageIndex: 0, pageSize: 3 } },
    });
    const { result } = renderHook(() => useServerTable(definition));
    await waitFor(() => expect(result.current.data.rows).toHaveLength(3));
    expect(result.current.data.rows[0]!.vc_1).toBeUndefined();

    act(() => result.current.search.patchParams({ virtualColumns: { vc_1: { expr: "{amount} * 2", type: "number" } } }));
    await waitFor(() => expect(result.current.data.rows[0]!.vc_1).toBe(200));
    const last = log[log.length - 1]!;
    expect(last.virtualColumns).toEqual({ vc_1: { expr: "{amount} * 2", type: "number" } });
    expect(result.current.request.virtualColumns).toEqual(last.virtualColumns);
    expect(result.current.data.rows.map((r) => r.vc_1)).toEqual([200, 400, 600]);
  });

  it("transformResponse 가 목록·전체 조회에 한 번씩 적용되고, fetchAllRows 는 PAGE_SIZE_ALL 을 명시해 보낸다", async () => {
    const log: TableRequest[] = [];
    const transform = vi.fn((response: TableResponse<Row>, _request: TableRequest): TableResponse<Row> => ({
      ...response,
      data: response.data.map((row) => ({ ...row, amount: row.amount + 1 })),
    }));
    const definition = tableOptions<Row>({
      key: "tr",
      columns,
      server: { queryFn: fakeServer(log), transformResponse: transform, keepPreviousData: false },
      initial: { pagination: { pageIndex: 0, pageSize: 2 } },
    });
    const { result } = renderHook(() => useServerTable(definition));
    await waitFor(() => expect(result.current.data.rows).toHaveLength(2));

    expect(result.current.data.rows.map((r) => r.amount)).toEqual([101, 201]);
    expect(transform).toHaveBeenCalledTimes(1);
    expect(transform.mock.calls[0]![1]).toBe(log[0]);

    const all = await result.current.fetchAllRows();
    expect(all.map((r) => r.amount)).toEqual([101, 201, 301, 401, 501]);
    const allRequest = log[log.length - 1]!;
    expect(allRequest.pagination).toEqual({ pageIndex: 0, pageSize: 999999 });
    expect(allRequest.grouping).toBeUndefined();
    expect(transform).toHaveBeenCalledTimes(2);

    // keepPreviousData: false — 조건이 바뀌면 이전 행을 버리고 다시 초기 로딩이 된다
    act(() => result.current.search.setPageIndex(1));
    await waitFor(() => expect(result.current.data.rows.map((r) => r.amount)).toEqual([301, 401]));
  });

  it("에러: 실패는 던지지 않고 data.isError 로 실리며, 재조회로 복구된다. 다시 부르지 않는다", async () => {
    let fail = true;
    const queryFn = vi.fn(async (request: TableRequest): Promise<TableResponse<Row>> => {
      if (fail) throw Object.assign(new Error("Bad Request: cannot parse filter"), { status: 400 });
      const result = runClientQuery(ALL, columns, request);
      return { data: result.rows, meta: { total_count: result.total } };
    });
    const definition = tableOptions<Row>({
      key: "err",
      columns,
      server: { queryFn },
    });
    const { result } = renderHook(() => useServerTable(definition));

    await waitFor(() => expect(result.current.data.isError).toBe(true));
    // 재시도는 하지 않는다 — 필요하면 앱이 함수 안에서 한다
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(result.current.data.error?.message).toMatch(/cannot parse/);
    expect((result.current.data.error as { status?: number }).status).toBe(400);
    expect(result.current.data.rows).toEqual([]);
    expect(result.current.tanstack.getRowModel().rows).toHaveLength(0);

    fail = false;
    act(() => result.current.data.refetch());
    await waitFor(() => expect(result.current.data.isError).toBe(false));
    expect(result.current.data.rows).toHaveLength(5);
  });
});

// configureTableDefaults({ groupBatchSize }) 를 불러도 상수가 이겼다
describe("그룹 배치 크기 우선순위", () => {
  afterEach(() => { configureTableDefaults({ groupBatchSize: 100 }); });

  const defn = (batchSize?: number) => tableOptions<Row>({
    key: "batch", columns,
    server: { queryFn: async () => ({ data: [], meta: { total_count: 0 } }) },
    grouping: { enabled: true, ...(batchSize ? { batchSize } : {}) },
    initial: { grouping: ["status"], pagination: { pageIndex: 0, pageSize: 30 } },
  });

  it("앱 기본값을 바꾸면 그 값을 쓴다 — 전엔 페이지 크기(30)가 이겼다", async () => {
    configureTableDefaults({ groupBatchSize: 50 });
    const { result } = renderHook(() => useServerTable<Row>(defn()));
    await waitFor(() => expect(result.current.grouping?.batchSize ?? null).toBe(50));
  });

  it("정의에 적은 값이 앱 기본값을 이긴다", async () => {
    configureTableDefaults({ groupBatchSize: 50 });
    const { result } = renderHook(() => useServerTable<Row>(defn(7)));
    await waitFor(() => expect(result.current.grouping?.batchSize ?? null).toBe(7));
  });

  it("앱 기본값을 안 바꿨으면 페이지 크기를 따른다 (0.97.5 동작)", async () => {
    const { result } = renderHook(() => useServerTable<Row>(defn()));
    await waitFor(() => expect(result.current.grouping?.batchSize ?? null).toBe(30));
  });
});

// URL·프리셋에서 되살아난 페이지가 총 건수를 넘으면 빈 표가 떴다
describe("되살아난 페이지가 총 건수를 넘으면 마지막 페이지로", () => {
  const defn = (pageIndex: number, total: number) => tableOptions<Row>({
    key: `clamp-${pageIndex}-${total}`, columns,
    server: {
      queryFn: async (): Promise<TableResponse<Row>> => ({ data: [], meta: { total_count: total } }),
    },
    initial: { pagination: { pageIndex, pageSize: 10 } },
  });

  it("4페이지에서 열었는데 13건뿐이면 2페이지(index 1)로 내려간다", async () => {
    const { result } = renderHook(() => useServerTable<Row>(defn(3, 13)));
    await waitFor(() => expect(result.current.search.params.pagination.pageIndex).toBe(1));
    expect(result.current.search.draft.pagination.pageIndex).toBe(1);
  });

  it("범위 안이면 건드리지 않는다", async () => {
    const { result } = renderHook(() => useServerTable<Row>(defn(1, 55)));
    await waitFor(() => expect(result.current.data.isLoading).toBe(false));
    expect(result.current.search.params.pagination.pageIndex).toBe(1);
  });

  it("0건이면 손대지 않는다 — 필터 결과가 빈 것은 정상이다", async () => {
    const { result } = renderHook(() => useServerTable<Row>(defn(2, 0)));
    await waitFor(() => expect(result.current.data.isLoading).toBe(false));
    expect(result.current.search.params.pagination.pageIndex).toBe(2);
  });

  it("받는 중에는 옛 총 건수로 옮기지 않는다 — 13건이던 조건에서 35건인 조건의 4페이지로 가도 그대로다", async () => {
    const definition = tableOptions<Row>({
      ...defn(0, 13), key: "clamp-loading",
      server: { queryFn: async (request) => ({ data: [], meta: { total_count: request.globalFilter ? 13 : 35 } }) },
      initial: { globalFilter: "가", pagination: { pageIndex: 0, pageSize: 10 } },
    });
    const { result } = renderHook(() => useServerTable<Row>(definition));
    await waitFor(() => expect(result.current.data.total).toBe(13));
    act(() => result.current.search.patchParams({ globalFilter: "", pagination: { pageIndex: 3, pageSize: 10 } }));
    await waitFor(() => expect(result.current.data.total).toBe(35));
    expect(result.current.search.params.pagination.pageIndex).toBe(3);
  });

  it("받지 못했을 때도 옛 총 건수로 옮기지 않는다 — 오류를 보이고, 다시 시도하면 고른 페이지를 받는다", async () => {
    let broken = true;
    const definition = tableOptions<Row>({
      ...defn(0, 13), key: "clamp-error",
      server: { queryFn: async (request) => {
        if (!request.globalFilter && broken) throw new Error("끊김");
        return { data: [], meta: { total_count: request.globalFilter ? 13 : 35 } };
      } },
      initial: { globalFilter: "가", pagination: { pageIndex: 0, pageSize: 10 } },
    });
    const { result } = renderHook(() => useServerTable<Row>(definition));
    await waitFor(() => expect(result.current.data.total).toBe(13));
    act(() => result.current.search.patchParams({ globalFilter: "", pagination: { pageIndex: 3, pageSize: 10 } }));
    await waitFor(() => expect(result.current.data.isError).toBe(true));
    broken = false;
    act(() => result.current.data.refetch());
    await waitFor(() => expect(result.current.data.total).toBe(35));
    expect(result.current.search.params.pagination.pageIndex).toBe(3);
  });
});

describe("처음 펼침(initialExpandDepth)과 조건 변경", () => {
  it.each([["하위를 받는 중에", true], ["하위를 다 받은 뒤에", false]])("%s 조건이 바뀌면 새 최상위 그룹을 한 번씩 받아 펼친다", async (_name, midLoad) => {
    const log: string[] = [];
    const waiting: Array<() => void> = [];
    let hold = midLoad;
    const definition = tableOptions<Row>({
      key: "expand-after-filter", columns, row: { id: (row) => String(row.idx) },
      grouping: { enabled: true, initial: ["status"], initialExpandDepth: 1 },
      server: { queryFn: async (request) => {
        const names = request.globalFilter ? ["C", "D"] : ["A", "B"];
        const path = request.groupExpansion!.path;
        if (path.length === 0) {
          return {
            data: [], meta: { total_count: 2 },
            groups: { nodes: names.map((value) => ({ group_key: "status", group_value: value, count: 1, aggregates: {} })) },
          };
        }
        log.push(`${request.globalFilter ?? ""}${String(path[0]!.value)}`);
        if (hold) await new Promise<void>((resolve) => { waiting.push(resolve); });
        return { data: [{ idx: log.length, status: String(path[0]!.value), amount: 1 }], meta: { total_count: 1 } };
      } },
    });
    const { result } = renderHook(() => useServerTable<Row>(definition));
    await waitFor(() => expect(log).toEqual(["A", "B"]));
    if (!midLoad) await waitFor(() => expect(result.current.grouping!.expand.isLoading).toBe(false));

    hold = false;
    act(() => result.current.search.patchParams({ globalFilter: "가" }));
    await waitFor(() => expect(result.current.grouping!.rows.map((row) => row.status)).toEqual(["C", "D"]));
    await act(async () => { for (const finish of waiting) finish(); });
    expect(result.current.grouping!.rows.map((row) => row.status)).toEqual(["C", "D"]);
    expect(result.current.grouping!.expand.isLoading).toBe(false);
    expect(log).toEqual(["A", "B", "가C", "가D"]);
  });
});

it("펼친 두 그룹에 함께 나온 행을 고르면 고른 행은 한 번만 나온다", async () => {
  const getRows = async (request: TableRequest): Promise<TableResponse<Row>> => {
    if (request.groupExpansion?.path.length) return { data: [ALL[0]!], meta: { total_count: 1 } };
    return {
      data: [], meta: { total_count: 2 },
      groups: { nodes: ["의자", "책상"].map((value) => ({ group_key: "status", group_value: value, count: 1, aggregates: {} })) },
    };
  };
  const { result } = renderHook(() => useKokoTable<Row>({ getRows, columns, select: true, features: { group: true }, initial: { groupBy: ["status"], expand: 1 } }));
  await waitFor(() => expect(result.current.tanstack.getCoreRowModel().rows).toHaveLength(2));
  act(() => { result.current.selection.set(["1"]); });
  expect(result.current.selection.rows).toEqual([ALL[0]]);
});

it("columns 를 렌더마다 새로 만들어도 묶은 표의 rows 는 같은 배열이다", async () => {
  const getRows = fakeServer([]);
  const { result, rerender } = renderHook(() => useKokoTable<Row>({
    getRows, columns: [...columns], features: { group: true }, initial: { groupBy: ["status"], expand: 1 },
  }));
  await waitFor(() => expect(result.current.rows).toHaveLength(ALL.length));
  const before = result.current.rows;
  rerender();
  expect(result.current.rows).toBe(before);
});

it("새 조건의 그룹 아래에 남은 앞 조건의 행은 고르지 않는다 — 모두 선택해도 사라질 행의 id 가 남지 않는다", async () => {
  let release: (() => void) | undefined;
  let manual = false;
  const getRows = async (request: TableRequest): Promise<TableResponse<Row>> => {
    if (request.groupExpansion?.path.length) {
      if (manual) await new Promise<void>((resolve) => { release = resolve; });
      return { data: request.globalFilter ? [ALL[1]!] : [ALL[0]!], meta: { total_count: 1 } };
    }
    return { data: [], meta: { total_count: 1 }, groups: { nodes: [
      { group_key: "status", group_value: "의자", count: request.globalFilter ? 2 : 1, aggregates: {} },
    ] } };
  };
  const { result } = renderHook(() => useKokoTable<Row>({
    getRows, columns, select: true, features: { group: true }, apply: "instant", initial: { groupBy: ["status"], expand: 1 },
  }));
  const rows = () => result.current.tanstack.getCoreRowModel().rows.map((row) => row.original);
  await waitFor(() => expect(rows()).toEqual([ALL[0]]));
  manual = true;
  act(() => { result.current.search.set("가"); });
  await waitFor(() => expect(release).toBeDefined());
  expect(rows()).toEqual([ALL[0]]);
  act(() => { toggleAllRows(result.current.tanstack, true); });
  expect(result.current.selection.ids).toEqual([]);
  await act(async () => release!());
  await waitFor(() => expect(rows()).toEqual([ALL[1]]));
  act(() => { toggleAllRows(result.current.tanstack, true); });
  expect(result.current.selection.ids).toHaveLength(1);
});

describe("하위 펼치기와 조건 변경", () => {
  /** 두 단계 그룹(팀 · 부) — 최상위와 하위의 답을 손으로 푼다 */
  function setup() {
    const log: string[] = [];
    const hold = new Map<string, (error?: Error) => void>();
    const held = new Set<string>();
    const definition = tableOptions<Row>({
      key: "scope-after-filter", columns: [...columns, { id: "part", accessorKey: "part", header: "부", enableGrouping: true }] as typeof columns,
      row: { id: (row) => String(row.idx) },
      grouping: { enabled: true, initial: ["status", "part"], initialExpandDepth: 1 },
      server: { queryFn: async (request) => {
        const path = request.groupExpansion!.path.map((step) => String(step.value));
        const name = [request.globalFilter ?? "", ...path].join("/");
        log.push(name);
        if (held.has(name)) {
          await new Promise<void>((resolve, reject) => { hold.set(name, (error) => (error ? reject(error) : resolve())); });
        }
        if (path.length === 2) return { data: [], meta: { total_count: 0 } };
        const names = path.length === 1 ? ["P"] : request.globalFilter ? ["Z"] : ["A", "B"];
        return {
          data: [], meta: { total_count: names.length },
          groups: { nodes: names.map((value) => ({ group_key: path.length ? "part" : "status", group_value: value, count: 1, aggregates: {} })) },
        };
      } },
    });
    const { result } = renderHook(() => useServerTable<Row>(definition));
    const expand = () => result.current.grouping!.expand;
    return { log, hold, held, result, expand };
  }
  const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });

  it("한 그룹의 하위를 펼치는 중에 조건이 바뀌어도 새 그룹을 처음 깊이까지 펼친다", async () => {
    const { log, held, hold, result, expand } = setup();
    await waitFor(() => expect(log).toEqual(["", "/A", "/B"]));
    await settle();
    held.add("/A/P");
    act(() => expand().expandNodeToDepth?.([{ key: "status", value: "A" }], 2));
    await waitFor(() => expect(hold.has("/A/P")).toBe(true));
    act(() => result.current.search.patchParams({ globalFilter: "가" }));
    await waitFor(() => expect(log).toContain("가/Z"));
    await settle();
    expect(expand().depth).toBe(1);
    expect(expand().isLoading).toBe(false);
  });

  it("펼치는 중에 조건을 바꿔 새 최상위를 받지 못해도 로딩이 끝난다", async () => {
    const { log, held, hold, result, expand } = setup();
    held.add("/A").add("/B").add("가");
    await waitFor(() => expect(log).toEqual(["", "/A", "/B"]));
    act(() => result.current.search.patchParams({ globalFilter: "가" }));
    await waitFor(() => expect(hold.has("가")).toBe(true));
    await act(async () => { hold.get("가")!(new Error("끊김")); });
    await waitFor(() => expect(result.current.data.isError).toBe(true));
    await settle();
    expect(expand().isLoading).toBe(false);
  });

  it("바꾼 것 없이 조회해도 접어 둔 그룹은 접힌 채다", async () => {
    const { log, result, expand } = setup();
    await waitFor(() => expect(log).toEqual(["", "/A", "/B"]));
    await settle();
    act(() => expand().toggle([{ key: "status", value: "A" }]));
    act(() => result.current.search.apply());
    await settle();
    expect(expand().isExpanded([{ key: "status", value: "A" }])).toBe(false);
    expect(expand().isExpanded([{ key: "status", value: "B" }])).toBe(true);
    expect(log).toHaveLength(3);
  });
});

describe("전체 행 내보내기(fetchAllRows) 취소", () => {
  /** 전체 조회(pageSize 999999)는 손으로 풀 때까지 붙잡아 두고, 그 signal 을 모은다 */
  function holdingServer() {
    const exports: Array<{ signal: AbortSignal; resolve: (response: TableResponse<Row>) => void }> = [];
    const queryFn: TableQueryFn<Row> = async (request, { signal }) => {
      if (request.pagination?.pageSize === 999999) {
        return new Promise<TableResponse<Row>>((resolve, reject) => {
          exports.push({ signal, resolve });
          signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        });
      }
      const result = runClientQuery(ALL, columns, request);
      return { data: result.rows, meta: { total_count: result.total } };
    };
    return { exports, queryFn };
  }

  const defn = (queryFn: TableQueryFn<Row>) => tableOptions<Row>({
    key: "export-abort", columns, server: { queryFn }, row: { id: (row) => String(row.idx) },
  });

  it("두 번째 내보내기가 첫 번째의 signal 을 끊고, 두 번째는 그대로 행을 돌려준다", async () => {
    const { exports, queryFn } = holdingServer();
    const { result } = renderHook(() => useServerTable<Row>(defn(queryFn)));
    await waitFor(() => expect(result.current.data.isInitialLoading).toBe(false));

    const first = result.current.fetchAllRows();
    const firstOutcome = first.then(() => "resolved", (error: Error) => error.name);
    await waitFor(() => expect(exports).toHaveLength(1));
    expect(exports[0]!.signal.aborted).toBe(false);

    const second = result.current.fetchAllRows();
    await waitFor(() => expect(exports).toHaveLength(2));
    expect(exports[0]!.signal.aborted).toBe(true);
    expect(exports[1]!.signal.aborted).toBe(false);
    expect(await firstOutcome).toBe("AbortError");

    exports[1]!.resolve({ data: ALL, meta: { total_count: ALL.length } });
    expect((await second).map((r) => r.idx)).toEqual([1, 2, 3, 4, 5]);
    expect(exports[1]!.signal.aborted).toBe(false);
  });

  it("서버가 상한에 걸려 덜 돌려주면 일부를 전체인 양 주지 않고, 두 건수를 적은 오류를 낸다", async () => {
    const queryFn: TableQueryFn<Row> = async () => ({ data: ALL.slice(0, 2), meta: { total_count: 5000 } });
    const { result } = renderHook(() => useServerTable<Row>(defn(queryFn)));
    await waitFor(() => expect(result.current.data.isInitialLoading).toBe(false));
    await expect(result.current.fetchAllRows()).rejects.toThrow(/5000건 가운데 2건/);
  });

  it("서버가 전체 건수를 주지 않으면 받은 행을 그대로 돌려준다", async () => {
    const queryFn: TableQueryFn<Row> = async () => ({ data: ALL.slice(0, 2) }) as TableResponse<Row>;
    const { result } = renderHook(() => useServerTable<Row>(defn(queryFn)));
    await waitFor(() => expect(result.current.data.isInitialLoading).toBe(false));
    expect(await result.current.fetchAllRows()).toHaveLength(2);
  });

  it("화면이 사라지면 진행 중인 내보내기를 끊는다", async () => {
    const { exports, queryFn } = holdingServer();
    const { result, unmount } = renderHook(() => useServerTable<Row>(defn(queryFn)));
    await waitFor(() => expect(result.current.data.isInitialLoading).toBe(false));

    const outcome = result.current.fetchAllRows().then(() => "resolved", (error: Error) => error.name);
    await waitFor(() => expect(exports).toHaveLength(1));
    unmount();
    expect(exports[0]!.signal.aborted).toBe(true);
    expect(await outcome).toBe("AbortError");
  });

  it("끝난 내보내기는 다음 내보내기가 끊지 않는다 — 끝난 signal 은 그대로다", async () => {
    const { exports, queryFn } = holdingServer();
    const { result } = renderHook(() => useServerTable<Row>(defn(queryFn)));
    await waitFor(() => expect(result.current.data.isInitialLoading).toBe(false));

    const first = result.current.fetchAllRows();
    await waitFor(() => expect(exports).toHaveLength(1));
    exports[0]!.resolve({ data: ALL, meta: { total_count: ALL.length } });
    await first;
    void result.current.fetchAllRows().catch(() => undefined);
    await waitFor(() => expect(exports).toHaveLength(2));
    expect(exports[0]!.signal.aborted).toBe(false);
  });
});

describe("전체 행 내보내기(fetchAllRows) — 행이 많으면 50,000건씩 나눠 받는다", () => {
  const MANY: Row[] = Array.from({ length: 120_000 }, (_, i) => ({ idx: i + 1, status: "S1", amount: i }));

  /** `rowsAt(몇 번째 내보내기 요청, 요청)` 이 그때의 자료를 준다 — 받는 사이 바뀌는 자료를 흉내 낸다 */
  async function exportFrom(
    rowsAt: (call: number, request: TableRequest) => Row[],
    options: { id?: (row: Row, index: number) => string; total?: (rows: Row[]) => number | null; cap?: number; grouping?: string[] } = {},
  ) {
    const log: TableRequest[] = [];
    let exporting = false;
    const queryFn: TableQueryFn<Row> = async (request) => {
      if (request.grouping?.length) return { data: [], meta: { total_count: 1 }, groups: { nodes: [] } };
      if (exporting) log.push(request);
      const { pageIndex, pageSize } = request.pagination!;
      if (options.cap && pageSize > options.cap && pageSize < 999999) throw new Error("400");
      const rows = exporting ? rowsAt(log.length, request) : MANY;
      return {
        data: rows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize),
        meta: { total_count: options.total ? options.total(rows) : rows.length },
      };
    };
    const { result } = renderHook(() => useServerTable<Row>(tableOptions<Row>({
      key: "export-blocks", columns, server: { queryFn },
      row: { id: options.id ?? ((row) => String(row.idx)) },
      ...(options.grouping && { grouping: { enabled: true, initial: options.grouping } }),
    })));
    await waitFor(() => expect(result.current.data.isInitialLoading).toBe(false));
    exporting = true;
    const rows = await result.current.fetchAllRows();
    return { ids: rows.map((row) => row.idx), pages: log.map((request) => [request.pagination!.pageIndex, request.pagination!.pageSize]) };
  }
  const ids = (rows: Row[]) => rows.map((row) => row.idx);
  const BLOCKS = [[0, 50_000], [1, 49_999], [2, 49_998]];
  const WHOLE = [0, 999999];

  it("차례로 받아 같은 순서로 잇는다", async () => {
    expect(await exportFrom(() => MANY)).toEqual({ ids: ids(MANY), pages: BLOCKS });
  });

  it("묶은 표는 건수가 그룹 수라 늘 나눠 받는다", async () => {
    expect(await exportFrom(() => MANY, { grouping: ["status"] })).toEqual({ ids: ids(MANY), pages: BLOCKS });
  });

  it.each([
    ["앞에 행이 끼면", [{ idx: 0, status: "S1", amount: 0 }, ...MANY]],
    ["앞 행이 지워지면", MANY.slice(1)],
    ["앞 행이 지워지면서 끝에 하나가 더해져 건수가 같으면", [...MANY.slice(1), { idx: 120_001, status: "S1", amount: 0 }]],
    ["건수는 같고 뒤의 행이 앞으로 옮겨 오면", [MANY[110_000]!, ...MANY.filter((_, i) => i !== 110_000)]],
  ])("받는 사이 %s 빠지거나 겹치지 않게 한 번에 다시 받는다", async (_name, after) => {
    const { ids: got, pages } = await exportFrom((call) => (call === 1 ? MANY : after));
    expect(got).toEqual(ids(after));
    expect(pages).toEqual([[0, 50_000], [1, 49_999], WHOLE]);
  });

  it("순번이 행 id 면 겹침을 알 수 없어 한 번에 받는다", async () => {
    expect(await exportFrom(() => MANY, { id: (_row, index) => String(index) })).toEqual({ ids: ids(MANY), pages: [[0, 50_000], WHOLE] });
  });

  it("50,000건은 거절하고 전체(999999)만 따로 받는 서버에서도 전처럼 받는다", async () => {
    expect(await exportFrom(() => MANY, { cap: 1000 })).toEqual({ ids: ids(MANY), pages: [[0, 50_000], WHOLE] });
  });

  it("건수를 모르는 서버에는 전처럼 한 번에 묻는다", async () => {
    expect(await exportFrom(() => MANY, { total: () => null })).toEqual({ ids: ids(MANY), pages: [WHOLE] });
  });

  it("나눠 받다가 실패하면 그 오류를 그대로 낸다", async () => {
    await expect(exportFrom((call) => { if (call > 1) throw new Error("504"); return MANY; })).rejects.toThrow("504");
  });

  const failure = (status: number) => Object.assign(new Error(String(status)), { status });

  it("첫 요청이 과부하 · 로그인 오류로 실패하면 더 큰 요청을 보내지 않고 그 오류를 낸다", async () => {
    let asked = 0;
    await expect(exportFrom(() => { asked += 1; throw failure(503); })).rejects.toThrow("503");
    expect(asked).toBe(1);
  });

  it("서버가 뒤의 쪽 크기만 거절해도 한 번에 받는다", async () => {
    const { ids: got, pages } = await exportFrom((_call, request) => { if (request.pagination!.pageSize === 49_999) throw failure(400); return MANY; });
    expect(got).toEqual(ids(MANY));
    expect(pages).toEqual([[0, 50_000], [1, 49_999], WHOLE]);
  });

  /** 첫 묶음을 손으로 풀 때까지 붙잡는다. signal 은 보지 않는다 */
  function held(from: Row[]) {
    const asked: number[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const getRows = async (request: TableRequest) => {
      const { pageIndex, pageSize } = request.pagination!;
      if (pageSize > 1000) { asked.push(pageIndex); if (pageIndex === 0) await gate; }
      return { rows: from.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize), total: from.length };
    };
    return { asked, release, getRows };
  }
  const open = (getRows: ReturnType<typeof held>["getRows"], options: object = {}) => renderHook(
    (props: { getRows: typeof getRows }) => useKokoTable<Row>({ key: "export-held", columns, rowId: (row) => String(row.idx), ...options, ...props }), { initialProps: { getRows } });

  it("받는 사이 화면이 사라지면 signal 을 넘기지 않는 앱에서도 나머지를 묻지 않는다", async () => {
    const { asked, release, getRows } = held(MANY);
    const { result, unmount } = open(getRows);
    await waitFor(() => expect(result.current.total).toBe(MANY.length));
    const outcome = result.current.fetchAll().then(() => "resolved", (error: Error) => error.name);
    unmount();
    release();
    expect([await outcome, asked]).toEqual(["AbortError", [0]]);
  });

  it("앞의 내보내기는 새 것이 시작돼도 signal 을 넘기지 않으면 끝까지 받는다", async () => {
    const { release, getRows } = held(MANY);
    const { result } = open(getRows);
    await waitFor(() => expect(result.current.total).toBe(MANY.length));
    const both = [result.current.fetchAll(), result.current.fetchAll()];
    release();
    expect((await Promise.all(both)).map((rows) => rows.length)).toEqual([MANY.length, MANY.length]);
  });

  it("받는 사이 getRows 가 다른 자료의 함수로 바뀌어도 시작한 함수로 끝까지 받는다", async () => {
    const first = held(MANY);
    const second = held(MANY.map((row) => ({ ...row, status: "S2" })));
    const { result, rerender } = open(first.getRows);
    await waitFor(() => expect(result.current.total).toBe(MANY.length));
    const all = result.current.fetchAll();
    rerender({ getRows: second.getRows });
    first.release();
    expect(new Set((await all).map((row) => row.status))).toEqual(new Set(["S1"]));
    expect([first.asked, second.asked]).toEqual([[0, 1, 2], []]);
  });

  it("행 id 함수를 지운 표(`getRowId: undefined`)는 전처럼 한 번에 받는다", async () => {
    const { asked, release, getRows } = held(MANY);
    release();
    const { result } = open(getRows, { rowId: undefined, tanstack: { getRowId: undefined } });
    await waitFor(() => expect(result.current.total).toBe(MANY.length));
    expect((await result.current.fetchAll()).length).toBe(MANY.length);
    expect(asked).toEqual([0]);
  });
});
