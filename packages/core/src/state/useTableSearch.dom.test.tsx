import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { TableColumnDefs } from "../types/column";
import { useTableSearch } from "./useTableSearch";
import { useTableData } from "../hooks/useTableData";
import { paginationSource, contentSource, toFilterSource } from "../adapters/sources";
import { defineFilterKind, filterSpec } from "../filters/kind";
import { numberKind } from "../filters/kinds";
import { configureTableDefaults, getTableDefaults } from "../defaults";

interface Row {
  idx: number;
  customer: string;
  amount: number | null;
  status: string | null;
}

const columns: TableColumnDefs<Row> = [
  { id: "customer", header: "거래처", meta: { dataType: "text" } },
  { id: "amount", header: "금액", meta: { dataType: "number" } },
  {
    id: "status",
    header: "상태",
    meta: { dataType: "enum" },
    filter: { variant: "select", operators: ["inArray", "notInArray"], applyOnChange: true },
  },
  { id: "memo", header: "메모", filter: { hidden: true } },
  { id: "내부용", header: "내부", meta: { visibility: "never" } },
  { id: "category", header: "분류", meta: { visibility: "never" }, filter: { hidden: false } },
];

const rows: Row[] = [
  { idx: 1, customer: "도 담 상사", amount: 1000, status: "완료" },
  { idx: 2, customer: "ACME Corp", amount: 5000, status: "진행" },
  { idx: 3, customer: "무진상사", amount: null, status: null },
];

describe("연산자 — 컬럼 선언을 그대로 쓴다 (useFilterFnsInit 제거)", () => {
  it("첫 렌더에 이미 확정돼 있다 — effect 를 기다리지 않는다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    expect(result.current.operators).toEqual({
      customer: "fuzzy",
      amount: "betweenInclusive",
      status: "inArray",
      memo: "fuzzy",
      내부용: "fuzzy",
      category: "fuzzy",
    });
  });

  it.each(["topPercent", "bottomPercent"])("직접 주입한 %s를 다른 조건으로 바꾸어 보내지 않는다", (op) => {
    const initial = { columnFilters: [{ id: "amount", value: 10 }], columnFilterFns: { amount: op as never } };
    const { result } = renderHook(() => useTableSearch<Row>({ columns, initial }));
    // 잘못된 요청은 서버와 클라이언트 엔진이 원래 연산자 이름으로 거절해야 한다.
    expect(result.current.request.columnFilterFns).toEqual({ amount: op });
    act(() => {
      result.current.setOperator("amount", "equals");
      result.current.apply();
    });
    expect(result.current.request.columnFilters).toEqual([]);
    expect(result.current.request.columnFilterFns).toEqual({});
  });

  it("초기 상태에 그대로 들어 있다 — 별도 초기화 단계가 없다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    expect(result.current.params.columnFilterFns.amount).toBe("betweenInclusive");
    expect(result.current.draft.columnFilterFns).toEqual(result.current.params.columnFilterFns);
  });

  /**
   * 전에는 전 열의 연산자를 통째로 실었다("원본과 같은 모양"). 그 이유로 적혀 있던 "서버가 컬럼
   * 기본값을 참조하는 경로" 는 `servers/python/` 에 없다 — `columnFilters` 에 있는 id 만 조회하고 없으면
   * `fuzzy` 로 떨어진다. 값 없는 열의 연산자는 아무 데서도 읽히지 않아 전송만 늘렸다.
   */
  it("첫 렌더의 request 에는 연산자가 실리지 않는다 — 실릴 필터가 없다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    expect(result.current.request.columnFilters).toEqual([]);
    expect(result.current.request.columnFilterFns).toEqual({});
  });

  // 서버에 없는 표시 전용 잎을 날짜별로 만들더라도 요청에 연산자가 늘어나면 안 된다.
  it("enableColumnFilter: false 인 열은 연산자를 만들지 않는다", () => {
    const withDisplayLeaf = [
      ...columns,
      { id: "2026-09-19__views", accessorKey: "views", header: "조회수", enableColumnFilter: false },
    ] as unknown as typeof columns;
    const { result } = renderHook(() => useTableSearch<Row>({ columns: withDisplayLeaf }));
    expect(result.current.operators["2026-09-19__views"]).toBeUndefined();
    // 필터 패널에도 안 나온다
    expect(result.current.getFilterFields().map((f) => f.id)).not.toContain("2026-09-19__views");
    // 다른 열은 그대로다
    expect(result.current.operators.customer).toBe("fuzzy");
  });

  it("화면 상태(operators)는 전 열을 그대로 들고 있다 — 줄인 것은 요청뿐이다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    expect(result.current.operators).toMatchObject({
      customer: "fuzzy",
      amount: "betweenInclusive",
      status: "inArray",
      memo: "fuzzy",
      category: "fuzzy",
    });
  });

  it("initialOperators 가 컬럼 기본값을 덮는다", () => {
    const { result } = renderHook(() =>
      useTableSearch<Row>({ columns, initialOperators: { amount: "equals" } }),
    );
    expect(result.current.operators.amount).toBe("equals");
  });
});

/**
 * 연산자도 조회 조건이다. draft 밖에 두면 `fuzzy -> equals` 로 바꾸는 순간
 * 검색 버튼을 누르지 않았는데 결과가 바뀌고 isDirty 도 올라가지 않는다.
 */
describe("연산자 변경은 검색 버튼을 거친다", () => {
  it("바꿔도 적용 전까지는 params 가 그대로다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setFilter("customer", "도담"));
    act(() => result.current.apply());
    act(() => result.current.setOperator("customer", "startsWith"));
    expect(result.current.draftOperators.customer).toBe("startsWith");
    expect(result.current.operators.customer).toBe("fuzzy");
    // 값이 실려 있어야 연산자도 실린다
    expect(result.current.request.columnFilterFns!.customer).toBe("fuzzy");
  });

  it("값이 그대로여도 isDirty 가 올라간다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setOperator("customer", "equals"));
    expect(result.current.isDirty).toBe(true);
  });

  it("apply 하면 반영된다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => {
      result.current.setOperator("customer", "equals");
      result.current.apply();
    });
    expect(result.current.operators.customer).toBe("equals");
    expect(result.current.isDirty).toBe(false);
  });

  it("reset 하면 컬럼 기본값으로 돌아간다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => {
      result.current.setOperator("customer", "startsWith");
      result.current.apply();
    });
    expect(result.current.operators.customer).toBe("startsWith");
    act(() => result.current.reset());
    expect(result.current.operators.customer).toBe("fuzzy");
  });

  it("필터 UI 는 편집 중인 연산자를 본다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setOperator("customer", "equals"));
    const field = result.current.getFilterFields().find((f) => f.id === "customer")!;
    expect(field.operator).toBe("equals");
  });
});

/**
 * `empty` 같은 연산자는 값을 안 쓴다. 그래도 `columnFilters` 에 항목이 없으면
 * 서버도 클라이언트도 그 컬럼을 훑지 않아 아무 일도 일어나지 않는다.
 */
describe("값 없는 연산자", () => {
  it("고르면 필터 항목이 함께 생긴다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setOperator("customer", "empty"));
    expect(result.current.draft.columnFilters).toEqual([{ id: "customer", value: true }]);
  });

  it("적용하면 요청에 실린다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => {
      result.current.setOperator("customer", "empty");
      result.current.apply();
    });
    expect(result.current.request.columnFilters).toEqual([{ id: "customer", value: true }]);
    expect(result.current.request.columnFilterFns!.customer).toBe("empty");
  });

  it("다시 값 쓰는 연산자로 돌아가면 남은 true 를 지운다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setOperator("customer", "empty"));
    act(() => result.current.setOperator("customer", "fuzzy"));
    expect(result.current.draft.columnFilters).toEqual([]);
  });
});

describe("draft / params / apply", () => {
  it("setFilter 는 draft 만 바꾼다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setFilter("customer", "도담"));
    expect(result.current.draft.columnFilters).toEqual([{ id: "customer", value: "도담" }]);
    expect(result.current.params.columnFilters).toEqual([]);
    expect(result.current.isDirty).toBe(true);
  });

  it("apply 가 draft 를 params 로 옮긴다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => {
      result.current.setFilter("customer", "도담");
      result.current.apply();
    });
    expect(result.current.params.columnFilters).toEqual([{ id: "customer", value: "도담" }]);
    expect(result.current.isDirty).toBe(false);
  });

  it("apply 는 첫 페이지로 되돌린다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setPageIndex(3));
    expect(result.current.params.pagination.pageIndex).toBe(3);
    act(() => {
      result.current.setFilter("customer", "도담");
      result.current.apply();
    });
    expect(result.current.params.pagination.pageIndex).toBe(0);
  });

  it("빈 값 입력은 isDirty 를 올리지 않는다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setFilter("customer", ""));
    expect(result.current.isDirty).toBe(false);
  });

  it("applyOnChange 컬럼은 값 변경 즉시 반영된다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setFilter("status", ["완료"]));
    expect(result.current.params.columnFilters).toEqual([{ id: "status", value: ["완료"] }]);
    expect(result.current.isDirty).toBe(false);
  });

  it("applyOnChange 가 없는 컬럼은 button 모드(기본)에서 draft 에만 쌓인다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    expect(result.current.searchMode).toBe("button");
    act(() => result.current.setFilter("customer", "도"));
    expect(result.current.params.columnFilters).toEqual([]);
    expect(result.current.isDirty).toBe(true);
  });

  it("정렬과 페이지는 검색 버튼 없이 즉시 반영된다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setSorting([{ id: "amount", desc: true }]));
    expect(result.current.params.sorting).toEqual([{ id: "amount", desc: true }]);
    expect(result.current.isDirty).toBe(false);
  });

  it("페이지 크기를 바꾸면 첫 페이지로", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setPageIndex(2));
    act(() => result.current.setPageSize(50));
    expect(result.current.params.pagination).toEqual({ pageIndex: 0, pageSize: 50 });
  });

  it("reset 은 초기 조건으로 돌린다", () => {
    const { result } = renderHook(() =>
      useTableSearch<Row>({ columns, initial: { globalFilter: "초기" } }),
    );
    act(() => {
      result.current.setGlobalFilter("바뀜");
      result.current.apply();
    });
    expect(result.current.params.globalFilter).toBe("바뀜");
    act(() => result.current.reset());
    expect(result.current.params.globalFilter).toBe("초기");
  });

  it("한 핸들러에서 여러 필터를 넣고 바로 apply 해도 전부 실린다", () => {
    // 원본의 ref 동기화(updater 안에서 갱신)는 React 가 updater 를 지연 실행하면
    // 낡은 값을 읽어 마지막 입력만 남거나 아예 비어서 나갔다.
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => {
      result.current.setFilter("customer", "도담");
      result.current.setFilter("amount", [100, 200]);
      result.current.setGlobalFilter("전역");
      result.current.apply();
    });
    expect(result.current.params.columnFilters).toEqual([
      { id: "customer", value: "도담" },
      { id: "amount", value: [100, 200] },
    ]);
    expect(result.current.params.globalFilter).toBe("전역");
  });

  it("onApply 콜백이 적용된 조건과 함께 불린다", () => {
    const applied: string[] = [];
    const { result } = renderHook(() =>
      useTableSearch<Row>({ columns, onApply: (p) => applied.push(p.globalFilter) }),
    );
    act(() => {
      result.current.setGlobalFilter("x");
      result.current.apply();
    });
    expect(applied).toEqual(["x"]);
  });
});

describe("request 조립", () => {
  it("전역 검색어와 가상 열 식만 보내고 연산자 기본값과 표시 이름은 넣지 않는다", () => {
    const virtualColumns = { vc_1: { expr: "{amount} * 2" } };
    const { result } = renderHook(() => useTableSearch<Row>({
      columns, initial: { virtualColumns, virtualColumnNames: { vc_1: "두 배" } },
    }));
    act(() => result.current.setGlobalFilter("가 나"));
    expect(result.current.request.globalFilter).toBeUndefined();
    act(() => result.current.apply());
    expect(result.current.request).toMatchObject({ globalFilter: "가 나", virtualColumns });
    expect(result.current.request).not.toHaveProperty("globalfilterFns");
    expect(result.current.request).not.toHaveProperty("virtualColumnNames");
    expect(result.current.params.virtualColumnNames).toEqual({ vc_1: "두 배" });
  });


  it("미입력 필터는 요청에서 빠지고, 그 연산자도 같이 빠진다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => {
      result.current.setFilter("customer", "");
      result.current.setFilter("amount", [null, null]);
      result.current.apply();
    });
    expect(result.current.request.columnFilters).toEqual([]);
    expect(result.current.request.columnFilterFns).toEqual({});
  });

  it("값이 있는 것만 연산자가 실린다 — 나머지는 상태에만 남는다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => {
      result.current.setFilter("customer", "도담");
      result.current.setFilter("amount", [null, null]);
      result.current.apply();
    });
    expect(result.current.request.columnFilterFns).toEqual({ customer: "fuzzy" });
    // 화면 상태는 전 열을 그대로 들고 있다
    expect(result.current.operators.amount).toBe("betweenInclusive");
  });
});

describe("FilterSource — 필터 구역", () => {
  it("테이블 없이 필터 필드를 낸다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    const fields = toFilterSource(result.current).getFilterFields();
    expect(fields.map((f) => f.id)).toEqual(["customer", "amount", "status", "category"]);
  });

  it("filter.hidden 과 visibility: never 는 빠진다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    const ids = result.current.getFilterFields().map((f) => f.id);
    expect(ids).not.toContain("memo");
    expect(ids).not.toContain("내부용");
    // never 라도 filter.hidden 을 false 로 명시하면 필터 필드로 남는다
    expect(ids).toContain("category");
  });

  it("필드의 onChange 가 draft 를 바꾼다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => {
      const field = result.current.getFilterFields().find((f) => f.id === "customer")!;
      field.onChange("도담");
    });
    expect(result.current.draft.columnFilters).toEqual([{ id: "customer", value: "도담" }]);
    expect(result.current.getFilterFields().find((f) => f.id === "customer")?.value).toBe("도담");
  });

  it("연산자 후보와 커스텀 렌더러가 필드에 실린다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    const status = result.current.getFilterFields().find((f) => f.id === "status")!;
    expect(status.operatorOptions).toEqual(["inArray", "notInArray"]);
    expect(status.apply).toBeTypeOf("function");
    const customer = result.current.getFilterFields().find((f) => f.id === "customer")!;
    expect(customer.apply).toBeUndefined();
  });
});

describe("세 구역 — 필터 / 콘텐츠 / 페이지네이션", () => {
  const setup = (pageSize = 2) =>
    renderHook(() => {
      const search = useTableSearch<Row>({
        columns,
        initial: { pagination: { pageIndex: 0, pageSize } },
      });
      const data = useTableData<Row>({ columns, request: search.request, data: rows });
      return { search, data };
    });

  it("콘텐츠 구역은 데이터만으로 성립한다", () => {
    const { result } = setup();
    const content = contentSource(result.current.data);
    expect(content.getRows()).toHaveLength(2);
    expect(content.getStatus().isEmpty).toBe(false);
  });

  it("페이지네이션 구역은 검색 상태와 데이터를 합쳐 성립한다", () => {
    const { result } = setup();
    const pagination = paginationSource(result.current.search, result.current.data);
    expect(pagination.getPagination()).toEqual({
      pageIndex: 0, pageSize: 2, total: 3, pageCount: 2,
    });
  });

  it("페이지를 넘기면 콘텐츠가 따라간다", () => {
    const { result } = setup();
    act(() => paginationSource(result.current.search, result.current.data).setPageIndex(1));
    expect(contentSource(result.current.data).getRows().map((r) => r.idx)).toEqual([3]);
  });

  it("필터가 콘텐츠와 총 건수에 함께 반영된다", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setFilter("customer", "도담");
      result.current.search.apply();
    });
    expect(contentSource(result.current.data).getRows().map((r) => r.idx)).toEqual([1]);
    expect(paginationSource(result.current.search, result.current.data).getPagination().total).toBe(1);
  });

  it("0건이면 콘텐츠가 비었다고 알린다", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setFilter("customer", "없는거래처");
      result.current.search.apply();
    });
    expect(contentSource(result.current.data).getStatus().isEmpty).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// 검색 debounce — applyOnChange 가 글자마다 조회를 내지 않게
// ─────────────────────────────────────────────────────────────

describe("검색 debounce", () => {
  const debouncedColumns: TableColumnDefs<Row> = [
    { id: "customer", header: "거래처", meta: { dataType: "text" }, filter: { applyOnChange: true, debounceMs: 300 } },
    // 컬럼 단위 값 없음 — 옵션 기본값을 따른다
    { id: "amount", header: "금액", meta: { dataType: "number" }, filter: { applyOnChange: true } },
    { id: "status", header: "상태", meta: { dataType: "enum" }, filter: { variant: "select", applyOnChange: true, debounceMs: 100 } },
  ];

  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("지연 적용 — 입력 직후에는 draft 만 바뀌고 pendingApply 가 켜지며, 시간이 지나야 params 에 실린다", () => {
    const applied = vi.fn();
    const { result } = renderHook(() => useTableSearch<Row>({ columns: debouncedColumns, onApply: applied }));
    act(() => result.current.setFilter("customer", "도담"));
    expect(result.current.draft.columnFilters).toEqual([{ id: "customer", value: "도담" }]);
    expect(result.current.params.columnFilters).toEqual([]);
    expect(result.current.pendingApply).toBe(true);
    expect(applied).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(299); });
    expect(result.current.params.columnFilters).toEqual([]);
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.params.columnFilters).toEqual([{ id: "customer", value: "도담" }]);
    expect(result.current.pendingApply).toBe(false);
    expect(applied).toHaveBeenCalledTimes(1);
  });

  it("연타 병합 — 지연 안에 여러 번 넣으면 마지막 값으로 한 번만 조회한다", () => {
    const applied = vi.fn();
    const { result } = renderHook(() => useTableSearch<Row>({ columns: debouncedColumns, onApply: applied }));
    act(() => result.current.setFilter("customer", "도"));
    act(() => { vi.advanceTimersByTime(200); });
    act(() => result.current.setFilter("customer", "도담"));
    act(() => { vi.advanceTimersByTime(200); });
    act(() => result.current.setFilter("customer", "도담상사"));
    act(() => { vi.advanceTimersByTime(300); });
    expect(applied).toHaveBeenCalledTimes(1);
    expect(applied.mock.calls[0]![0].columnFilters).toEqual([{ id: "customer", value: "도담상사" }]);
    // 다른 컬럼이 걸어 둔 타이머와도 합쳐진다 — apply 는 draft 전체를 싣는다
    act(() => result.current.setFilter("customer", "A"));
    act(() => result.current.setFilter("status", ["완료"]));
    act(() => { vi.advanceTimersByTime(100); });
    expect(applied).toHaveBeenCalledTimes(2);
    expect(applied.mock.calls[1]![0].columnFilters).toEqual([
      { id: "customer", value: "A" }, { id: "status", value: ["완료"] },
    ]);
  });

  it("글자 · 숫자 칸은 지연을 아무도 정하지 않아도 button 모드 즉시 조회가 '치기를 멈춘 뒤' 기본 지연(300ms)에 나간다", () => {
    const applied = vi.fn();
    const { result } = renderHook(() => useTableSearch<Row>({ columns: debouncedColumns, onApply: applied }));
    // 내장 숫자 입력은 치는 동안 값을 넘긴다 — 1, 12, 120 을 잇달아 넣어도 조회는 한 번
    act(() => result.current.setFilter("amount", 1));
    act(() => { vi.advanceTimersByTime(100); });
    act(() => result.current.setFilter("amount", 12));
    act(() => { vi.advanceTimersByTime(100); });
    act(() => result.current.setFilter("amount", 120));
    act(() => { vi.advanceTimersByTime(299); });
    expect(applied).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(applied).toHaveBeenCalledTimes(1);
    expect(applied.mock.calls[0]![0].columnFilters).toEqual([{ id: "amount", value: 120 }]);
  });

  it("명시 apply 는 대기 중인 타이머를 취소하고 즉시 적용한다 — 타이머가 나중에 또 조회하지 않는다", () => {
    const applied = vi.fn();
    const { result } = renderHook(() => useTableSearch<Row>({ columns: debouncedColumns, onApply: applied }));
    act(() => result.current.setFilter("customer", "도담"));
    expect(result.current.pendingApply).toBe(true);
    act(() => result.current.apply());
    expect(result.current.params.columnFilters).toEqual([{ id: "customer", value: "도담" }]);
    expect(result.current.pendingApply).toBe(false);
    expect(applied).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(applied).toHaveBeenCalledTimes(1);
    // reset 도 대기를 버린다
    act(() => result.current.setFilter("customer", "x"));
    act(() => result.current.reset());
    act(() => { vi.advanceTimersByTime(1000); });
    expect(applied).toHaveBeenCalledTimes(1);
    expect(result.current.params.columnFilters).toEqual([]);
  });

  it("언마운트하면 대기 중인 조회가 나가지 않는다", () => {
    const applied = vi.fn();
    const { result, unmount } = renderHook(() => useTableSearch<Row>({ columns: debouncedColumns, onApply: applied }));
    act(() => result.current.setFilter("customer", "도담"));
    unmount();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(applied).not.toHaveBeenCalled();
  });

  it("컬럼 단위 debounceMs 가 옵션 기본값보다 우선하고, 없는 컬럼은 기본값을 따른다", () => {
    const applied = vi.fn();
    const { result } = renderHook(() =>
      useTableSearch<Row>({ columns: debouncedColumns, debounceMs: 500, onApply: applied }),
    );
    // status: 컬럼 100ms
    act(() => result.current.setFilter("status", ["완료"]));
    act(() => { vi.advanceTimersByTime(100); });
    expect(applied).toHaveBeenCalledTimes(1);
    // amount: 컬럼 값 없음 → 옵션 500ms
    act(() => result.current.setFilter("amount", [1, 2]));
    act(() => { vi.advanceTimersByTime(499); });
    expect(applied).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(1); });
    expect(applied).toHaveBeenCalledTimes(2);
    // 기본 0 이면 즉시 (기존 동작 유지)
    const immediate = renderHook(() => useTableSearch<Row>({ columns, onApply: applied }));
    act(() => immediate.result.current.setFilter("status", ["완료"]));
    expect(applied).toHaveBeenCalledTimes(3);
    expect(immediate.result.current.pendingApply).toBe(false);
  });

  it("globalFilterApplyOnChange — 전역검색도 debounce 뒤 적용된다", () => {
    const applied = vi.fn();
    const { result } = renderHook(() =>
      useTableSearch<Row>({ columns, debounceMs: 250, globalFilterApplyOnChange: true, onApply: applied }),
    );
    act(() => result.current.setGlobalFilter("A"));
    act(() => result.current.setGlobalFilter("AC"));
    expect(result.current.pendingApply).toBe(true);
    expect(result.current.params.globalFilter).toBe("");
    act(() => { vi.advanceTimersByTime(250); });
    expect(result.current.params.globalFilter).toBe("AC");
    expect(applied).toHaveBeenCalledTimes(1);
    // 옵션이 없으면 전역검색은 draft 에만 쌓인다 (기존 동작)
    const plain = renderHook(() => useTableSearch<Row>({ columns, onApply: applied }));
    act(() => plain.result.current.setGlobalFilter("x"));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(plain.result.current.params.globalFilter).toBe("");
    expect(applied).toHaveBeenCalledTimes(1);
  });
});

describe("필터 kind 경로 — 요청 조립", () => {
  const moneyKind = defineFilterKind({
    id: "money-search",
    operators: {
      gte: {
        client: (cell, value: { amount: number | null; currency: string }) => Number(cell) >= (value.amount ?? 0),
        serialize: (value) => ({ amount: value.amount, currency: value.currency }),
        describe: (value) => `${value.amount} ${value.currency}`,
        wire: "greaterThanOrEqualTo",
      },
      any: {
        client: () => true,
        describe: () => "아무 금액",
        valueless: true,
      },
    },
    defaultOperator: "gte",
    isEmpty: (value) => value == null || value.amount == null,
  });

  const kindColumns: TableColumnDefs<Row> = [
    { id: "customer", header: "거래처", meta: { dataType: "text" } },
    { id: "amount", header: "금액", filter: filterSpec(moneyKind, { defaultValue: { amount: null, currency: "KRW" } }) },
    { id: "status", header: "상태", meta: { dataType: "enum" }, filter: { kind: "enum", variant: "select" } },
  ];

  it("serialize 가 요청 값을, wire 가 요청 연산자 이름을 정한다 (상태·UI 연산자는 그대로)", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns: kindColumns }));
    act(() => {
      result.current.setFilter("amount", { amount: 1000, currency: "USD", draft: true });
      result.current.apply();
    });
    expect(result.current.request.columnFilters).toEqual([{ id: "amount", value: { amount: 1000, currency: "USD" } }]);
    // 실린 필터(amount)의 연산자만 — 이름은 kind 의 `wire` 가 정한다
    expect(result.current.request.columnFilterFns).toEqual({ amount: "greaterThanOrEqualTo" });
    expect(result.current.operators.amount).toBe("gte");
    expect(result.current.getFilterFields().find((f) => f.id === "amount")?.kind).toBe(moneyKind);
    expect(result.current.getFilterFields().find((f) => f.id === "amount")?.variant).toBe("custom");
  });

  it("kind.isEmpty 가 미입력을 정한다 — currency 만 있는 값은 요청에서 빠진다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns: kindColumns }));
    act(() => {
      result.current.setFilter("amount", { amount: null, currency: "KRW" });
    });
    expect(result.current.isDirty).toBe(false);
    act(() => result.current.apply());
    expect(result.current.request.columnFilters).toEqual([]);
  });

  it("kind 의 valueless 연산자는 값 없이도 항목이 남고 값이 true 로 실린다 · 내장 enum kind 는 스칼라를 배열로 감싼다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns: kindColumns }));
    act(() => {
      // 값 없는 연산자를 고르면 항목이 함께 생긴다 (기존 규칙) — kind 의 valueless 로 판정
      result.current.setOperator("amount", "any" as never);
      result.current.setFilter("status", "완료");
      result.current.apply();
    });
    expect(result.current.request.columnFilters).toEqual([
      { id: "amount", value: true },
      { id: "status", value: ["완료"] },
    ]);
    expect(result.current.request.columnFilterFns?.amount).toBe("any");
  });

  it("사용자 kind 는 연산자 이름이 내장과 같아도 연산자를 바꿀 때 값을 옮기지 않는다 — 값 모양은 kind 가 정한다", () => {
    const codeKind = defineFilterKind({
      id: "code-search",
      operators: {
        equals: { client: (cell, value: string) => cell === value, describe: (value) => value },
        inArray: { client: (cell, value: string) => String(cell).startsWith(value), describe: (value) => value },
      },
      defaultOperator: "equals",
    });
    const cols: TableColumnDefs<Row> = [{ id: "customer", header: "거래처", filter: filterSpec(codeKind) }];
    const { result } = renderHook(() => useTableSearch<Row>({ columns: cols }));
    act(() => {
      result.current.setFilter("customer", "A-1");
      result.current.setOperator("customer", "inArray");
    });
    expect(result.current.draft.columnFilters).toEqual([{ id: "customer", value: "A-1" }]);
  });

  it("내장 kind 의 사본(withEditor·registerBuiltinEditors)은 여전히 내장이다 — 값을 옮긴다", () => {
    const cols: TableColumnDefs<Row> = [{ id: "amount", header: "금액", filter: filterSpec({ ...numberKind }) }];
    const { result } = renderHook(() => useTableSearch<Row>({ columns: cols }));
    act(() => {
      result.current.setOperator("amount", "betweenInclusive");
      result.current.setFilter("amount", [100, 200]);
      result.current.setOperator("amount", "equals");
    });
    expect(result.current.draft.columnFilters).toEqual([]);
  });
});

describe("searchMode — 표 단위 검색 방식", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); configureTableDefaults({ searchMode: "button", debounceMs: 300 }); });

  it("auto 모드면 모든 컬럼·전역검색이 debounceMs 뒤 자동으로 조회된다 — 검색 버튼 없이", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns, searchMode: "auto", debounceMs: 200 }));
    expect(result.current.searchMode).toBe("auto");
    act(() => result.current.setFilter("customer", "도"));
    act(() => result.current.setGlobalFilter("상사"));
    expect(result.current.params.columnFilters).toEqual([]);
    expect(result.current.pendingApply).toBe(true);
    act(() => { vi.advanceTimersByTime(199); });
    expect(result.current.params.columnFilters).toEqual([]);
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.params.columnFilters).toEqual([{ id: "customer", value: "도" }]);
    expect(result.current.params.globalFilter).toBe("상사");
    expect(result.current.pendingApply).toBe(false);
    expect(result.current.isDirty).toBe(false);
  });

  it("auto 모드의 필터 필드는 apply 를 들고 나온다 (렌더러가 debounce 를 겹치지 않도록 코어가 한 곳에서 진행)", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns, searchMode: "auto" }));
    const fields = result.current.getFilterFields();
    expect(fields.every((f) => typeof f.apply === "function")).toBe(true);
    const { result: button } = renderHook(() => useTableSearch<Row>({ columns }));
    const buttonFields = button.current.getFilterFields();
    expect(buttonFields.find((f) => f.id === "customer")?.apply).toBeUndefined();
    expect(typeof buttonFields.find((f) => f.id === "status")?.apply).toBe("function");
  });

  it("auto 모드에서 컬럼이 applyOnChange: false 를 명시하면 그 컬럼만 버튼을 기다린다", () => {
    const cols: TableColumnDefs<Row> = [...columns, { id: "slow", header: "느린 조건", filter: { applyOnChange: false } }];
    const { result } = renderHook(() => useTableSearch<Row>({ columns: cols, searchMode: "auto", debounceMs: 0 }));
    act(() => result.current.setFilter("slow", "x"));
    act(() => { vi.advanceTimersByTime(10); });
    expect(result.current.params.columnFilters).toEqual([]);
    expect(result.current.isDirty).toBe(true);
    act(() => result.current.setFilter("customer", "도"));
    act(() => { vi.advanceTimersByTime(10); });
    // 진행되면 draft 전체가 넘어간다 — 느린 조건도 함께
    expect(result.current.params.columnFilters).toEqual(expect.arrayContaining([{ id: "slow", value: "x" }, { id: "customer", value: "도" }]));
  });

  it("auto 모드에서 값이 있는 컬럼의 연산자를 바꾸면 조회된다 — 검색 버튼이 없으니 안 그러면 영영 반영되지 않는다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns, searchMode: "auto", debounceMs: 0 }));
    // 값이 없는 컬럼은 결과가 그대로라 조회하지 않는다
    act(() => result.current.setOperator("customer", "equals"));
    expect(result.current.params.columnFilterFns.customer).not.toBe("equals");
    act(() => result.current.setFilter("customer", "도"));
    act(() => result.current.setOperator("customer", "notEquals"));
    expect(result.current.params.columnFilterFns.customer).toBe("notEquals");
    expect(result.current.isDirty).toBe(false);
  });

  it("auto 모드 — '비어 있음' 에서 빠져나와 조건이 사라질 때도 조회한다 (안 하면 빈 입력 위에 걸러진 표가 남는다)", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns, searchMode: "auto", debounceMs: 0 }));
    act(() => result.current.setOperator("customer", "empty"));
    expect(result.current.params.columnFilters).toEqual([{ id: "customer", value: true }]);
    act(() => result.current.setOperator("customer", "fuzzy"));
    expect(result.current.params.columnFilters).toEqual([]);
    expect(result.current.isDirty).toBe(false);
  });

  it("연산자를 바꾸면 값을 새 모양으로 옮기거나 지운다 — 값과 연산자가 한 번에 바뀌어 반쯤 바뀐 조회가 없다", () => {
    const onApply = vi.fn();
    const { result } = renderHook(() => useTableSearch<Row>({ columns, searchMode: "auto", debounceMs: 0, onApply }));
    act(() => result.current.setOperator("amount", "betweenInclusive"));
    act(() => result.current.setFilter("amount", [100, 200]));
    onApply.mockClear();
    // 쌍 → 스칼라: 옮길 수 없으니 지운다 (예전에는 [100, 200] 이 equals 로 나갔다)
    act(() => result.current.setOperator("amount", "equals"));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(result.current.params.columnFilters).toEqual([]);
    expect(result.current.params.columnFilterFns.amount).toBe("equals");
  });

  it("같은 연산자를 다시 고르면 아무 일도 없다 — 조회도 페이지 이동도", () => {
    const onApply = vi.fn();
    const { result } = renderHook(() => useTableSearch<Row>({ columns, searchMode: "auto", debounceMs: 0, onApply }));
    act(() => result.current.setFilter("customer", "도"));
    onApply.mockClear();
    act(() => result.current.setOperator("customer", result.current.draft.columnFilterFns.customer!));
    expect(onApply).not.toHaveBeenCalled();
  });

  it("button 모드에서는 연산자 변경이 draft 에만 쌓인다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns, searchMode: "button" }));
    act(() => result.current.setFilter("customer", "도"));
    act(() => result.current.setOperator("customer", "notEquals"));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current.params.columnFilterFns.customer).not.toBe("notEquals");
    expect(result.current.isDirty).toBe(true);
  });

  it("configureTableDefaults 로 앱 전체 기본을 auto 로 바꾸면 옵션 없이도 auto 다 — 옵션이 있으면 옵션이 이긴다", () => {
    configureTableDefaults({ searchMode: "auto", debounceMs: 50 });
    expect(getTableDefaults().searchMode).toBe("auto");
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    expect(result.current.searchMode).toBe("auto");
    act(() => result.current.setFilter("customer", "도"));
    act(() => { vi.advanceTimersByTime(50); });
    expect(result.current.params.columnFilters).toEqual([{ id: "customer", value: "도" }]);
    const { result: explicit } = renderHook(() => useTableSearch<Row>({ columns, searchMode: "button" }));
    expect(explicit.current.searchMode).toBe("button");
    act(() => explicit.current.setFilter("customer", "도"));
    act(() => { vi.advanceTimersByTime(50); });
    expect(explicit.current.params.columnFilters).toEqual([]);
  });

  it("configureTableDefaults 는 부분만 넘겨도 나머지를 유지하고 pageSize 기본도 바꾼다", () => {
    configureTableDefaults({ pageSize: 50 });
    expect(getTableDefaults()).toMatchObject({ searchMode: "button", debounceMs: 300, pageSize: 50, groupBatchSize: 100 });
    configureTableDefaults({ pageSize: 30 });
  });
});

describe("그룹 기준 변경 — 페이지", () => {
  it("setGrouping 은 첫 페이지로 되돌린다 — 평면 목록의 페이지 번호는 그룹 노드에 의미가 없다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setPageIndex(3));
    expect(result.current.params.pagination.pageIndex).toBe(3);

    act(() => result.current.setGrouping(["customer"]));
    expect(result.current.params.grouping).toEqual(["customer"]);
    expect(result.current.params.pagination.pageIndex).toBe(0);

    // 그룹을 풀 때도 마찬가지다
    act(() => result.current.setPageIndex(2));
    act(() => result.current.setGrouping([]));
    expect(result.current.params.pagination.pageIndex).toBe(0);
  });

  it("페이지 크기는 그대로 둔다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    act(() => result.current.setPageSize(50));
    act(() => result.current.setGrouping(["customer"]));
    expect(result.current.params.pagination).toMatchObject({ pageIndex: 0, pageSize: 50 });
  });
});
