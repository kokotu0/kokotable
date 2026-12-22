import { choices, openSelect, pick, selectedLabel } from "./selectMenu";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ALL_FILTER_VALUE, EMPTY_FILTER_VALUE, type FilterField } from "kokotable/engine";
import { MultiSelectFilterInput } from "#kit";
import { SelectFilterInput } from "../../../packages/renderers/core/src/view/filter/inputs/SelectFilterInput";

const statuses = [{ label: "전체", value: ALL_FILTER_VALUE }, { label: "대기", value: "wait" }, { label: "진행", value: "run" }, { label: "완료", value: "done" }];
const field = (value: unknown, onChange = vi.fn(), extra: Record<string, unknown> = {}): FilterField => ({
  id: "status", header: "상태", variant: "select", operator: "equals", operatorOptions: ["equals"],
  value, onChange, onOperatorChange: vi.fn(),
  meta: { selectOptions: statuses },
  ...extra,
} as unknown as FilterField);

describe("SelectFilterInput", () => {
  it("긴 목록은 값이 없으면 '전체' 자리표시자, 타이핑하면 선택지가 걸러진다", () => {
    const onChange = vi.fn();
    const options = [
      ...statuses,
      ...Array.from({ length: 10 }, (_, i) => ({ label: String(i), value: String(i) })),
    ];
    render(<SelectFilterInput field={field(undefined, onChange, { meta: { selectOptions: options } })} />);
    const trigger = screen.getByRole("combobox");
    expect(trigger.textContent).toBe("전체");
    fireEvent.click(trigger);
    const input = screen.getByPlaceholderText("상태");
    fireEvent.change(input, { target: { value: "진" } });
    expect(screen.getByRole("option", { name: "진행" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "완료" })).toBeNull();
    fireEvent.click(screen.getByRole("option", { name: "진행" }));
    expect(onChange).toHaveBeenCalledWith("run");
  });

  it("짧은 목록은 전체로 시작하고, allowEmpty 를 켜면 비어 있는 값도 고를 수 있다", () => {
    render(<SelectFilterInput field={field(undefined, vi.fn(), { allowEmpty: true })} />);
    openSelect(screen.getByLabelText("상태"));
    const labels = choices().map(option => option.textContent);
    expect(labels[0]).toBe("전체");
    expect(labels).toContain("(비어 있음)");
  });

  it("현재 값의 라벨을 보여 주고 전체를 고르면 조건을 지운다", async () => {
    const onChange = vi.fn();
    render(<SelectFilterInput field={field("done", onChange)} />);
    expect(selectedLabel(screen.getByLabelText("상태"))).toBe("완료");
    await pick("상태", "전체");
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it("선택지에 없는 값도 잃지 않고 보여 준다", () => {
    render(<SelectFilterInput field={field("legacy")} />);
    expect(selectedLabel(screen.getByLabelText("상태"))).toBe("legacy");
  });
});

describe("MultiSelectFilterInput", () => {
  it("여전히 Autocomplete 다중 — 배열 값", () => {
    const onChange = vi.fn();
    render(<MultiSelectFilterInput field={field(["wait"], onChange)} />);
    fireEvent.click(screen.getByLabelText("상태"));
    fireEvent.click(screen.getByRole("option", { name: /완료/ }));
    expect(onChange).toHaveBeenCalledWith(["wait", "done"]);
  });
});

// "(비어 있음)" 은 기본으로 없다 — 빈 값을 고를 뜻이 있는 컬럼에서 allowEmpty 로 켠다
describe("allowEmpty — \"(비어 있음)\" 선택지", () => {
  const openList = () => openSelect(screen.getByLabelText("상태"));
  const optionTexts = () => choices().map((option) => option.textContent);

  it("기본은 없고, allowEmpty: true 면 붙는다", () => {
    const off = render(<SelectFilterInput field={field(undefined)} />);
    openList();
    expect(optionTexts()).not.toContain("(비어 있음)");
    off.unmount();
    render(<SelectFilterInput field={field(undefined, vi.fn(), { allowEmpty: true })} />);
    openList();
    expect(optionTexts()).toContain("(비어 있음)");
  });

  it("allowEmpty: false 면 단일·다중 모두에서 빠진다", () => {
    const single = render(<SelectFilterInput field={field(undefined, vi.fn(), { allowEmpty: false })} />);
    openList();
    expect(optionTexts()).not.toContain("(비어 있음)");
    expect(optionTexts()).toContain("대기");
    single.unmount();

    render(<MultiSelectFilterInput field={field(undefined, vi.fn(), { allowEmpty: false, variant: "multiSelect" })} />);
    fireEvent.click(screen.getByLabelText("상태"));
    expect(optionTexts()).not.toContain("(비어 있음)");
  });

  it("allowEmpty: false 여도 이미 걸린 EMPTY 값은 살아남는다 (URL·프리셋 복원)", () => {
    const single = render(<SelectFilterInput field={field(EMPTY_FILTER_VALUE, vi.fn(), { allowEmpty: false })} />);
    // 라벨을 잃지 않는다 — 원값("EMPTY")이 아니라 "(비어 있음)" 으로 보인다
    expect(selectedLabel(screen.getByLabelText("상태"))).toBe("(비어 있음)");
    single.unmount();

    render(
      <MultiSelectFilterInput
        field={field([EMPTY_FILTER_VALUE, "wait"], vi.fn(), { allowEmpty: false, variant: "multiSelect" })}
      />,
    );
    expect(screen.getByText("(비어 있음)")).toBeTruthy();
    expect(screen.getByText("대기")).toBeTruthy();
  });
});
