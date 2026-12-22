/**
 * 계산 열 — 앱이 `accessorFn` 으로 값을 만드는 열을 조회 단계(필터 · 전역 검색 · 정렬 · 묶기 · 집계 ·
 * 쪽 나누기 · 피벗 · 내보내기)도 셀과 같은 값으로 쓰는지 본다.
 *
 * 자료와 요청 · 기대값은 서버 쪽 `servers/python/examples/test_computed_columns.py` 와 같다: 같은 계산을
 * 서버는 응답 모델의 계산 필드 / SQL 식으로, 클라이언트는 accessorFn 으로 두었을 때 답이 같아야 한다.
 */
import { describe, expect, it } from "vitest";
import { createColumnHelper } from "../columns/helper";
import { buildColumns } from "../columns/ColumnBuilder";
import { runClientQuery } from "./runClientQuery";
import { groupRows, paginateTopGroups } from "../grouping/groupRows";
import { computedAccessorOf, createRowValueReader } from "./rowValue";
import { runClientPivot } from "../pivot/runClientPivot";
import { extractExportData, toCsv } from "../addons/exportData";
import type { TableColumnDef } from "../types/column";

interface Line {
  idx: number;
  unit_price: number;
  quantity: number;
  order: { customer: { name: string; grade: string } };
}

// 서버 시험의 시드와 같은 세 품목 — 품목 금액(lineTotal)과 고객 표시(customerLabel)는 행에 없다
const LINES: Line[] = [
  { idx: 1, unit_price: 100, quantity: 2, order: { customer: { name: "김하늘", grade: "VIP" } } },
  { idx: 2, unit_price: 100, quantity: 3, order: { customer: { name: "김하늘", grade: "VIP" } } },
  { idx: 3, unit_price: 200, quantity: 2, order: { customer: { name: "이바다", grade: "GOLD" } } },
];

const h = createColumnHelper<Line>();
const columns = buildColumns<Line>([
  h.number({ key: "unit_price", header: "단가", group: true }),
  h.number({ key: "quantity", header: "수량" }),
  h.number({ key: "lineTotal", header: "품목 금액", group: true, agg: { aggregations: ["sum"] } })
    .setProps({ accessorFn: (row) => row.unit_price * row.quantity }),
  h.text({ key: "customerLabel", header: "고객 표시", group: true })
    .setProps({ accessorFn: (row) => `${row.order.customer.name} (${row.order.customer.grade})` }),
]);

const lineTotalOf = (row: Line) => row.unit_price * row.quantity;
const labelOf = (row: Line) => `${row.order.customer.name} (${row.order.customer.grade})`;

describe("계산 열을 알아보는 규칙", () => {
  it("key 경로를 읽기만 하는 빌더 열은 계산 열이 아니다", () => {
    expect(computedAccessorOf(h.text({ key: "order.customer.name", header: "고객" }).build())).toBeUndefined();
    expect(computedAccessorOf(h.number({ key: "quantity", header: "수량" }).build())).toBeUndefined();
  });

  it("setProps 로 넣은 accessorFn 과 직접 쓴 정의의 accessorFn 은 계산 열이다", () => {
    const built = h.number({ key: "lineTotal", header: "품목 금액" })
      .setProps({ accessorFn: lineTotalOf }).build();
    const raw: TableColumnDef<Line> = { id: "lineTotal", header: "품목 금액", accessorFn: lineTotalOf };
    expect(computedAccessorOf(built)?.(LINES[2])).toBe(400);
    expect(computedAccessorOf(raw)?.(LINES[2])).toBe(400);
  });

  it("계산 열이 없으면 읽는 길은 경로 읽기 그대로다", () => {
    const read = createRowValueReader(buildColumns<Line>([h.number({ key: "quantity", header: "수량" })]));
    expect(read(LINES[0], "quantity")).toBe(2);
    expect(read(LINES[0], "order.customer.name")).toBe("김하늘");
  });
});

describe("클라이언트 조회가 계산 열의 값을 따른다 (서버 시험과 같은 답)", () => {
  it("필터 · 정렬 · 쪽 — 품목 금액 250 이상, 큰 순, 한 쪽 1건", () => {
    const result = runClientQuery(LINES, columns, {
      columnFilters: [{ id: "lineTotal", value: 250 }],
      columnFilterFns: { lineTotal: "greaterThanOrEqualTo" },
      sorting: [{ id: "lineTotal", desc: true }],
      pagination: { pageIndex: 0, pageSize: 1 },
    });
    expect(result.total).toBe(2);
    expect(result.rows.map((row) => [row.idx, lineTotalOf(row)])).toEqual([[3, 400]]);
  });

  it("관계를 합친 글자 열 — VIP 포함, 고객 표시 오름 · 품목 금액 내림", () => {
    const result = runClientQuery(LINES, columns, {
      columnFilters: [{ id: "customerLabel", value: "VIP" }],
      columnFilterFns: { customerLabel: "contains" },
      sorting: [{ id: "customerLabel", desc: false }, { id: "lineTotal", desc: true }],
    });
    expect(result.rows.map((row) => [labelOf(row), lineTotalOf(row)])).toEqual([
      ["김하늘 (VIP)", 300], ["김하늘 (VIP)", 200],
    ]);
  });

  it("계산한 품목 금액으로 이상 · 이하 조건을 판정한다", () => {
    const top = runClientQuery(LINES, columns, {
      columnFilters: [{ id: "lineTotal", value: 300 }],
      columnFilterFns: { lineTotal: "greaterThanOrEqualTo" },
      sorting: [{ id: "lineTotal", desc: true }],
    });
    expect(top.rows.map(lineTotalOf)).toEqual([400, 300]);
    const bottom = runClientQuery(LINES, columns, {
      columnFilters: [{ id: "lineTotal", value: 300 }],
      columnFilterFns: { lineTotal: "lessThanOrEqualTo" },
      sorting: [{ id: "lineTotal", desc: false }],
    });
    expect(bottom.rows.map(lineTotalOf)).toEqual([200, 300]);
  });

  it("전역 검색이 계산한 글자 열을 찾는다", () => {
    const result = runClientQuery(LINES, columns, { globalFilter: "gold" });
    expect(result.rows.map((row) => row.idx)).toEqual([3]);
  });

  it("단가로 묶어 품목 금액 합계", () => {
    const nodes = groupRows(LINES, { grouping: ["unit_price"], columns, aggregation: { lineTotal: ["sum"] } });
    expect(Object.fromEntries(nodes.map((node) => [node.groupValue, node.aggregates?.lineTotal?.sum])))
      .toEqual({ 100: 500, 200: 400 });
  });

  it.each([
    ["customerLabel", "lineTotal", { "김하늘 (VIP)": 500, "이바다 (GOLD)": 400 }],
    ["lineTotal", "quantity", { 200: 2, 300: 3, 400: 2 }],
  ] as const)("계산 열(%s)로 묶어 %s 합계", (key, aggKey, expected) => {
    const nodes = groupRows(LINES, { grouping: [key], columns, aggregation: { [aggKey]: ["sum"] } });
    expect(Object.fromEntries(nodes.map((node) => [String(node.groupValue), node.aggregates?.[aggKey]?.sum])))
      .toEqual(Object.fromEntries(Object.entries(expected).map(([k, v]) => [String(k), v])));
  });

  it("묶었을 때의 쪽 — 맨 위 그룹 수를 계산 열의 값으로 센다", () => {
    const page = paginateTopGroups(LINES, "customerLabel", {
      pagination: { pageIndex: 0, pageSize: 1 }, read: createRowValueReader(columns),
    });
    expect(page.groupCount).toBe(2);
    expect(page.rows.map((row) => row.idx)).toEqual([1, 2]);
  });

  it("피벗 — 고객 표시 × 단가 칸에 품목 금액 합계", () => {
    const result = runClientPivot(LINES, {
      axes: [[{ source: "customerLabel" }], [{ source: "unit_price" }]],
      values: [{ source: "lineTotal", agg: "SUM", alias: "total" }],
    }, { columns });
    expect(Object.fromEntries(result.rows.map((row) => [row.value, row.total.total]))).toEqual({
      "김하늘 (VIP)": 500, "이바다 (GOLD)": 400,
    });
    expect(result.grandTotal.total).toBe(900);
  });

  it("내보내기 — 계산 열 칸이 비지 않는다", () => {
    const data = extractExportData({ columns, rows: LINES });
    expect(data.columnKeys).toEqual(["unit_price", "quantity", "lineTotal", "customerLabel"]);
    const csv = toCsv(data, { quoteStrings: false, showColumnHeaders: false });
    expect(csv.split("\r\n")[2]).toBe("200,2,400,이바다 (GOLD)");
  });
});
