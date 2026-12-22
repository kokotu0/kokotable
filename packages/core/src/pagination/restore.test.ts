import { describe, expect, it } from "vitest";
import { sanitizeSearchState } from "../state/sanitizeSearchState";
import { PAGE_SIZE_ALL } from "../defaults";

describe("sanitizeSearchState — pagination", () => {
  it("0 이상 정수, pageSize 는 상한(기본 1000)으로 줄인다", () => {
    expect(sanitizeSearchState({ pagination: { pageIndex: 3, pageSize: 10_000_000 } }).pagination)
      .toEqual({ pageIndex: 3, pageSize: 1000 });
    expect(sanitizeSearchState({ pagination: { pageIndex: -1, pageSize: 0 } }).pagination)
      .toEqual({ pageIndex: 0, pageSize: 30 });
    expect(sanitizeSearchState({ pagination: { pageIndex: "2", pageSize: "50" } }).pagination)
      .toEqual({ pageIndex: 2, pageSize: 50 });
    expect(sanitizeSearchState({ pagination: { pageIndex: 1.7, pageSize: 20.2 } }).pagination)
      .toEqual({ pageIndex: 1, pageSize: 20 });
  });

  it("PAGE_SIZE_ALL 은 allowAll 일 때만, maxPageSize 로 상한을 바꾼다", () => {
    const all = { pagination: { pageIndex: 0, pageSize: PAGE_SIZE_ALL } };
    expect(sanitizeSearchState(all).pagination?.pageSize).toBe(1000);
    expect(sanitizeSearchState(all, undefined, { allowAll: true }).pagination?.pageSize).toBe(PAGE_SIZE_ALL);
    expect(sanitizeSearchState({ pagination: { pageIndex: 0, pageSize: 500 } }, undefined, { maxPageSize: 100 }).pagination)
      .toEqual({ pageIndex: 0, pageSize: 100 });
  });
});
