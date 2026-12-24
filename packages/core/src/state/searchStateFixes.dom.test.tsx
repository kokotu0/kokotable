import { describe, expect, it } from "vitest";
import { startTransition } from "react";
import { act, renderHook } from "@testing-library/react";
import type { TableColumnDefs } from "../types/column";
import { useTableSearch } from "./useTableSearch";

/**
 * 검색 상태의 되살아남 시험 — 열의 `filter.defaultValue`, 자동 검색 표의 즉시 반영을 끈 칸, `patchImmediate`.
 */

interface Row {
  idx: number;
  customer: string;
  channel: string;
  memo: string;
}

const columns: TableColumnDefs<Row> = [
  { id: "customer", header: "거래처", meta: { dataType: "text" }, filter: { defaultValue: "ACME" } },
  { id: "channel", header: "채널", meta: { dataType: "text" } },
  { id: "memo", header: "메모", meta: { dataType: "text" }, filter: { applyOnChange: false } },
];

describe("filter.defaultValue — 처음 검색 상태에 들어간다", () => {
  it("열의 처음 값이 draft·params·요청에 있고, reset 도 그리로 돌아간다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    expect(result.current.params.columnFilters).toEqual([{ id: "customer", value: "ACME" }]);
    expect(result.current.draft.columnFilters).toEqual([{ id: "customer", value: "ACME" }]);
    expect(result.current.request.columnFilters).toEqual([{ id: "customer", value: "ACME" }]);
    expect(result.current.getFilterFields().find((f) => f.id === "customer")?.value).toBe("ACME");

    act(() => { result.current.setFilter("customer", "무진"); result.current.apply(); });
    act(() => { result.current.reset(); });
    expect(result.current.params.columnFilters).toEqual([{ id: "customer", value: "ACME" }]);
  });

  it("표의 initial 이 같은 열을 주면 그쪽이 이긴다 — 다른 열의 처음 값은 그대로 들어간다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({
      columns,
      initial: { columnFilters: [{ id: "customer", value: "도담" }, { id: "channel", value: "쿠팡" }] },
    }));
    expect(result.current.params.columnFilters).toEqual([
      { id: "customer", value: "도담" }, { id: "channel", value: "쿠팡" },
    ]);
  });
});

describe("자동 검색 표의 applyOnChange: false 칸", () => {
  it("그 칸도 apply 를 받아 Enter 로 표 전체를 검색한다 — 값을 넣는 것만으로는 나가지 않는다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns, searchMode: "auto" }));
    const memo = () => result.current.getFilterFields().find((f) => f.id === "memo")!;
    expect(memo().apply).toBeTypeOf("function");

    act(() => { memo().onChange("긴급"); });
    expect(result.current.params.columnFilters.some((f) => f.id === "memo")).toBe(false);
    expect(result.current.isDirty).toBe(true);

    act(() => { memo().apply!(); });
    expect(result.current.params.columnFilters).toContainEqual({ id: "memo", value: "긴급" });
    expect(result.current.isDirty).toBe(false);
  });

  it("버튼 모드는 그대로 — applyOnChange 를 주지 않은 칸은 apply 가 없다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns, searchMode: "button" }));
    expect(result.current.getFilterFields().find((f) => f.id === "channel")?.apply).toBeUndefined();
  });
});

describe("patchImmediate — 준 칸만 바로 적용하고 미적용 입력은 둔다", () => {
  it("아직 검색하지 않은 필터·전역 검색 글자가 남는다 (patchParams 는 지운다)", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns, searchMode: "button" }));
    act(() => {
      result.current.setFilter("channel", "새벽");
      result.current.setGlobalFilter("메모");
    });
    act(() => { result.current.patchImmediate({ virtualColumns: { vc_1: { expr: "{idx} + 1" } } }); });

    expect(result.current.params.virtualColumns).toEqual({ vc_1: { expr: "{idx} + 1" } });
    expect(result.current.draft.virtualColumns).toEqual({ vc_1: { expr: "{idx} + 1" } });
    expect(result.current.draft.columnFilters).toContainEqual({ id: "channel", value: "새벽" });
    expect(result.current.draft.globalFilter).toBe("메모");
    expect(result.current.params.columnFilters.some((f) => f.id === "channel")).toBe(false);
    expect(result.current.isDirty).toBe(true);

    act(() => { result.current.patchParams({ aggregation: { channel: ["count"] } }); });
    expect(result.current.draft.columnFilters.some((f) => f.id === "channel")).toBe(false);
  });

  it("함수를 주면 params 와 draft 에 따로 불리고, undefined 연산자는 지운다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns, searchMode: "button" }));
    act(() => {
      result.current.patchImmediate({
        columnFilterFns: { vc_1: "greaterThan" },
        columnFilters: [{ id: "vc_1", value: 10 }],
      });
    });
    act(() => { result.current.setFilter("channel", "쿠팡"); });
    let calls = 0;
    act(() => {
      startTransition(() => result.current.setSorting([{ id: "memo", desc: true }]));
      result.current.patchImmediate((state) => {
        calls += 1;
        return { columnFilters: state.columnFilters.filter((f) => f.id !== "vc_1"), columnFilterFns: { vc_1: undefined } };
      });
    });
    // 뒤로 미룬 조작이 끼어 있어도 그릴 때 또 부르지 않는다 — 앱의 함수가 이벤트 값을 읽을 수 있다
    expect(calls).toBe(2);
    expect(result.current.params.columnFilters).toEqual([]);
    expect(result.current.draft.columnFilters).toEqual([{ id: "channel", value: "쿠팡" }]);
    expect("vc_1" in result.current.params.columnFilterFns).toBe(false);
    expect("vc_1" in result.current.draft.columnFilterFns).toBe(false);
  });

  it("가상 열 이름은 검색 상태에 있지만 서버 요청에는 실리지 않는다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({
      columns,
      initial: { virtualColumns: { vc_1: { expr: "{idx} * 2" } }, virtualColumnNames: { vc_1: "두 배" } },
    }));
    expect(result.current.params.virtualColumnNames).toEqual({ vc_1: "두 배" });
    expect(result.current.request.virtualColumns).toEqual({ vc_1: { expr: "{idx} * 2" } });
    expect(JSON.stringify(result.current.request)).not.toContain("두 배");
  });
});
