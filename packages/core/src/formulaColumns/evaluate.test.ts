/**
 * 식 열 클라이언트 계산 — `runClientQuery` 가 거르기 · 정렬 · 묶기 앞에 행마다 식 값을 얹고,
 * 서버가 400 을 낼 식은 같은 문구의 `FilterValueError` 로 거절하는지 본다(뜻은 서버 `expression.py` 의 SQL 번역).
 */
import { describe, expect, it } from "vitest";
import { createColumnHelper } from "../columns/helper";
import { buildColumns } from "../columns/ColumnBuilder";
import { runClientQuery } from "../client/runClientQuery";
import { FilterValueError } from "../columnFilters/applyColumnFilters";
import { groupRows } from "../grouping/groupRows";
import type { TableRequest } from "../contract";
import { evaluateExpression, sourceRowOf } from "./evaluate";

interface Order {
  idx: number;
  name: string;
  amount: number | null;
  qty: number;
  ordered_at: string;
}

const ROWS: Order[] = [
  { idx: 1, name: "가", amount: 1500, qty: 3, ordered_at: "2026-01-31T23:59:59" },
  { idx: 2, name: "나", amount: 800, qty: 0, ordered_at: "2026-02-01T00:00:00" },
  { idx: 3, name: "다", amount: null, qty: 2, ordered_at: "2026-02-15T12:00:00" },
];

const h = createColumnHelper<Order>();
const columns = buildColumns<Order>([
  h.number({ key: "idx", header: "번호" }),
  h.text({ key: "name", header: "이름" }),
  h.number({ key: "amount", header: "금액" }),
  h.number({ key: "qty", header: "수량" }),
  h.date({ key: "ordered_at", header: "주문", withTime: true }),
]);

const run = (request: TableRequest) => runClientQuery(ROWS, columns, request);
const ids = (rows: Order[]) => rows.map((row) => row.idx);
const errorOf = (request: TableRequest): string => {
  try {
    run(request);
  } catch (error) {
    expect(error).toBeInstanceOf(FilterValueError);
    return (error as Error).message;
  }
  throw new Error("거절하지 않았다");
};

describe("식 열 — 클라이언트 모드 계산", () => {
  it("행마다 값을 얹고, 원본 행은 그대로 둔다", () => {
    const { rows } = run({ virtualColumns: { vc_1: { expr: "{amount} * 2" }, vc_2: { expr: "[{idx}]{name}", type: "string" } } });
    expect(rows.map((row) => (row as unknown as Record<string, unknown>).vc_1)).toEqual([3000, 1600, 0]);
    expect((rows[0] as unknown as Record<string, unknown>).vc_2).toBe("[1]가");
    expect(ROWS[0]).not.toHaveProperty("vc_1");
    expect(sourceRowOf(rows[0]!)).toBe(ROWS[0]);
  });

  it("식 열로 거르고 정렬한다 — 0 으로 나눈 칸은 비어 맨 뒤", () => {
    const vc = { virtualColumns: { vc_1: { expr: "{amount} / {qty}" } } };
    expect(ids(run({ ...vc, columnFilters: [{ id: "vc_1", value: 400 }], columnFilterFns: { vc_1: "greaterThan" } }).rows)).toEqual([1]);
    expect(ids(run({ ...vc, sorting: [{ id: "vc_1", desc: true }] }).rows)).toEqual([1, 3, 2]);
    expect(ids(run({ ...vc, sorting: [{ id: "vc_1", desc: false }] }).rows)).toEqual([3, 1, 2]);
  });

  it("식 열로 묶는다 — EXTRACT 는 벽시계 값", () => {
    const request: TableRequest = { virtualColumns: { vm: { expr: "EXTRACT('month', {ordered_at})" } } };
    const { filtered } = run(request);
    const groups = groupRows(filtered, { grouping: ["vm"], columns });
    expect(groups.map((node) => [node.groupValue, node.count])).toEqual([[1, 1], [2, 2]]);
  });

  it("0 으로 나눈 NULL 은 뒤 산술까지 NULL, 열의 NULL 은 0", () => {
    const { rows } = run({ virtualColumns: { a: { expr: "{amount} / {qty} + 1" }, b: { expr: "{amount} + 1" }, c: { expr: "{amount} / {qty}", type: "boolean" } } });
    const values = rows.map((row) => row as unknown as Record<string, unknown>);
    expect(values.map((row) => row.a)).toEqual([501, null, 1]);
    expect(values.map((row) => row.b)).toEqual([1501, 801, 1]);
    expect(values.map((row) => row.c)).toEqual([true, null, false]);
    expect(evaluateExpression({ x: 1 }, "{x} / 0 * 0")).toBeNull();
  });

  it("문법 · 참조 · 타입 · 이름 겹침은 서버 400 과 같은 문구로 거절한다", () => {
    expect(errorOf({ virtualColumns: { vc_1: { expr: "{amount} *" } } })).toBe("virtualColumns: 'vc_1': 연산자 '*'에 대한 피연산자가 부족합니다.");
    expect(errorOf({ virtualColumns: { vc_1: { expr: "{secret} * 2" } } })).toBe("virtualColumns: 허용되지 않은 컬럼 경로 — 'secret'");
    expect(errorOf({ virtualColumns: { vc_1: { expr: "{name} * 2" } } })).toBe("virtualColumns: 'vc_1': 수식이 올바르지 않습니다.");
    expect(errorOf({ virtualColumns: { vc_1: { expr: "EXTRACT('month', {amount})" } } })).toBe("virtualColumns: 'vc_1': 수식이 올바르지 않습니다.");
    expect(errorOf({ virtualColumns: { amount: { expr: "{qty} * 1" } } })).toBe("virtualColumns: 'amount': 표의 열 이름과 겹친다");
    // 행이 없어도 같다 — 서버는 행을 보기 전에 400
    expect(() => runClientQuery([], columns, { virtualColumns: { vc_1: { expr: "{name} * 2" } } })).toThrow(FilterValueError);
  });

  it("글자 식 열은 기본 전역 검색 대상이 아니다 — 서버 자동 탐색과 같다", () => {
    const vc = { virtualColumns: { vc_1: { expr: "#{idx}", type: "string" as const } } };
    expect(run({ ...vc, globalFilter: "#1" }).rows).toEqual([]);
  });

  it("거른 식 열은 식 값의 구간으로 묶는다", () => {
    const virtualColumns = { vc_1: { expr: "{amount} * 2" } };
    const { filtered } = run({ virtualColumns, columnFilters: [{ id: "amount", value: 1000 }], columnFilterFns: { amount: "greaterThan" } });
    const groups = groupRows(filtered, { grouping: ["vc_1"], columns, transforms: { vc_1: "range:2000" } });
    expect(groups.map((node) => [node.groupValue, node.count])).toEqual([[2000, 1]]);
  });
});
