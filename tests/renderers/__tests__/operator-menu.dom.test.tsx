// 연산자 자리 — 선택지가 하나뿐이면 누를 수 없지만 **자리 크기는 버튼과 같아야** 한 줄의 바닥 정렬이 맞는다.
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useTableSearch } from "kokotable/engine";
import { FilterArea } from "#kit";

interface Row { idx: number; name: string; disabled: boolean }
const h = createColumnHelper<Row>();

// name(텍스트)은 연산자 3개 → 버튼, disabled(boolean)는 1개 → 자리표시
const columns: TableColumnDefs<Row> = buildColumns<Row>([
  h.text({ key: "name", header: "이름" }),
  h.boolean({ key: "disabled", header: "사용중지" }),
]);

function Harness() {
  const search = useTableSearch<Row>({ columns });
  return <FilterArea source={search} direction="grid" />;
}

/** 연산자를 고를 수 있는 필터의 버튼 */
const menuButton = () => screen.getByRole("button", { name: "필터 방식 변경" });
/** 연산자가 하나뿐인 필터의 자리표시 */
const placeholder = () => document.querySelector("[data-koko-operator-placeholder]") as HTMLElement;

const iconSize = (el: HTMLElement) => el.querySelector("svg")!.getAttribute("width");

describe("OperatorMenu — 연산자 자리", () => {
  it("두 모양이 같은 자리를 차지한다 — 단추와 아이콘 크기가 같다", () => {
    render(<Harness />);
    const button = menuButton();
    const slot = placeholder();
    expect(slot).toBeTruthy();

    // 자리표시가 아이콘 크기로 주저앉으면 그 필드만 묶음 높이가 낮아져 바닥 정렬이 어긋난다
    expect(slot.classList.contains("size-8")).toBe(true);
    expect(button.classList.contains("size-8")).toBe(true);
    expect(iconSize(slot)).toBe(iconSize(button));
  });

  it("자리표시는 버튼이 아니다 — 빈 메뉴가 열리지 않는다", () => {
    render(<Harness />);
    // "필터 방식 변경" 버튼은 텍스트 필터 것 하나뿐이다
    expect(screen.getAllByRole("button", { name: "필터 방식 변경" })).toHaveLength(1);
    expect(placeholder().tagName).toBe("SPAN");
    act(() => { fireEvent.click(placeholder()); });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("선택지가 둘 이상이면 여전히 눌러서 연산자를 바꾼다", () => {
    render(<Harness />);
    act(() => { fireEvent.keyDown(menuButton(), { key: "Enter" }); });
    const menu = screen.getByRole("menu");
    expect(menu).toBeTruthy();
    // 텍스트 필터의 연산자 셋
    expect(screen.getAllByRole("menuitem").length).toBeGreaterThanOrEqual(2);
  });

  it("자리표시에도 현재 연산자 툴팁이 그대로 붙는다", async () => {
    render(<Harness />);
    expect(placeholder().title).toContain("같음");
  });
});
