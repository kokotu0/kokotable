import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { type TableColumnDefs } from "kokotable";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { useTableSearch } from "kokotable/engine";
import { FilterArea } from "#kit";

interface Row { idx: number; name: string }

const columns: TableColumnDefs<Row> = defineColumns<Row>([
  { type: "text", key: "name", header: "이름" },
]);

function Harness() {
  const search = useTableSearch<Row>({ columns });
  return (
    <>
      <FilterArea source={search} direction="grid" />
      <span data-testid="operator">{search.draft.columnFilterFns.name}</span>
    </>
  );
}

describe("OperatorMenu", () => {
  it("메뉴에서 고른 연산자가 조건에 들어간다", () => {
    render(<Harness />);
    act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "필터 방식 변경" }), { key: "Enter" }); });
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: /비어 있음/ })); });
    expect(screen.getByTestId("operator").textContent).toBe("empty");
  });
});
