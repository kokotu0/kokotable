import { describe, expect, it } from "vitest";
import { runClientQuery } from "../client/runClientQuery";
import { columns, ids, req, rows } from "../__tests__/queryRows";
import { EMPTY_FILTER_VALUE, ALL_FILTER_VALUE } from "../filters/list";

describe("컬럼 필터", () => {
  it("텍스트 fuzzy 는 공백을 무시한다", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "customer", value: "도담" }],
      columnFilterFns: { customer: "fuzzy" },
    }));
    expect(ids(result.rows)).toEqual([1, 4]);
  });

  it("숫자 범위", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "amount", value: [1000, 5000] }],
      columnFilterFns: { amount: "betweenInclusive" },
    }));
    expect(ids(result.rows)).toEqual([1, 2]);
  });

  it("날짜 구간은 상한 당일을 포함한다 (서버와 동일)", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "ordered_at", value: ["2025-01-01", "2025-01-31"] }],
      columnFilterFns: { ordered_at: "betweenInclusive" },
    }));
    expect(ids(result.rows)).toEqual([1, 2]);
  });

  it("select 는 리스트 연산자로 걸린다", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "status", value: ["완료"] }],
      columnFilterFns: { status: "inArray" },
    }));
    expect(ids(result.rows)).toEqual([1, 4]);
  });

  it("EMPTY 센티널로 NULL 행을 고른다", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "status", value: [EMPTY_FILTER_VALUE] }],
      columnFilterFns: { status: "inArray" },
    }));
    expect(ids(result.rows)).toEqual([3]);
  });

  it("중첩 경로 필터", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "supplier.name", value: "가나" }],
      columnFilterFns: { "supplier.name": "equals" },
    }));
    expect(ids(result.rows)).toEqual([1, 3]);
  });

  it("여러 필터는 AND 로 결합된다", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [
        { id: "status", value: ["완료"] },
        { id: "amount", value: [500, null] },
      ],
      columnFilterFns: { status: "inArray", amount: "betweenInclusive" },
    }));
    expect(ids(result.rows)).toEqual([1]);
  });

  it("미입력 필터는 건너뛴다", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [
        { id: "customer", value: "" },
        { id: "amount", value: [null, null] },
        { id: "status", value: [] },
      ],
      columnFilterFns: { customer: "fuzzy", amount: "betweenInclusive", status: "inArray" },
    }));
    expect(result.rows).toHaveLength(4);
  });

  it('"전체" 센티널은 필터를 건너뛴다', () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "status", value: [ALL_FILTER_VALUE] }],
      columnFilterFns: { status: "inArray" },
    }));
    expect(result.rows).toHaveLength(4);
  });

  it("값을 안 쓰는 연산자는 미입력이어도 적용된다", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "amount", value: true }],
      columnFilterFns: { amount: "isEmpty" },
    }));
    expect(ids(result.rows)).toEqual([3]);
  });

  it("operator 미지정이면 fuzzy 로 떨어진다", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "customer", value: "acme" }],
    }));
    expect(ids(result.rows)).toEqual([2]);
  });
});
