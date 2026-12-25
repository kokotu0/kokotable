import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { useTableSearch } from "kokotable/engine";
import { FilterArea } from "#kit";

interface Row { idx: number; customer: string; planned_process_date: string }

const columns = defineColumns<Row>([
  { type: "text", key: "customer", header: "거래처" },
  { type: "date", key: "planned_process_date", header: "예정일", filter: { layout: "compact", operators: ["equals"], defaultOperator: "equals" } },
]);

function Harness() {
  const search = useTableSearch<Row>({ columns });
  return (
    <>
      <FilterArea source={search} direction="grid" />
      <span data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</span>
    </>
  );
}

describe("요약 필터 (compact)", () => {
  it("누르면 팝오버에 원래 편집기가 열리고, 조건을 넣으면 요약 문구가 바뀐다", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("textbox", { name: "예정일 조건 편집" }));
    const editor = screen.getByTestId("compact-filter-editor");
    fireEvent.change(within(editor).getByRole("textbox", { name: "예정일" }), { target: { value: "20250203" } });
    expect(screen.getByTestId("draft").textContent).toContain("2025-02-03");
    fireEvent.click(screen.getByText("완료"));
    const summary = screen.getByRole("textbox", { name: "예정일 조건 편집" }) as HTMLInputElement;
    expect(summary.value).toContain("2025-02-03");
    // x 로 지운다
    fireEvent.click(screen.getByRole("button", { name: "예정일 조건 지우기" }));
    expect(screen.getByTestId("draft").textContent).toBe("[]");
  });
});
