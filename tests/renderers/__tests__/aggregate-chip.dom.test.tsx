import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AggregateChip } from "../../../packages/renderers/core/src/view/grouping/AggregateChip";

describe("AggregateChip", () => {
  it("onChangeAggFn 이 있으면 클릭으로 함수 메뉴가 뜨고, 없으면 읽기 전용", () => {
    const onChange = vi.fn();
    const rowClick = vi.fn();
    const { rerender } = render(
      <div onClick={rowClick}>
        <AggregateChip aggFn="sum" value={10} options={["sum", "avg", "max"]} onChangeAggFn={onChange} />
      </div>,
    );
    const chip = screen.getByText((_, el) => !!el?.hasAttribute("data-agg-fn") && el.textContent === "합계: 10") as HTMLElement;
    expect(chip.getAttribute("aria-haspopup")).toBe("menu");
    act(() => { fireEvent.click(chip); });
    // 행 클릭(펼치기)으로 번지지 않는다
    expect(rowClick).not.toHaveBeenCalled();
    const items = screen.getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["합계", "평균", "최대"]);
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "평균" })); });
    expect(onChange).toHaveBeenCalledWith("avg");
    expect(rowClick).not.toHaveBeenCalled();

    rerender(
      <div onClick={rowClick}>
        <AggregateChip aggFn="sum" value={10} options={["sum", "avg"]} />
      </div>,
    );
    const readonly = screen.getByText((_, el) => !!el?.hasAttribute("data-agg-fn") && el.textContent === "합계: 10") as HTMLElement;
    expect(readonly.getAttribute("aria-haspopup")).toBeNull();
    act(() => { fireEvent.click(readonly); });
    expect(screen.queryByRole("menuitem")).toBeNull();
  });
});
