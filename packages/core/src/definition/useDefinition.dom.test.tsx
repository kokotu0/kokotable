import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { TableColumnDefs } from "../types/column";
import { defineTable, resolveDefinitionMode, type TableDefinition } from "./types";
import { useClientTable, useTableFromDefinition } from "./useDefinition";
import { configureTableDefaults } from "../defaults";
import { encodeUrlSearchState, decodeUrlSearchState } from "../state/useUrlSync";
import { selectedIdsOf, toSelectionSource } from "../adapters/sources";

interface Row {
  idx: number;
  customer: string;
  channel: string;
  amount: number | null;
}

const columns: TableColumnDefs<Row> = [
  { id: "customer", accessorKey: "customer", header: "거래처", meta: { dataType: "text" } },
  {
    id: "channel", accessorKey: "channel", header: "채널",
    meta: { dataType: "enum", selectOptions: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }] },
  },
  { id: "amount", accessorKey: "amount", header: "금액", meta: { dataType: "number", enableAgg: true, aggregations: ["sum"] } },
];

const rows: Row[] = [
  { idx: 1, customer: "도 담 상사", channel: "쿠팡", amount: 1000 },
  { idx: 2, customer: "ACME Corp", channel: "네이버", amount: 5000 },
  { idx: 3, customer: "무진상사", channel: "쿠팡", amount: null },
  { idx: 4, customer: "한빛물산", channel: "네이버", amount: 700 },
];

afterEach(() => {
  window.history.replaceState({}, "", "/");
  vi.restoreAllMocks();
});

// 표 정의 71곳에 두 줄씩 적을 일이 아니다
describe("configureTableDefaults — 열 폭 조절 앱 기본", () => {
  afterEach(() => { configureTableDefaults({ enableColumnResizing: false, columnResizeMode: undefined }); });

  it("기본은 끔 — 지금과 같다", () => {
    const definition = defineTable<Row>({ key: "rz0", columns, data: rows });
    const { result } = renderHook(() => useClientTable(definition));
    expect(result.current.tanstack.options.enableColumnResizing).toBe(false);
  });

  it("앱 기본으로 켜면 정의에 안 적어도 켜지고, 정의의 tableOptions 가 위에 덮인다", () => {
    configureTableDefaults({ enableColumnResizing: true, columnResizeMode: "onChange" });
    const on = defineTable<Row>({ key: "rz1", columns, data: rows });
    const { result } = renderHook(() => useClientTable(on));
    expect(result.current.tanstack.options.enableColumnResizing).toBe(true);
    expect(result.current.tanstack.options.columnResizeMode).toBe("onChange");

    const off = defineTable<Row>({ key: "rz2", columns, data: rows, tableOptions: { enableColumnResizing: false } });
    const { result: r2 } = renderHook(() => useClientTable(off));
    expect(r2.current.tanstack.options.enableColumnResizing).toBe(false);
  });
});

describe("configureTableDefaults — 행 식별자·페이지 크기 앱 기본", () => {
  afterEach(() => { configureTableDefaults({ getRowId: undefined, pageSize: 30 }); });

  it("useTableFromDefinition 은 useClientTable 의 옛 이름이다", () => {
    expect(useTableFromDefinition).toBe(useClientTable);
  });

  it("앱 기본 getRowId 가 정의에 안 적은 표에 쓰이고, tableOptions·정의가 그 위에 덮인다", () => {
    configureTableDefaults({ getRowId: (row: Row) => `app-${row.idx}` });
    const plain = defineTable<Row>({ key: "rid0", columns, data: rows });
    const { result } = renderHook(() => useClientTable(plain));
    expect(result.current.tanstack.getRowModel().rows.map((r) => r.id)).toEqual(["app-1", "app-2", "app-3", "app-4"]);

    const viaOptions = defineTable<Row>({
      key: "rid1", columns, data: rows, tableOptions: { getRowId: (row) => `opt-${row.idx}` },
    });
    const { result: r1 } = renderHook(() => useClientTable(viaOptions));
    expect(r1.current.tanstack.getRowModel().rows[0]!.id).toBe("opt-1");

    const own = defineTable<Row>({ key: "rid2", columns, data: rows, row: { id: (row) => `def-${row.idx}` } });
    const { result: r2 } = renderHook(() => useClientTable(own));
    expect(r2.current.tanstack.getRowModel().rows[0]!.id).toBe("def-1");
  });

  it("앱 기본이 없으면 자료의 id → idx 칸, 둘 다 없으면 행 순번이다", () => {
    const withIdx = defineTable<Row>({ key: "rid3", columns, data: rows });
    const { result } = renderHook(() => useClientTable(withIdx));
    expect(result.current.tanstack.getRowModel().rows.map((r) => r.id)).toEqual(rows.map((row) => String(row.idx)));
    const bare = rows.map(({ idx: _idx, ...rest }) => rest) as unknown as Row[];
    const plain = defineTable<Row>({ key: "rid4", columns, data: bare });
    const { result: r2 } = renderHook(() => useClientTable(plain));
    expect(r2.current.tanstack.getRowModel().rows.map((r) => r.id)).toEqual(["0", "1", "2", "3"]);
  });

  it("앱 기본 pageSize 가 첫 상태·요청·검색 뒤 페이지에 쓰인다 (전에는 선언만 있고 30 고정이었다)", () => {
    configureTableDefaults({ pageSize: 2 });
    const definition = defineTable<Row>({ key: "ps0", columns, data: rows });
    const { result } = renderHook(() => useClientTable(definition));
    expect(result.current.search.params.pagination).toEqual({ pageIndex: 0, pageSize: 2 });
    expect(result.current.request.pagination).toEqual({ pageIndex: 0, pageSize: 2 });
    expect(result.current.data.rows).toHaveLength(2);

    act(() => { result.current.search.apply(); });
    expect(result.current.search.params.pagination.pageSize).toBe(2);

    // 정의의 initial 이 앱 기본을 이긴다
    const own = defineTable<Row>({ key: "ps1", columns, data: rows, initial: { pagination: { pageIndex: 0, pageSize: 3 } } });
    const { result: r2 } = renderHook(() => useClientTable(own));
    expect(r2.current.data.rows).toHaveLength(3);
  });
});

describe("defineTable — 검증", () => {
  it("중복 컬럼 id, 서버 모드인데 queryFn 없음, client 인데 server 있음은 던진다", () => {
    expect(() => defineTable<Row>({
      key: "dup",
      columns: [...columns, { id: "customer", accessorKey: "customer", header: "중복" }],
    })).toThrow(/"customer" 가 중복/);

    expect(() => defineTable<Row>({ key: "srv", columns, mode: "server" })).toThrow(/server\.queryFn/);
    expect(() => defineTable<Row>({
      key: "mix", columns, mode: "client", server: { queryFn: async () => ({ data: [] }) },
    })).toThrow(/하나만/);
    expect(() => defineTable<Row>({ key: "", columns })).toThrow(/key/);
  });

  it("mode 는 server 유무로 판정한다 — getRowId 경고는 정의가 아니라 조립 때 낸다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const clientDef = defineTable<Row>({ key: "c", columns, data: rows });
    expect(resolveDefinitionMode(clientDef)).toBe("client");

    // 앱 기본 getRowId 는 정의(모듈 상수)보다 늦게 설정된다 — 여기서 경고하면 거짓 경고가 된다
    const serverDef = defineTable<Row>({
      key: "s", columns, server: { queryFn: async () => ({ data: [] }) }, row: { select: true },
    });
    expect(resolveDefinitionMode(serverDef)).toBe("server");
    expect(warn).not.toHaveBeenCalled();
    // 반환은 identity
    expect(defineTable(clientDef)).toBe(clientDef);
  });
});

describe("useClientTable — 클라이언트 조립", () => {
  it("1·2·3층이 정의대로 조립되고 반환은 참조 안정적이다", async () => {
    const definition = defineTable<Row>({
      key: "sales", columns, data: rows,
      initial: { pagination: { pageIndex: 0, pageSize: 2 }, sorting: [{ id: "idx", desc: false }] },
    });
    const { result, rerender } = renderHook(() => useClientTable(definition));

    const first = result.current;
    expect(first.mode).toBe("client");
    expect(first.definition).toBe(definition);
    expect(first.data.rows.map((r) => r.idx)).toEqual([1, 2]);
    expect(first.data.total).toBe(4);
    expect(first.tanstack.getRowModel().rows).toHaveLength(2);
    expect(first.request).toBe(first.search.request);
    expect(first.grouping).toBeUndefined();
    expect(first.urlSync).toBeUndefined();
    expect(first.tableColumns).toBe(definition.columns);

    rerender();
    expect(result.current).toBe(first);

    // 필터 적용 → 2층 결과가 바뀐다
    act(() => {
      result.current.search.setFilter("channel", ["쿠팡"]);
      result.current.search.apply();
    });
    expect(result.current).not.toBe(first);
    expect(result.current.data.rows.map((r) => r.idx)).toEqual([1, 3]);

    // 전체 행 — 페이지를 무시한 필터 결과
    const all = await result.current.fetchAllRows();
    expect(all.map((r) => r.idx)).toEqual([1, 3]);

    // 서버 모드 정의는 여기서 조립할 수 없다
    const serverDef = defineTable<Row>({ key: "srv", columns, server: { queryFn: async () => ({ data: [] }) } });
    expect(() => renderHook(() => useClientTable(serverDef))).toThrow(/useKokoTable 에 getRows 를 주면/);
  });

  it("urlSync: 주소창의 tp 가 초기값이 되고, 적용하면 URL 이 갱신되며 shareUrl 이 나온다", () => {
    const encoded = encodeUrlSearchState({ columnFilters: [{ id: "customer", value: "ACME" }] });
    window.history.replaceState({}, "", `/?tp=${encoded}`);

    const definition = defineTable<Row>({ key: "url", columns, data: rows, urlSync: true });
    const { result } = renderHook(() => useClientTable(definition));

    expect(result.current.search.params.columnFilters).toEqual([{ id: "customer", value: "ACME" }]);
    expect(result.current.data.rows.map((r) => r.idx)).toEqual([2]);
    expect(result.current.urlSync).toBeDefined();
    expect(result.current.urlSync!.shareUrl).toContain("tp=");

    act(() => {
      result.current.search.setFilter("customer", "무진");
      result.current.search.apply();
    });
    const tp = new URL(window.location.href).searchParams.get("tp")!;
    expect(decodeUrlSearchState(tp)?.columnFilters).toEqual([{ id: "customer", value: "무진" }]);
    expect(result.current.urlSync!.shareUrl).toBe(window.location.href);
  });

  it("grouping: 초기 그룹·집계가 실리고 펼치면 말단이 나오며, 그룹을 비우면 꺼진다", () => {
    const definition = defineTable<Row>({
      key: "grp", columns, data: rows,
      initial: { pagination: { pageIndex: 0, pageSize: 100 } },
      grouping: { enabled: true, initial: ["channel"] },
    });
    const { result } = renderHook(() => useClientTable(definition));

    const grouping = result.current.grouping!;
    expect(grouping.enabled).toBe(true);
    expect(grouping.grouping).toEqual(["channel"]);
    expect(result.current.request.grouping).toEqual(["channel"]);
    // 컬럼 선언(enableAgg)에서 파생한 집계가 요청과 트리에 같이 실린다
    expect(result.current.request.aggregation).toEqual({ amount: ["sum"] });
    expect(grouping.items.map((i) => i.type)).toEqual(["group", "group"]);
    // 그룹은 값 순서(네이버 → 쿠팡)다
    const labels = grouping.items.map((i) => (i.type === "group" ? i.node.groupValue : null));
    expect(labels).toEqual(["네이버", "쿠팡"]);
    const coupang = grouping.items[1]!;
    if (coupang.type !== "group") throw new Error("group 이어야 한다");
    expect(coupang.node.aggregates?.amount?.sum).toBe(1000);
    expect(coupang.node.count).toBe(2);

    act(() => grouping.expand.toggle(coupang.node.path));
    expect(result.current.grouping!.items.map((i) => i.type)).toEqual(["group", "group", "leaf", "leaf"]);
    expect(result.current.grouping!.expand.isExpanded(coupang.node.path)).toBe(true);

    act(() => result.current.grouping!.setGrouping([]));
    expect(result.current.grouping!.enabled).toBe(false);
    expect(result.current.grouping!.items).toEqual([]);
    expect(result.current.request.grouping).toEqual([]);
  });

  it("row 의 칸이 3층 옵션으로 전달되고, setTableColumns 로 표시 전용 열을 등록한다", () => {
    const definition: TableDefinition<Row> = defineTable<Row>({
      key: "feat", columns, data: rows,
      initial: { pagination: { pageIndex: 0, pageSize: 10 } },
      row: {
        id: (row) => `row-${row.idx}`,
        select: { multi: false, can: (row) => row.channel === "쿠팡" },
        detail: { render: () => null, can: (row) => row.idx % 2 === 0 },
      },
      fieldErrors: { "row-1": { amount: { message: "오류" } } },
    });
    const { result } = renderHook(() => useClientTable(definition));

    const { tanstack: table } = result.current;
    expect(table.options.enableMultiRowSelection).toBe(false);
    expect(typeof table.options.enableRowSelection).toBe("function");
    expect(table.getRowModel().rows.map((r) => r.id)).toEqual(["row-1", "row-2", "row-3", "row-4"]);
    expect(table.getRowModel().rows.map((r) => r.getCanSelect())).toEqual([true, false, true, false]);
    expect(table.getRowModel().rows.map((r) => r.getCanExpand())).toEqual([false, true, false, true]);
    expect(table.fieldErrors).toBe(definition.fieldErrors);

    const extra: TableColumnDefs<Row> = [
      { id: "koko-row-select", header: "", cell: () => null },
      ...columns,
    ];
    act(() => result.current.setTableColumns(extra));
    expect(result.current.tableColumns).toBe(extra);
    expect(result.current.tanstack.getAllLeafColumns().map((c) => c.id)).toEqual(["koko-row-select", "customer", "channel", "amount"]);
    // 같은 참조를 다시 넣으면 상태가 바뀌지 않는다
    const before = result.current;
    act(() => result.current.setTableColumns(extra));
    expect(result.current).toBe(before);

    act(() => result.current.setTableColumns(null));
    expect(result.current.tableColumns).toBe(definition.columns);
  });

  it("setTableColumns(변환) 은 렌더마다 정의 컬럼에 적용된다 — 인라인 컬럼이어도 다시 등록하지 않는다", () => {
    const select: TableColumnDefs<Row>[number] = { id: "koko-row-select", header: "", cell: () => null };
    const transform = (base: TableColumnDefs<Row>): TableColumnDefs<Row> => [select, ...base];
    // 컬럼 배열이 렌더마다 새로 만들어지는 정의 — 예전 목록 등록 방식으로는 렌더러가 매번 다시 넣어야 했다
    const { result, rerender } = renderHook(({ cols }) => useClientTable(defineTable<Row>({ key: "transform", columns: cols, data: rows })), {
      initialProps: { cols: [...columns] },
    });

    act(() => result.current.setTableColumns(transform));
    expect(result.current.tanstack.getAllLeafColumns().map((c) => c.id)).toEqual(["koko-row-select", "customer", "channel", "amount"]);

    // 새 컬럼 배열 → 같은 변환이 새 배열에 적용된다 (상태는 그대로)
    const next = [...columns.slice(0, 2)];
    rerender({ cols: next });
    expect(result.current.tableColumns).toEqual([select, ...next]);

    // 같은 변환을 다시 넣어도 상태가 바뀌지 않는다
    const before = result.current;
    act(() => result.current.setTableColumns(transform));
    expect(result.current).toBe(before);
  });
});

// 원본 배열을 react-query 로 받는 화면은 조회 중에도 "표시할 데이터가 없습니다" 가 먼저 떴다
describe("클라이언트 정의 status — 원본 배열의 조회 상태", () => {
  it("미지정이면 지금 그대로 (조회 중이 아님 · refetch 는 no-op)", () => {
    const definition = defineTable<Row>({ key: "sales", columns, data: rows });
    const { result } = renderHook(() => useClientTable(definition));
    expect(result.current.data).toMatchObject({
      isLoading: false, isInitialLoading: false, isError: false, error: undefined,
    });
    expect(() => result.current.data.refetch()).not.toThrow();
  });

  it("넘기면 data 에 그대로 실린다 — 첫 조회·재조회·에러", () => {
    const refetch = vi.fn();
    const error = new Error("네트워크");
    const first = defineTable<Row>({
      key: "sales", columns, data: [],
      status: { isLoading: true, isInitialLoading: true, refetch },
    });
    const a = renderHook(() => useClientTable(first));
    expect(a.result.current.data).toMatchObject({ isLoading: true, isInitialLoading: true });
    a.result.current.data.refetch();
    expect(refetch).toHaveBeenCalledTimes(1);

    const refetching = defineTable<Row>({
      key: "sales", columns, data: rows,
      status: { isLoading: true, isInitialLoading: false },
    });
    const b = renderHook(() => useClientTable(refetching));
    // 재조회 중에도 행은 그대로 — dimWhileLoading·진행 막대가 읽는 조합이다
    expect(b.result.current.data.rows).toHaveLength(4);
    expect(b.result.current.data).toMatchObject({ isLoading: true, isInitialLoading: false });

    const failed = defineTable<Row>({
      key: "sales", columns, data: [], status: { isError: true, error },
    });
    const c = renderHook(() => useClientTable(failed));
    expect(c.result.current.data).toMatchObject({ isError: true, error });
  });

  it("status 를 인라인으로 줘도 data 참조가 렌더마다 새로 만들어지지 않는다", () => {
    const refetch = vi.fn();
    function useHarness() {
      // 정의는 안정적이어야 하지만 status 객체는 호출부에서 인라인으로 오기 쉽다
      return useClientTable(
        defineTable<Row>({ key: "sales", columns, data: rows, status: { isLoading: false, refetch } }),
      );
    }
    const { result, rerender } = renderHook(useHarness);
    const before = result.current.data;
    rerender();
    expect(result.current.data).toBe(before);
  });
});

// 가상 표는 불러온 행 전부가 한 쪽이다 — 렌더마다 훑으면 10만 행에서 글자 하나에 0.3초가 걸렸다
describe("다시 그릴 때 모든 행을 훑지 않는다", () => {
  function counted(selected?: string[], allowed: (row: Row) => boolean = () => true) {
    const reads = { id: 0, row: 0, can: 0 };
    const data = Array.from({ length: 40 }, (_, i) => ({ get id() { reads.id += 1; return `r${i}`; }, customer: `c${i}` }) as unknown as Row);
    const hook = renderHook(() => useClientTable(defineTable<Row>({
      key: "scan", columns, data, row: { select: { can: (row) => { reads.can += 1; return allowed(row); }, selected } },
    })));
    const model = hook.result.current.tanstack.getCoreRowModel();
    model.flatRows = new Proxy(model.flatRows, { get: (rows, key) => { if (typeof key === "string" && /^\d+$/.test(key)) reads.row += 1; return Reflect.get(rows, key); } });
    const rerender = () => {
      Object.assign(reads, { id: 0, row: 0, can: 0 });
      hook.rerender();
      const source = toSelectionSource(hook.result.current.tanstack);
      source.getSelectedRows();
      source.countElsewhere?.();
      source.isAllSelected();
      source.isSomeSelected();
      return { ...reads };
    };
    return rerender;
  }

  it("고른 행이 없으면 한 행도 보지 않는다", () => {
    expect(counted()()).toEqual({ id: 0, row: 0, can: 0 });
  });

  it("고른 행이 있어도 고를 수 있는지는 답을 바꿀 행에만 묻는다", () => {
    expect(counted(["r0"])().can).toBeLessThan(5);
  });

  it.each([["마지막 행", "r39"], ["다른 쪽의 행", "r99"]])("고른 행이 %s 하나뿐이어도 다시 훑지 않는다", (_, id) => {
    const rerender = counted([id]);
    rerender();
    // 고른 첫 행과 고르지 않은 첫 행만 — 고를 수 있는지 묻는다
    expect(rerender().row).toBeLessThanOrEqual(2);
  });

  it("이 쪽에서 고른 행이 없으면 이 쪽의 행을 모두 고를 수 없어도 묻지 않는다", () => {
    expect(counted(["r99"], () => false)().can).toBe(0);
  });

  it("고른 행 id 의 목록은 선택이 그대로면 다시 만들지 않는다", () => {
    const { result } = renderHook(() => useClientTable(defineTable<Row>({ key: "ids", columns, data: rows, row: { select: true } })));
    const { tanstack } = result.current;
    act(() => tanstack.setRowSelection({ a: true, b: false }));
    const ids = selectedIdsOf(tanstack);
    expect(ids).toEqual(["a"]);
    expect(selectedIdsOf(tanstack)).toBe(ids);
    act(() => tanstack.setRowSelection({ b: true }));
    expect(selectedIdsOf(tanstack)).toEqual(["b"]);
  });

  it("전체 · 일부 판정은 TanStack 과 같다 — 고를 수 없는 행 · 하위 행 · 다른 쪽에서 고른 행까지", () => {
    type Tree = { id: string; subRows?: Tree[] };
    const data: Tree[] = [{ id: "a", subRows: [{ id: "a1" }, { id: "a2" }] }, { id: "b" }, { id: "no" }];
    const definition = defineTable<Tree>({
      key: "judge", columns: [{ id: "id", accessorKey: "id", header: "id" }], data, row: { select: { can: (row) => row.id !== "no" } },
      tableOptions: { getSubRows: (row) => row.subRows },
    });
    const { result } = renderHook(() => useClientTable(definition));
    // "away" 는 이 쪽에 없는 행이다
    const ids = ["a", "a1", "a2", "b", "no", "away"];
    const seen = new Set<string>();
    for (let bits = 0; bits < 2 ** ids.length; bits += 1) {
      const picked = Object.fromEntries(ids.filter((_, i) => bits & (1 << i)).map((id) => [id, true]));
      act(() => result.current.tanstack.setRowSelection(picked));
      const table = result.current.tanstack;
      const source = toSelectionSource(table);
      const answer = [source.isAllSelected(), source.isSomeSelected()];
      expect(answer, Object.keys(picked).join()).toEqual([table.getIsAllPageRowsSelected(), table.getIsSomePageRowsSelected()]);
      seen.add(answer.join());
    }
    expect(seen.size).toBe(3);
  });

  it.each<[string, Partial<TableDefinition<Row>>]>([
    ["선택을", { row: { select: true } }],
    ["펼침을", { row: { detail: { render: () => null } } }],
    ["행 편집을", { edit: { mode: "row" } }],
  ])("%s 나중에 켜도 행 id 가 순번이라는 경고를 낸다", (name, on) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const data = [{ customer: "a" }, { customer: "b" }] as Row[];
    const { rerender } = renderHook(({ extra }) => useClientTable(defineTable<Row>({ key: `late-${name}`, columns, data, ...extra })), { initialProps: { extra: {} as Partial<TableDefinition<Row>> } });
    expect(warn).not.toHaveBeenCalled();
    rerender({ extra: on });
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
