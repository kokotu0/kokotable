/**
 * 클라이언트 모드의 필터 값 오류 — 서버가 400 을 내는 값(텍스트 논리식 문법 위반)을 `useTableData` 가
 * 던지지 않고 `isError` · `error` 로 싣는지 본다. 서버 모드의 400 과 같은 화면(`TableErrorState`)이 된다.
 * 케이스 대조는 `filters/parityCases.test.ts`.
 */
import { describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { buildColumns } from "../columns/ColumnBuilder";
import { createColumnHelper } from "../columns/helper";
import { FilterValueError } from "./applyColumnFilters";
import type { TableRequest } from "../contract";
import { useTableData } from "../hooks/useTableData";

interface Row { idx: number; name: string | null }

const h = createColumnHelper<Row>();
const columns = buildColumns<Row>([h.text({ key: "name", header: "이름" })]);
const rows: Row[] = [{ idx: 1, name: "배추김치" }, { idx: 2, name: null }];

function requestWith(value: string): TableRequest {
  return { columnFilters: [{ id: "name", value }], columnFilterFns: { name: "contains" } };
}

describe("useTableData — 필터 값 오류", () => {
  it("문법 위반은 isError · FilterValueError(status 400) · 빈 행", () => {
    const { result } = renderHook(() => useTableData<Row>({ columns, request: requestWith("배추 ∨ "), data: rows }));
    expect(result.current.isError).toBe(true);
    expect(result.current.error).toBeInstanceOf(FilterValueError);
    expect((result.current.error as FilterValueError).status).toBe(400);
    expect(result.current.error?.message).toContain("name: 텍스트 논리식이 올바르지 않습니다");
    expect(result.current.rows).toEqual([]);
    expect(result.current.total).toBe(0);
  });

  it("고치면 오류가 걷힌다", () => {
    const { result, rerender } = renderHook(
      ({ value }: { value: string }) => useTableData<Row>({ columns, request: requestWith(value), data: rows }),
      { initialProps: { value: "배추 ∨ " } },
    );
    expect(result.current.isError).toBe(true);
    rerender({ value: "배추 ∨ 무" });
    expect(result.current.isError).toBe(false);
    expect(result.current.error).toBeUndefined();
    expect(result.current.rows.map((row) => row.idx)).toEqual([1]);
  });
});
