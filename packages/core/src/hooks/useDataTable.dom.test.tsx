import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import type { TableColumnDefs } from "../types/column";
import { useTableSearch } from "../state/useTableSearch";
import { useTableData } from "./useTableData";
import { useDataTable } from "./useDataTable";
import { cellText } from "../columns/cellDecor";
import { load } from "../columns/props";
import { selectOptionsOf } from "../columns/read";
import {
  toContentSource, toFilterSource, toPaginationSource, toSelectionSource, toSortSource,
} from "../adapters/sources";

interface Row {
  idx: number;
  customer: string;
  amount: number | null;
}

const columns: TableColumnDefs<Row> = [
  { id: "customer", accessorKey: "customer", header: "거래처", meta: { dataType: "text" } },
  { id: "amount", accessorKey: "amount", header: "금액", meta: { dataType: "number" } },
  { id: "memo", accessorKey: "memo", header: "메모", meta: { visibility: "hidden" } },
  { id: "internal", accessorKey: "internal", header: "", meta: { visibility: "never" } },
  { id: "category", accessorKey: "category", header: "분류", meta: { visibility: "never" }, filter: { hidden: false } },
];

const rows: Row[] = [
  { idx: 1, customer: "도 담 상사", amount: 1000 },
  { idx: 2, customer: "ACME Corp", amount: 5000 },
  { idx: 3, customer: "무진상사", amount: null },
];

function setup(pageSize = 2) {
  return renderHook(() => {
    const [tick, setTick] = useState(0);
    const search = useTableSearch<Row>({
      columns,
      initial: { pagination: { pageIndex: 0, pageSize } },
    });
    const data = useTableData<Row>({ columns, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns, search, data });
    return { search, data, table, tick, rerender: () => setTick((t) => t + 1) };
  });
}

describe("세 구역 모두 테이블 인스턴스 하나만으로 성립한다", () => {
  it("필터 / 콘텐츠 / 페이지 / 정렬 / 선택 계약이 모두 나온다", () => {
    const { result } = setup();
    expect(toFilterSource(result.current.table).getFilterFields().map((f) => f.id))
      .toEqual(["customer", "amount", "memo", "category"]); // never + filter.hidden:false 는 필터 필드로 남는다
    expect(toContentSource(result.current.table).getRows().map((r) => r.idx)).toEqual([1, 2]);
    expect(toPaginationSource(result.current.table).getPagination())
      .toEqual({ pageIndex: 0, pageSize: 2, total: 3, pageCount: 2 });
    expect(toSortSource(result.current.table).getSort()).toEqual([]);
    expect(toSelectionSource(result.current.table).getSelectedRows()).toEqual([]);
  });

  it("필터 구역은 search 에 위임한다 — 값이 한 곳에서만 관리된다", () => {
    const { result } = setup();
    act(() => {
      toFilterSource(result.current.table).getFilterFields()[0]!.onChange("도담");
    });
    expect(result.current.search.draft.columnFilters).toEqual([{ id: "customer", value: "도담" }]);
  });
});

describe("선택지 load(fn)", () => {
  it("열을 렌더마다 만들어도 한 번만 부르고, 칸과 필터가 같은 목록을 본다", async () => {
    const fetchCustomers = vi.fn(async () => [{ value: "acme", label: "ACME Corp" }]);
    let renders = 0;
    const { result } = renderHook(() => {
      // 끝없이 다시 그리면 시험도 끝나지 않는다
      if (++renders > 50) throw new Error("다시 그리기가 끝나지 않습니다");
      const inline: TableColumnDefs<Row> = [{
        header: "묶음", columns: [{ accessorFn: (row) => row.customer, header: "거래처", meta: { optionsLoad: load(() => fetchCustomers()) } }],
      }, { id: "header:거래처", accessorKey: "customer", header: "코드", meta: { optionsLoad: load(() => fetchCustomers()) } }];
      const search = useTableSearch<Row>({ columns: inline });
      const data = useTableData<Row>({ columns: inline, request: search.request, data: rows });
      const table = useDataTable<Row>({ columns: inline, search, data });
      const cells = table.getAllLeafColumns().map((column) => cellText(column.columnDef, "acme"));
      return [...cells, selectOptionsOf(search.getFilterFields()[0])?.at(-1)?.label];
    });
    await waitFor(() => expect(result.current).toEqual(["ACME Corp", "ACME Corp", "ACME Corp"]));
    expect(fetchCustomers).toHaveBeenCalledTimes(2);
  });

  it("열 id 까지 렌더마다 새로 지어도 다시 그리기가 끝난다 — 검색만 쓰는 화면", () => {
    let renders = 0;
    renderHook(() => {
      if (++renders > 50) throw new Error("다시 그리기가 끝나지 않습니다");
      return useTableSearch<Row>({ columns: [{ id: `slot${renders}`, header: "거래처", meta: { optionsLoad: load(async () => []) } }] });
    });
  });
});

describe("컬럼 표시", () => {
  it("visibility: hidden 은 기본 숨김", () => {
    const { result } = setup();
    expect(result.current.table.getState().columnVisibility.memo).toBe(false);
    expect(result.current.table.getVisibleLeafColumns().map((c) => c.id))
      .toEqual(["customer", "amount"]);
  });

  it("visibility: never + 필터 유지 열도 토글·프리셋으로 되살아나지 않는다", () => {
    const { result } = setup();
    expect(result.current.table.getState().columnVisibility.category).toBe(false);
    act(() => { result.current.table.setColumnVisibility({ category: true }); });
    expect(result.current.table.getState().columnVisibility.category).toBe(false);
  });

  it("resetColumnVisibility() 는 정의 기본값으로 — hidden 은 숨김으로 남고 never 도 그대로", () => {
    const { result } = setup();
    act(() => { result.current.table.setColumnVisibility({ memo: true, customer: false }); });
    expect(result.current.table.getState().columnVisibility.customer).toBe(false);
    act(() => { result.current.table.resetColumnVisibility(); });
    const visibility = result.current.table.getState().columnVisibility;
    expect(visibility.memo).toBe(false);
    expect(visibility.internal).toBe(false);
    expect(visibility.customer).not.toBe(false);
  });

  it("묶음 머리 안의 기본 숨김·never 열도 처음부터 숨는다", () => {
    const nested = [
      { id: "customer", accessorKey: "customer", header: "거래처" },
      {
        header: "묶음",
        columns: [
          { id: "memo", accessorKey: "memo", header: "메모", meta: { visibility: "hidden" } },
          { id: "internal", accessorKey: "internal", header: "", meta: { visibility: "never" } },
        ],
      },
    ] as unknown as TableColumnDefs<Row>;
    const { result } = renderHook(() => {
      const search = useTableSearch<Row>({ columns: nested });
      const data = useTableData<Row>({ columns: nested, request: search.request, data: rows });
      return useDataTable<Row>({ columns: nested, search, data });
    });
    expect(result.current.getState().columnVisibility).toMatchObject({ memo: false, internal: false });
    act(() => { result.current.setColumnVisibility({ internal: true }); });
    expect(result.current.getState().columnVisibility.internal).toBe(false);
  });

  it("visibility: never 는 토글로도 되살아나지 않는다", () => {
    const { result } = setup();
    act(() => { result.current.table.setColumnVisibility({ internal: true, memo: true }); });
    expect(result.current.table.getState().columnVisibility.internal).toBe(false);
    // 기본 숨김은 되살아난다 (사용자 토글이 이긴다)
    expect(result.current.table.getState().columnVisibility.memo).toBe(true);
  });
});

/**
 * 리렌더마다 새 참조를 넘기면 TanStack row model 메모가 매번 무효화되고,
 * 그 `onChange` 가 auto-reset 을 큐에 넣어 상태를 바꾼다 -> 다시 렌더 -> 무한 루프.
 * 실제로 브라우저 탭이 멈췄던 회귀다 (jsdom 은 이 루프를 재현하지 못하므로
 * 증상 대신 **원인인 참조 안정성**을 직접 고정한다).
 */
describe("TanStack 에 넘기는 state 는 참조가 안정적이다", () => {
  it("리렌더해도 grouping 배열 참조가 그대로다", () => {
    const { result } = setup();
    const before = result.current.table.getState().grouping;
    act(() => { result.current.rerender(); });
    act(() => { result.current.rerender(); });
    expect(result.current.tick).toBe(2);
    expect(result.current.table.getState().grouping).toBe(before);
  });

  it("리렌더해도 state 슬라이스 참조가 그대로다", () => {
    const { result } = setup();
    const state = result.current.table.getState();
    const before = {
      sorting: state.sorting,
      pagination: state.pagination,
      columnVisibility: state.columnVisibility,
    };
    act(() => { result.current.rerender(); });
    const after = result.current.table.getState();
    expect(after.sorting).toBe(before.sorting);
    expect(after.pagination).toBe(before.pagination);
    expect(after.columnVisibility).toBe(before.columnVisibility);
  });

  it("TanStack 의 grouped/expanded row model 을 등록하지 않는다", () => {
    // 그룹핑은 useGrouping 이 따로 계산한다. 등록하면 쓰지도 않는
    // auto-reset 기계장치가 붙어 위 루프의 방아쇠가 된다.
    const { result } = setup();
    expect(result.current.table.options.getGroupedRowModel).toBeUndefined();
    expect(result.current.table.options.getExpandedRowModel).toBeUndefined();
  });
});

describe("2층이 계산한 결과를 테이블이 다시 거르지 않는다", () => {
  it("manual 플래그가 켜져 있다", () => {
    const { result } = setup();
    expect(result.current.table.options.manualFiltering).toBe(true);
    expect(result.current.table.options.manualSorting).toBe(true);
    expect(result.current.table.options.manualPagination).toBe(true);
  });

  it("정렬은 2층 결과 순서를 유지한다", () => {
    const { result } = setup(10);
    act(() => { result.current.search.setSorting([{ id: "amount", desc: true }]); });
    // NULL 은 내림차순에서도 뒤(서버와 같음). TanStack 이 다시 정렬하면 순서가 달라진다.
    expect(result.current.table.getRowModel().rows.map((r) => r.original.idx)).toEqual([2, 1, 3]);
  });
});

describe("테이블 인스턴스 확장", () => {
  it("search 와 data 가 인스턴스에 얹혀 있다", () => {
    const { result } = setup();
    expect(result.current.table.search).toBe(result.current.search);
    expect(result.current.table.data).toBe(result.current.data);
  });

  it("getState 를 감싸지 않는다 — 렌더가 반복돼도 래퍼가 쌓이지 않는다", () => {
    const { result } = setup();
    const before = result.current.table.getState;
    act(() => { result.current.rerender(); });
    act(() => { result.current.rerender(); });
    act(() => { result.current.rerender(); });
    expect(result.current.table.getState).toBe(before);
    expect(result.current.table.getState().pagination.pageSize).toBe(2);
  });

  it("테이블 정렬 토글이 검색 상태로 되돌아온다", () => {
    const { result } = setup(10);
    act(() => { result.current.table.getColumn("amount")!.toggleSorting(true); });
    expect(result.current.search.params.sorting).toEqual([{ id: "amount", desc: true }]);
  });
});
