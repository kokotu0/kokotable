/**
 * 목록을 지나는 열 — 출고 1 : 줄 N : 부품 M. `reduce` 로 줄인 값을 칸 · 정렬 · 거르기 · 묶기 · 집계 · 피벗 · 내보내기가 함께 쓰는지,
 * 관계 필터가 어느 깊이의 목록에도 걸리는지 본다.
 *
 * 기대값은 손으로 셈한 표다. 서버가 같은 요청에 같은 행을 돌려줘야 한다. 지운 줄은 서버가 빼고 보내므로 여기의 행에도 없다.
 */
import { describe, expect, it, vi } from "vitest";
import { createTable, getCoreRowModel } from "@tanstack/react-table";
import { extractExportData, toCsv } from "../addons/exportData";
import { defineColumns } from "../columns/defineColumns";
import type { TableRequest } from "../contract";
import type { FilterOperator } from "../filters/operators";
import type { RelationCondition } from "../filters/relation";
import { defaultGlobalFilterFields } from "../filters/applyGlobalFilter";
import { groupRows } from "../grouping/groupRows";
import { runClientPivot } from "../pivot/runClientPivot";
import { runClientQuery } from "./runClientQuery";

interface Part { part: string; qty: number | null }
interface Line { product: string; qty: number; parts: Part[] }
interface Shipment { idx: number; status: string; amount: number; warehouse: { name: string } | null; lines: Line[] }

const SHIPMENTS: Shipment[] = [
  {
    idx: 1, status: "완료", amount: 1, warehouse: { name: "서울" }, lines: [
      { product: "의자", qty: 1, parts: [{ part: "다리", qty: 4 }, { part: "못", qty: 1 }] }, // 지운 부품: 못 500
      { product: "책상", qty: 9, parts: [{ part: "상판", qty: 9 }] },
    ],
  },
  {
    idx: 2, status: "완료", amount: 2, warehouse: { name: "부산" }, lines: [
      { product: "의자", qty: 5, parts: [{ part: "다리", qty: 1 }] },
      { product: "의자", qty: 6, parts: [{ part: "다리", qty: 9 }] },
    ],
  },
  { idx: 3, status: "대기", amount: 3, warehouse: null, lines: [{ product: "선반", qty: 3, parts: [] }] }, // 지운 부품: 다리 8, 지운 줄: 의자 99
  { idx: 4, status: "대기", amount: 4, warehouse: null, lines: [] },
];

const columns = defineColumns<Shipment>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "status", header: "상태", group: true },
  { type: "number", key: "amount", header: "금액" },
  { type: "number", key: "lines.qty", reduce: "sum", header: "총 수량", group: true, agg: "sum", total: "sum" },
  { type: "number", key: "lines.qty", reduce: "max", header: "최대 수량" },
  { type: "number", key: "lines.qty", reduce: "min", header: "최소 수량" },
  { type: "number", key: "lines.qty", reduce: "count", header: "줄 수" },
  { type: "number", key: "lines.parts.qty", reduce: "sum", header: "부품 수량" },
  { type: "text", key: "lines.product", reduce: "max", header: "마지막 품목" },
  { type: "relation", key: "lines", header: "줄", fields: [{ key: "product", header: "품목" }, { key: "parts.part", header: "부품" }] },
  {
    type: "relation", key: "lines.parts", header: "부품", fields: [{ key: "part", header: "부품" }, { key: "qty", header: "수량", type: "number" }],
    cell: ({ value }) => value.length,
  },
]);

const ids = (request: TableRequest) => runClientQuery(SHIPMENTS, columns, request).rows.map((row) => row.idx);
const filtered = (...filters: Array<[id: string, operator: FilterOperator, value: unknown]>) => ids({
  columnFilters: filters.map(([id, , value]) => ({ id, value })),
  columnFilterFns: Object.fromEntries(filters.map(([id, operator]) => [id, operator])),
});
const where = (...conditions: RelationCondition[]) => ({ groups: [{ conditions }] });
const LEG: RelationCondition = { column: "part", operator: "equals", value: "다리" };
const OVER_8: RelationCondition = { column: "qty", operator: "greaterThan", value: 8 };

/** 표가 칸에 넘기는 값 — 열 id 로 읽는다 */
function cells(data: Shipment[], id: string): unknown[] {
  const table = createTable<Shipment>({
    data, columns, getCoreRowModel: getCoreRowModel(), state: {}, onStateChange: () => {}, renderFallbackValue: null,
  });
  return table.getCoreRowModel().rows.map((row) => row.getValue(id));
}

describe("reduce — 목록의 값을 하나로 줄인 열", () => {
  it.each<[unknown[], unknown]>([
    [["0.10", "0.20", "-0.30"], 0],
    [[0.1, 0.2, -0.3], 0],
    [[9007199254740993n, -9007199254740992n], 1],
    [["9007199254740993"], "9007199254740993"],
    [["90071992547409.93", "0.02"], 90071992547409.95],
    [["90071992547409.93", 0.02], 90071992547409.95],
    [[90071992547409.93, 0.02], 90071992547409.95],
    [["12345678901234567.89", "0.01"], "12345678901234567.9"],
    [["-0.0000000004", "1.5e2"], 149.9999999996],
    [[1 / 3, 1 / 3, 1 / 3], 1],
    [[19.99, 5, null, "", "글자"], 24.99],
    [[Number.MAX_SAFE_INTEGER, 2], 9007199254740992],
    [[Infinity, 1], Infinity],
    [[], 0],
  ])("합계는 적힌 자리를 지킨다 %#", (prices, total) => {
    const [column] = defineColumns<{ items: Array<{ price: unknown }> }>([{ type: "number", key: "items.price", reduce: "sum", header: "합" }]);
    expect((column as unknown as { accessorFn: (row: unknown) => unknown }).accessorFn({ items: prices.map((price) => ({ price })) })).toBe(total);
  });

  it.each([
    ["lines.qty:sum", [10, 11, 3, 0]],
    ["lines.qty:max", [9, 6, 3, null]],
    ["lines.qty:min", [1, 5, 3, null]],
    ["lines.qty:count", [2, 2, 1, 0]],
    ["lines.parts.qty:sum", [14, 10, 0, 0]],
    ["lines.product:max", ["책상", "의자", "선반", null]],
  ])("칸 %s", (id, expected) => {
    expect(cells(SHIPMENTS, id)).toEqual(expected);
  });

  it("빈 값은 건너뛰고, 목록이나 그 앞의 관계가 없으면 줄이 없는 것과 같다", () => {
    const parts = (...qty: Array<number | null>) => ({ product: "의자", qty: 1, parts: qty.map((n) => ({ part: "못", qty: n })) });
    const rows = [[parts(null, 3), parts(null)], [parts(null)], null].map((lines, idx) => ({ idx, lines }) as unknown as Shipment);
    expect(cells(rows, "lines.parts.qty:sum")).toEqual([3, 0, 0]);
    const reduced = defineColumns<Shipment>([
      { type: "number", key: "lines.parts.qty", reduce: "count", header: "셈" },
      { type: "number", key: "lines.parts.qty", reduce: "max", header: "최대" },
    ]) as unknown as Array<{ accessorFn: (row: Shipment) => unknown }>;
    expect(rows.map((row) => reduced.map((column) => column.accessorFn(row)))).toEqual([[1, 3], [0, null], [0, null]]);
  });

  it("행에 목록이 아예 없으면 0 이 아니라 빈 칸이고, 까닭을 한 번 알린다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // 응답 모델에서 빠진 것 — 목록, 줄 안의 목록. 빈 목록은 셈한 값(0)이다. 줄은 있는데 칸이 없으면 빈 값이라 서버의 NULL 처럼 셈한다
    const rows = [{ idx: 1 }, { idx: 2, lines: [{ product: "의자" }] }, { idx: 3, lines: [] }] as unknown as Shipment[];
    expect(cells(rows, "lines.parts.qty:sum")).toEqual([null, null, 0]);
    expect(cells(rows, "lines.qty:sum")).toEqual([null, 0, 0]);
    expect(cells(rows, "lines.qty:count")).toEqual([null, 0, 0]);
    expect(cells(rows, "lines.qty:max")).toEqual([null, null, null]);
    expect(warn.mock.calls.map(([text]) => String(text).match(/"[^"]+"/)?.[0])).toEqual(['"lines.parts.qty:sum"', '"lines.qty:sum"', '"lines.qty:count"', '"lines.qty:max"']);
    const drawn = defineColumns<Shipment>([{ type: "number", key: "lines.qty", reduce: "sum", header: "합", cell: ({ value }) => value.toFixed(1) }])[0]!;
    const cell = (value: unknown) => (drawn.cell as (ctx: unknown) => unknown)({ getValue: () => value, row: { original: {}, index: 0 }, column: { columnDef: drawn } });
    expect([cell(3), cell(null)]).toEqual(["3.0", expect.not.stringContaining("0")]);
    warn.mockRestore();
  });

  it("숫자 열은 글자로 온 숫자도 크기로, 글자 열은 글자 순서로 고른다 — 고른 값은 받은 그대로다", () => {
    const row = { lines: [{ price: "9.50", code: "9" }, { price: "10.25", code: "10" }] };
    const read = defineColumns<typeof row>([
      { type: "number", key: "lines.price", reduce: "sum", header: "합" },
      { type: "number", key: "lines.price", reduce: "max", header: "최대" },
      { type: "text", key: "lines.code", reduce: "max", header: "마지막" },
    ]) as unknown as Array<{ accessorFn: (value: typeof row) => unknown }>;
    expect(read.map((column) => column.accessorFn(row))).toEqual([19.75, "10.25", "9"]);
  });

  it("소수의 합계는 적힌 자리까지다 — 0.1 과 0.2 의 합계를 0.3 으로 거르고 0.3 으로 내보낸다", () => {
    const rows = [{ idx: 1, lines: [{ price: 0.1 }, { price: 0.2 }] }, { idx: 2, lines: [{ price: "1.10" }, { price: "2.20" }] }, { idx: 3, lines: [{ price: 2 ** 53 - 2 }, { price: 1 }] }];
    const priced = defineColumns<(typeof rows)[number]>([{ type: "number", key: "lines.price", reduce: "sum", header: "합" }]);
    const kept = (operator: FilterOperator, value: number) => runClientQuery(rows, priced, {
      columnFilters: [{ id: "lines.price:sum", value }], columnFilterFns: { "lines.price:sum": operator },
    }).rows.map((row) => row.idx);
    expect([kept("equals", 0.3), kept("greaterThan", 0.3), kept("equals", 3.3)]).toEqual([[1], [2, 3], [2]]);
    expect(toCsv(extractExportData({ rows, columns: priced })).replace(/["\uFEFF]/g, "").trim().split(/\r?\n/)).toEqual(["합", "0.3", "3.3", "9007199254740991"]);
  });

  it("length 라는 열도 줄의 열이다 — 빈 목록의 길이를 세지 않는다", () => {
    const [column] = defineColumns<{ rolls: Array<{ length: number }> }>([{ type: "number", key: "rolls.length", reduce: "count", header: "롤" }]) as unknown as
      [{ accessorFn: (row: unknown) => unknown }];
    expect([{ rolls: [] }, { rolls: [{ length: 30 }, { length: 5 }] }].map((row) => column.accessorFn(row))).toEqual([0, 2]);
  });

  it("정렬 — 수량 합이 큰 것부터, 최대가 없는 행은 늘 뒤", () => {
    expect(ids({ sorting: [{ id: "lines.qty:sum", desc: true }] })).toEqual([2, 1, 3, 4]);
    expect(ids({ sorting: [{ id: "lines.qty:max", desc: false }] })).toEqual([3, 2, 1, 4]);
  });

  it("거르기 — 같은 경로의 두 열이 따로 걸린다", () => {
    expect(filtered(["lines.qty:sum", "greaterThan", 9])).toEqual([1, 2]);
    expect(filtered(["lines.qty:sum", "equals", 0])).toEqual([4]);
    expect(filtered(["lines.qty:max", "isEmpty", true])).toEqual([4]);
    expect(filtered(["lines.qty:sum", "greaterThan", 9], ["lines.qty:max", "greaterThan", 8])).toEqual([1]);
  });

  it("묶은 행의 집계 — 상태마다 건수 · 금액 · 수량이 한 번씩만 더해진다", () => {
    const nodes = groupRows(SHIPMENTS, { grouping: ["status"], columns, aggregation: { amount: ["sum"], "lines.qty:sum": ["sum"], "lines.qty:max": ["max"] } });
    expect(nodes.map((node) => [node.groupValue, node.count, node.aggregates?.amount?.sum, node.aggregates?.["lines.qty:sum"]?.sum, node.aggregates?.["lines.qty:max"]?.max]))
      .toEqual([["대기", 2, 7, 3, 3], ["완료", 2, 3, 21, 9]]);
  });

  it("줄인 값으로 묶는다", () => {
    const nodes = groupRows(SHIPMENTS, { grouping: ["lines.qty:count"], columns, aggregation: { amount: ["sum"] } });
    expect(nodes.map((node) => [node.groupValue, node.count, node.aggregates?.amount?.sum])).toEqual([[0, 1, 4], [1, 1, 3], [2, 2, 3]]);
  });

  it("피벗 — 줄인 수량을 함께 놓아도 금액이 불어나지 않는다", () => {
    const pivot = runClientPivot(SHIPMENTS, {
      axes: [[{ source: "status" }], []], values: [{ agg: "sum", source: "amount" }, { agg: "sum", source: "lines.qty:sum" }],
    }, { columns });
    expect(pivot.rows.map((row) => [row.value, row.total["amount_SUM"], row.total["lines.qty:sum_SUM"]])).toEqual([["대기", 7, 3], ["완료", 3, 21]]);
    expect([pivot.grandTotal["amount_SUM"], pivot.grandTotal["lines.qty:sum_SUM"]]).toEqual([10, 24]);
  });

  it("내보내기 — 열마다 제 값", () => {
    const csv = toCsv(extractExportData({ rows: SHIPMENTS, columns: columns.slice(3, 7) })).replaceAll('"', "");
    expect(csv.replace("\uFEFF", "").trim().split(/\r?\n/)).toEqual(["총 수량,최대 수량,최소 수량,줄 수", "10,9,1,2", "11,6,5,2", "3,3,3,1", "0,,,0"]);
  });

  it("바닥 합계는 줄인 열의 값을 더한다", () => {
    const footer = columns[3]!.footer as (ctx: unknown) => string;
    const rows = SHIPMENTS.map((_, i) => ({ getValue: (id: string) => cells(SHIPMENTS, id)[i] }));
    expect(footer({ table: { getRowModel: () => ({ rows }) } })).toBe("24");
  });

  it("검색 기본 대상이 아니다 — 서버가 모르는 이름이라 물으면 거절한다", () => {
    expect(defaultGlobalFilterFields(columns)).toEqual(["status"]);
  });
});

describe("관계 필터 — 어느 깊이의 목록이든", () => {
  it("한 묶음의 조건은 같은 부품 하나가 모두 만족한다", () => {
    expect(filtered(["lines.parts", "hasAny", where(LEG, OVER_8)])).toEqual([2]);
    // 묶음을 나누면 다리와 9개짜리가 서로 다른 부품이어도 된다
    expect(filtered(["lines.parts", "hasAll", { groups: [...where(LEG).groups, ...where(OVER_8).groups] }])).toEqual([1, 2]);
  });

  it("줄에 건 조건이 부품을 지나면 조건마다 다른 부품이 맞아도 된다", () => {
    const crossed = where({ ...LEG, column: "parts.part" }, { ...OVER_8, column: "parts.qty" });
    expect(filtered(["lines", "hasAny", crossed])).toEqual([2]);
    const nails = where({ ...LEG, column: "parts.part" }, { column: "parts.part", operator: "equals", value: "못" });
    expect(filtered(["lines", "hasAny", nails])).toEqual([1]);
  });

  it("hasChild · hasNotChild 는 어느 줄에든 부품이 있는지 본다", () => {
    expect(filtered(["lines.parts", "hasChild", true])).toEqual([1, 2]);
    expect(filtered(["lines.parts", "hasNotChild", true])).toEqual([3, 4]);
    expect(filtered(["lines", "hasNotChild", true])).toEqual([4]);
  });

  it("칸에는 모든 줄의 부품이 한 목록으로 온다", () => {
    expect(cells(SHIPMENTS, "lines.parts").map((parts) => (parts as Part[]).map((p) => p.part)))
      .toEqual([["다리", "못", "상판"], ["다리", "다리"], [], []]);
  });

  it("내보내기에도 그 목록이 실린다 — 줄에 건 관계 열과 같은 꼴", () => {
    const { rows, columnKeys, readValue } = extractExportData({ rows: SHIPMENTS.slice(1, 3), columns: columns.slice(-2) });
    expect(rows.map((row) => columnKeys.map((key) => (readValue!(row, key) as unknown[]).length))).toEqual([[2, 2], [1, 0]]);
  });

  it("하나만 이어진 관계는 그 행 하나를 자식으로 본다 — 서버와 같다", () => {
    const seoul = where({ column: "name", operator: "equals", value: "서울" });
    const query = (operator: FilterOperator, value: unknown) => runClientQuery(
      SHIPMENTS, defineColumns<Shipment>([{ type: "relation", key: "warehouse", header: "창고", fields: [{ key: "name", header: "이름" }] }]),
      { columnFilters: [{ id: "warehouse", value }], columnFilterFns: { warehouse: operator } },
    ).rows.map((row) => row.idx);
    expect(query("hasAny", seoul)).toEqual([1]);
    expect(query("hasNotChild", true)).toEqual([3, 4]);
  });
});
