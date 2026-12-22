import { describe, expect, it } from "vitest";
import { PAGE_SIZE_ALL } from "../defaults";
import { applyPagination, paginateRows } from "./paginateRows";

describe("결함 5 — pageSize 0 은 0건 (P04)", () => {
  const rows = [1, 2, 3, 4, 5];

  it("LIMIT 0", () => {
    expect(paginateRows(rows, { pageIndex: 0, pageSize: 0 })).toEqual([]);
    expect(applyPagination(rows, { pagination: { pageIndex: 0, pageSize: 0 } })).toEqual([]);
  });

  it("전체는 pagination 미지정 또는 PAGE_SIZE_ALL", () => {
    expect(paginateRows(rows, undefined)).toEqual(rows);
    expect(paginateRows(rows, { pageIndex: 0, pageSize: PAGE_SIZE_ALL })).toEqual(rows);
    expect(paginateRows(rows, { pageIndex: 3, pageSize: PAGE_SIZE_ALL })).toEqual(rows);
  });

  it("음수 pageSize 도 0건", () => {
    expect(paginateRows(rows, { pageIndex: 0, pageSize: -5 })).toEqual([]);
  });

  it("보통 페이지", () => {
    expect(paginateRows(rows, { pageIndex: 1, pageSize: 2 })).toEqual([3, 4]);
  });
});
