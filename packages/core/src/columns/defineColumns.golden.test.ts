/**
 * `defineColumns` 가 만드는 열 정의를 글자 그대로 적어 둔다 — 칸끼리 겹칠 때의 규칙.
 *
 * 만드는 방법을 바꿔도 여기 적힌 정의는 그대로여야 한다. 값이 달라지면 앱의 화면이나 요청이 달라진다.
 * 함수는 참조라 비교할 수 없어 `"fn"` 으로 두고, 함수가 하는 일은 아래쪽 시험이 불러 본다.
 */
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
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
});

describe("defineColumns — 겹치는 칸의 규칙", () => {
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
});

describe("defineColumns — 정의 안의 함수가 하는 일", () => {
  type Built = { accessorFn: (row: Order, index: number) => unknown; cell: (ctx: unknown) => ReactNode };
  /** 표가 셀을 그릴 때처럼 부른다 */
  const draw = (entry: KokoColumnInput<Order>, value: unknown) =>
    (one(entry) as unknown as Built).cell({ getValue: () => value, row: { original: order, index: 4 } });

  it("앱의 셀은 값 · 행 · 줄 번호 · 열 id · 라벨을 거친 글자를 받는다", () => {
    let got: unknown;
    draw({ type: "text", key: "status", header: "상태", options: [{ value: "done", label: "완료" }], cell: (props) => { got = props; return null; } }, "done");
    expect(got).toEqual({ value: "done", row: order, rowIndex: 4, columnId: "status", renderedValue: "완료" });
  });
});
