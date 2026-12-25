import { afterEach, describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { TableColumnDefs } from "../types/column";
import { tableOptions } from "../definition/types";
import { useTableSearch } from "./useTableSearch";
import { useClientTable } from "../definition/useDefinition";
import { decodeUrlSearchState, encodeUrlSearchState, readUrlSearchState, useUrlSync } from "./useUrlSync";
import type { UrlSearchStateFallback } from "./useUrlSync";
import { PAGE_SIZE_ALL } from "../defaults";
import { defineFilterKind, filterSpec } from "../filters/kind";
import { RELATION_CONDITION_OPERATORS } from "../columns/relation";

/** 앱이 끼우는 옛 포맷 디코더의 보기 — `filter=` 에 base64(encodeURIComponent(JSON)) 로 실린 검색 상태 */
const oldFormatFallback: UrlSearchStateFallback = {
  paramKeys: ["filter"],
  decode: (encoded) => JSON.parse(decodeURIComponent(atob(encoded))),
};

/**
 * 공유 링크(`tp=`)는 남이 만든 값이다 — 모양이 틀려도 화면이 죽지 않고, 정의에 없는 컬럼·연산자·거대한 pageSize·
 * 임의 가상 열 수식이 서버 요청에 실리지 않아야 한다 (`sanitizeSearchState`).
 */

interface Row {
  idx: number;
  customer: string;
  channel: string;
  amount: number | null;
}

const columns: TableColumnDefs<Row> = [
  { id: "customer", accessorKey: "customer", header: "거래처", meta: { dataType: "text" } },
  {
    id: "channel", accessorKey: "channel", header: "채널", enableGrouping: true,
    meta: { dataType: "enum", selectOptions: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }] },
  },
  { id: "amount", accessorKey: "amount", header: "금액", meta: { dataType: "number" } },
];

const rows: Row[] = [
  { idx: 1, customer: "도 담 상사", channel: "쿠팡", amount: 1000 },
  { idx: 2, customer: "ACME", channel: "네이버", amount: 5000 },
  { idx: 3, customer: "무진상사", channel: "쿠팡", amount: null },
];

/** 임의의 JSON 텍스트 → koko 인코딩(UTF-8 base64url) */
const encodeRaw = (json: string) => {
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

let seq = 0;
function mount(options: { urlSync?: true | { fallback?: UrlSearchStateFallback; sanitize?: { maxPageSize?: number; allowAll?: boolean } } } = {}) {
  // 그룹을 켠 정의 — 끈 정의는 링크의 그룹을 받지 않는다(실으면 서버가 그룹 노드만 돌려 표가 빈다)
  const definition = tableOptions<Row>({
    key: `url-safety-${seq++}`, columns, data: rows, urlSync: options.urlSync ?? true, grouping: { enabled: true },
  });
  return renderHook(() => useClientTable(definition));
}

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("tp= 가 이상해도 화면이 죽지 않는다", () => {
  const payloads = [
    '{"columnFilters":"abc"}',
    '{"sorting":{"a":1}}',
    '{"grouping":"abc"}',
    '{"columnFilters":[null]}',
    '{"columnFilters":[null,1,"x",{"id":3},{"value":1}]}',
    '{"pagination":null}',
    '{"pagination":{"pageIndex":"x","pageSize":{}}}',
    '{"columnFilterFns":"x"}',
    '{"virtualColumns":[1]}',
    '{"virtualColumns":{"vc_1":null}}',
    '{"globalFilter":{"a":1}}',
    '{"aggregation":"x"}',
    '[1,2,3]',
    '"just a string"',
    "12345",
    "null",
  ];

  for (const json of payloads) {
    it(json, () => {
      window.history.replaceState(null, "", `/?tp=${encodeRaw(json)}`);
      let hook: ReturnType<typeof mount> | undefined;
      expect(() => { hook = mount(); }).not.toThrow();
      expect(hook!.result.current.data.rows).toHaveLength(rows.length);
    });
  }

  it("base64·UTF-8 로도 안 읽히는 값", () => {
    window.history.replaceState(null, "", "/?tp=%E0%A4%A!!not-base64");
    expect(() => mount()).not.toThrow();
  });
});

describe("tp= 로 서버 요청에 실을 수 있는 것은 정의의 범위 안이다", () => {
  it("없어진 묶는 단위는 열과 함께 주소에서 빼고 직접 요청하면 거절한다", () => {
    const state = { grouping: ["channel"], groupingTransforms: { channel: "quantile:4" } };
    window.history.replaceState(null, "", `/?tp=${encodeRaw(JSON.stringify(state))}`);
    const { result } = mount();
    expect(result.current.search.request.grouping ?? []).toEqual([]);
    expect(result.current.search.request.groupingTransforms).toBeUndefined();
    expect(() => renderHook(() => useTableSearch({ columns, initial: state as never })))
      .toThrow("지원하지 않는 그룹 단위입니다.");
  });

  it("모르는 컬럼·연산자는 빠지고, pageSize 는 상한으로, __proto__ 는 무시된다", () => {
    const json = JSON.stringify({
      columnFilters: [
        { id: "customer", value: "ACME" },
        { id: "password_hash", value: "x" },
        { id: "__proto__", value: { polluted: 1 } },
      ],
      columnFilterFns: { customer: "equals", amount: "whatever", password_hash: "equals" },
      sorting: [{ id: "password_hash", desc: true }, { id: "amount", desc: true, key: "__proto__" }],
      grouping: ["password_hash"],
      pagination: { pageIndex: 0, pageSize: 10_000_000 },
      virtualColumns: { vc_1: { expr: "{password_hash}", type: "string" }, vc_2: { expr: "__class__ + 1" } },
    }).replace('"columnFilterFns":{', '"columnFilterFns":{"__proto__":{"polluted":2},');
    window.history.replaceState(null, "", `/?tp=${encodeRaw(json)}`);
    const { result } = mount();
    const request = result.current.search.request;
    expect(request.columnFilters).toEqual([{ id: "customer", value: "ACME" }]);
    expect(request.columnFilterFns).toEqual({ customer: "equals" });
    expect(request.sorting).toEqual([{ id: "amount", desc: true }]);
    expect(request.grouping ?? []).toEqual([]);
    expect(request.pagination).toEqual({ pageIndex: 0, pageSize: 1000 });
    expect(request.virtualColumns).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("정의의 urlSync.sanitize 로 상한을 연다 — 초기 읽기와 뒤로/앞으로 복원이 같은 옵션을 쓴다", () => {
    const big = (size: number) => `/?tp=${encodeRaw(JSON.stringify({ pagination: { pageIndex: 0, pageSize: size } }))}`;
    window.history.replaceState(null, "", big(3000));
    const { result } = mount({ urlSync: { sanitize: { maxPageSize: 5000 } } });
    expect(result.current.search.request.pagination).toEqual({ pageIndex: 0, pageSize: 3000 });

    // popstate 도 같은 상한 — 9000 은 5000 으로 줄어든다
    act(() => {
      window.history.pushState(null, "", big(9000));
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current.search.params.pagination?.pageSize).toBe(5000);
  });

  it("정상 공유 링크는 그대로 열린다 (필터·연산자·정렬·그룹·페이지·가상 열)", () => {
    const tp = encodeUrlSearchState({
      columnFilters: [{ id: "customer", value: "ACME" }],
      columnFilterFns: { customer: "equals" },
      sorting: [{ id: "amount", desc: true }],
      grouping: ["channel"],
      pagination: { pageIndex: 0, pageSize: 50 },
      virtualColumns: { vc_1: { expr: "{amount} * 2" } },
    });
    window.history.replaceState(null, "", `/?tp=${tp}`);
    const { result } = mount();
    const params = result.current.search.params;
    expect(params.columnFilters).toEqual([{ id: "customer", value: "ACME" }]);
    expect(params.columnFilterFns.customer).toBe("equals");
    expect(params.sorting).toEqual([{ id: "amount", desc: true }]);
    expect(params.grouping).toEqual(["channel"]);
    expect(params.pagination).toEqual({ pageIndex: 0, pageSize: 50 });
    expect(params.virtualColumns).toEqual({ vc_1: { expr: "{amount} * 2" } });
  });

  it("앱이 끼운 폴백(옛 filter= 링크)도 같은 규칙으로 걸러진다", () => {
    const legacy = btoa(encodeURIComponent(JSON.stringify({
      columnFilters: [{ id: "customer", value: "도담" }, { id: "password_hash", value: "x" }],
      columnFilterFns: { customer: "fuzzy", password_hash: "equals" },
      virtualColumns: { vc_1: { expr: "{password_hash}" } },
      pagination: { pageIndex: 0, pageSize: 999999 },
    })));
    window.history.replaceState(null, "", `/?filter=${encodeURIComponent(legacy)}`);
    const { result } = mount({ urlSync: { fallback: oldFormatFallback } });
    const request = result.current.search.request;
    expect(request.columnFilters).toEqual([{ id: "customer", value: "도담" }]);
    expect(request.columnFilterFns).toEqual({ customer: "fuzzy" });
    expect(request.virtualColumns).toBeUndefined();
    expect(request.pagination?.pageSize).toBe(1000);
  });
});

describe("readUrlSearchState / decodeUrlSearchState", () => {
  it("columns 가 없으면 모양만 고치고 가상 열은 버린다 — columns 를 주면 검사를 통과한 것만 남긴다", () => {
    const tp = encodeUrlSearchState({
      columnFilters: [{ id: "customer", value: "A" }],
      virtualColumns: { vc_1: { expr: "{amount} * 2" }, vc_2: { expr: "{password_hash}" } },
    });
    window.history.replaceState(null, "", `/?tp=${tp}`);
    expect(readUrlSearchState()).toEqual({ columnFilters: [{ id: "customer", value: "A" }] });
    expect(readUrlSearchState({ columns })?.virtualColumns).toEqual({ vc_1: { expr: "{amount} * 2" } });
    expect(decodeUrlSearchState(tp)?.virtualColumns).toBeUndefined();
    expect(decodeUrlSearchState(tp, columns)?.virtualColumns).toEqual({ vc_1: { expr: "{amount} * 2" } });
  });

  it("sanitize 옵션 — allowAll 이면 PAGE_SIZE_ALL 을 둔다", () => {
    const tp = encodeUrlSearchState({ pagination: { pageIndex: 0, pageSize: 999999 } });
    window.history.replaceState(null, "", `/?tp=${tp}`);
    expect(readUrlSearchState({ columns })?.pagination?.pageSize).toBe(1000);
    expect(readUrlSearchState({ columns, sanitize: { allowAll: true } })?.pagination?.pageSize).toBe(999999);
  });

  it("폴백 디코더가 throw 하거나 객체가 아닌 값을 돌려줘도 못 읽은 것으로 본다", () => {
    window.history.replaceState(null, "", "/?tp=@@@");
    const throwing = { decode: () => { throw new Error("boom"); } };
    const weird = { decode: () => "nope" as never };
    expect(readUrlSearchState({ fallback: throwing })).toBeUndefined();
    expect(readUrlSearchState({ fallback: weird })).toBeUndefined();
    // 폴백 결과도 정규화를 거친다
    const loose = { decode: () => ({ columnFilters: "abc", sorting: [{ id: "customer", desc: true }] }) as never };
    expect(readUrlSearchState({ fallback: loose, columns })).toEqual({ sorting: [{ id: "customer", desc: true }] });
  });
});

describe("뒤로/앞으로(popstate) 복원도 걸러진다", () => {
  it("조작된 주소로 popstate 가 와도 throw 하지 않고, 정의 범위 안의 값만 적용한다", () => {
    window.history.replaceState(null, "", "/list");
    const { result } = renderHook(() => {
      const search = useTableSearch<Row>({ columns });
      useUrlSync(search);
      return search;
    });
    const evil = encodeRaw(JSON.stringify({
      columnFilters: [{ id: "customer", value: "B" }, { id: "password_hash", value: 1 }],
      sorting: { a: 1 },
      grouping: "abc",
      pagination: { pageIndex: 1, pageSize: 10_000_000 },
    }));
    act(() => {
      window.history.pushState(null, "", `/list?tp=${evil}`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current.params.columnFilters).toEqual([{ id: "customer", value: "B" }]);
    expect(result.current.params.pagination).toEqual({ pageIndex: 1, pageSize: 1000 });
    expect(Array.isArray(result.current.params.sorting)).toBe(true);
    expect(result.current.request.columnFilters).toEqual([{ id: "customer", value: "B" }]);
  });
});

describe("정의가 직접 쓴 initial 은 믿는다 (0.100.0 회귀)", () => {
  // 앱이 건 범위 조건(컬럼으로 선언하지 않은 warehouse_idx)과 "전체 행" 이 새로고침·뒤로가기에서 살아야 한다.
  // 링크로 정의가 하는 일 이상을 시킬 수는 없다 — 선언도 initial 에도 없는 id 는 여전히 버린다.
  const mountWithInitial = () => {
    const definition = tableOptions<Row>({
      key: `url-trusted-${seq++}`, columns, data: rows, urlSync: true,
      initial: {
        columnFilters: [{ id: "warehouse_idx", value: 3 }],
        pagination: { pageIndex: 0, pageSize: PAGE_SIZE_ALL },
      },
    });
    return renderHook(() => useClientTable(definition));
  };

  it("새로고침 — 주소창의 warehouse_idx 조건과 PAGE_SIZE_ALL 이 그대로 복원된다", () => {
    window.history.replaceState(null, "", `/?tp=${encodeRaw(JSON.stringify({
      columnFilters: [{ id: "warehouse_idx", value: 3 }, { id: "customer", value: "도" }, { id: "password_hash", value: 1 }],
      pagination: { pageIndex: 0, pageSize: PAGE_SIZE_ALL },
    }))}`);
    const { result } = mountWithInitial();
    expect(result.current.search.request.columnFilters).toEqual([
      { id: "warehouse_idx", value: 3 }, { id: "customer", value: "도" },
    ]);
    expect(result.current.search.request.pagination?.pageSize).toBe(PAGE_SIZE_ALL);
  });

  it("뒤로/앞으로 복원도 같다 — 상한을 넘는 다른 크기는 여전히 줄인다", () => {
    window.history.replaceState(null, "", "/");
    const { result } = mountWithInitial();
    act(() => {
      window.history.pushState(null, "", `/?tp=${encodeRaw(JSON.stringify({
        columnFilters: [{ id: "warehouse_idx", value: 3 }],
        pagination: { pageIndex: 0, pageSize: 50_000 },
      }))}`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current.search.params.columnFilters).toEqual([{ id: "warehouse_idx", value: 3 }]);
    expect(result.current.search.params.pagination?.pageSize).toBe(1000);
  });

  it("정의의 initialOperators 도 믿는다 — 뒤로/앞으로에서 선언 안 된 조건의 연산자가 빠지면 서버 기본 연산자로 넓어진다", () => {
    window.history.replaceState(null, "", "/");
    const definition = tableOptions<Row>({
      key: `url-trusted-${seq++}`, columns, data: rows, urlSync: true,
      initial: { columnFilters: [{ id: "warehouse_idx", value: 3 }] },
      initialOperators: { warehouse_idx: "equals" },
    });
    const { result } = renderHook(() => useClientTable(definition));
    act(() => {
      window.history.pushState(null, "", `/?tp=${encodeRaw(JSON.stringify({
        columnFilters: [{ id: "warehouse_idx", value: 3 }],
        // 표가 쓴 주소는 선언된 열의 연산자도 함께 싣는다 — 그래서 연산자 맵이 통째로 바뀐다
        columnFilterFns: { customer: "fuzzy", warehouse_idx: "equals" },
      }))}`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current.search.params.columnFilters).toEqual([{ id: "warehouse_idx", value: 3 }]);
    expect(result.current.search.params.columnFilterFns.warehouse_idx).toBe("equals");
  });
});

describe("공유 링크의 값 변환 — kind codec", () => {
  /** 값이 Date 객체인 사용자 정의 kind — 그냥 JSON 이면 링크를 돌아 ISO 글자로 온다 */
  const dayKind = defineFilterKind({
    id: "day-object",
    operators: {
      on: {
        client: (cell, value: Date) => String(cell) === value.toISOString().slice(0, 10),
        serialize: (value) => value.toISOString().slice(0, 10),
        describe: (value) => value.toISOString().slice(0, 10),
        wire: "equals",
      },
    },
    defaultOperator: "on",
    codec: {
      encode: (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : value),
      decode: (raw) => (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00Z`) : undefined),
    },
  });
  const dayColumns: TableColumnDefs<Row> = [
    ...columns,
    { id: "ordered_on", header: "주문일", filter: filterSpec(dayKind) },
  ];
  const day = new Date("2025-01-31T00:00:00Z");

  it("useUrlSync 가 쓴 링크를 읽으면 codec 있는 kind 의 값이 같은 꼴(Date)로 돌아온다", () => {
    window.history.replaceState(null, "", "/orders");
    renderHook(() => {
      const search = useTableSearch<Row>({
        columns: dayColumns, initial: { columnFilters: [{ id: "ordered_on", value: day }] },
      });
      useUrlSync(search);
      return search;
    });
    const tp = new URLSearchParams(window.location.search).get("tp")!;
    const restored = readUrlSearchState({ columns: dayColumns });
    const value = restored?.columnFilters?.find((f) => f.id === "ordered_on")?.value;
    expect(value).toBeInstanceOf(Date);
    expect((value as Date).getTime()).toBe(day.getTime());
    expect(decodeUrlSearchState(tp, dayColumns)?.columnFilters?.[0]?.value).toBeInstanceOf(Date);
  });

  it("codec 표시가 없는 옛 링크(그냥 JSON)도 읽는다 — 값은 decode 를 거치지 않고 그대로", () => {
    const old = encodeUrlSearchState({ columnFilters: [{ id: "ordered_on", value: "2025-01-31T00:00:00.000Z" }] });
    expect(decodeUrlSearchState(old, dayColumns)?.columnFilters).toEqual([
      { id: "ordered_on", value: "2025-01-31T00:00:00.000Z" },
    ]);
  });

  it("encodeUrlSearchState(state, columns) 도 같은 꼴을 만든다", () => {
    const tp = encodeUrlSearchState({ columnFilters: [{ id: "ordered_on", value: day }] }, dayColumns);
    const value = decodeUrlSearchState(tp, dayColumns)?.columnFilters?.[0]?.value;
    expect((value as Date).getTime()).toBe(day.getTime());
  });
});

describe("뒤로/앞으로 뒤의 공유 주소", () => {
  it.each(["topPercent", "bottomPercent"])("옛 주소의 %s와 값만 함께 버린다", (operator) => {
    const customer = { id: "customer", value: "ACME" };
    const tp = encodeRaw(JSON.stringify({
      columnFilters: [customer, { id: "amount", value: 10 }],
      columnFilterFns: { customer: "equals", amount: operator },
      filterStages: [{ columnFilters: [{ id: "amount", value: 10 }], columnFilterFns: { amount: operator } }],
    }));
    expect(decodeUrlSearchState(tp)).toEqual({ columnFilters: [customer], columnFilterFns: { customer: "equals" } });
    window.history.replaceState(null, "", `/?tp=${tp}`);
    const { result } = mount();
    expect(result.current.search.request.columnFilters).toEqual([customer]);
    expect(result.current.search.request.columnFilterFns).toEqual({ customer: "equals" });
    expect(result.current.search.request.filterStages).toBeUndefined();
    expect(result.current.data.rows.map((row) => row.idx)).toEqual([2]);
  });

  it("단계가 없는 주소로 돌아오면 이전 단계도 요청에서 사라진다", () => {
    const { result } = mount();
    const original = window.location.href;
    const staged = encodeUrlSearchState({
      filterStages: [{ columnFilters: [{ id: "amount", value: 5000 }], columnFilterFns: { amount: "equals" } }],
    });
    function restore(url: string) {
      act(() => {
        window.history.replaceState(null, "", url);
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
    }
    restore(`/?tp=${staged}`);
    expect(result.current.data.rows.map((row) => row.idx)).toEqual([2]);
    restore(original);
    expect(result.current.search.params).not.toHaveProperty("filterStages");
    expect(result.current.data.rows).toHaveLength(rows.length);
  });

  it("shareUrl 이 뒤로 간 그 주소다 — 앞 검색의 주소가 남지 않는다", () => {
    window.history.replaceState(null, "", "/share");
    const { result } = renderHook(() => {
      const search = useTableSearch<Row>({ columns });
      const urlSync = useUrlSync(search);
      return { search, urlSync };
    });
    act(() => { result.current.search.setFilter("customer", "A"); result.current.search.apply(); });
    const first = window.location.href;
    expect(result.current.urlSync.shareUrl).toBe(first);

    const back = `/share?tp=${encodeUrlSearchState({ columnFilters: [{ id: "customer", value: "B" }] })}`;
    act(() => {
      window.history.pushState(null, "", back);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current.search.params.columnFilters).toEqual([{ id: "customer", value: "B" }]);
    expect(result.current.urlSync.shareUrl).toBe(window.location.href);
    expect(result.current.urlSync.shareUrl).not.toBe(first);
  });
});

describe("필터 값의 모양이 틀린 공유 링크", () => {
  interface Order { idx: number; name: string; ordered_on: string; items: Array<{ sku: string; qty: number }> }
  const orders: Order[] = [
    { idx: 1, name: "사과", ordered_on: "2025-01-02", items: [{ sku: "A", qty: 1 }] },
    { idx: 2, name: "배", ordered_on: "2025-01-03", items: [{ sku: "B", qty: 2 }] },
  ];
  const orderColumns: TableColumnDefs<Order> = [
    { id: "name", accessorKey: "name", header: "품명", meta: { dataType: "text" } },
    { id: "ordered_on", accessorKey: "ordered_on", header: "주문일", meta: { dataType: "date" } },
    { id: "items", accessorKey: "items", header: "품목", filter: { variant: "relation" } },
    { id: "needs", accessorKey: "items", header: "수량", filter: { variant: "linear" } },
  ];
  const mountOrders = (state: object) => {
    window.history.replaceState(null, "", `/?tp=${encodeRaw(JSON.stringify(state))}`);
    const definition = tableOptions<Order>({ key: `url-shape-${seq++}`, columns: orderColumns, data: orders, urlSync: true });
    return renderHook(() => useClientTable(definition)).result.current;
  };
  const condition = { column: "sku", operator: "equals", value: "A" };
  const name = { id: "name", value: "사과" };

  it.each(["constructor", "toString", "__proto__", "thisCentury"])("기간 토큰이 %s 면 그 조건을 버린다 — 서버도 모르는 토큰은 거절한다", (value) => {
    const { data, search } = mountOrders({ columnFilters: [name, { id: "ordered_on", value }], columnFilterFns: { name: "equals", ordered_on: "inPeriod" } });
    expect(data.rows.map((row) => row.idx)).toEqual([1]);
    expect(search.request.columnFilters).toEqual([name]);
  });

  it.each([
    ["items", "hasAny", { groups: "abc" }],
    ["items", "hasAny", { groups: 5 }],
    ["items", "hasAll", { groups: [null] }],
    ["items", "hasAny", { groups: [{}] }],
    ["items", "hasAny", { groups: [{ conditions: "abc" }] }],
    ["items", "hasAny", { groups: [{ conditions: [null] }] }],
    ["items", "hasAny", { groups: [{ conditions: [{ operator: "equals", value: "A" }] }] }],
    ["items", "hasAny", { groups: [{ conditions: [condition] }, { conditions: [{ ...condition, column: 5 }] }] }],
    ["needs", "linearExists", { terms: "abc", match_all: true }],
    ["needs", "linearExists", { terms: [null] }],
    ["needs", "linearExists", true],
    ["items", "hasAny", { groups: [{ conditions: [{ ...condition, operator: "typo" }] }] }],
    ["needs", "linearExists", { relation: 1, terms: [{ target_idx: 1 }] }],
    ["needs", "linearExists", { relation: "items", terms: [{ target_idx: 1 }], target_fk: 1 }],
    ["needs", "linearContains", { relation: "items", terms: [{ target_idx: 1, quantity: 1 }], quantity_field: 1 }],
    ["needs", "linearContains", { relation: "items", terms: [{ target_idx: 1, target_name: 7 }] }],
    ["needs", "linearContains", { relation: "items", terms: [{ target_idx: 1, quantity: 1, quantity_op: "typo" }] }],
  ])("%s 열의 %s 값 %j 는 버리고 다른 조건은 둔다", (id, operator, value) => {
    const bad = { columnFilters: [{ id, value }], columnFilterFns: { [id]: operator } };
    const { search, data } = mountOrders({
      columnFilters: [name, ...bad.columnFilters], columnFilterFns: { name: "equals", ...bad.columnFilterFns }, filterStages: [bad],
    });
    expect(search.request.columnFilters).toEqual([name]);
    expect(search.request.filterStages).toBeUndefined();
    expect(data.rows.map((row) => row.idx)).toEqual([1]);
  });

  it("연산자만 정한 열도, 열 없이 앱이 건 조건도 그 연산자로 값을 가린다", () => {
    const bad = { columnFilters: [name, { id: "items", value: { groups: [null] } }] };
    const open = (items: TableColumnDefs<Order>[number] | undefined, extra: object = {}) => {
      window.history.replaceState(null, "", `/?tp=${encodeRaw(JSON.stringify(bad))}`);
      const definition = tableOptions<Order>({
        key: `url-operator-${seq++}`, columns: items ? [orderColumns[0]!, items] : [orderColumns[0]!], data: orders, urlSync: true, ...extra,
      });
      return renderHook(() => useClientTable(definition)).result.current.search.params.columnFilters;
    };
    expect(open({ id: "items", accessorKey: "items", header: "품목", filter: { defaultOperator: "hasAny" } })).toEqual([name]);
    expect(open(undefined, {
      initial: { columnFilters: [{ id: "items", value: { groups: [] } }], columnFilterFns: { items: "hasAny" } },
    })).toEqual([name]);
    // 스스로 읽는 kind 의 값은 그 kind 의 몫이다
    const own = defineFilterKind({
      id: "own", operators: { hasAny: { client: () => true, describe: () => "", serialize: (value: unknown) => value } }, defaultOperator: "hasAny",
    });
    expect(open({ id: "items", accessorKey: "items", header: "품목", filter: filterSpec(own, {}) } as TableColumnDefs<Order>[number])).toEqual(bad.columnFilters);
  });

  it("글자로 바꿀 수 없는 객체를 넣어도 죽지 않는다", () => {
    const value = { toString: 1, valueOf: 1 };
    for (const columnFilters of [
      [{ id: "name", value }], [{ id: "ordered_on", value: [value, null] }],
      [{ id: "items", value: { groups: [{ conditions: [{ ...condition, value }] }] } }],
    ]) {
      expect(() => mountOrders({ columnFilters })).not.toThrow();
    }
  });

  it.each(RELATION_CONDITION_OPERATORS)("관계 조건의 연산자 %s 는 링크에서 사라지지 않는다", (operator) => {
    const columnFilters = [{ id: "items", value: { groups: [{ conditions: [{ ...condition, operator }] }] } }];
    expect(mountOrders({ columnFilters, columnFilterFns: { items: "hasAny" } }).search.params.columnFilters).toEqual(columnFilters);
  });

  it("바른 관계 · 자식 유무 · 수량 조건은 그대로 연다", () => {
    const groups = [{ conditions: [condition] }, { conditions: [] }];
    expect(mountOrders({ columnFilters: [{ id: "items", value: { groups: [groups[0]] } }] }).data.rows.map((row) => row.idx)).toEqual([1]);
    expect(mountOrders({ columnFilters: [{ id: "items", value: { groups } }] }).search.params.columnFilters).toEqual([{ id: "items", value: { groups } }]);
    expect(mountOrders({ columnFilters: [{ id: "items", value: false }], columnFilterFns: { items: "hasChild" } }).search.params.columnFilters)
      .toEqual([{ id: "items", value: false }]);
    const terms = { relation: "items", mode: "exists", terms: [{ target_idx: "A" }], target_fk: "sku", match_all: true };
    expect(mountOrders({ columnFilters: [{ id: "needs", value: terms }], columnFilterFns: { needs: "linearExists" } }).data.rows.map((row) => row.idx)).toEqual([1]);
  });
});

describe("열의 처음 값(filter.defaultValue)과 주소", () => {
  const defaulted: TableColumnDefs<Row> = [
    { id: "customer", accessorKey: "customer", header: "거래처", meta: { dataType: "text" }, filter: { defaultOperator: "equals", defaultValue: "ACME" } },
    ...columns.slice(1),
  ];
  const mountDefaulted = (cols: TableColumnDefs<Row> = defaulted, extra: object = {}) => {
    const definition = tableOptions<Row>({ key: `url-default-${seq++}`, columns: cols, data: rows, urlSync: true, ...extra });
    return renderHook(() => useClientTable(definition));
  };
  const open = (state: object) => window.history.replaceState(null, "", `/?tp=${encodeRaw(JSON.stringify(state))}`);

  it("지운 처음 값은 새로고침 · 공유 링크에서 되살아나지 않는다 — 초기화도 링크의 상태로 돌아간다", () => {
    const first = mountDefaulted();
    expect(first.result.current.data.rows.map((row) => row.idx)).toEqual([2]);
    act(() => { first.result.current.search.setFilter("customer", undefined); first.result.current.search.apply(); });
    expect(first.result.current.data.rows).toHaveLength(3);
    first.unmount();

    const { result } = mountDefaulted();
    expect(result.current.search.params.columnFilters).toEqual([]);
    expect(result.current.search.draft.columnFilters).toEqual([]);
    expect(result.current.data.rows).toHaveLength(3);
    act(() => { result.current.search.setFilter("channel", ["쿠팡"]); result.current.search.apply(); });
    act(() => { result.current.search.reset(); });
    expect(result.current.search.params.columnFilters).toEqual([]);
  });

  it("필터를 끈 열의 처음 값만 남은 주소도 지운 것으로 읽는다 — 끈 열의 조건은 뒤로 가도 풀리지 않는다", () => {
    const locked = [defaulted[0]!, {
      ...defaulted[1]!, enableColumnFilter: false, filter: { defaultOperator: "inArray", defaultValue: ["네이버"] },
    } as TableColumnDefs<Row>[number]];
    const ids = (result: ReturnType<typeof mountDefaulted>["result"]) => result.current.search.params.columnFilters.map((f) => f.id);
    const first = mountDefaulted(locked);
    act(() => { first.result.current.search.setFilter("customer", undefined); first.result.current.search.apply(); });
    expect(ids(first.result)).toEqual(["channel"]);
    first.unmount();
    const { result } = mountDefaulted(locked);
    expect(ids(result)).toEqual(["channel"]);
    act(() => { result.current.search.reset(); });
    expect(ids(result)).toEqual(["channel"]);
    act(() => { window.dispatchEvent(new PopStateEvent("popstate")); });
    expect(ids(result)).toEqual(["channel"]);
  });

  it("주소에 필터 목록이 없거나 못 읽으면 처음 값이 그대로 들어간다", () => {
    for (const state of [{ sorting: [] }, { columnFilters: "abc" }, { columnFilters: [{ id: "nope", value: 1 }] }]) {
      open(state);
      const { result, unmount } = mountDefaulted();
      expect(result.current.search.params.columnFilters).toEqual([{ id: "customer", value: "ACME" }]);
      unmount();
    }
  });

  it("앱이 잠근 처음 값은 주소로 풀리지 않는다 — 필터를 끈 표, 필터를 끈 열", () => {
    open({ columnFilters: [] });
    const lockedTable = mountDefaulted(defaulted, {
      features: { filters: false }, initial: { columnFilters: [{ id: "channel", value: ["네이버"] }] },
    });
    expect(lockedTable.result.current.search.params.columnFilters.map((f) => f.id)).toEqual(["channel", "customer"]);
    lockedTable.unmount();

    open({ columnFilters: [{ id: "customer", value: "ACME" }, { id: "channel", value: ["네이버"] }] });
    const lockedColumn = mountDefaulted([{ ...defaulted[0]!, enableColumnFilter: false }, ...defaulted.slice(1)]);
    expect(lockedColumn.result.current.search.params.columnFilters).toEqual([
      { id: "channel", value: ["네이버"] }, { id: "customer", value: "ACME" },
    ]);
  });
});
