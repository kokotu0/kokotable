/**
 * `defineColumns` 가 만드는 열 정의를 글자 그대로 적어 둔다 — 열 종류 여덟과, 칸끼리 겹칠 때의 규칙.
 *
 * 만드는 방법을 바꿔도 여기 적힌 정의는 그대로여야 한다. 값이 달라지면 앱의 화면이나 요청이 달라진다.
 * 함수는 참조라 비교할 수 없어 `"fn"` 으로 두고, 함수가 하는 일은 아래쪽 시험이 불러 본다.
 */
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { computedAccessorOf } from "../filters/registry";
import { defineFilterKind } from "../filters/kind";
import { BUILTIN_FILTER_KINDS } from "../filters/kinds";
import { defineColumns, type KokoColumnInput } from "./defineColumns";
import { cascade, load } from "./props";

interface Item { product: { name: string }; quantity: number; kind?: number; memo?: string; sido?: string; city?: string }
interface Order {
  idx: number;
  order_no: string;
  status: string | null;
  amount: number;
  paid: boolean;
  ordered_at: string;
  city: string;
  customer: { name: string } | null;
  items: Item[];
}

const order: Order = {
  idx: 1, order_no: "A-1", status: "done", amount: 1234.5, paid: true, ordered_at: "2026-12-01", city: "포천시",
  customer: { name: "김" }, items: [{ product: { name: "다리" }, quantity: 3 }],
};

const money = defineFilterKind({
  id: "money", dataKind: "number", variant: "number", defaultOperator: "gte", offered: ["gte", "lte"],
  operators: {
    gte: { client: (cell, value: number) => Number(cell) >= value, describe: String },
    lte: { client: (cell, value: number) => Number(cell) <= value, describe: String },
    near: { client: (cell, value: number) => Math.abs(Number(cell) - value) < 1, describe: String },
  },
});
const bare = defineFilterKind({
  id: "bare", dataKind: "text", defaultOperator: "same",
  operators: { same: { client: (cell, value: string) => cell === value, describe: String }, other: { client: () => true, describe: String } },
});

/** 함수는 `"fn"`, 필터 종류는 이름 — 라이브러리가 가진 것이 아니라 그 열에서 만든 종류는 `own:` */
function view(value: unknown): unknown {
  if (typeof value === "function") return "fn";
  if (Array.isArray(value)) return value.map(view);
  if (!value || typeof value !== "object") return value;
  if ("__filterKind" in value) return `${(BUILTIN_FILTER_KINDS as readonly unknown[]).includes(value) ? "" : "own:"}${(value as unknown as { id: string }).id}`;
  return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, view(v)]));
}

const built = (...entries: KokoColumnInput<Order>[]) => defineColumns<Order>(entries).map(view);
const one = (entry: KokoColumnInput<Order>) => defineColumns<Order>([entry])[0]!;

describe("defineColumns — 열 종류마다 만드는 정의", () => {
  it("text", () => {
    expect(built({ type: "text", key: "order_no", header: "주문번호" })).toEqual([
      {
        id: "order_no",
        header: "주문번호",
        meta: { dataType: "text" },
        filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ] },
        accessorFn: "fn",
        cell: "fn"
      }
    ]);
  });

  it("number — 오른쪽 정렬이 기본, 준 정렬이 이긴다", () => {
    expect(built(
      { type: "number", key: "amount", header: "금액" },
      { type: "number", key: "amount", header: "금액", align: "left" },
      { type: "number", key: "amount", header: "금액", align: { header: "center" } },
    )).toEqual([
      {
        id: "amount",
        header: "금액",
        meta: { dataType: "number", align: "right" },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "amount",
        header: "금액",
        meta: { dataType: "number", align: "left" },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "amount",
        header: "금액",
        meta: { dataType: "number", headerAlign: "center" },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn"
      }
    ]);
  });

  it("date — withTime 이면 datetime", () => {
    expect(built(
      { type: "date", key: "ordered_at", header: "주문일" },
      { type: "date", key: "ordered_at", header: "주문일시", withTime: true, filter: { dateMode: "month" } },
    )).toEqual([
      {
        id: "ordered_at",
        header: "주문일",
        meta: { dataType: "date" },
        filter: { kind: "date", variant: "date", operators: [ "betweenInclusive", "inPeriod", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "ordered_at",
        header: "주문일시",
        meta: { dataType: "datetime", dateFilterMode: "month" },
        filter: { kind: "date", variant: "datetime", operators: [ "betweenInclusive", "inPeriod", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn"
      }
    ]);
  });

  it("boolean — 참 · 거짓 선택지가 붙고, 준 선택지가 통째로 이긴다", () => {
    expect(built(
      { type: "boolean", key: "paid", header: "입금" },
      { type: "boolean", key: "paid", header: "입금", options: [{ value: true, label: "입금" }, { value: false, label: "미입금" }] },
    )).toEqual([
      {
        id: "paid",
        header: "입금",
        meta: {
          dataType: "boolean",
          selectOptions: [
            { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" },
            { label: "참", value: "true", labelKey: "booleanTrue" },
            { label: "거짓", value: "false", labelKey: "booleanFalse" }
          ]
        },
        filter: { kind: "boolean", variant: "boolean", operators: [ "equals" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "paid",
        header: "입금",
        meta: {
          dataType: "boolean",
          selectOptions: [ { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" }, { label: "입금", value: "true" }, { label: "미입금", value: "false" } ]
        },
        filter: { kind: "boolean", variant: "boolean", operators: [ "equals" ] },
        accessorFn: "fn",
        cell: "fn"
      }
    ]);
  });

  it("relation — 안쪽 필드, 정렬 끔", () => {
    expect(built(
      { type: "relation", key: "items", header: "품목", fields: [
        { key: "product.name", header: "상품명", type: "text" },
        { key: "quantity", header: "수량", type: "number", operators: ["greaterThan"] },
        { key: "kind", header: "종류", type: "select", options: [{ value: 1, label: "가" }] },
        { key: "memo", header: "메모" },
      ] },
      { type: "relation", key: "items", header: "품목", sort: true, filter: { operators: ["hasChild"] }, fields: [
        { key: "area", header: "지역", type: "tree", levels: ["sido", "city"], options: load(() => [{ value: "a", label: "A" }]) },
      ] },
      { type: "relation", id: "estate", header: "단지", hidden: "always", fields: [{ key: "name", header: "단지명", type: "text" }] },
    )).toEqual([
      {
        id: "items",
        header: "품목",
        meta: {
          dataType: "text",
          relationColumns: [
            { key: "product.name", header: "상품명", type: "text" },
            { key: "quantity", operators: [ "greaterThan" ], header: "수량", type: "number" },
            { key: "kind", header: "종류", type: "select", options: [ { value: 1, label: "가" } ] },
            { key: "memo", header: "메모" }
          ]
        },
        filter: { kind: "relation", variant: "relation", operators: [ "hasAny", "hasAll", "hasChild", "hasNotChild" ] },
        accessorFn: "fn",
        cell: "fn",
        enableSorting: false
      },
      {
        id: "items",
        header: "품목",
        meta: { dataType: "text", relationColumns: [ { key: "area", levels: [ "sido", "city" ], header: "지역", type: "tree", options: { kind: "load", load: "fn" } } ] },
        filter: { kind: "own:relation", variant: "relation", operators: [ "hasChild" ] },
        accessorFn: "fn",
        cell: "fn",
        enableSorting: true
      },
      {
        id: "estate",
        header: "단지",
        meta: { dataType: "text", relationColumns: [ { key: "name", header: "단지명", type: "text" } ], visibility: "never" },
        filter: { kind: "relation", variant: "relation", operators: [ "hasAny", "hasAll", "hasChild", "hasNotChild" ], hidden: false },
        accessorFn: "fn",
        cell: "fn",
        enableSorting: false
      }
    ]);
  });

  it("linear — 값에 실리는 설정과 편집기 재료를 따로 둔다", () => {
    expect(built(
      { type: "linear", key: "items", header: "수량 조건", config: { relation: "items", target_fk: "product_idx", quantity_field: "quantity" } },
      { type: "linear", id: "parts", header: "부품", hidden: "always", config: { relation: "parts" }, editor: { label: "부품", enableQuantity: false } },
    )).toEqual([
      {
        id: "items",
        header: "수량 조건",
        meta: { dataType: "text", linearConfig: { relation: "items", target_fk: "product_idx", quantity_field: "quantity" } },
        filter: { kind: "linear", variant: "linear", operators: [ "linearContains", "linearExists", "linearExact" ] },
        accessorFn: "fn",
        cell: "fn",
        enableSorting: false
      },
      {
        id: "parts",
        header: "부품",
        meta: { dataType: "text", linearConfig: { relation: "parts" }, linearEditor: { label: "부품", enableQuantity: false }, visibility: "never" },
        filter: { kind: "linear", variant: "linear", operators: [ "linearContains", "linearExists", "linearExact" ], hidden: false },
        accessorFn: "fn",
        cell: "fn",
        enableSorting: false
      }
    ]);
  });

  it("composite — 부품마다 숨은 집계 열이 보이는 열 앞에 온다", () => {
    expect(built(
      { type: "text", key: "order_no", header: "주문번호" },
      { type: "composite", id: "summary", header: "요약", value: (row) => row.order_no, components: [{ key: "amount", agg: "sum" }, { key: "idx", agg: "max" }],
        cell: () => "", aggRender: () => "" },
      { header: "묶음", columns: [{ type: "composite", key: "customer", header: "고객", components: [{ key: "city", agg: "count_distinct" }], cell: () => "" }] },
    )).toEqual([
      {
        id: "order_no",
        header: "주문번호",
        meta: { dataType: "text" },
        filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "amount",
        header: "amount",
        meta: { dataType: "number", visibility: "never", enableAgg: true, aggregations: [ "sum" ] },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ], hidden: true },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "idx",
        header: "idx",
        meta: { dataType: "number", visibility: "never", enableAgg: true, aggregations: [ "max" ] },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ], hidden: true },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "summary",
        header: "요약",
        meta: { dataType: "text", aggRender: "fn" },
        filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ], hidden: true },
        accessorFn: "fn",
        cell: "fn",
        enableSorting: false,
        enableGrouping: false
      },
      {
        header: "묶음",
        columns: [
          {
            id: "city",
            header: "city",
            meta: { dataType: "number", visibility: "never", enableAgg: true, aggregations: [ "count_distinct" ] },
            filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ], hidden: true },
            accessorFn: "fn",
            cell: "fn"
          },
          {
            id: "customer",
            header: "고객",
            meta: { dataType: "text" },
            filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ], hidden: true },
            accessorFn: "fn",
            cell: "fn",
            enableSorting: false,
            enableGrouping: false
          }
        ]
      }
    ]);
  });

  it("display — 값을 읽지 않고 필터 · 정렬 · 묶기 · 집계가 꺼져 있다", () => {
    expect(built({ type: "display", id: "menu", header: "", cell: () => "x", size: 40, align: "center", pin: "right" })).toEqual([
      {
        id: "menu",
        header: "",
        meta: { dataType: "text", enableAgg: false, align: "center", pin: "right" },
        filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ], hidden: true },
        cell: "fn",
        enableSorting: false,
        enableGrouping: false,
        size: 40
      }
    ]);
  });
});

describe("defineColumns — 겹치는 칸의 규칙", () => {
  it("선택지는 글자 · 숫자 열의 필터를 고르기로 바꾼다 — 날짜 · 참거짓 · 구조 값 열은 그대로", () => {
    expect(built(
      { type: "text", key: "status", header: "상태", options: ["done", "wait"] },
      { type: "number", key: "idx", header: "번호", options: [{ value: 1, label: "하나" }, { value: 2, label: "둘", inactive: true }] },
      { type: "date", key: "ordered_at", header: "주문일", options: ["2026-12-01"] },
      { type: "relation", key: "items", header: "품목", fields: [], options: [{ value: 7, label: "칠" }] },
    )).toEqual([
      {
        id: "status",
        header: "상태",
        meta: {
          dataType: "text",
          selectOptions: [ { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" }, { label: "done", value: "done" }, { label: "wait", value: "wait" } ]
        },
        filter: { kind: "enum", variant: "select", operators: [ "inArray", "notInArray" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "idx",
        header: "번호",
        meta: {
          dataType: "number",
          selectOptions: [
            { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" },
            { label: "하나", value: "1" },
            { label: "둘", value: "2", inactive: true }
          ]
        },
        filter: { kind: "enum", variant: "select", operators: [ "inArray", "notInArray" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "ordered_at",
        header: "주문일",
        meta: {
          dataType: "date",
          selectOptions: [ { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" }, { label: "2026-12-01", value: "2026-12-01" } ]
        },
        filter: { kind: "date", variant: "date", operators: [ "betweenInclusive", "inPeriod", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "items",
        header: "품목",
        meta: {
          dataType: "text",
          relationColumns: [],
          selectOptions: [ { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" }, { label: "칠", value: "7" } ]
        },
        filter: { kind: "relation", variant: "relation", operators: [ "hasAny", "hasAll", "hasChild", "hasNotChild" ] },
        accessorFn: "fn",
        cell: "fn",
        enableSorting: false
      }
    ]);
  });

  it("앱이 준 필터 종류가 선택지를 이긴다", () => {
    expect(built(
      { type: "text", key: "status", header: "상태", options: ["done"], filter: "multiSelect" },
      { type: "text", key: "status", header: "상태", options: ["done"], filter: { variant: "text" } },
    )).toEqual([
      {
        id: "status",
        header: "상태",
        meta: { dataType: "text", selectOptions: [ { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" }, { label: "done", value: "done" } ] },
        filter: { kind: "enum", variant: "multiSelect", operators: [ "inArray", "notInArray" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "status",
        header: "상태",
        meta: { dataType: "text", selectOptions: [ { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" }, { label: "done", value: "done" } ] },
        filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ] },
        accessorFn: "fn",
        cell: "fn"
      }
    ]);
  });

  it("필터 종류가 바뀌면 판정과 연산자도 바뀌고, 같은 종류면 준 칸만 얹는다", () => {
    expect(built(
      { type: "text", key: "order_no", header: "주문번호", filter: "number" as never },
      { type: "text", key: "order_no", header: "주문번호", filter: { variant: "custom", render: () => null } },
      { type: "text", key: "order_no", header: "주문번호", filter: { variant: "text", defaultOperator: "startsWith" } },
      { type: "text", key: "order_no", header: "주문번호", filter: { operators: ["equals"], defaultValue: "A" } },
      { type: "text", key: "order_no", header: "주문번호", filter: true },
    )).toEqual([
      {
        id: "order_no",
        header: "주문번호",
        meta: { dataType: "text" },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "order_no",
        header: "주문번호",
        meta: { dataType: "text" },
        filter: { kind: undefined, variant: "custom", operators: [ "custom" ], render: "fn" },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "order_no",
        header: "주문번호",
        meta: { dataType: "text" },
        filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ], defaultOperator: "startsWith" },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "order_no",
        header: "주문번호",
        meta: { dataType: "text" },
        filter: { kind: "text", variant: "text", operators: [ "equals" ], defaultValue: "A" },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "order_no",
        header: "주문번호",
        meta: { dataType: "text" },
        filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ] },
        accessorFn: "fn",
        cell: "fn"
      }
    ]);
  });

  it("직접 만든 필터 종류 — 연산자는 준 것, 없으면 종류의 것. 기본 연산자는 둘 다 안 줄 때만 종류의 것", () => {
    expect(built(
      { type: "number", key: "amount", header: "금액", filter: { kind: money } },
      { type: "number", key: "amount", header: "금액", filter: { kind: money, operators: ["near"] } },
      { type: "number", key: "amount", header: "금액", filter: { kind: money, defaultOperator: "lte" } },
      { type: "number", key: "amount", header: "금액", filter: { kind: money, variant: "custom" } },
      { type: "text", key: "order_no", header: "주문번호", filter: { kind: bare } },
      { type: "text", key: "status", header: "상태", options: ["done"], filter: { kind: bare } },
    )).toEqual([
      {
        id: "amount",
        header: "금액",
        meta: { dataType: "number", align: "right" },
        filter: { kind: "own:money", variant: "number", operators: [ "gte", "lte" ], defaultOperator: "gte" },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "amount",
        header: "금액",
        meta: { dataType: "number", align: "right" },
        filter: { kind: "own:money", variant: "number", operators: [ "near" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "amount",
        header: "금액",
        meta: { dataType: "number", align: "right" },
        filter: { kind: "own:money", variant: "number", operators: [ "gte", "lte" ], defaultOperator: "lte" },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "amount",
        header: "금액",
        meta: { dataType: "number", align: "right" },
        filter: { kind: "own:money", variant: "custom", operators: [ "gte", "lte" ], defaultOperator: "gte" },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "order_no",
        header: "주문번호",
        meta: { dataType: "text" },
        filter: { kind: "own:bare", variant: "text", operators: [ "same", "other" ], defaultOperator: "same" },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "status",
        header: "상태",
        meta: { dataType: "text", selectOptions: [ { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" }, { label: "done", value: "done" } ] },
        filter: { kind: "own:bare", variant: "text", operators: [ "same", "other" ], defaultOperator: "same" },
        accessorFn: "fn",
        cell: "fn"
      }
    ]);
  });

  it("operators: \"all\" 은 그 입력 종류의 연산자 전부", () => {
    expect(built(
      { type: "text", key: "order_no", header: "주문번호", filter: { operators: "all" } },
      { type: "text", key: "status", header: "상태", options: ["done"], filter: { operators: "all" } },
      { type: "date", key: "ordered_at", header: "주문일시", withTime: true, filter: { operators: "all" } },
      { type: "text", key: "status", header: "상태", filter: { variant: "multiSelect", operators: "all" } },
    ).map((column) => (column as { filter: unknown }).filter)).toEqual([
      {
        kind: "text",
        variant: "text",
        operators: [ "fuzzy", "contains", "notContains", "equals", "notEquals", "startsWith", "endsWith", "empty", "notEmpty" ]
      },
      { kind: "enum", variant: "select", operators: [ "inArray", "notInArray", "equals" ] },
      {
        kind: "date",
        variant: "datetime",
        operators: [
          "betweenInclusive",
          "between",
          "inPeriod",
          "equals",
          "notEquals",
          "lessThan",
          "lessThanOrEqualTo",
          "greaterThan",
          "greaterThanOrEqualTo",
          "isEmpty"
        ]
      },
      { kind: "enum", variant: "multiSelect", operators: [ "inArray", "notInArray" ] }
    ]);
    expect(() => one({ type: "composite", key: "order_no", header: "x", components: [], cell: () => "", filter: { operators: "all" } }))
      .toThrow("defineColumns: \"order_no\" 열의 필터 종류 \"composite\" 에는 operators: \"all\" 을 쓸 수 없습니다.");
  });

  it("단계 선택지 — 단계마다 필터와 정렬을 걸고, 앱이 준 sort 가 이긴다", () => {
    const items = [{ value: "경기", label: "경기" }, { value: "포천시", label: "포천시", parent: "경기" }];
    expect(built(
      { type: "text", key: "city", header: "지역", options: cascade({ levels: ["sido", "city"], items }) },
      { type: "text", key: "city", header: "지역", options: cascade({ levels: ["sido", "city"], items, tree: true }), group: { cascade: "leaf" } },
      { type: "text", key: "city", header: "지역", options: cascade({ levels: ["sido", "city"], items: load(() => items) }), sort: { expandsTo: ["city"] } },
      { type: "text", key: "city", header: "지역", options: cascade({ levels: ["sido", "city"], items }), sort: false },
      { type: "text", key: "city", header: "지역", options: cascade({ dependsOn: "sido", items }) },
    )).toEqual([
      {
        id: "city",
        header: "지역",
        meta: {
          dataType: "text",
          cascadeFilterLevels: [
            { key: "sido", operator: "inArray", operatorOptions: [ "inArray", "notInArray" ] },
            { key: "city", operator: "inArray", operatorOptions: [ "inArray", "notInArray" ] }
          ],
          sortExpandsTo: [ "sido", "city" ],
          selectOptions: [
            { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" },
            { label: "경기", value: "경기" },
            { label: "포천시", value: "포천시", parent: "경기" }
          ]
        },
        filter: { kind: "cascade", variant: "select", operators: [ "inArray", "notInArray" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "city",
        header: "지역",
        meta: {
          dataType: "text",
          cascadeFilterLevels: [
            { key: "sido", operator: "inArray", operatorOptions: [ "inArray", "notInArray" ] },
            { key: "city", operator: "inArray", operatorOptions: [ "inArray", "notInArray" ] }
          ],
          sortExpandsTo: [ "sido", "city" ],
          selectOptions: [
            { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" },
            { label: "경기", value: "경기" },
            { label: "포천시", value: "포천시", parent: "경기" }
          ],
          groupCascade: "leaf"
        },
        filter: { kind: "own:cascade", variant: "multiSelect", operators: [ "inArray" ] },
        accessorFn: "fn",
        cell: "fn",
        enableGrouping: true
      },
      {
        id: "city",
        header: "지역",
        meta: {
          dataType: "text",
          cascadeFilterLevels: [
            { key: "sido", operator: "inArray", operatorOptions: [ "inArray", "notInArray" ] },
            { key: "city", operator: "inArray", operatorOptions: [ "inArray", "notInArray" ] }
          ],
          sortExpandsTo: [ "city" ],
          optionsLoad: { kind: "load", load: "fn" },
          optionsAll: true
        },
        filter: { kind: "cascade", variant: "select", operators: [ "inArray", "notInArray" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "city",
        header: "지역",
        meta: {
          dataType: "text",
          cascadeFilterLevels: [
            { key: "sido", operator: "inArray", operatorOptions: [ "inArray", "notInArray" ] },
            { key: "city", operator: "inArray", operatorOptions: [ "inArray", "notInArray" ] }
          ],
          sortExpandsTo: [ "sido", "city" ],
          selectOptions: [
            { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" },
            { label: "경기", value: "경기" },
            { label: "포천시", value: "포천시", parent: "경기" }
          ]
        },
        filter: { kind: "cascade", variant: "select", operators: [ "inArray", "notInArray" ] },
        accessorFn: "fn",
        cell: "fn",
        enableSorting: false
      },
      {
        id: "city",
        header: "지역",
        meta: {
          dataType: "text",
          dependentFilter: { dependsOn: "sido", items: [ { value: "경기", label: "경기" }, { value: "포천시", label: "포천시", parent: "경기" } ] },
          selectOptions: [
            { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" },
            { label: "경기", value: "경기" },
            { label: "포천시", value: "포천시", parent: "경기" }
          ]
        },
        filter: { kind: "enum", variant: "select", operators: [ "inArray", "notInArray" ] },
        accessorFn: "fn",
        cell: "fn"
      }
    ]);
  });

  it("단계 선택지에 다른 필터 종류를 주면 단계 판정이 빠지고 그 종류의 것이 된다", () => {
    const options = cascade<string>({ levels: ["sido", "city"], items: ["경기"] });
    expect(built(
      { type: "text", key: "city", header: "지역", options, filter: "multiSelect" },
      { type: "text", key: "city", header: "지역", options, filter: "select" },
    )).toEqual([
      {
        id: "city",
        header: "지역",
        meta: {
          dataType: "text",
          cascadeFilterLevels: [
            { key: "sido", operator: "inArray", operatorOptions: [ "inArray", "notInArray" ] },
            { key: "city", operator: "inArray", operatorOptions: [ "inArray", "notInArray" ] }
          ],
          sortExpandsTo: [ "sido", "city" ],
          selectOptions: [ { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" }, { label: "경기", value: "경기" } ]
        },
        filter: { kind: "enum", variant: "multiSelect", operators: [ "inArray", "notInArray" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "city",
        header: "지역",
        meta: {
          dataType: "text",
          cascadeFilterLevels: [
            { key: "sido", operator: "inArray", operatorOptions: [ "inArray", "notInArray" ] },
            { key: "city", operator: "inArray", operatorOptions: [ "inArray", "notInArray" ] }
          ],
          sortExpandsTo: [ "sido", "city" ],
          selectOptions: [ { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" }, { label: "경기", value: "경기" } ]
        },
        filter: { kind: "cascade", variant: "select", operators: [ "inArray", "notInArray" ] },
        accessorFn: "fn",
        cell: "fn"
      }
    ]);
  });

  it("'전체' 항목은 allOption: false 로 뺀다 — 불러오는 선택지도", () => {
    expect(built(
      { type: "text", key: "status", header: "상태", options: ["done"], filter: { allOption: false } },
      { type: "text", key: "status", header: "상태", options: load(() => [{ value: "done", label: "완료" }]) },
      { type: "text", key: "status", header: "상태", options: load(() => [{ value: "done", label: "완료" }]), filter: { allOption: false } },
      { type: "boolean", key: "paid", header: "입금", filter: { allOption: false } },
    )).toEqual([
      {
        id: "status",
        header: "상태",
        meta: { dataType: "text", selectOptions: [ { label: "done", value: "done" } ] },
        filter: { kind: "enum", variant: "select", operators: [ "inArray", "notInArray" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "status",
        header: "상태",
        meta: { dataType: "text", optionsLoad: { kind: "load", load: "fn" }, optionsAll: true },
        filter: { kind: "enum", variant: "select", operators: [ "inArray", "notInArray" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "status",
        header: "상태",
        meta: { dataType: "text", optionsLoad: { kind: "load", load: "fn" }, optionsAll: false },
        filter: { kind: "enum", variant: "select", operators: [ "inArray", "notInArray" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "paid",
        header: "입금",
        meta: {
          dataType: "boolean",
          selectOptions: [ { label: "참", value: "true", labelKey: "booleanTrue" }, { label: "거짓", value: "false", labelKey: "booleanFalse" } ]
        },
        filter: { kind: "boolean", variant: "boolean", operators: [ "equals" ] },
        accessorFn: "fn",
        cell: "fn"
      }
    ]);
  });

  it("hidden 과 filter: false — 표와 필터 구역의 표시를 따로 정한다", () => {
    const base = { type: "text", key: "order_no", header: "주문번호" } as const;
    expect(built(
      base, { ...base, hidden: false }, { ...base, hidden: true }, { ...base, hidden: "always" as const }, { ...base, filter: false },
      { ...base, hidden: true, filter: false }, { ...base, hidden: "always" as const, filter: false },
    ).map((column) => {
      const { meta, filter } = column as { meta: { visibility?: string }; filter: { hidden?: boolean } };
      return [meta.visibility, filter.hidden];
    })).toEqual([
      [ undefined, undefined ],
      [ undefined, undefined ],
      [ "hidden", false ],
      [ "never", false ],
      [ "visible", true ],
      [ "hidden", true ],
      [ "never", true ]
    ]);
  });

  it("composite · display 의 필터는 hidden: \"always\" 일 때만 보인다", () => {
    const composite = { type: "composite", key: "order_no", header: "요약", components: [] as never[], cell: () => "" } as const;
    const display = { type: "display", id: "menu", header: "", cell: () => "" } as const;
    expect(built(
      composite, { ...composite, hidden: true }, { ...composite, hidden: "always" as const }, { ...composite, filter: "text" as const }, { ...composite, filter: false },
      display, { ...display, hidden: true }, { ...display, hidden: "always" as const },
    ).map((column) => {
      const { meta, filter } = column as { meta: { visibility?: string }; filter: { hidden?: boolean } };
      return [meta.visibility, filter.hidden];
    })).toEqual([
      [ undefined, true ],
      [ "hidden", true ],
      [ "never", false ],
      [ undefined, true ],
      [ "visible", true ],
      [ undefined, true ],
      [ "hidden", true ],
      [ "never", false ]
    ]);
  });

  it("agg · total — total 은 같은 함수를 집계에 더하고 바닥 줄을 켠다. 앱의 footer 가 이긴다", () => {
    expect(built(
      { type: "number", key: "amount", header: "금액", agg: "avg" },
      { type: "number", key: "amount", header: "금액", agg: ["sum", "avg"], total: "sum" },
      { type: "number", key: "amount", header: "금액", agg: "avg", total: "sum" },
      { type: "number", key: "amount", header: "금액", total: "max", props: { footer: "직접" } },
      { type: "number", key: "amount", header: "금액", agg: false },
    )).toEqual([
      {
        id: "amount",
        header: "금액",
        meta: { dataType: "number", enableAgg: true, aggregations: [ "avg" ], align: "right" },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "amount",
        header: "금액",
        meta: { dataType: "number", enableAgg: true, aggregations: [ "sum", "avg" ], align: "right" },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn",
        footer: "fn"
      },
      {
        id: "amount",
        header: "금액",
        meta: { dataType: "number", enableAgg: true, aggregations: [ "avg", "sum" ], align: "right" },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn",
        footer: "fn"
      },
      {
        id: "amount",
        header: "금액",
        meta: { dataType: "number", enableAgg: true, aggregations: [ "max" ], align: "right" },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn",
        footer: "직접"
      },
      {
        id: "amount",
        header: "금액",
        meta: { dataType: "number", enableAgg: false, align: "right" },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn"
      }
    ]);
    expect(() => one({ type: "number", key: "amount", header: "금액", agg: false, total: "sum" })).toThrow("agg: false 와 total 을 함께 줄 수 없습니다");
  });

  it("value 가 있으면 id 가 열 id 다 — props 는 맨 나중에 덮고 pin 은 meta 로", () => {
    expect(built(
      { type: "number", id: "total", header: "합계", value: (row) => row.amount * 2, pin: "left", props: { enableResizing: false, enableColumnFilter: false } },
      { type: "text", key: "order_no", header: "주문번호", size: 100, props: { size: 300, enableSorting: false } as never },
    )).toEqual([
      {
        id: "total",
        header: "합계",
        meta: { dataType: "number", align: "right", pin: "left" },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn",
        enableResizing: false,
        enableColumnFilter: false
      },
      {
        id: "order_no",
        header: "주문번호",
        meta: { dataType: "text" },
        filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ] },
        accessorFn: "fn",
        cell: "fn",
        size: 300,
        enableSorting: false
      }
    ]);
  });

  it("그 밖의 칸 — 머리글 · 폭 · 정렬 · 묶기 · 앱의 칸 · 셀 · 편집", () => {
    expect(built(
      { type: "text", key: "order_no", header: { label: "주문번호", tooltip: "설명", def: "app" as never }, size: 100, minSize: 50, maxSize: 200,
        sort: { enabled: true, descFirst: true, expandsTo: ["idx"] }, group: true, custom: { a: 1 } as never, edit: true, align: { cell: "right", header: "left" } },
      { type: "date", key: "ordered_at", header: "주문일", sort: false, group: { transform: "year_month", transforms: ["year", "year_month"] }, edit: false },
      { type: "number", key: "amount", header: "금액", edit: { onCommit: () => {} }, group: false,
        cell: { format: { decimals: 1, unit: "원" }, chip: true, placeholder: "없음", ellipsis: true, tooltip: true, link: { to: () => "/x", external: true } } },
      { type: "text", key: "order_no", header: "주문번호", edit: { enabled: false, onCommit: () => {} }, cell: { link: { to: () => "/x" } } },
      { type: "text", key: "order_no", header: "주문번호", filter: { apply: "instant", debounceMs: 300, layout: "compact", allowEmpty: true } },
      { type: "text", key: "order_no", header: "주문번호", filter: { apply: "button" } },
    )).toEqual([
      {
        id: "order_no",
        header: "주문번호",
        meta: {
          dataType: "text",
          headerTooltip: "설명",
          header: "app",
          sortExpandsTo: [ "idx" ],
          custom: { a: 1 },
          edit: { enabled: true },
          align: "right",
          headerAlign: "left"
        },
        filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ] },
        accessorFn: "fn",
        cell: "fn",
        size: 100,
        minSize: 50,
        maxSize: 200,
        enableSorting: true,
        sortDescFirst: true,
        enableGrouping: true
      },
      {
        id: "ordered_at",
        header: "주문일",
        meta: { dataType: "date", groupTransform: "year_month", groupTransforms: [ "year", "year_month" ], edit: { enabled: false } },
        filter: { kind: "date", variant: "date", operators: [ "betweenInclusive", "inPeriod", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn",
        enableSorting: false,
        enableGrouping: true
      },
      {
        id: "amount",
        header: "금액",
        meta: {
          dataType: "number",
          format: { decimals: 1, unit: "원" },
          chip: true,
          placeholder: "없음",
          ellipsis: true,
          link: { to: "fn", external: true },
          tooltip: true,
          edit: { onCommit: "fn", enabled: true },
          align: "right"
        },
        filter: { kind: "number", variant: "number", operators: [ "betweenInclusive", "outsideRange", "isEmpty" ] },
        accessorFn: "fn",
        cell: "fn",
        enableGrouping: false
      },
      {
        id: "order_no",
        header: "주문번호",
        meta: { dataType: "text", link: { to: "fn" }, edit: { enabled: false, onCommit: "fn" } },
        filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ] },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "order_no",
        header: "주문번호",
        meta: { dataType: "text" },
        filter: {
          kind: "text",
          variant: "text",
          operators: [ "fuzzy", "equals", "empty" ],
          debounceMs: 300,
          layout: "compact",
          allowEmpty: true,
          apply: "instant"
        },
        accessorFn: "fn",
        cell: "fn"
      },
      {
        id: "order_no",
        header: "주문번호",
        meta: { dataType: "text" },
        filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ], apply: "button" },
        accessorFn: "fn",
        cell: "fn"
      }
    ]);
  });

  it("묶음은 안쪽까지 만들고, 직접 쓴 TanStack 정의는 같은 객체로 지나간다", () => {
    const raw = { id: "raw", header: "날것", accessorFn: (row: Order) => row.idx };
    const [group, same] = defineColumns<Order>([
      { header: "바깥", id: "outer", columns: [{ header: "안", columns: [{ type: "text", key: "order_no", header: "주문번호" }, raw] }] },
      raw,
    ]);
    expect(view(group)).toEqual({
      header: "바깥",
      id: "outer",
      columns: [
        {
          header: "안",
          columns: [
            {
              id: "order_no",
              header: "주문번호",
              meta: { dataType: "text" },
              filter: { kind: "text", variant: "text", operators: [ "fuzzy", "equals", "empty" ] },
              accessorFn: "fn",
              cell: "fn"
            },
            { id: "raw", header: "날것", accessorFn: "fn" }
          ]
        }
      ]
    });
    expect(same).toBe(raw);
    expect((group as unknown as { columns: Array<{ columns: unknown[] }> }).columns[0]!.columns[1]).toBe(raw);
  });

  it("모르는 종류는 던진다", () => {
    expect(() => one({ type: "money", key: "idx", header: "x" } as never))
      .toThrow("defineColumns: 열 종류 \"money\" 를 모릅니다 — text · number · date · boolean · relation · linear · composite · display 가운데 하나를 쓰세요.");
  });
});

describe("defineColumns — 정의 안의 함수가 하는 일", () => {
  type Built = { accessorFn: (row: Order, index: number) => unknown; cell: (ctx: unknown) => ReactNode };
  const read = (entry: KokoColumnInput<Order>, row: Order = order) => (one(entry) as unknown as Built).accessorFn(row, 0);
  /** 표가 셀을 그릴 때처럼 부른다 — `columnDef` 는 표가 지금 쓰는 정의 */
  const draw = (entry: KokoColumnInput<Order>, value: unknown, columnDef?: unknown) =>
    (one(entry) as unknown as Built).cell({ getValue: () => value, row: { original: order, index: 4 }, ...(columnDef ? { column: { columnDef } } : {}) });

  it("key 는 경로를 읽고(없으면 undefined) 계산 열로 치지 않는다 — value 는 계산 열이다", () => {
    expect(read({ type: "text", key: "customer.name", header: "고객" })).toBe("김");
    expect(read({ type: "text", key: "customer.name", header: "고객" }, { ...order, customer: null })).toBeUndefined();
    expect(computedAccessorOf(one({ type: "text", key: "customer.name", header: "고객" }))).toBeUndefined();
    const total = one({ type: "number", id: "total", header: "합계", value: (row) => row.amount * 2 });
    expect(computedAccessorOf(total)!(order)).toBe(2469);
    expect("accessorFn" in one({ type: "display", id: "menu", header: "", cell: () => "" })).toBe(false);
  });

  it("기본 셀은 종류와 선택지대로 쓰고, 표가 지금 쓰는 정의를 먼저 본다", () => {
    expect(draw({ type: "number", key: "amount", header: "금액" }, 1234.5)).toBe("1,234.5");
    expect(draw({ type: "number", key: "amount", header: "금액", cell: { format: { decimals: 0, unit: "원" } } }, 1234)).toBe("1,234원");
    expect(draw({ type: "date", key: "ordered_at", header: "주문일시", withTime: true }, "2026-12-01")).toBe("2026-12-01 00:00");
    expect(draw({ type: "boolean", key: "paid", header: "입금" }, true)).toBe("참");
    expect(draw({ type: "text", key: "status", header: "상태", options: [{ value: "done", label: "완료" }] }, "done")).toBe("완료");
    const other = one({ type: "text", key: "status", header: "상태", options: [{ value: "done", label: "끝" }] });
    expect(draw({ type: "text", key: "status", header: "상태" }, "done", other)).toBe("끝");
  });

  it("앱의 셀은 값 · 행 · 줄 번호 · 열 id · 라벨을 거친 글자를 받는다", () => {
    let got: unknown;
    draw({ type: "text", key: "status", header: "상태", options: [{ value: "done", label: "완료" }], cell: (props) => { got = props; return null; } }, "done");
    expect(got).toEqual({ value: "done", row: order, rowIndex: 4, columnId: "status", renderedValue: "완료" });
  });

  it("관계 · 선형 열은 앱의 셀이 없거나 빈 값을 돌려주면 \"-\" 다", () => {
    const relation = { type: "relation", key: "items", header: "품목", fields: [] } as const;
    const linear = { type: "linear", key: "items", header: "수량", config: {} } as const;
    for (const entry of [relation, linear]) {
      expect(draw(entry, [])).toBe("-");
      expect(draw({ ...entry, cell: () => null }, [])).toBe("-");
      expect(draw({ ...entry, cell: { render: () => undefined, chip: true } }, [])).toBe("-");
      expect(draw({ ...entry, cell: { chip: true } }, [])).toBe("-");
      expect(draw({ ...entry, cell: (props: { value: unknown }) => `${(props.value as unknown[]).length}개` }, [1, 2])).toBe("2개");
    }
    expect(draw({ type: "text", key: "order_no", header: "주문번호", cell: () => null }, "A")).toBeNull();
  });

  it("total 의 바닥 줄은 그 열의 이 쪽 합계다", () => {
    const footer = (one({ type: "number", key: "amount", header: "금액", total: "sum" }) as unknown as { footer: (ctx: unknown) => string }).footer;
    expect(footer({ table: { getRowModel: () => ({ rows: [{ getValue: () => 1000 }, { getValue: () => 500 }] }), options: { meta: {} } } })).toBe("1,500");
  });
});
