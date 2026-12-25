/**
 * 회귀 테스트 — **훅 경로**(`defineColumns` 컬럼 + `useTableSearch` → `useTableData`)
 * 로 재현한다. 순수 함수 테스트는 `filters/parity.test.ts` 에 있다.
 */
import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { defineColumns } from "../columns/defineColumns";
import type { TableColumnDefs } from "../types/column";
import type { RelationFilterValue } from "../filters/relation";
import { EMPTY_FILTER_VALUE, ALL_FILTER_VALUE } from "../filters/list";
import { useTableSearch } from "./useTableSearch";
import { useTableData } from "../hooks/useTableData";

interface Item { name: string | null; quantity: number }
interface Row {
  idx: number;
  name: string;
  status: string | null;
  amount: number | null;
  items: Item[] | null;
  planned_process_date?: string;
}

const columns: TableColumnDefs<Row> = defineColumns<Row>([
  { type: "text", key: "name", header: "이름" },
  {
    type: "text", key: "status", header: "상태",
    options: [{ label: "완료", value: "완료" }, { label: "진행", value: "진행" }],
  },
  { type: "number", key: "amount", header: "금액", agg: ["sum", "avg"] },
  {
    type: "relation", key: "items", header: "품목",
    fields: [{ key: "name", header: "이름" }, { key: "quantity", header: "수량", type: "number" }],
  },
]);

const rows: Row[] = [
  { idx: 1, name: "a", status: "완료", amount: 100, items: [{ name: "배추", quantity: 2 }, { name: "무", quantity: 1 }] },
  { idx: 2, name: "b", status: "진행", amount: 500, items: [{ name: "배추", quantity: 5 }] },
  { idx: 3, name: "c", status: null, amount: null, items: [] },
  { idx: 4, name: "d", status: "완료", amount: 300, items: null },
  { idx: 5, name: "e", status: "진행", amount: 50, items: [{ name: "김치", quantity: 2 }] },
  { idx: 6, name: "f", status: "완료", amount: 700, items: [{ name: "배추", quantity: 1 }] },
];

const groups = (...gs: RelationFilterValue["groups"]): RelationFilterValue => ({ groups: gs });
const ids = (list: Row[]) => list.map((r) => r.idx);

function setup(data: Row[] = rows, cols: TableColumnDefs<Row> = columns) {
  return renderHook(() => {
    const search = useTableSearch<Row>({ columns: cols });
    const result = useTableData<Row>({ columns: cols, request: search.request, data });
    return { search, data: result };
  });
}

describe("결함 1 — relation 열의 관계 필터", () => {
  const run = (operator: "hasAny" | "hasAll" | "hasChild" | "hasNotChild", value?: unknown) => {
    const { result } = setup();
    act(() => {
      result.current.search.setOperator("items", operator);
      if (value !== undefined) result.current.search.setFilter("items", value);
      result.current.search.apply();
    });
    return ids(result.current.data.rows);
  };

  it("hasChild — 자식이 있는 행", () => {
    expect(run("hasChild", true)).toEqual([1, 2, 5, 6]);
  });

  it("hasNotChild — 자식이 없는 행 (빈 배열·null)", () => {
    expect(run("hasNotChild", true)).toEqual([3, 4]);
  });

  it("hasAny contains — 조건을 무시하지 않는다", () => {
    expect(run("hasAny", groups({ conditions: [{ column: "name", operator: "contains", value: "배추" }] })))
      .toEqual([1, 2, 6]);
  });

  it("hasAll — 모든 그룹을 만족하는 행만", () => {
    expect(run("hasAll", groups(
      { conditions: [{ column: "name", operator: "equals", value: "배추" }] },
      { conditions: [{ column: "name", operator: "equals", value: "무" }] },
    ))).toEqual([1]);
  });

  it("equals 숫자 셀 vs 문자열 값 — 서버 PG 캐스팅과 같이 일치한다", () => {
    expect(run("hasAny", groups({ conditions: [{ column: "quantity", operator: "equals", value: "2" }] })))
      .toEqual([1, 5]);
  });

  it("빈 그룹은 자식 존재만 본다", () => {
    expect(run("hasAny", groups())).toEqual([1, 2, 5, 6]);
  });

  it("값 없는 hasAny 는 필터 스킵 (서버 value None 스킵과 동일)", () => {
    expect(run("hasAny")).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("hasChild 는 연산자만 골라도 걸린다 — 항목이 값 true 로 요청에 실린다", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setOperator("items", "hasChild");
      result.current.search.apply();
    });
    expect(result.current.search.request.columnFilters).toEqual([{ id: "items", value: true }]);
    expect(result.current.search.request.columnFilterFns!.items).toBe("hasChild");
    expect(ids(result.current.data.rows)).toEqual([1, 2, 5, 6]);
  });

  it("greaterThan", () => {
    expect(run("hasAny", groups({ conditions: [{ column: "quantity", operator: "greaterThan", value: 1 }] })))
      .toEqual([1, 2, 5]);
  });

  it("isNull — NULL 자식이 없으면 0건", () => {
    expect(run("hasAny", groups({ conditions: [{ column: "name", operator: "isNull", value: true }] })))
      .toEqual([]);
  });

  it("dataType 이 채워진 컬럼이어도 관계로 판정된다 (meta.dataType 을 지우지 않아도 된다)", () => {
    const relation = columns.find((c) => c.id === "items")!;
    expect(relation.meta?.dataType).toBe("text");
  });
});

describe("결함 3 — 단일 select 의 스칼라 값은 배열로 실린다", () => {
  it("스칼라 값 → [value]", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setFilter("status", "완료");
      result.current.search.apply();
    });
    const entry = result.current.search.request.columnFilters!.find((f) => f.id === "status")!;
    expect(Array.isArray(entry.value)).toBe(true);
    expect(entry.value).toEqual(["완료"]);
    expect(ids(result.current.data.rows)).toEqual([1, 4, 6]);
  });

  it("EMPTY 센티널도 배열로 — 의미 보존", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setFilter("status", EMPTY_FILTER_VALUE);
      result.current.search.apply();
    });
    const entry = result.current.search.request.columnFilters!.find((f) => f.id === "status")!;
    expect(entry.value).toEqual([EMPTY_FILTER_VALUE]);
    expect(ids(result.current.data.rows)).toEqual([3]);
  });

  it("_ALL_SELECTED 스칼라는 배열로 감싸도 전체를 뜻한다", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setFilter("status", ALL_FILTER_VALUE);
      result.current.search.apply();
    });
    expect(result.current.data.rows).toHaveLength(6);
  });

  it("이미 배열이면 그대로", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setFilter("status", ["완료", "진행"]);
      result.current.search.apply();
    });
    const entry = result.current.search.request.columnFilters!.find((f) => f.id === "status")!;
    expect(entry.value).toEqual(["완료", "진행"]);
  });

});

describe("결함 4 — 그룹핑 요청의 aggregation / sortExpandsTo", () => {
  it("grouping 이 있을 때만 컬럼 선언에서 파생한 aggregation 이 실린다", () => {
    const { result } = setup();
    expect(result.current.search.request.aggregation).toBeUndefined();
    act(() => result.current.search.setGrouping(["status"]));
    expect(result.current.search.request.grouping).toEqual(["status"]);
    expect(result.current.search.request.aggregation).toEqual({ amount: ["sum", "avg"] });
    act(() => result.current.search.setGrouping([]));
    expect(result.current.search.request.aggregation).toBeUndefined();
  });

  it("SearchState.aggregation 이 명시돼 있으면 그것을 우선한다", () => {
    const { result } = renderHook(() =>
      useTableSearch<Row>({
        columns,
        initial: { grouping: ["status"], aggregation: { amount: ["max"] } },
      }),
    );
    expect(result.current.request.aggregation).toEqual({ amount: ["max"] });
    act(() => result.current.patchParams({ aggregation: undefined }));
    expect(result.current.request.aggregation).toEqual({ amount: ["sum", "avg"] });
  });

  it("sortExpandsTo 컬럼 정렬은 요청에서 실제 필드로 펼쳐지고 UI 상태는 통합 컬럼을 유지한다", () => {
    const withAlias: TableColumnDefs<Row> = defineColumns<Row>([
      { type: "text", key: "name", header: "이름" },
      { type: "date", id: "planned", header: "예정일", value: (row) => row.planned_process_date, sort: { expandsTo: ["planned_process_date"] } },
    ]);
    const data: Row[] = [
      { idx: 1, name: "a", status: null, amount: null, items: null, planned_process_date: "2025-03-01" },
      { idx: 2, name: "b", status: null, amount: null, items: null, planned_process_date: "2025-01-01" },
      { idx: 3, name: "c", status: null, amount: null, items: null, planned_process_date: "2025-02-01" },
    ];
    const { result } = setup(data, withAlias);
    act(() => result.current.search.setSorting([{ id: "planned", desc: true }]));

    expect(result.current.search.params.sorting).toEqual([{ id: "planned", desc: true }]);
    expect(result.current.search.request.sorting).toEqual([{ id: "planned_process_date", desc: true }]);
    // 클라이언트 정렬도 펼친 요청으로 동작한다
    expect(ids(result.current.data.rows)).toEqual([1, 3, 2]);
  });
});

describe("결함 16 — patchParams / patchDraft", () => {
  it("patchParams 는 현재 params 와 병합해 즉시 적용한다 (columnFilterFns 는 얕은 병합)", () => {
    const { result } = setup();
    const before = result.current.search.params.columnFilterFns;
    act(() => result.current.search.patchParams({
      globalFilter: "배추",
      columnFilterFns: { name: "equals" },
    }));
    expect(result.current.search.params.globalFilter).toBe("배추");
    expect(result.current.search.params.columnFilterFns).toEqual({ ...before, name: "equals" });
    expect(result.current.search.params.pagination).toEqual(before && { pageIndex: 0, pageSize: 30 });
    expect(result.current.search.isDirty).toBe(false);
  });

  it("patchDraft 는 draft 에만 반영된다", () => {
    const { result } = setup();
    act(() => result.current.search.patchDraft({ globalFilter: "x" }));
    expect(result.current.search.draft.globalFilter).toBe("x");
    expect(result.current.search.params.globalFilter).toBe("");
    expect(result.current.search.isDirty).toBe(true);
    act(() => result.current.search.apply());
    expect(result.current.search.params.globalFilter).toBe("x");
  });

  it("setParams 의 의미는 그대로 — 완전한 상태로 교체", () => {
    const { result } = setup();
    const full = { ...result.current.search.params, globalFilter: "y" };
    act(() => result.current.search.setParams(full));
    expect(result.current.search.params).toEqual(full);
    expect(result.current.search.draft).toEqual(full);
  });
});

describe("결함 17 — 정렬·페이지·그룹 클릭이 미적용 draft 를 승격하지 않는다", () => {
  it("setSorting 은 params 의 정렬만 바꾼다", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setFilter("name", "a");
      result.current.search.setOperator("name", "equals");
      result.current.search.setGlobalFilter("draft-only");
    });
    expect(result.current.search.isDirty).toBe(true);

    act(() => result.current.search.setSorting([{ id: "amount", desc: true }]));

    expect(result.current.search.params.sorting).toEqual([{ id: "amount", desc: true }]);
    expect(result.current.search.params.columnFilters).toEqual([]);
    expect(result.current.search.params.globalFilter).toBe("");
    expect(result.current.search.params.columnFilterFns.name).toBe("fuzzy");
    // draft 는 살아 있고 정렬만 따라간다 — isDirty 도 그대로
    expect(result.current.search.draft.columnFilters).toEqual([{ id: "name", value: "a" }]);
    expect(result.current.search.draft.sorting).toEqual([{ id: "amount", desc: true }]);
    expect(result.current.search.isDirty).toBe(true);
    // 데이터는 적용된 조건(필터 없음) 기준으로 정렬만 바뀐다
    expect(ids(result.current.data.rows)).toEqual([6, 2, 4, 1, 5, 3]);
  });

  it("setPageIndex / setGrouping 도 같다", () => {
    const { result } = setup();
    act(() => result.current.search.setGlobalFilter("draft-only"));
    act(() => result.current.search.setPageIndex(1));
    expect(result.current.search.params.pagination.pageIndex).toBe(1);
    expect(result.current.search.params.globalFilter).toBe("");
    act(() => result.current.search.setGrouping(["status"]));
    expect(result.current.search.params.grouping).toEqual(["status"]);
    expect(result.current.search.params.globalFilter).toBe("");
    expect(result.current.search.draft.globalFilter).toBe("draft-only");
  });

  it("그 뒤 apply 하면 draft 의 조건이 정렬과 함께 나간다", () => {
    const { result } = setup();
    act(() => result.current.search.setFilter("name", "a"));
    act(() => result.current.search.setSorting([{ id: "amount", desc: true }]));
    act(() => result.current.search.apply());
    expect(result.current.search.params.columnFilters).toEqual([{ id: "name", value: "a" }]);
    expect(result.current.search.params.sorting).toEqual([{ id: "amount", desc: true }]);
  });
});

describe("결함 12 — 페이지 이동은 필터·정렬을 다시 돌리지 않는다", () => {
  it("정렬 키 접근 횟수가 페이지 이동에서 늘지 않는다", () => {
    let reads = 0;
    const counted: Row[] = rows.map((row) => {
      const copy = { ...row };
      Object.defineProperty(copy, "amount", {
        get: () => { reads += 1; return row.amount; },
        enumerable: true,
      });
      return copy;
    });
    const { result } = renderHook(() => {
      const search = useTableSearch<Row>({
        columns,
        initial: { pagination: { pageIndex: 0, pageSize: 2 }, sorting: [{ id: "amount", desc: false }] },
      });
      const data = useTableData<Row>({ columns, request: search.request, data: counted });
      return { search, data };
    });
    expect(ids(result.current.data.rows)).toEqual([5, 1]);
    const afterSort = reads;
    expect(afterSort).toBeGreaterThan(0);

    act(() => result.current.search.setPageIndex(1));
    expect(ids(result.current.data.rows)).toEqual([4, 2]);
    expect(reads).toBe(afterSort);

    act(() => result.current.search.setPageSize(3));
    expect(ids(result.current.data.rows)).toEqual([5, 1, 4]);
    expect(reads).toBe(afterSort);
    expect(result.current.data.total).toBe(6);
  });

  it("필터가 바뀌면 다시 계산한다", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setFilter("status", ["완료"]);
      result.current.search.apply();
    });
    expect(ids(result.current.data.rows)).toEqual([1, 4, 6]);
  });
});

describe("결함 15 — 전역검색 기본 대상은 텍스트 계열 컬럼", () => {
  it("숫자 컬럼 값은 검색되지 않는다 (서버 자동 탐색과 동일)", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setGlobalFilter("100");
      result.current.search.apply();
    });
    expect(result.current.data.rows).toHaveLength(0);
  });

  it("enum 컬럼은 검색된다", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setGlobalFilter("진행");
      result.current.search.apply();
    });
    expect(ids(result.current.data.rows)).toEqual([2, 5]);
  });
});

describe("목록을 줄인 열(reduce)은 id 그대로 요청에 실린다", () => {
  const reduced = defineColumns<Row>([
    { type: "text", key: "status", header: "상태", group: true },
    { type: "number", key: "items.quantity", reduce: "sum", header: "총 수량", agg: "sum" },
    { type: "number", key: "items.quantity", reduce: "max", header: "최대 수량" },
  ]);

  it("필터 · 정렬 · 집계의 이름이 `경로:줄이는 법` 이고, 화면의 답도 그 값으로 걸러진다", () => {
    const { result } = setup(rows, reduced);
    act(() => {
      result.current.search.setOperator("items.quantity:sum", "greaterThan");
      result.current.search.setFilter("items.quantity:sum", 1);
      result.current.search.setSorting([{ id: "items.quantity:max", desc: true }]);
      result.current.search.apply();
    });
    const { request } = result.current.search;
    expect(request.columnFilters).toEqual([{ id: "items.quantity:sum", value: 1 }]);
    expect(request.columnFilterFns).toMatchObject({ "items.quantity:sum": "greaterThan" });
    expect(request.sorting).toEqual([{ id: "items.quantity:max", desc: true }]);
    expect(ids(result.current.data.rows)).toEqual([2, 1, 5]);

    act(() => { result.current.search.setGrouping(["status"]); });
    expect(result.current.search.request.aggregation).toEqual({ "items.quantity:sum": ["sum"] });
  });
});
