import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { PivotResult } from "kokotable";
import { runClientPivot } from "kokotable/engine";
import { SearchField, PivotTable } from "#kit";
import { rows, useScreen } from "./fixture";

describe("SearchField — 전역검색", () => {
  function Harness({ applyOnEnter = true }: { applyOnEnter?: boolean }) {
    const { search, data } = useScreen();
    return (
      <>
        <SearchField search={search} applyOnEnter={applyOnEnter} />
        <span data-testid="draft">{search.draft.globalFilter}</span>
        <span data-testid="applied">{search.params.globalFilter}</span>
        <span data-testid="total">{data.total}</span>
      </>
    );
  }

  it("Enter 로 draft 반영 + 즉시 검색", () => {
    render(<Harness />);
    const input = screen.getByRole("searchbox", { name: "전역검색" });
    fireEvent.change(input, { target: { value: "ACME" } });
    expect(screen.getByTestId("draft").textContent).toBe("");
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(screen.getByTestId("applied").textContent).toBe("ACME");
    expect(screen.getByTestId("total").textContent).toBe("1");
  });

  it("blur 는 draft 만 바꾸고, applyOnEnter=false 면 Enter 도 적용하지 않는다", () => {
    render(<Harness applyOnEnter={false} />);
    const input = screen.getByRole("searchbox", { name: "전역검색" });
    fireEvent.change(input, { target: { value: "무진" } });
    act(() => { fireEvent.blur(input); });
    expect(screen.getByTestId("draft").textContent).toBe("무진");
    expect(screen.getByTestId("applied").textContent).toBe("");
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(screen.getByTestId("applied").textContent).toBe("");
  });
});

describe("PivotTable — 열 합계", () => {
  const spec = {
    axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "month" }]],
    values: [{ agg: "SUM", source: "amount" }],
  } as const;

  it("colTotals 가 있으면 그것을 열 합계 행에 쓴다", () => {
    const result = runClientPivot(rows, spec as never) as PivotResult & {
      colTotals?: Record<string, Record<string, unknown>>;
    };
    const key = result.valueKeys[0]!;
    const withTotals = {
      ...result,
      colTotals: Object.fromEntries(result.leafKeys.map((leaf) => [leaf, { [key]: 4242 }])),
    };
    const { container } = render(<PivotTable result={withTotals} />);
    const totalRow = within(container).getAllByRole("row").at(-1)!;
    expect(within(totalRow).getAllByText("4,242").length).toBe(result.leafKeys.length);
  });
});

describe("searchMode auto — 렌더러 쪽", () => {
  it("SearchField 는 코어가 auto 면 자기 타이머 없이 setGlobalFilter 만 부른다 (debounce 는 코어 한 곳)", () => {
    const setGlobalFilter = vi.fn();
    const apply = vi.fn();
    render(<SearchField search={{ draft: { globalFilter: "" } as never, setGlobalFilter, apply, searchMode: "auto" }} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "듀" } });
    expect(setGlobalFilter).toHaveBeenCalledWith("듀");
    expect(apply).not.toHaveBeenCalled();
  });
});
