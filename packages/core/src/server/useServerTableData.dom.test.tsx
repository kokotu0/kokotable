import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { buildColumns } from "../columns/ColumnBuilder";
import { createColumnHelper } from "../columns/helper";
import { type TableColumnDefs, type TableRequest, type TableResponse } from "@koko-table/core";
import { useTableSearch } from "kokotable/engine";
import { useServerTableData } from "./useServerTableData";

interface Row { idx: number; status: string; amount: number; planned_process_date?: string }

const helper = createColumnHelper<Row>();
const columns: TableColumnDefs<Row> = buildColumns<Row>([
  helper.text({ key: "status", header: "상태", options: [{ label: "완료", value: "완료" }] }),
  helper.number({ key: "amount", header: "금액" }).setAgg({ aggregations: ["sum"] }),
  helper.date({ key: "planned", header: "예정일", sort: { expandsTo: ["planned_process_date"] } }),
]);

describe("useServerTableData 는 TableSearch.request 를 그대로 보낸다", () => {
  it("aggregation·펼친 sorting·배열 enum 값이 요청에 실린다", async () => {
    const requests: TableRequest[] = [];
    const queryFn = vi.fn(async (request: TableRequest): Promise<TableResponse<Row>> => {
      requests.push(request);
      return { data: [], meta: { total_count: 0 } };
    });

    const { result } = renderHook(
      () => {
        const search = useTableSearch<Row>({ columns });
        const data = useServerTableData<Row>({ request: search.request, queryFn, queryKey: ["t"] });
        return { search, data };
      },
    );
    await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1));

    act(() => {
      result.current.search.setFilter("status", "완료");
      result.current.search.apply();
    });
    act(() => result.current.search.setSorting([{ id: "planned", desc: false }]));
    act(() => result.current.search.setGrouping(["status"]));
    await waitFor(() => expect(requests.length).toBeGreaterThanOrEqual(4));

    const last = requests[requests.length - 1]!;
    expect(last.columnFilters).toEqual([{ id: "status", value: ["완료"] }]);
    expect(last.sorting).toEqual([{ id: "planned_process_date", desc: false }]);
    expect(last.grouping).toEqual(["status"]);
    expect(last.aggregation).toEqual({ amount: ["sum"] });
    // grouping 이 있으면 백엔드 계약대로 최상위 groupExpansion 이 덧붙는다
    expect(last.groupExpansion).toEqual({ path: [], offset: 0, limit: 30 });
    expect(last.pagination).toEqual({ pageIndex: 0, pageSize: 30 });
    // 그룹 직전 요청(grouping 없음)은 요청 객체가 그대로 (참조 동일)
    const beforeGrouping = requests[requests.length - 2]!;
    expect(beforeGrouping.grouping).toBeUndefined();
    expect(beforeGrouping.groupExpansion).toBeUndefined();
  });

  it("grouping 이 없으면 요청 객체를 그대로(참조 동일) 보내고 groupExpansion 도 없다", async () => {
    const requests: TableRequest[] = [];
    const queryFn = vi.fn(async (request: TableRequest): Promise<TableResponse<Row>> => {
      requests.push(request);
      return { data: [], meta: { total_count: 0 } };
    });
    const { result } = renderHook(
      () => {
        const search = useTableSearch<Row>({ columns });
        const data = useServerTableData<Row>({ request: search.request, queryFn, queryKey: ["plain"] });
        return { search, data };
      },
    );
    await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1));
    expect(requests[0]).toBe(result.current.search.request);
    expect("groupExpansion" in requests[0]!).toBe(false);
  });

  it("wire: groupExpansion.offset 은 pageIndex*pageSize 이고 백엔드 TableRequest 키만 나간다", async () => {
    const requests: TableRequest[] = [];
    const queryFn = vi.fn(async (request: TableRequest): Promise<TableResponse<Row>> => {
      requests.push(request);
      return { data: [], meta: { total_count: 0 }, groups: { nodes: [] } };
    });
    const { result } = renderHook(
      () => {
        const search = useTableSearch<Row>({
          columns,
          initial: { pagination: { pageIndex: 2, pageSize: 10 }, grouping: ["status"] },
        });
        const request: TableRequest = { ...search.request };
        const data = useServerTableData<Row>({ request, queryFn, queryKey: ["page"] });
        return { search, data };
      },
    );
    await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1));
    const sent = requests[0]!;
    expect(sent.groupExpansion).toEqual({ path: [], offset: 20, limit: 10 });
    expect(sent.pagination).toEqual({ pageIndex: 2, pageSize: 10 });
    expect(sent.grouping).toEqual(["status"]);
    // JSON 직렬화 후에도 백엔드 TableRequest 키만 남는다
    const keys = Object.keys(JSON.parse(JSON.stringify(sent)));
    for (const key of keys) {
      expect([
        "columnFilterFns", "columnFilters", "globalFilter", "globalfilterFns", "virtualColumns",
        "pagination", "sorting", "grouping", "groupExpansion", "aggregation",
      ]).toContain(key);
    }
    await waitFor(() => expect(result.current.data.groups).toEqual({ nodes: [] }));
    expect(result.current.data.rows).toEqual([]);
  });
});

// 조건이 바뀐 재조회와 같은 조건의 무효화 재조회를 2층이 가른다
describe("useServerTableData 재조회 이유", () => {
  it("조건이 바뀌면 request, 같은 조건의 refetch 는 background — 끝나면 둘 다 undefined", async () => {
    let release: (() => void) | null = null;
    const queryFn = vi.fn(async (): Promise<TableResponse<Row>> => {
      await new Promise<void>((resolve) => { release = resolve; });
      return { data: [{ idx: 1, status: "완료", amount: 1 }], meta: { total_count: 1 } };
    });
    const { result } = renderHook(
      () => {
        const search = useTableSearch<Row>({ columns });
        const data = useServerTableData<Row>({ request: search.request, queryFn, queryKey: ["reason"] });
        return { search, data };
      },
    );
    // 첫 조회 — 재조회가 아니다
    expect(result.current.data.isRefetching).toBe(false);
    expect(result.current.data.refetchReason).toBeUndefined();
    await waitFor(() => expect(release).not.toBeNull());
    await act(async () => { release!(); release = null; });
    await waitFor(() => expect(result.current.data.isLoading).toBe(false));

    // 같은 조건 무효화 재조회 → background
    act(() => { result.current.data.refetch(); });
    await waitFor(() => expect(result.current.data.isRefetching).toBe(true));
    expect(result.current.data.refetchReason).toBe("background");
    await waitFor(() => expect(release).not.toBeNull());
    await act(async () => { release!(); release = null; });
    await waitFor(() => expect(result.current.data.isRefetching).toBe(false));
    expect(result.current.data.refetchReason).toBeUndefined();

    // 조건 변경 재조회 → request (이전 행은 keepPreviousData 로 남아 있다)
    act(() => { result.current.search.setFilter("status", "완료"); result.current.search.apply(); });
    await waitFor(() => expect(result.current.data.isRefetching).toBe(true));
    expect(result.current.data.refetchReason).toBe("request");
    expect(result.current.data.rows.length).toBe(1);
    await waitFor(() => expect(release).not.toBeNull());
    await act(async () => { release!(); release = null; });
    await waitFor(() => expect(result.current.data.isRefetching).toBe(false));
  });
});

describe("전역 검색 대상 열(globalFilterFields)", () => {
  it("검색어가 있을 때만 싣고, 서버가 본 열이 없거나 다르면 개발 경고를 한 번 낸다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const requests: TableRequest[] = [];
    // 처음 두 응답은 새 서버처럼 본 열을 돌려주고, 그 뒤는 옛 서버처럼 돌려주지 않는다
    let echo = true;
    const queryFn = vi.fn(async (request: TableRequest): Promise<TableResponse<Row>> => {
      requests.push(request);
      return { data: [], meta: { total_count: 0, ...(echo && request.globalFilterFields && { globalFilterFields: request.globalFilterFields }) } };
    });

    const { result } = renderHook(
      () => {
        const search = useTableSearch<Row>({ columns });
        const data = useServerTableData<Row>({ request: search.request, queryFn, queryKey: ["fields"] });
        return { search, data };
      },
    );
    await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1));
    expect(requests[0]).not.toHaveProperty("globalFilterFields");

    // 공백만인 검색어는 검색이 아니다 — 목록을 싣지 않는다
    act(() => {
      result.current.search.setGlobalFilter("   ");
      result.current.search.apply();
    });
    await waitFor(() => expect(requests.length).toBe(2));
    expect(requests[1]).not.toHaveProperty("globalFilterFields");

    // 선언한 글자 열만(숫자 · 날짜 열은 빠진다)
    act(() => {
      result.current.search.setGlobalFilter("완료");
      result.current.search.apply();
    });
    await waitFor(() => expect(requests.length).toBe(3));
    expect(requests[2]!.globalFilterFields).toEqual(["status"]);
    expect(warn).not.toHaveBeenCalled();

    echo = false;
    act(() => {
      result.current.search.setGlobalFilter("대기");
      result.current.search.apply();
    });
    await waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
    expect(String(warn.mock.calls[0]![0])).toContain("meta.globalFilterFields");

    act(() => {
      result.current.search.setGlobalFilter("취소");
      result.current.search.apply();
    });
    await waitFor(() => expect(requests.length).toBe(5));
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
