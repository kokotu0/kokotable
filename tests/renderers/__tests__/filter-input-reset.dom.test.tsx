// 초기화·프리셋·URL 복원으로 바깥 값이 비면 범위 입력의 두 칸도 비어야 한다.
// 예전에는 값이 undefined 가 되면 단일 칸만 비우고 범위 칸(최소/최대, 시작일/종료일)은 글자가 남았다.
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import type { FilterField } from "kokotable/engine";
import { FilterInput } from "#kit";
import { NumberFilterInput } from "../../../packages/renderers/core/src/view/filter/inputs/NumberFilterInput";
import { DateFilterInput } from "../../../packages/renderers/core/src/view/filter/inputs/DateFilterInput";

const field = (variant: string, operator: string, value: unknown): FilterField => ({
  id: "x", header: "x", variant, operator, operatorOptions: [operator],
  value, onChange: vi.fn(), onOperatorChange: vi.fn(), meta: {},
} as unknown as FilterField);

const values = () => Array.from(document.querySelectorAll("input"), (i) => i.value);

describe("범위 입력 — 바깥 값이 비면 두 칸을 다 비운다", () => {
  it("숫자 범위", () => {
    const { rerender } = render(<NumberFilterInput field={field("number", "betweenInclusive", [1000, 5000])} />);
    expect(values()).toEqual(["1000", "5000"]);
    rerender(<NumberFilterInput field={field("number", "betweenInclusive", undefined)} />);
    expect(values()).toEqual(["", ""]);
  });

  it("날짜 범위", () => {
    const { rerender } = render(<DateFilterInput field={field("date", "betweenInclusive", ["2025-01-01", "2025-01-31"])} />);
    expect(values()).toEqual(["2025-01-01", "2025-01-31"]);
    rerender(<DateFilterInput field={field("date", "betweenInclusive", undefined)} />);
    expect(values()).toEqual(["", ""]);
  });
});

describe("비활성 숫자 필터", () => {
  it.each([
    ["equals", 42, 1],
    ["betweenInclusive", [10, 42], 2],
    ["inArray", [10, 42], 1],
  ] as const)("%s의 입력·연산자·삭제를 함께 잠근다", (operator, value, count) => {
    const input = field("number", operator, value);
    input.operatorOptions = ["equals", "betweenInclusive", "inArray"];
    const { container, rerender } = render(<FilterInput field={{ ...input, disabled: true }} />);
    expect(container.querySelectorAll("input:disabled")).toHaveLength(count);
    expect(container.querySelector("button:enabled")).toBeNull();
    rerender(<FilterInput field={input} />);
    expect(container.querySelectorAll("input:enabled")).toHaveLength(count);
    expect(container.querySelector("button:enabled")).not.toBeNull();
  });
});
