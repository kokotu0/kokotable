import { Activity, StrictMode, createElement, useEffect, useMemo, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { defineColumns } from "../columns/defineColumns";
import type { TableColumnDefs, TableRequest, TableResponse } from "kokotable";
import type { GroupPath, GroupsResult, GroupTreeNode } from "kokotable/engine";
import { RequestCache } from "./requestCache";
import { useServerGrouping } from "./useServerGrouping";
import { useServerTableData } from "./useServerTableData";

/** StrictMode 로 감쌀 때만 감싼다 */
function wrap(strict = false) {
  return ({ children }: { children: ReactNode }) => (strict ? createElement(StrictMode, null, children) : children);
}


interface Row { idx: number; status: string; region: string; amount: number }

const columns: TableColumnDefs<Row> = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  {
    type: "text", key: "status", header: "상태",
    options: [{ label: "완료", value: "S3" }, { label: "대기", value: "S1" }],
  },
  { type: "text", key: "region", header: "지역" },
  { type: "number", key: "amount", header: "금액", agg: "sum" },
]);

const REQUEST: TableRequest = {
  pagination: { pageIndex: 0, pageSize: 100 },
  grouping: ["status", "region"],
  aggregation: { amount: ["sum"] },
  sorting: [{ id: "idx", desc: false }],
};

/** 백엔드 `execute_group` 이 주는 최상위 노드 응답 — `groups.nodes` 만 있고 `data` 는 빈다 */
const NODES: GroupsResult = {
  nodes: [
    { group_key: "status", group_value: "S1", count: 2, aggregates: { amount: { sum: 600 } } },
    { group_key: "status", group_value: "S3", count: 3, aggregates: { amount: { sum: 900 } } },
  ],
};

describe("useServerGrouping — 백엔드 GroupsResult 해석", () => {
  it("최상위는 groups.nodes(GroupNode: group_key/group_value/count/aggregates) 로 만들고 라벨은 컬럼 선택지로 해석한다", () => {
    const queryFn = vi.fn();
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 2 }),
    { wrapper: wrap() },
    );
    expect(result.current.tree).toHaveLength(2);
    const [wait, done] = result.current.tree;
    expect(wait).toMatchObject({
      groupKey: "status", groupValue: "S1", label: "대기", count: 2, depth: 0,
      aggregates: { amount: { sum: 600 } }, path: [{ key: "status", value: "S1" }],
    });
    expect(done).toMatchObject({ groupKey: "status", groupValue: "S3", label: "완료", count: 3 });
    // 아직 안 펼쳤으니 요청은 없다
    expect(queryFn).not.toHaveBeenCalled();
    expect(result.current.items.map((i) => i.type)).toEqual(["group", "group"]);
  });

  it("펼치면 그 경로의 groupExpansion 이 나가고, path 깊이에 따라 nodes → data 로 해석한다", async () => {
    const log: TableRequest[] = [];
    const queryFn = vi.fn(async (request: TableRequest): Promise<TableResponse<Row>> => {
      log.push(request);
      const depth = request.groupExpansion!.path.length;
      if (depth < 2) {
        // depth 1: status 아래 region 노드 3개 중 2개 (배치 2) — total 은 그 레벨의 전체 그룹 수
        return {
          data: [],
          meta: { total_count: 3 },
          groups: {
            nodes: [
              { group_key: "region", group_value: "서울", count: 2, aggregates: { amount: { sum: 500 } } },
              { group_key: "region", group_value: "부산", count: 1, aggregates: { amount: { sum: 400 } } },
            ],
          },
        };
      }
      // depth 2 = grouping 깊이 → 말단 행, groups 없음
      const offset = request.groupExpansion!.offset;
      const rows: Row[] = [
        { idx: 1, status: "S3", region: "서울", amount: 100 },
        { idx: 3, status: "S3", region: "서울", amount: 400 },
      ];
      return { data: rows.slice(offset, offset + request.groupExpansion!.limit), meta: { total_count: 2 }, groups: null };
    });

    const request: TableRequest = { ...REQUEST };
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 2 }),
    { wrapper: wrap() },
    );

    const done = result.current.tree[1]!;
    act(() => result.current.expand.toggle(done.path));
    await waitFor(() => expect(result.current.tree[1]!.children).toHaveLength(2));

    // wire: 최상위 요청 그대로 + groupExpansion 만 덧붙는다
    expect(log).toHaveLength(1);
    expect(log[0]!.groupExpansion).toEqual({ path: [{ key: "status", value: "S3" }], offset: 0, limit: 2 });
    expect(log[0]!.grouping).toEqual(["status", "region"]);
    expect(log[0]!.aggregation).toEqual({ amount: ["sum"] });
    expect(log[0]!.sorting).toEqual([{ id: "idx", desc: false }]);
    expect(log[0]!.pagination).toEqual({ pageIndex: 0, pageSize: 100 });

    // 응답 nodes → 자식 노드, total_count(3) > 받은 2 → 더 보기
    const expanded = result.current.tree[1]!;
    expect(expanded.children!.map((c) => c.groupValue)).toEqual(["서울", "부산"]);
    expect(expanded.children![0]!.path).toEqual([{ key: "status", value: "S3" }, { key: "region", value: "서울" }]);
    expect(expanded.children![0]!.depth).toBe(1);
    expect(expanded).toMatchObject({ hasMore: true, loadedCount: 2, totalCount: 3 });
    expect(result.current.items.map((i) => i.type)).toEqual(["group", "group", "group", "group", "loadMore"]);

    // 더 보기 → offset 은 지금까지 받은 개수
    act(() => result.current.loadMore(done.path));
    await waitFor(() => expect(log).toHaveLength(2));
    expect(log[1]!.groupExpansion).toEqual({ path: [{ key: "status", value: "S3" }], offset: 2, limit: 2 });

    // 마지막 레벨을 펼치면 path 깊이 = grouping 깊이 → 말단 행(data)
    const seoul = result.current.tree[1]!.children![0]!;
    act(() => result.current.expand.toggle(seoul.path));
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    const leafRequest = log[log.length - 1]!;
    expect(leafRequest.groupExpansion).toEqual({
      path: [{ key: "status", value: "S3" }, { key: "region", value: "서울" }], offset: 0, limit: 2,
    });
    expect(result.current.rows.map((r) => r.idx)).toEqual([1, 3]);
    expect(result.current.items.some((i) => i.type === "leaf")).toBe(true);
    // total_count(2) = 받은 2 → 더 보기 없음
    const seoulNode = result.current.tree[1]!.children![0]!;
    expect(seoulNode).toMatchObject({ hasMore: false, loadedCount: 2, totalCount: 2 });
  });

  it("meta.total_count 가 없으면 배치가 가득 찼는지로 hasMore 를 추정한다", async () => {
    const queryFn = vi.fn(async (): Promise<TableResponse<Row>> => ({
      data: [],
      groups: { nodes: [{ group_key: "region", group_value: "서울", count: 1, aggregates: {} }] },
    }));
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 1 }),
    { wrapper: wrap() },
    );
    act(() => result.current.expand.toggle(result.current.tree[0]!.path));
    await waitFor(() => expect(result.current.tree[0]!.children).toHaveLength(1));
    expect(result.current.tree[0]).toMatchObject({ hasMore: true, loadedCount: 1, totalCount: undefined });
  });
});

describe("useServerGrouping — offset 0 재요청은 이어붙이지 않고 교체한다", () => {
  /** depth 1 노드 2개를 언제나 그대로 돌려준다 — 같은 요청이 두 번 와도 응답은 같다 */
  const subNodes = (): TableResponse<Row> => ({
    data: [],
    meta: { total_count: 2 },
    groups: {
      nodes: [
        { group_key: "region", group_value: "서울", count: 2, aggregates: { amount: { sum: 500 } } },
        { group_key: "region", group_value: "부산", count: 1, aggregates: { amount: { sum: 400 } } },
      ],
    },
  });

  it("StrictMode 에서 한 번 펼쳐도 하위 노드가 2개다 — 업데이터 두 번 호출로 중복 누적되지 않는다", async () => {
    const queryFn = vi.fn(async (): Promise<TableResponse<Row>> => subNodes());
    const { result } = renderHook(
      () => useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 2 }),
      { wrapper: wrap(true) },
    );

    const node = result.current.tree[1]!;
    act(() => result.current.expand.toggle(node.path));
    await waitFor(() => expect(result.current.tree[1]!.children).toBeDefined());

    // 이어붙이던 시절엔 StrictMode 가 업데이터를 두 번 불러 4개가 됐다
    expect(result.current.tree[1]!.children).toHaveLength(2);
    expect(result.current.tree[1]!.children!.map((c) => c.groupValue)).toEqual(["서울", "부산"]);
  });

  // 피어 보고(2026-09-28): 실화면에서 "펼침 → 접음 → 펼침" 마다 행이 늘었다(30 → 32 → 31 → 33 → 32).
  // 교체로 바꾼 뒤 정말 멈추는지, 그리고 두 번째 펼침에 **재요청이 아예 없는지**까지 본다.
  it("펼침 → 접음 → 펼침 → 접음 을 돌려도 하위 노드 수가 그대로고, 두 번째 펼침은 받아 오지 않는다", async () => {
    const queryFn = vi.fn(async (): Promise<TableResponse<Row>> => subNodes());
    const { result } = renderHook(
      () => useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 2 }),
      { wrapper: wrap(true) },
    );
    const path = result.current.tree[1]!.path;
    const childCount = () => result.current.tree[1]!.children?.length;

    act(() => result.current.expand.toggle(path));
    await waitFor(() => expect(childCount()).toBe(2));
    const afterFirst = queryFn.mock.calls.length;

    act(() => result.current.expand.toggle(path));            // 접음
    expect(result.current.expand.isExpanded(path)).toBe(false);

    act(() => result.current.expand.toggle(path));            // 다시 펼침
    await waitFor(() => expect(result.current.expand.isExpanded(path)).toBe(true));
    expect(childCount()).toBe(2);                             // 늘지 않는다

    act(() => result.current.expand.toggle(path));            // 다시 접음
    act(() => result.current.expand.toggle(path));            // 네 번째 토글
    await waitFor(() => expect(result.current.expand.isExpanded(path)).toBe(true));
    expect(childCount()).toBe(2);

    // 받아 둔 레벨이 있으므로 두 번째 이후 펼침은 요청이 나가지 않는다
    expect(queryFn.mock.calls.length).toBe(afterFirst);
  });

    it("offset 이 0 이 아니면 이어붙인다 (더 받기는 그대로 동작)", async () => {
    const queryFn = vi.fn(async (request: TableRequest): Promise<TableResponse<Row>> => {
      const offset = request.groupExpansion!.offset;
      const all = [
        { group_key: "region", group_value: "서울", count: 2, aggregates: { amount: { sum: 500 } } },
        { group_key: "region", group_value: "부산", count: 1, aggregates: { amount: { sum: 400 } } },
        { group_key: "region", group_value: "대구", count: 1, aggregates: { amount: { sum: 300 } } },
        { group_key: "region", group_value: "인천", count: 1, aggregates: { amount: { sum: 200 } } },
      ];
      return { data: [], meta: { total_count: 4 }, groups: { nodes: all.slice(offset, offset + 2) } };
    });
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 2 }),
    { wrapper: wrap() },
    );

    const node = result.current.tree[1]!;
    act(() => result.current.expand.toggle(node.path));
    await waitFor(() => expect(result.current.tree[1]!.children).toHaveLength(2));

    act(() => result.current.loadMore(node.path));
    await waitFor(() => expect(result.current.tree[1]!.children).toHaveLength(4));
    expect(result.current.tree[1]!.children!.map((c) => c.groupValue)).toEqual(["서울", "부산", "대구", "인천"]);
  });
});

describe("useServerGrouping — 단계 펼치기(expandToDepth)가 하위를 실제로 받아 온다", () => {
  function serverFn() {
    return vi.fn(async (request: TableRequest): Promise<TableResponse<Row>> => {
      const path = request.groupExpansion!.path;
      if (path.length < 2) {
        return {
          data: [], meta: { total_count: 2 },
          groups: { nodes: [
            { group_key: "region", group_value: "서울", count: 1, aggregates: {} },
            { group_key: "region", group_value: "부산", count: 1, aggregates: {} },
          ] },
        };
      }
      return { data: [{ idx: 1, status: String(path[0]!.value), region: String(path[1]!.value), amount: 1 }], meta: { total_count: 1 }, groups: null };
    });
  }

  it("expandToDepth(1) 은 최상위를 전부 펼치고 그 하위 노드를 받아 오며 depth 가 1 이 된다", async () => {
    const queryFn = serverFn();
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES }),
    { wrapper: wrap() },
    );
    expect(result.current.expand.depth).toBe(0);
    act(() => { result.current.expand.expandToDepth(1); });
    await waitFor(() => expect(result.current.tree.every((n) => !!n.children)).toBe(true));
    expect(queryFn).toHaveBeenCalledTimes(2); // 최상위 2개의 하위
    expect(result.current.expand.depth).toBe(1);
    expect(result.current.items.filter((i) => i.type === "group")).toHaveLength(2 + 4);
  });

  it("expandToDepth(2) 는 하위 노드까지 받아 펼치고 말단 행이 rows 에 모인다, expandToDepth(0) 은 모두 접는다", async () => {
    const queryFn = serverFn();
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES }),
    { wrapper: wrap() },
    );
    act(() => { result.current.expand.expandToDepth(2); });
    // 말단(depth 2)까지 다 받아 오면 rows 4 — 요청은 최상위 2 + 하위 4 = 6번
    await waitFor(() => expect(result.current.rows).toHaveLength(4));
    expect(result.current.expand.depth).toBe(2);
    expect(queryFn).toHaveBeenCalledTimes(6);
    expect(result.current.items.filter((i) => i.type === "leaf")).toHaveLength(4);
    act(() => { result.current.expand.expandToDepth(0); });
    expect(result.current.expand.depth).toBe(0);
    expect(result.current.items.map((i) => i.type)).toEqual(["group", "group"]);
    // 받아 둔 하위는 남아 있어 다시 펼칠 때 요청이 없다
    act(() => { result.current.expand.expandToDepth(2); });
    await waitFor(() => expect(result.current.items.filter((i) => i.type === "leaf")).toHaveLength(4));
    expect(queryFn).toHaveBeenCalledTimes(6);
  });

  it("expandNodeToDepth 는 그 노드 아래만 받아 펼친다 — 다른 최상위는 그대로 접혀 있다", async () => {
    const queryFn = serverFn();
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES }),
    { wrapper: wrap() },
    );
    const s1 = result.current.tree[0]!.path;
    act(() => { result.current.expand.expandNodeToDepth!(s1, 2); });
    // S1 하위 1번 + S1 아래 지역 2개의 말단 2번 = 3번. S3 는 한 번도 안 받는다
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    expect(queryFn).toHaveBeenCalledTimes(3);
    expect(queryFn.mock.calls.every(([request]) => request.groupExpansion!.path[0]!.value === "S1")).toBe(true);
    expect(result.current.expand.isExpanded(result.current.tree[1]!.path)).toBe(false);
    expect(result.current.items.filter((i) => i.type === "leaf")).toHaveLength(2);
    // 같은 노드를 1단계로 다시 — 그 아래 지역은 접히고 S1 자신은 펼친 채
    act(() => { result.current.expand.expandNodeToDepth!(s1, 1); });
    expect(result.current.expand.isExpanded(s1)).toBe(true);
    expect(result.current.items.filter((i) => i.type === "leaf")).toHaveLength(0);
    expect(result.current.items.filter((i) => i.type === "group")).toHaveLength(2 + 2);
  });

  it("expandAll 은 maxDepth 까지 펼친다", async () => {
    const queryFn = serverFn();
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES }),
    { wrapper: wrap() },
    );
    act(() => { result.current.expand.expandAll(); });
    await waitFor(() => expect(result.current.rows).toHaveLength(4));
    expect(result.current.expand.depth).toBe(2);
  });

  it("모두 펼치기는 받는 중인 것까지 세어 동시 요청이 4개를 넘지 않는다", async () => {
    // 최상위 10개 · 각각 지역 3개 — 하위 요청이 10 + 30 번, 응답 시간은 들쭉날쭉하게
    const headers: GroupsResult = {
      nodes: Array.from({ length: 10 }, (_, i) => ({ group_key: "status", group_value: `S${i}`, count: 3, aggregates: {} })),
    };
    let inFlight = 0;
    let peak = 0;
    let calls = 0;
    const queryFn = vi.fn(async (request: TableRequest): Promise<TableResponse<Row>> => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      calls += 1;
      await new Promise((r) => setTimeout(r, 5 + (calls % 4) * 7));
      inFlight -= 1;
      const path = request.groupExpansion!.path;
      if (path.length < 2) {
        return {
          data: [], meta: { total_count: 3 },
          groups: { nodes: ["서울", "부산", "대구"].map((region) => ({ group_key: "region", group_value: region, count: 1, aggregates: {} })) },
        };
      }
      return { data: [{ idx: calls, status: String(path[0]!.value), region: String(path[1]!.value), amount: 1 }], meta: { total_count: 1 }, groups: null };
    });
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers }),
    { wrapper: wrap() },
    );
    act(() => { result.current.expand.expandAll(); });
    await waitFor(() => expect(result.current.rows).toHaveLength(30), { timeout: 5000 });
    expect(queryFn).toHaveBeenCalledTimes(40);
    expect(peak).toBeLessThanOrEqual(4);
    expect(peak).toBeGreaterThan(1);
  });
});

describe("useServerGrouping — 로딩 표시와 배치 즉시 반영", () => {
  function slowServer(delay = 30) {
    return vi.fn(async (request: TableRequest): Promise<TableResponse<Row>> => {
      await new Promise((r) => setTimeout(r, delay));
      const path = request.groupExpansion!.path;
      const limit = request.groupExpansion!.limit;
      if (path.length < 2) {
        const all = ["서울", "부산", "대구", "광주", "대전"].map((v) => ({ group_key: "region", group_value: v, count: 1, aggregates: {} }));
        return { data: [], meta: { total_count: all.length }, groups: { nodes: all.slice(0, limit) } };
      }
      return { data: [{ idx: 1, status: "S1", region: "서울", amount: 1 }], meta: { total_count: 1 }, groups: null };
    });
  }

  it("펼치는 동안 items 에 pending 항목이 들어가고 expand.isLoading 이 참이다가, 받아 오면 둘 다 사라진다", async () => {
    const queryFn = slowServer();
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES }),
    { wrapper: wrap() },
    );
    act(() => { result.current.expand.toggle(result.current.tree[0]!.path); });
    expect(result.current.expand.isLoading).toBe(true);
    expect(result.current.items.some((i) => i.type === "pending")).toBe(true);
    await waitFor(() => expect(result.current.expand.isLoading).toBe(false));
    expect(result.current.items.some((i) => i.type === "pending")).toBe(false);
    expect(result.current.items.filter((i) => i.type === "group")).toHaveLength(2 + 5);
  });

  it("batchSize 를 바꾸면 받아 둔 레벨을 비우고 펼쳐진 경로를 새 배치로 즉시 다시 받는다", async () => {
    const queryFn = slowServer(5);
    const { result, rerender } = renderHook(
      ({ batchSize }: { batchSize: number }) =>
        useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize }),
      { initialProps: { batchSize: 2 }, wrapper: wrap() },
    );
    act(() => { result.current.expand.toggle(result.current.tree[0]!.path); });
    await waitFor(() => expect(result.current.tree[0]!.children).toHaveLength(2));
    expect(result.current.tree[0]!.hasMore).toBe(true);
    rerender({ batchSize: 100 });
    await waitFor(() => expect(result.current.tree[0]!.children).toHaveLength(5));
    expect(result.current.tree[0]!.hasMore).toBe(false);
    expect(result.current.expand.isExpanded(result.current.tree[0]!.path)).toBe(true);
    expect(queryFn.mock.calls.at(-1)![0].groupExpansion!.limit).toBe(100);
  });
});

// 하위 펼치기도 표의 요청 관리자를 탄다 — 같은 경로 · offset 은 합쳐지고, 받아 둔 레벨은 다시 펼칠 때 그대로 쓴다
describe("하위 펼치기가 요청 관리자를 탄다", () => {
  const subNodes = (): TableResponse<Row> => ({
    data: [],
    meta: { total_count: 2 },
    groups: {
      nodes: [
        { group_key: "region", group_value: "서울", count: 2, aggregates: { amount: { sum: 500 } } },
        { group_key: "region", group_value: "부산", count: 1, aggregates: { amount: { sum: 400 } } },
      ],
    },
  });

  it("관리자에 그 경로의 결과가 남는다 — 같은 관리자로 다시 펼치면 부르지 않는다", async () => {
    const cache = new RequestCache();
    const queryFn = vi.fn(async (): Promise<TableResponse<Row>> => subNodes());
    const options = { request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 2, cache };
    const first = renderHook(() => useServerGrouping<Row>(options), { wrapper: wrap() });
    act(() => { first.result.current.expand.toggle(first.result.current.tree[0]!.path); });
    await waitFor(() => expect(first.result.current.tree[0]!.children).toHaveLength(2));
    first.unmount();

    const second = renderHook(() => useServerGrouping<Row>(options), { wrapper: wrap() });
    act(() => { second.result.current.expand.toggle(second.result.current.tree[0]!.path); });
    await waitFor(() => expect(second.result.current.tree[0]!.children).toHaveLength(2));
    expect(queryFn).toHaveBeenCalledTimes(1);
  });

  it("StrictMode 가 같은 경로를 두 번 받아 와도 요청은 한 번이다 — dedupe", async () => {
    const queryFn = vi.fn(async (): Promise<TableResponse<Row>> => subNodes());
    const { result } = renderHook(
      () => useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 2 }),
      { wrapper: wrap(true) },
    );
    act(() => { result.current.expand.toggle(result.current.tree[0]!.path); });
    await waitFor(() => expect(result.current.tree[0]!.children).toHaveLength(2));

    // 예전에는 같은 offset 0 이 2건 나갔다 — 이제 한 키로 합쳐진다
    expect(queryFn).toHaveBeenCalledTimes(1);
  });

  it("경로가 다르면 키도 다르다 — 서로의 결과를 밟지 않는다", async () => {
    const queryFn = vi.fn(async (): Promise<TableResponse<Row>> => subNodes());
    const { result } = renderHook(
      () => useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 2 }),
      { wrapper: wrap() },
    );
    act(() => { result.current.expand.toggle(result.current.tree[0]!.path); });
    await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1));
    act(() => { result.current.expand.toggle(result.current.tree[1]!.path); });
    await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2));
  });
});

// 서버 그룹핑은 전부 접힌 채 시작했다. 사람 수가 적은 목록은 펼친 게 기본 보기다
describe("서버 그룹핑 초기 펼침", () => {
  const sub = (): TableResponse<Row> => ({
    data: [], meta: { total_count: 2 },
    groups: { nodes: [
      { group_key: "region", group_value: "서울", count: 2, aggregates: {} },
      { group_key: "region", group_value: "부산", count: 1, aggregates: {} },
    ] },
  });

  it("initialExpandDepth: 1 이면 첫 응답의 최상위가 펼쳐진 채 시작한다", async () => {
    const queryFn = vi.fn(async (): Promise<TableResponse<Row>> => sub());
    const { result } = renderHook(() =>
      useServerGrouping<Row>({
        request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES,
        batchSize: 2, initialExpandDepth: 1,
      }),
      { wrapper: wrap() },
    );
    await waitFor(() => expect(result.current.tree[0]!.children).toBeDefined());
    expect(result.current.expand.isExpanded(result.current.tree[0]!.path)).toBe(true);
    expect(result.current.tree[1]!.children).toBeDefined();
  });

  it.each([
    ["조건이", { request: { ...REQUEST, globalFilter: "가" }, batchSize: 2 }],
    ["배치 크기가", { request: REQUEST, batchSize: 5 }],
  ])("하위를 받는 동안 %s 바뀌어도 새로 받아 펼치고, 옛 요청이 끝나도 두 번 받지 않는다", async (_name, changed) => {
    const waiting: Array<() => void> = [];
    const queryFn = vi.fn((): Promise<TableResponse<Row>> => new Promise((resolve) => { waiting.push(() => resolve(sub())); }));
    const { result, rerender } = renderHook((props: { request: TableRequest; batchSize: number }) =>
      useServerGrouping<Row>({
        ...props, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, initialExpandDepth: 1,
      }),
      { wrapper: wrap(), initialProps: { request: REQUEST, batchSize: 2 } },
    );
    await waitFor(() => expect(waiting).toHaveLength(2));

    rerender(changed);
    await act(async () => { for (const finish of waiting.slice(0, 2)) finish(); });
    await waitFor(() => expect(waiting).toHaveLength(4));
    await act(async () => { for (const finish of waiting.slice(2)) finish(); });
    expect(result.current.tree.map((node) => node.children?.length)).toEqual([2, 2]);
    expect(result.current.expand.isLoading).toBe(false);
    expect(queryFn).toHaveBeenCalledTimes(4);
  });

  it("미지정이면 전과 같이 접힌 채 시작한다 — 요청도 안 나간다", async () => {
    const queryFn = vi.fn(async (): Promise<TableResponse<Row>> => sub());
    const { result } = renderHook(() =>
      useServerGrouping<Row>({
        request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 2,
      }),
      { wrapper: wrap() },
    );
    expect(result.current.expand.isExpanded(result.current.tree[0]!.path)).toBe(false);
    expect(queryFn).not.toHaveBeenCalled();
  });

  it("사용자가 접은 뒤에는 다시 펼치지 않는다 — 한 번만 돈다", async () => {
    const queryFn = vi.fn(async (): Promise<TableResponse<Row>> => sub());
    const { result } = renderHook(() =>
      useServerGrouping<Row>({
        request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES,
        batchSize: 2, initialExpandDepth: 1,
      }),
      { wrapper: wrap() },
    );
    await waitFor(() => expect(result.current.tree[0]!.children).toBeDefined());
    const path = result.current.tree[0]!.path;
    act(() => result.current.expand.toggle(path));
    expect(result.current.expand.isExpanded(path)).toBe(false);
    // 한 틱 더 — 효과가 다시 돌아 펼치면 여기서 true 가 된다
    await waitFor(() => expect(result.current.expand.isExpanded(path)).toBe(false));
  });
});

describe("저장 뒤 무효화 — 펼친 그룹 하위도 다시 받는다", () => {
  const GROUPING = ["status"];
  const LIST_REQUEST: TableRequest = { pagination: { pageIndex: 0, pageSize: 100 }, grouping: GROUPING };

  /** 최상위(path [])는 상태별 노드, path 1 은 그 상태의 행. 집계를 싣지 않아 금액만 바뀌면 노드 응답은 앞과 똑같다 */
  function mutableServer(initial: Row[]) {
    const server = { db: initial };
    const queryFn = vi.fn(async (request: TableRequest): Promise<TableResponse<Row>> => {
      const path = request.groupExpansion?.path ?? [];
      if (path.length === 0) {
        const values = [...new Set(server.db.map((r) => r.status))].sort();
        return {
          data: [], meta: { total_count: values.length },
          groups: { nodes: values.map((v) => ({
            group_key: "status", group_value: v, count: server.db.filter((r) => r.status === v).length, aggregates: {},
          })) },
        };
      }
      const rows = server.db.filter((r) => r.status === path[0]!.value);
      return { data: rows, meta: { total_count: rows.length }, groups: null };
    });
    return { server, queryFn };
  }

  function render(queryFn: ReturnType<typeof mutableServer>["queryFn"], cache: RequestCache) {
    return renderHook(() => {
      const data = useServerTableData<Row>({ request: LIST_REQUEST, queryFn, cache, queryKey: ["orders"] });
      const group = useServerGrouping<Row>({
        request: LIST_REQUEST, queryFn, grouping: GROUPING, columns, cache,
        headers: data.groups, dataUpdatedAt: data.updatedAt, queryKey: ["orders"],
      });
      return { data, group };
    });
  }

  const subCalls = (queryFn: ReturnType<typeof mutableServer>["queryFn"], value: string) =>
    queryFn.mock.calls.filter(([request]) => request.groupExpansion?.path[0]?.value === value).length;

  it("무효화 뒤 펼친 그룹의 행이 새 값으로 바뀌고, 받는 동안 옛 행이 그대로 보인다. 접힌 그룹은 다시 펼칠 때 새로 받는다", async () => {
    const cache = new RequestCache();
    const { server, queryFn } = mutableServer([
      { idx: 1, status: "S1", region: "서울", amount: 100 },
      { idx: 2, status: "S1", region: "부산", amount: 200 },
      { idx: 3, status: "S3", region: "서울", amount: 300 },
    ]);
    const { result } = render(queryFn, cache);
    await waitFor(() => expect(result.current.group.tree).toHaveLength(2));

    const [s1, s3] = result.current.group.tree.map((n) => n.path);
    act(() => result.current.group.expand.toggle(s1!));
    act(() => result.current.group.expand.toggle(s3!));
    await waitFor(() => expect(result.current.group.rows).toHaveLength(3));
    act(() => result.current.group.expand.toggle(s3!));                // S3 는 접어 둔다

    // 저장 — 금액만 바뀌었다
    server.db = server.db.map((row) => ({ ...row, amount: row.amount + 1 }));
    act(() => cache.invalidate());
    // 새 행이 오기 전에도 펼친 그룹이 비지 않는다
    expect(result.current.group.tree[0]!.rows).toHaveLength(2);
    expect(result.current.group.items.some((i) => i.type === "pending")).toBe(false);

    await waitFor(() => expect(result.current.group.tree[0]!.rows!.map((r) => r.amount)).toEqual([101, 201]));
    expect(result.current.group.expand.isExpanded(s1!)).toBe(true);
    // 접힌 S3 의 받아 둔 하위는 버렸다 — 다시 받는 요청도 없다
    expect(result.current.group.tree[1]!.rows).toBeUndefined();
    expect(subCalls(queryFn, "S3")).toBe(1);

    act(() => result.current.group.expand.toggle(s3!));
    await waitFor(() => expect(result.current.group.tree[1]!.rows?.map((r) => r.amount)).toEqual([301]));
    expect(subCalls(queryFn, "S3")).toBe(2);

    // 다시 받기가 또 다른 재조회를 부르지 않는다
    const calls = queryFn.mock.calls.length;
    await new Promise((r) => setTimeout(r, 30));
    expect(queryFn.mock.calls.length).toBe(calls);
  });

  it("무효화 없는 같은 조건 재조회(refetch)도 staleTime 안의 하위 결과를 쓰지 않고 다시 받는다", async () => {
    const { server, queryFn } = mutableServer([{ idx: 1, status: "S1", region: "서울", amount: 100 }]);
    const { result } = render(queryFn, new RequestCache());
    await waitFor(() => expect(result.current.group.tree).toHaveLength(1));
    const s1 = result.current.group.tree[0]!.path;
    act(() => result.current.group.expand.toggle(s1));
    await waitFor(() => expect(result.current.group.rows).toHaveLength(1));

    server.db = [{ idx: 1, status: "S1", region: "서울", amount: 999 }];
    act(() => result.current.data.refetch());
    await waitFor(() => expect(result.current.group.rows.map((r) => r.amount)).toEqual([999]));
  });
});

describe("필터 · 정렬을 바꿔도 펼침을 지킨다", () => {
  const DB: Row[] = [
    { idx: 1, status: "S1", region: "서울", amount: 100 },
    { idx: 2, status: "S1", region: "부산", amount: 200 },
    { idx: 3, status: "S3", region: "서울", amount: 300 },
    { idx: 4, status: "S5", region: "부산", amount: 400 },
  ];
  const BASE: TableRequest = { pagination: { pageIndex: 0, pageSize: 100 }, grouping: ["status"] };
  const DESC: TableRequest = { ...BASE, sorting: [{ id: "idx", desc: true }] };
  /** globalFilter 를 지역 이름으로 쓴다 */
  const only = (region: string): TableRequest => ({ ...BASE, globalFilter: region });

  function setup(initialExpandDepth = 0) {
    const server = { failRows: false, hold: undefined as Promise<void> | undefined };
    const queryFn = vi.fn(async (request: TableRequest): Promise<TableResponse<Row>> => {
      const key = request.grouping![0] as "status" | "region";
      const rows = DB.filter((r) => !request.globalFilter || r.region === request.globalFilter);
      if (request.sorting?.[0]?.desc) rows.reverse();
      const path = request.groupExpansion?.path ?? [];
      if (path.length === 0) {
        const values = [...new Set(rows.map((r) => r[key]))].sort();
        return { data: [], meta: { total_count: values.length }, groups: { nodes: values.map((v) => ({
          group_key: key, group_value: v, count: rows.filter((r) => r[key] === v).length, aggregates: {},
        })) } };
      }
      await server.hold;
      if (server.failRows) throw new Error("끊김");
      const own = rows.filter((r) => r[key] === path[0]!.value);
      return { data: own, meta: { total_count: own.length }, groups: null };
    });
    const cache = new RequestCache();
    const view = renderHook(({ request }: { request: TableRequest }) => {
      const data = useServerTableData<Row>({ request, queryFn, cache, queryKey: ["orders"] });
      return useServerGrouping<Row>({
        request, queryFn, grouping: request.grouping!, columns, cache, initialExpandDepth,
        headers: data.groups, dataUpdatedAt: data.updatedAt, queryKey: ["orders"],
      });
    }, { initialProps: { request: BASE } });
    /** 펼친 그룹과 그 안의 행 번호 */
    const open = () => Object.fromEntries(view.result.current.tree
      .filter((node) => view.result.current.expand.isExpanded(node.path))
      .map((node) => [String(node.groupValue), node.rows?.map((r) => r.idx)]));
    const toggle = (value: string) => act(() => view.result.current.expand.toggle([{ key: "status", value }]));
    return { ...view, server, queryFn, open, toggle };
  }

  it("정렬을 바꾸면 펼친 그룹은 그대로고 안의 행만 새 순서로 온다. 받는 동안 앞의 행이 보인다", async () => {
    const { result, rerender, server, queryFn, open, toggle } = setup();
    await waitFor(() => expect(result.current.tree).toHaveLength(3));
    toggle("S1");
    await waitFor(() => expect(open()).toEqual({ S1: [1, 2] }));

    let release = () => {};
    server.hold = new Promise((resolve) => { release = resolve; });
    const before = queryFn.mock.calls.length;
    rerender({ request: DESC });
    await waitFor(() => expect(result.current.tree[0]!.isPending).toBe(true));
    expect(open()).toEqual({ S1: [1, 2] });
    await act(async () => release());
    await waitFor(() => expect(open()).toEqual({ S1: [2, 1] }));
    // 최상위 한 번 · 펼친 그룹 한 번
    await new Promise((r) => setTimeout(r, 30));
    expect(queryFn.mock.calls.length).toBe(before + 2);
    expect(result.current.expand.isLoading).toBe(false);
  });

  it("필터로 사라진 그룹의 행은 남지 않고, 필터를 풀면 펼친 채 돌아온다", async () => {
    const { result, rerender, open, toggle } = setup();
    await waitFor(() => expect(result.current.tree).toHaveLength(3));
    toggle("S1");
    toggle("S3");
    await waitFor(() => expect(open()).toEqual({ S1: [1, 2], S3: [3] }));
    rerender({ request: only("부산") });
    await waitFor(() => expect(open()).toEqual({ S1: [2] }));
    await waitFor(() => expect(result.current.rows.map((r) => r.idx)).toEqual([2]));
    rerender({ request: BASE });
    await waitFor(() => expect(open()).toEqual({ S1: [1, 2], S3: [3] }));
  });

  it("처음부터 펼친 표는 접은 그룹만 접힌 채고 새로 나온 그룹은 펼친다. 모두 접은 뒤에는 접힌 채다", async () => {
    const { result, rerender, open, toggle } = setup(1);
    rerender({ request: only("서울") });
    await waitFor(() => expect(open()).toEqual({ S1: [1], S3: [3] }));
    toggle("S1");
    rerender({ request: BASE });
    await waitFor(() => expect(open()).toEqual({ S3: [3], S5: [4] }));
    act(() => result.current.expand.collapseAll());
    rerender({ request: DESC });
    await waitFor(() => expect(result.current.expand.isLoading).toBe(false));
    await new Promise((r) => setTimeout(r, 30));
    expect(open()).toEqual({});
  });

  it("새 조건의 하위를 받지 못하면 앞 조건의 행을 남기지 않는다", async () => {
    const { result, rerender, server, toggle } = setup();
    await waitFor(() => expect(result.current.tree).toHaveLength(3));
    toggle("S1");
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    server.failRows = true;
    rerender({ request: only("부산") });
    await waitFor(() => expect(result.current.tree[0]!.isFailed).toBe(true));
    expect(result.current.rows).toEqual([]);
  });

  it("묶는 기준을 바꾸면 처음 상태로 돌아간다", async () => {
    const { result, rerender, open, toggle } = setup(1);
    await waitFor(() => expect(open()).toEqual({ S1: [1, 2], S3: [3], S5: [4] }));
    toggle("S1");
    rerender({ request: { ...BASE, grouping: ["region"] } });
    await waitFor(() => expect(open()).toEqual({ 부산: [2, 4], 서울: [1, 3] }));
  });
});

describe("조건을 바꿔 다시 받을 때의 요청 — 상한 · 동시 수 · 표시", () => {
  const GROUPS = 10;
  const PER_GROUP = 14;
  const DB: Row[] = Array.from({ length: GROUPS * PER_GROUP }, (_, i) => ({
    idx: i, status: `G${i % GROUPS}`, region: i % 2 ? "서울" : "부산", amount: i,
  }));
  interface Props { search?: string; by?: string[]; batchSize?: number; scope?: string; keep?: boolean }

  /** 배포한 서버처럼 `limit` 이 상한을 넘으면 거절한다. `manual` 이면 하위 응답을 손으로 보낸다 */
  function setup(first: Props = {}, cap = 8, strict: boolean | ReturnType<typeof wrap> = false) {
    const server = { manual: false, fail: false, failFrom: Infinity, saved: 0, gone: "", sent: 0, running: 0, most: 0, aborted: 0, limits: [] as number[], waiting: [] as Array<() => void>, hold: undefined as Promise<void> | undefined };
    const queryFn = async (request: TableRequest, context?: { signal?: AbortSignal }): Promise<TableResponse<Row>> => {
      const grouping = request.grouping as Array<"status" | "region">;
      const path = request.groupExpansion?.path ?? [];
      const own = DB.filter((r) => r.status !== server.gone && (!request.globalFilter || r.idx % 2 === Number(request.globalFilter))
        && path.every((step) => String(r[step.key as "status"]) === step.value));
      if (path.length > 0) {
        const { offset, limit } = request.groupExpansion!;
        const saved = server.saved;
        server.limits.push(limit!);
        server.sent += 1;
        server.running += 1;
        server.most = Math.max(server.most, server.running);
        context?.signal?.addEventListener("abort", () => { server.aborted += 1; });
        try {
          if (server.manual) await new Promise<void>((resolve, reject) => {
            server.waiting.push(resolve);
            // 안내서대로 신호를 넘긴 조회 함수 — 숨긴 화면의 요청이 끊긴다
            if (typeof strict !== "boolean") context?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
          });
          else await new Promise((resolve) => setTimeout(resolve, 2));
        } finally { server.running -= 1; }
        if (limit! > cap) throw new Error("400 max_group_expansion_limit");
        if (server.fail || offset! >= server.failFrom) throw new Error("끊김");
        if (path.length === grouping.length) return { data: own.slice(offset, (offset ?? 0) + limit!).map((row) => ({ ...row, amount: saved })), meta: { total_count: own.length }, groups: null };
      } else await server.hold;
      const key = grouping[path.length]!;
      const values = [...new Set(own.map((r) => r[key]))].sort();
      return { data: [], meta: { total_count: values.length }, groups: { nodes: values.map((v) => ({
        group_key: key, group_value: v, count: own.filter((r) => r[key] === v).length, aggregates: {},
      })) } };
    };
    const cache = new RequestCache();
    const view = renderHook(({ search, by = ["status"], batchSize = 4, scope = "orders", keep }: Props) => {
      const request = useMemo((): TableRequest => (
        { pagination: { pageIndex: 0, pageSize: 100 }, grouping: by, ...(search && { globalFilter: search }) }
      ), [search, by.join()]); // eslint-disable-line react-hooks/exhaustive-deps
      const queryKey = useMemo(() => [scope], [scope]);
      // 표의 요청 관리자처럼 화면이 사라지거나 숨으면 받는 중인 것을 끊는다
      useEffect(() => { cache.mount(); return () => cache.unmount(); }, []);
      const data = useServerTableData<Row>({ request, queryFn, cache, queryKey, keepPreviousData: keep });
      return useServerGrouping<Row>({
        request, queryFn, grouping: request.grouping!, columns, cache, batchSize, queryKey, keepPreviousData: keep,
        headers: data.groups, dataUpdatedAt: data.updatedAt,
      });
    }, { initialProps: first, wrapper: typeof strict === "boolean" ? wrap(strict) : strict });
    const group = () => view.result.current;
    const status = (value: string): GroupPath => [{ key: "status", value }];
    const settled = () => waitFor(() => {
      expect(group().tree.length).toBeGreaterThan(0);
      expect(group().expand.isLoading).toBe(false);
      expect(server.running).toBe(0);
    });
    return { ...view, server, group, status, settled, cache };
  }

  it("더 보기로 늘린 그룹도 배치 크기씩 나눠 받아 길이를 지킨다 — 조건을 바꿀 때와 저장 뒤 모두", async () => {
    const { server, group, status, settled, rerender, cache } = setup();
    await settled();
    act(() => group().expand.toggle(status("G0")));
    await settled();
    for (let i = 0; i < 2; i += 1) { act(() => group().loadMore(status("G0"))); await settled(); }
    expect(group().tree[0]!.rows).toHaveLength(12);

    act(() => cache.invalidate());
    await waitFor(() => expect(server.limits).toHaveLength(6));
    await settled();
    expect(group().tree[0]!.rows).toHaveLength(12);

    rerender({ search: "0" });
    await waitFor(() => expect(group().tree).toHaveLength(5));
    await settled();
    expect(group().isGroupFailed(status("G0"))).toBe(false);
    expect(group().tree[0]!.rows).toHaveLength(12);
    expect(group().tree[0]!.hasMore).toBe(true);
    expect(new Set(server.limits)).toEqual(new Set([4]));
  });

  it("조건을 빠르게 이어 바꿔도 하위 요청은 끊지 못한 것까지 세어 4개를 넘지 않고, 앞의 것이 끝나면 이어 받는다", async () => {
    const { server, group, settled, rerender } = setup();
    await settled();
    act(() => group().expand.expandAll());
    await settled();
    server.manual = true;
    server.most = 0;
    for (const search of ["0", "1", "0", "1", undefined]) {
      rerender({ search });
      await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    }
    expect(server.most).toBe(4);
    expect(server.aborted).toBeGreaterThan(0);
    await waitFor(async () => {
      await act(async () => { for (const finish of server.waiting.splice(0)) finish(); });
      expect(group().expand.isLoading).toBe(false);
    });
    expect(server.most).toBe(4);
    expect(group().tree.map((node) => node.rows?.length)).toEqual(Array.from({ length: GROUPS }, () => 4));
  });

  it("새 최상위 아래의 앞 행은 모두 받는 중으로 보이고 고를 수 없는 행으로 알린다", async () => {
    const { server, group, settled, rerender } = setup();
    await settled();
    act(() => group().expand.expandAll());
    await settled();
    expect(group().staleRows.size).toBe(0);
    server.manual = true;
    rerender({ search: "0" });
    await waitFor(() => expect(group().tree).toHaveLength(5));
    expect(group().tree.every((node) => node.isPending)).toBe(true);
    expect(group().rows.every((row) => group().staleRows.has(row))).toBe(true);
    expect(group().expand.isLoading).toBe(true);
    server.manual = false;
    await act(async () => { for (const finish of server.waiting.splice(0)) finish(); });
    await settled();
    expect(group().staleRows.size).toBe(0);
  });

  it("쪽 크기가 바뀌거나 앞서 실패한 그룹도, 새 최상위를 기다리는 동안 비어 보이지 않는다", async () => {
    const { server, group, status, settled, rerender } = setup();
    await settled();
    act(() => group().expand.toggle(status("G0")));
    await settled();
    server.fail = true;
    act(() => group().expand.toggle(status("G2")));
    await waitFor(() => expect(group().isGroupFailed(status("G2"))).toBe(true));
    server.fail = false;
    let release = () => {};
    server.hold = new Promise((resolve) => { release = resolve; });
    rerender({ search: "0", batchSize: 6 });
    expect(group().tree[0]!.rows).toHaveLength(4);
    expect(group().items.filter((item) => item.type === "pending").map((item) => item.path)).toEqual([status("G2")]);
    await act(async () => release());
    await waitFor(() => expect(group().tree).toHaveLength(5));
    await settled();
    expect(group().tree.slice(0, 2).map((node) => node.rows?.length)).toEqual([6, 6]);
  });

  /** 그룹 안의 행이 저장 앞의 것인가(0) 뒤의 것인가(1) */
  const versions = (node: GroupTreeNode<Row>) => node.rows!.map((row) => row.amount).join("");
  const flush = (server: { waiting: Array<() => void> }) => act(async () => { for (const finish of server.waiting.splice(0)) finish(); });

  it("저장 뒤 다시 받기를 기다리는 그룹에서 더 보기를 눌러도 앞의 행까지 새로 받는다", async () => {
    const { server, group, status, settled, cache } = setup();
    await settled();
    act(() => group().expand.expandAll());
    await settled();
    server.manual = true;
    server.saved = 1;
    act(() => cache.invalidate());
    await waitFor(() => expect(server.waiting).toHaveLength(4));
    act(() => group().loadMore(status("G9")));
    server.manual = false;
    await flush(server);
    await settled();
    await waitFor(() => expect(versions(group().tree[9]!)).toBe("1".repeat(8)));
    expect(group().tree.slice(0, 9).map(versions)).toEqual(Array.from({ length: 9 }, () => "1111"));
  });

  it("다시 받는 동안 저장하면 그 그룹을 한 번 더 받는다 — 여러 쪽을 받는 중이어도", async () => {
    const { server, group, status, settled, rerender, cache } = setup();
    await settled();
    act(() => group().expand.toggle(status("G0")));
    await settled();
    act(() => group().loadMore(status("G0")));
    await settled();
    server.manual = true;
    rerender({ search: "0" });
    await waitFor(() => expect(server.waiting).toHaveLength(1));
    await flush(server);
    await waitFor(() => expect(server.waiting).toHaveLength(1));
    server.saved = 1;
    act(() => cache.invalidate());
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    server.manual = false;
    await flush(server);
    await waitFor(() => expect(versions(group().tree[0]!)).toBe("1".repeat(8)));
    await settled();
    const sent = server.sent;
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(server.sent).toBe(sent);
  });

  it.each([false, true])("화면이 사라지면 남은 쪽을 받지 않는다 (StrictMode %s)", async (strict) => {
    const { server, group, status, settled, rerender, unmount } = setup({}, 8, strict);
    await settled();
    act(() => group().expand.toggle(status("G0")));
    await settled();
    for (let i = 0; i < 2; i += 1) { act(() => group().loadMore(status("G0"))); await settled(); }
    server.manual = true;
    rerender({ search: "0" });
    await waitFor(() => expect(server.waiting).toHaveLength(1));
    const sent = server.sent;
    server.manual = false;
    unmount();
    await flush(server);
    await new Promise((r) => setTimeout(r, 30));
    expect(server.sent).toBe(sent);
  });

  it("여러 쪽을 받다 끊기면 받은 데까지 보이고, 다시 시도하면 앞의 길이까지 잇는다", async () => {
    const { server, group, status, settled, rerender } = setup();
    await settled();
    act(() => group().expand.toggle(status("G0")));
    await settled();
    for (let i = 0; i < 2; i += 1) { act(() => group().loadMore(status("G0"))); await settled(); }
    server.failFrom = 8;
    rerender({ search: "0" });
    await waitFor(() => expect(group().isGroupFailed(status("G0"))).toBe(true));
    expect(group().tree[0]!.rows).toHaveLength(8);
    server.failFrom = Infinity;
    act(() => group().retry(status("G0")));
    await settled();
    expect(group().tree[0]!.rows!.map((row) => row.idx)).toEqual(DB.filter((row) => row.status === "G0").slice(0, 12).map((row) => row.idx));
  });

  it("저장 뒤 조용히 다시 받는 중에 누른 더 보기는 그 받기에 더한다", async () => {
    const { server, group, status, settled, cache } = setup();
    await settled();
    act(() => group().expand.toggle(status("G0")));
    await settled();
    server.manual = true;
    act(() => cache.invalidate());
    await waitFor(() => expect(server.waiting).toHaveLength(1));
    act(() => group().loadMore(status("G0")));
    expect(group().tree[0]!.isPending).toBe(true);
    server.manual = false;
    await flush(server);
    await settled();
    expect(group().tree[0]!.rows).toHaveLength(8);
  });

  /** G0 을 펼치고 `more` 번 더 받아 둔다 */
  async function opened(more = 0) {
    const all = setup();
    await all.settled();
    act(() => all.group().expand.toggle(all.status("G0")));
    await all.settled();
    for (let i = 0; i < more; i += 1) { act(() => all.group().loadMore(all.status("G0"))); await all.settled(); }
    const save = async () => {
      all.server.saved = 1;
      act(() => all.cache.invalidate());
      await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    };
    /** 끊긴 요청이 끝난 뒤 — 실패로 남았으면 다시 시도한다 */
    const recover = async () => {
      await flush(all.server);
      all.server.manual = false;
      all.server.failFrom = Infinity;
      await flush(all.server);
      await all.settled();
      if (all.group().isGroupFailed(all.status("G0"))) act(() => all.group().retry(all.status("G0")));
      await all.settled();
    };
    return { ...all, save, recover };
  }

  it("여러 쪽을 다시 받는 중에 저장하고 뒤쪽이 실패해도, 다시 받은 뒤에는 모두 새 행이다", async () => {
    const { server, group, rerender, save, recover } = await opened(1);
    server.manual = true;
    rerender({ search: "0" });
    await waitFor(() => expect(server.waiting).toHaveLength(1));
    await flush(server);
    await waitFor(() => expect(server.waiting).toHaveLength(1));
    server.failFrom = 4;
    await save();
    await recover();
    expect(versions(group().tree[0]!)).toBe("1".repeat(8));
  });

  it("더 보기를 받는 중에 저장하고 그 요청이 실패해도, 다시 받은 뒤에는 모두 새 행이다", async () => {
    const { server, group, status, save, recover } = await opened();
    server.manual = true;
    act(() => group().loadMore(status("G0")));
    await waitFor(() => expect(server.waiting).toHaveLength(1));
    server.failFrom = 4;
    await save();
    await recover();
    expect(versions(group().tree[0]!)).toMatch(/^1{4,}$/);
  });

  it("다시 받기를 기다리는 그룹의 더 보기가 실패해도, 다시 받은 뒤에는 모두 새 행이다", async () => {
    const { server, group, status, settled, cache } = setup();
    await settled();
    act(() => group().expand.expandAll());
    await settled();
    server.manual = true;
    server.saved = 1;
    act(() => cache.invalidate());
    await waitFor(() => expect(server.waiting).toHaveLength(4));
    act(() => group().loadMore(status("G9")));
    server.failFrom = 4;
    await flush(server);
    server.manual = false;
    server.failFrom = Infinity;
    await flush(server);
    await settled();
    if (group().isGroupFailed(status("G9"))) act(() => group().retry(status("G9")));
    await settled();
    await waitFor(() => expect(versions(group().tree[9]!)).toMatch(/^1{4,}$/));
  });

  it("계속 실패하면 옛 행 옆에 실패를 보이고 요청을 되풀이하지 않는다", async () => {
    const { server, group, status, save } = await opened();
    server.manual = true;
    act(() => group().loadMore(status("G0")));
    await waitFor(() => expect(server.waiting).toHaveLength(1));
    server.fail = true;
    await save();
    server.manual = false;
    await flush(server);
    await waitFor(() => expect(group().isGroupFailed(status("G0"))).toBe(true));
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    const sent = server.sent;
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(server.sent).toBe(sent);
    expect(group().isGroupFailed(status("G0"))).toBe(true);
  });

  it("받는 사이에 사라진 그룹의 행은 rows 에 남지 않는다 — 모두 고르기에 지운 행이 들어간다", async () => {
    const { server, group, status, save } = await opened();
    server.manual = true;
    act(() => group().loadMore(status("G0")));
    await waitFor(() => expect(server.waiting).toHaveLength(1));
    server.gone = "G0";
    await save();
    server.manual = false;
    await flush(server);
    await waitFor(() => expect(group().tree).toHaveLength(9));
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect(group().rows).toEqual([]);
  });

  it.each([false, true])("새 조건의 최상위를 기다리며 펼친 그룹도 그 사이의 저장을 놓치지 않는다 (무효화 %s)", async (invalidate) => {
    const { server, group, status, settled, rerender, cache } = setup();
    await settled();
    let release = () => {};
    server.hold = new Promise((resolve) => { release = resolve; });
    server.manual = true;
    rerender({ search: "0" });
    act(() => group().expand.toggle(status("G0")));
    await waitFor(() => expect(server.waiting).toHaveLength(1));
    server.saved = 1;
    if (invalidate) act(() => cache.invalidate());
    await act(async () => release());
    await waitFor(() => expect(group().tree).toHaveLength(5));
    server.manual = false;
    await flush(server);
    await waitFor(() => expect(versions(group().tree[0]!)).toBe("1111"));
  });

  it("숨겼다 다시 보이면(Activity) 끊긴 받기를 실패로 남기지 않고 다시 받는다", async () => {
    let mode: "visible" | "hidden" = "visible";
    const { server, group, status, settled, rerender } = setup({}, 8, ({ children }) => createElement(Activity, { mode, children }));
    await settled();
    act(() => group().expand.toggle(status("G1")));
    await settled();
    server.manual = true;
    act(() => group().expand.toggle(status("G0")));
    act(() => group().loadMore(status("G1")));
    await waitFor(() => expect(server.waiting).toHaveLength(2));
    mode = "hidden";
    rerender({});
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    server.manual = false;
    mode = "visible";
    rerender({});
    await waitFor(() => expect(group().tree[0]!.rows).toHaveLength(4));
    await settled();
    expect(group().isGroupFailed(status("G0"))).toBe(false);
    expect(group().isGroupFailed(status("G1"))).toBe(false);
    expect(group().tree[1]!.rows).toHaveLength(4);
  });

  it("하위 펼치기는 접어 둔 그룹 속에서 앞서 접은 하위 그룹도 펼친다", async () => {
    const by = ["status", "region"];
    const { group, status, settled, rerender } = setup({ by });
    await settled();
    act(() => group().expand.toggle(status("G0")));
    await settled();
    const inner = group().tree[0]!.children![0]!.path;
    act(() => group().expand.toggle(inner));
    await settled();
    act(() => group().expand.toggle(inner));
    act(() => group().expand.toggle(status("G0")));
    rerender({ by, search: "0" });
    await waitFor(() => expect(group().tree).toHaveLength(5));
    await settled();
    act(() => group().expand.expandNodeToDepth!(status("G0"), 2));
    await settled();
    expect(group().expand.isExpanded(inner)).toBe(true);
  });

  it.each<[string, Props]>([
    ["범위가 바뀌면", { scope: "other" }],
    ["keepPreviousData 가 false 면", { search: "0", keep: false }],
  ])("%s 앞 행을 보이지 않는다 — 하위를 받지 못해도", async (_name, next) => {
    const { server, group, status, settled, rerender } = setup({ keep: next.keep });
    await settled();
    act(() => group().expand.toggle(status("G0")));
    await settled();
    server.fail = true;
    rerender(next);
    expect(group().rows).toEqual([]);
    await waitFor(() => expect(group().isGroupFailed(status("G0"))).toBe(true));
    expect(group().rows).toEqual([]);
  });
});

describe("하위 받기 실패 — 빈 결과가 아니라 실패로 남는다", () => {
  const subNodes = (): TableResponse<Row> => ({
    data: [],
    meta: { total_count: 2 },
    groups: {
      nodes: [
        { group_key: "region", group_value: "서울", count: 2, aggregates: {} },
        { group_key: "region", group_value: "부산", count: 1, aggregates: {} },
      ],
    },
  });

  function flaky() {
    const state = { fail: true };
    const queryFn = vi.fn(async (): Promise<TableResponse<Row>> => {
      if (state.fail) throw new Error("boom");
      return subNodes();
    });
    return { state, queryFn };
  }

  it("실패는 isGroupFailed 로 드러나고 펼침은 유지된다. 다시 펼치면 다시 시도하고, retry 로 성공한다", async () => {
    const { state, queryFn } = flaky();
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 2 }),
    { wrapper: wrap() },
    );
    const path = result.current.tree[1]!.path;
    expect(result.current.isGroupFailed(path)).toBe(false);

    act(() => result.current.expand.toggle(path));
    await waitFor(() => expect(result.current.isGroupFailed(path)).toBe(true));
    expect((result.current.getGroupError(path) as Error).message).toBe("boom");
    expect(result.current.expand.isExpanded(path)).toBe(true);
    expect(result.current.tree[1]!.children).toBeUndefined();
    expect(result.current.expand.isLoading).toBe(false);
    // 다른 그룹은 실패가 아니다
    expect(result.current.isGroupFailed(result.current.tree[0]!.path)).toBe(false);

    // 접었다 다시 펼치면 다시 받는다 (여전히 실패)
    act(() => result.current.expand.toggle(path));
    act(() => result.current.expand.toggle(path));
    expect(result.current.isGroupFailed(path)).toBe(false);         // 받는 중에는 실패가 아니다
    await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.isGroupFailed(path)).toBe(true));

    state.fail = false;
    act(() => result.current.retry(path));
    await waitFor(() => expect(result.current.tree[1]!.children).toHaveLength(2));
    expect(queryFn).toHaveBeenCalledTimes(3);
    expect(result.current.isGroupFailed(path)).toBe(false);
    expect(result.current.getGroupError(path)).toBeUndefined();
  });

  it("실패한 그룹을 접었다 펼치면 다시 받아 성공한다", async () => {
    const { state, queryFn } = flaky();
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 2 }),
    { wrapper: wrap() },
    );
    const path = result.current.tree[0]!.path;
    act(() => result.current.expand.toggle(path));
    await waitFor(() => expect(result.current.isGroupFailed(path)).toBe(true));

    state.fail = false;
    act(() => result.current.expand.toggle(path));
    act(() => result.current.expand.toggle(path));
    await waitFor(() => expect(result.current.tree[0]!.children).toHaveLength(2));
    expect(result.current.isGroupFailed(path)).toBe(false);
    expect(queryFn).toHaveBeenCalledTimes(2);
  });

  it("단계 펼치기는 실패한 그룹에서 멈추고 되풀이해 요청하지 않는다", async () => {
    const { queryFn } = flaky();
    const { result } = renderHook(() =>
      useServerGrouping<Row>({ request: REQUEST, queryFn, grouping: REQUEST.grouping!, columns, headers: NODES, batchSize: 2 }),
    { wrapper: wrap() },
    );
    act(() => { result.current.expand.expandToDepth(1); });
    await waitFor(() => expect(result.current.expand.isLoading).toBe(false));
    expect(result.current.tree.every((n) => result.current.isGroupFailed(n.path))).toBe(true);
    await new Promise((r) => setTimeout(r, 30));
    expect(queryFn).toHaveBeenCalledTimes(2);
  });
});
