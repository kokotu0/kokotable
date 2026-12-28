import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AggregateChip } from "../../packages/table/grouping/AggregateChip";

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

  it("좁은 칸에서 잘려도 값 전체를 읽을 수 있다 — 숫자 칸이 이름과 따로 줄고, 제목에 값이 있다", () => {
    const { container, rerender } = render(<AggregateChip aggFn="sum" value={1234567} columnLabel="금액" />);
    const chip = () => container.querySelector("[data-agg-fn]")!;
    // flex 상자에 바로 둔 글자는 … 없이 잘린다(합계:1,71) — 글자마다 제 상자가 있어야 한다
    expect(Array.from(chip().childNodes, (node) => [node.nodeName, node.textContent])).toEqual([["SPAN", "합계: "], ["SPAN", "1,234,567"]]);
    expect(chip().getAttribute("title")).toBe("금액 합계: 1,234,567");
    rerender(<AggregateChip aggFn="sum" value={1234567} columnLabel="금액" options={["sum", "avg"]} onChangeAggFn={() => {}} />);
    expect(chip().getAttribute("title")).toBe("금액 합계: 1,234,567 · 합계 변경");
  });
});
