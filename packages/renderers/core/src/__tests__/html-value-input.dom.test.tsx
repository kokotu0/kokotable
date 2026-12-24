import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { FilterField } from "kokotable/engine";
import { ValueInput } from "../html/ValueInput";
import { RendererProvider } from "../renderer";

afterEach(cleanup);

function show(variant: FilterField["variant"], operator: FilterField["operator"], meta?: FilterField["meta"]) {
  const field: FilterField = {
    variant, operator, meta, header: "항목", id: "items", value: undefined,
    operatorOptions: [operator], onOperatorChange: vi.fn(), onChange: vi.fn(), apply: vi.fn(),
  };
  render(
    <RendererProvider styles={{
      filterInput: ({ columnId }) => ({ className: columnId }),
      filterPopover: ({ columnId, expanded }) => expanded ? { className: columnId, style: { color: "blue" } } : undefined,
    }}>
      <ValueInput field={field} />
    </RendererProvider>,
  );
  return field;
}

const change = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });

it("숫자 범위의 열린 끝을 유지하고 Enter로 적용한다", () => {
  const field = show("number", "betweenInclusive");
  const min = screen.getByLabelText("항목 최소");
  expect(min.classList.contains("items")).toBe(true);
  change("항목 최소", "5");
  expect(field.onChange).toHaveBeenLastCalledWith([5, null]);
  change("항목 최대", "12");
  fireEvent.keyDown(min, { key: "Enter" });
  expect(field.onChange).toHaveBeenLastCalledWith([5, 12]);
  expect(field.apply).toHaveBeenCalledOnce();
});

it.each(["abc", "-", "1e999"])("확정할 수 없는 숫자 %s는 Enter와 칸 이동 때 비운다", (text) => {
  const field = show("number", "betweenInclusive");
  const min = screen.getByLabelText<HTMLInputElement>("항목 최소");
  const max = screen.getByLabelText<HTMLInputElement>("항목 최대");
  change("항목 최소", text);
  expect(min.value).toBe(text);
  expect(field.onChange).toHaveBeenLastCalledWith(undefined);
  fireEvent.blur(min);
  expect(min.value).toBe("");
  expect(field.apply).not.toHaveBeenCalled();
  change("항목 최소", "-2.5");
  change("항목 최대", text);
  fireEvent.keyDown(max, { key: "Enter" });
  expect(field.onChange).toHaveBeenLastCalledWith([-2.5, null]);
  expect(min.value).toBe("-2.5");
  expect(max.value).toBe("");
  expect(field.apply).toHaveBeenCalledOnce();
});

it("단일 숫자도 미완성 부호는 확정할 때 지운다", () => {
  const field = show("number", "equals");
  const input = screen.getByLabelText<HTMLInputElement>("항목");
  change("항목", "-");
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input.value).toBe("");
  expect(field.onChange).toHaveBeenLastCalledWith(undefined);
  expect(field.apply).toHaveBeenCalledOnce();
});

it("쉼표로 넣은 숫자 목록의 중복을 뺀다", () => {
  const field = show("number", "inArray");
  change("항목", "2,4,2");
  expect(field.onChange).toHaveBeenCalledWith([2, 4]);
});

it.each(["select", "boolean", "multiSelect"] as const)("%s 선택을 필터 값으로 바꾼다", (variant) => {
  const field = show(variant, "equals", { selectOptions: [{ label: "사용", value: "true" }] });
  change("항목", "true");
  expect(field.onChange).toHaveBeenCalledWith(variant === "multiSelect" ? ["true"] : "true");
  expect(field.apply).toHaveBeenCalledOnce();
});

it("날짜 범위에는 날짜 문자열만 담는다", () => {
  const field = show("date", "betweenInclusive");
  change("항목 시작일", "2026-01-01");
  change("항목 종료일", "2026-01-15");
  expect(field.onChange).toHaveBeenLastCalledWith(["2026-01-01", "2026-01-15"]);
});

it("관계 조건의 숫자 변환과 빈 그룹 제거, Esc 후 초점 복귀", () => {
  const field = show("relation", "hasAny", { relationColumns: [{ key: "qty", type: "number", header: "수량" }] });
  const button = screen.getByRole("button", { name: "항목 조건 편집" });
  fireEvent.click(button);
  const panel = screen.getByRole("group", { name: "항목 조건 편집" });
  expect(panel.classList.contains("items")).toBe(true);
  expect(panel.style.color).toBe("blue");
  fireEvent.click(screen.getByText("조건 묶음 추가"));
  change("조건 값", "4");
  expect(field.onChange).toHaveBeenLastCalledWith({ groups: [{ conditions: [{ column: "qty", operator: "equals", value: 4 }] }] });
  fireEvent.click(screen.getByText("조건 삭제"));
  expect(field.onChange).toHaveBeenLastCalledWith(undefined);
  fireEvent.keyDown(screen.getByText("조건 묶음 삭제"), { key: "Escape" });
  expect(document.activeElement).toBe(button);
});

it("수량 조건에는 대상을 고른 줄만 싣는다", () => {
  const field = show("linear", "linearContains", { linearEditor: { options: [{ idx: 9, name: "배" }] } });
  fireEvent.click(screen.getByRole("button", { name: "항목 조건 편집" }));
  fireEvent.click(screen.getByText("항목 추가"));
  expect(field.onChange).not.toHaveBeenCalled();
  change("대상", "9");
  change("수량", "3");
  expect(field.onChange).toHaveBeenLastCalledWith(expect.objectContaining({
    terms: [expect.objectContaining({ target_idx: 9, quantity: 3 })],
  }));
});
