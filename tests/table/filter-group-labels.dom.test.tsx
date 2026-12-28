// 묶음(다단 머리글) 안 열의 필터 이름표 — "수량" 이 여러 번 나와도 어느 분기인지 묶음 이름으로 가른다.
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { createTable, getCoreRowModel } from "@tanstack/react-table";
import { defineColumns, useKokoTable, type KokoColumnInput, type TableColumnDefs } from "kokotable";
import { filterSourceFromTable, useTableSearch } from "kokotable/engine";
import { FilterArea, KokoTable } from "#kit";

interface Row { idx: number; name: string; q1_qty: number; q2_qty: number; total_qty: number }

const quarter = (id: "q1" | "q2", header: string): KokoColumnInput<Row> => ({
  id, header, columns: [{ type: "number", key: `${id}_qty`, header: "수량", filter: { operators: ["equals", "betweenInclusive"], defaultOperator: "equals" } }],
});
const columns = defineColumns<Row>([
  { type: "text", key: "name", header: "이름" },
  { id: "byQuarter", header: "분기별", columns: [quarter("q1", "1분기"), quarter("q2", "2분기")] },
  { id: "total", header: "합계", columns: [{ type: "number", key: "total_qty", header: "수량", filter: { layout: "compact" } }] },
]);
const rows: Row[] = [{ idx: 1, name: "가", q1_qty: 1, q2_qty: 2, total_qty: 3 }];

const PATHS = ["이름", "분기별 / 1분기 / 수량", "분기별 / 2분기 / 수량", "합계 / 수량"];

function tableOf(defs: TableColumnDefs<Row>) {
  const table = createTable<Row>({
    data: rows, columns: defs, getCoreRowModel: getCoreRowModel(), state: {}, onStateChange: () => {}, renderFallbackValue: null,
  });
  table.setOptions((prev) => ({ ...prev, state: table.initialState }));
  return table;
}

/** 검색 상태로 만든 이름표와 TanStack 표에서 뽑은 이름표 — 두 길이 같아야 한다 */
function labelsOf(defs: TableColumnDefs<Row>) {
  const { result } = renderHook(() => useTableSearch<Row>({ columns: defs }));
  const fromSearch = result.current.getFilterFields().map((field) => field.header);
  expect(filterSourceFromTable(tableOf(defs)).getFilterFields().map((field) => field.header)).toEqual(fromSearch);
  return fromSearch;
}

describe("묶음 안 열의 필터 이름표", () => {
  it("묶음 이름부터 적고, 묶이지 않은 열은 그대로 둔다", () => {
    expect(labelsOf(columns)).toEqual(PATHS);
  });

  it("앱이 정한 filterLabel 과 글자가 아닌 머리글은 그대로 둔다", () => {
    const icon = <b>수량</b>;
    const defs = [{ id: "g", header: "묶음", columns: [
      { id: "a", accessorKey: "q1_qty", header: "수량", filterLabel: "첫 수량" },
      { id: "b", accessorKey: "q2_qty", header: icon },
    ] }] as unknown as TableColumnDefs<Row>;
    const labels = labelsOf(defs);
    expect(labels[0]).toBe("첫 수량");
    expect(labels[1]).toBe(icon);
  });

  it("글자가 아닌 묶음 머리는 headerText, 없으면 id 로 적는다", () => {
    const leaf = (key: string) => ({ id: key, accessorKey: key, header: "수량" });
    const defs = [
      { id: "g1", header: () => null, meta: { headerText: "상반기" }, columns: [leaf("q1_qty")] },
      { id: "g2", header: () => null, columns: [leaf("q2_qty")] },
    ] as unknown as TableColumnDefs<Row>;
    expect(labelsOf(defs)).toEqual(["상반기 / 수량", "g2 / 수량"]);
  });

  it("보이는 이름표와 접근성 이름이 같고, 조건의 열 id 는 그대로다", () => {
    let search!: ReturnType<typeof useTableSearch<Row>>;
    function Harness() {
      search = useTableSearch<Row>({ columns });
      return <FilterArea source={search} direction="grid" />;
    }
    const { container } = render(<Harness />);
    expect(Array.from(container.querySelectorAll("[data-filter-field]"), (el) => el.getAttribute("aria-label"))).toEqual(PATHS);
    for (const path of PATHS) expect(within(screen.getByRole("group", { name: path })).getByText(path)).toBeTruthy();
    // 요약 한 줄로 접은 칸도 같은 이름을 쓴다
    expect(screen.getByRole("textbox", { name: "합계 / 수량 조건 편집" })).toBeTruthy();

    const input = within(screen.getByRole("group", { name: PATHS[2] })).getByLabelText(PATHS[2]!);
    fireEvent.change(input, { target: { value: "2" } });
    fireEvent.blur(input);
    act(() => search.apply());
    expect(search.request.columnFilters).toEqual([{ id: "q2_qty", value: 2 }]);
    expect(search.request.columnFilterFns).toEqual({ q2_qty: "equals" });
  });

  it("표 머리글에는 묶음 이름을 붙이지 않는다", () => {
    function Harness() {
      return <KokoTable table={useKokoTable({ rows, columns, rowId: (row) => String(row.idx) })} />;
    }
    render(<Harness />);
    expect(screen.getByRole("group", { name: PATHS[1] })).toBeTruthy();
    const heads = screen.getAllByRole("columnheader").map((th) => th.textContent?.trim());
    expect(heads.filter((text) => text === "수량")).toHaveLength(3);
    expect(heads.some((text) => text?.includes(" / "))).toBe(false);
  });
});
