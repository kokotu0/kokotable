import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useTableSearch } from "kokotable/engine";
import { FilterArea } from "#kit";
import { KokoProvider } from "#kit";

interface Row { idx: number; customer: string; planned_process_date: string }
const h = createColumnHelper<Row>();

function makeColumns(layout?: "inline" | "compact"): TableColumnDefs<Row> {
  return buildColumns<Row>([
    h.text({ key: "customer", header: "거래처" }),
    h.date({ key: "planned_process_date", header: "예정일", filter: { layout, operators: ["equals"], defaultOperator: "equals" } }),
  ]);
}

function Harness({ direction = "grid", layout, compactFilters }: { direction?: "grid" | "column"; layout?: "inline" | "compact"; compactFilters?: boolean }) {
  const columns = makeColumns(layout);
  const search = useTableSearch<Row>({ columns });
  const area = <FilterArea source={search} direction={direction} />;
  return (
    <>
      {compactFilters === undefined ? area : <KokoProvider defaults={{ compactFilters }}>{area}</KokoProvider>}
      <span data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</span>
    </>
  );
}

describe("요약 필터 (compact)", () => {
  it("그리드에서 접은 날짜 필터는 요약 칸이고 편집기는 보이지 않는다. 텍스트 필터는 그대로", () => {
    render(<Harness layout="compact" />);
    expect(screen.queryByRole("textbox", { name: "예정일" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "예정일 조건 편집" }).getAttribute("placeholder")).toBe("조건 추가");
  });

  it("누르면 팝오버에 원래 편집기가 열리고, 조건을 넣으면 요약 문구가 바뀐다", () => {
    render(<Harness layout="compact" />);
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

  it("세로 일렬(column)에서는 편집기를 그 자리에 펼친다", () => {
    render(<Harness direction="column" />);
    expect(screen.getByRole("textbox", { name: "예정일" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "예정일 조건 편집" })).toBeNull();
  });

  it("컬럼 filter.layout: 'inline' 이면 그리드에서도 펼치고, 'compact' 면 세로에서도 접는다", () => {
    const { unmount } = render(<Harness layout="inline" />);
    expect(screen.getByRole("textbox", { name: "예정일" })).toBeTruthy();
    unmount();
    render(<Harness direction="column" layout="compact" />);
    expect(screen.getByRole("textbox", { name: "예정일 조건 편집" })).toBeTruthy();
  });

  it("Provider defaults.compactFilters=false 면 기본이 펼침이다", () => {
    render(<Harness compactFilters={false} />);
    expect(screen.getByRole("textbox", { name: "예정일" })).toBeTruthy();
  });
});
