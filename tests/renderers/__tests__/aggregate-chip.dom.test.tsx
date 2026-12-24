import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { defineColumns } from "kokotable";
import { AGG_CHIP_COLORS, formatAggValue, useAggregateChip } from "kokotable/renderers/core";
import type { AggregateChipProps } from "kokotable/table";
import { AggregateChip } from "../../../packages/renderers/core/src/view/grouping/AggregateChip";
import { KokoTable, useKokoTable } from "#kit";

describe("AggregateChip", () => {
  it("라벨은 `함수: 값` — 정수는 천 단위, 소수는 2자리, 점유율은 퍼센트", () => {
    const { rerender } = render(<AggregateChip aggFn="sum" value={1234567} />);
    expect(screen.getByText((_, el) => !!el?.hasAttribute("data-agg-fn") && el.textContent === "합계: 1,234,567")).toBeTruthy();
    rerender(<AggregateChip aggFn="avg" value={1234.5678} />);
    expect(screen.getByText((_, el) => !!el?.hasAttribute("data-agg-fn") && el.textContent === "평균: 1,234.57")).toBeTruthy();
    rerender(<AggregateChip aggFn="ratio" value={0.4256} />);
    expect(screen.getByText((_, el) => !!el?.hasAttribute("data-agg-fn") && el.textContent === "점유율: 42.6%")).toBeTruthy();
    rerender(<AggregateChip aggFn="mode" value="완료" columnLabel="상태" />);
    expect(screen.getByLabelText("상태 최빈값: 완료")).toBeTruthy();
    expect(formatAggValue(null)).toBe("");
    // 칩은 outlined + tabular-nums
    const chip = screen.getByText((_, el) => !!el?.hasAttribute("data-agg-fn") && el.textContent === "최빈값: 완료") as HTMLElement;
    expect(chip.className).toContain("border");
    expect(chip.classList.contains("tabular-nums")).toBe(true);
  });

  it("함수별 색 — sum primary / avg info / min success / max warning / stddev secondary / count default", () => {
    expect(AGG_CHIP_COLORS).toMatchObject({
      sum: "primary", avg: "info", median: "info", min: "success", max: "warning",
      stddev: "secondary", ratio: "secondary", count_distinct: "default", count_true: "default", mode: "default",
    });
    const { rerender } = render(<AggregateChip aggFn="sum" value={1} />);
    const chipOf = (text: string) => screen.getByText((_, el) => !!el?.hasAttribute("data-agg-fn") && el.textContent === text) as HTMLElement;
    expect(chipOf("합계: 1").className).toContain("border-primary");
    rerender(<AggregateChip aggFn="max" value={1} />);
    expect(chipOf("최대: 1").className).toContain("border-amber");
    rerender(<AggregateChip aggFn="count_distinct" value={1} />);
    expect(chipOf("고유: 1").className).toContain("text-foreground");
    expect(chipOf("고유: 1").getAttribute("data-agg-fn")).toBe("count_distinct");
  });

  it("onChangeAggFn 이 있으면 클릭으로 함수 메뉴(아이콘 + 라벨)가 뜨고, 없으면 읽기 전용", () => {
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
    expect(items[0]!.querySelector("svg")).toBeTruthy();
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

  it("앱이 바꾼 AggregateChip 도 useAggregateChip 에 받은 속성을 넘기면 열의 통화로 적는다", () => {
    interface Order { idx: number; status: string; name: string; amount: number }
    const rows: Order[] = [
      { idx: 1, status: "완료", name: "가", amount: 12000 }, { idx: 2, status: "완료", name: "나", amount: 34000 },
    ];
    const columns = defineColumns<Order>([
      { type: "text", key: "status", header: "상태", group: true },
      { type: "text", key: "name", header: "이름" },
      { type: "number", key: "amount", header: "금액", agg: "sum", cell: { format: { currency: "KRW" } } },
    ]);
    function Total(props: AggregateChipProps) {
      const chip = useAggregateChip(props);
      return <b aria-label={chip.ariaLabel}>{chip.valueText}</b>;
    }
    function Orders() {
      const table = useKokoTable({ rows, columns, features: { group: true }, initial: { groupBy: ["status"] } });
      return <KokoTable table={table} components={{ AggregateChip: Total }} />;
    }
    render(<Orders />);
    expect(screen.getByLabelText("금액 합계: ₩46,000").textContent).toBe("₩46,000");
  });
});
