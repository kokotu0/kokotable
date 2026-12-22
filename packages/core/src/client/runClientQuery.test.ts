import { describe, expect, it } from "vitest";
import { runClientQuery } from "./runClientQuery";
import { columns, ids, req, rows } from "../__tests__/queryRows";

describe("페이지네이션과 total", () => {
  it("total 은 페이지 적용 전 건수다", () => {
    const result = runClientQuery(rows, columns, req({
      pagination: { pageIndex: 0, pageSize: 2 },
    }));
    expect(result.rows).toHaveLength(2);
    expect(result.total).toBe(4);
    expect(result.filtered).toHaveLength(4);
  });

  it("두 번째 페이지", () => {
    const result = runClientQuery(rows, columns, req({
      sorting: [{ id: "idx", desc: false }],
      pagination: { pageIndex: 1, pageSize: 2 },
    }));
    expect(ids(result.rows)).toEqual([3, 4]);
  });

  it("필터가 total 에 반영된다", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "status", value: ["완료"] }],
      columnFilterFns: { status: "inArray" },
      pagination: { pageIndex: 0, pageSize: 1 },
    }));
    expect(result.rows).toHaveLength(1);
    expect(result.total).toBe(2);
  });

  it("파이프라인 순서: 필터 → 정렬 → 페이지", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "amount", value: [200, null] }],
      columnFilterFns: { amount: "betweenInclusive" },
      sorting: [{ id: "amount", desc: true }],
      pagination: { pageIndex: 0, pageSize: 2 },
    }));
    expect(ids(result.rows)).toEqual([2, 1]);
    expect(result.total).toBe(3);
  });
});
