// 묶음(다단 머리글) 안 열의 필터 이름표 — "수량" 이 여러 번 나와도 어느 분기인지 묶음 이름으로 가른다.
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { createTable, getCoreRowModel } from "@tanstack/react-table";
import { defineColumns, useKokoTable, type KokoColumnInput, type TableColumnDefs } from "kokotable";
import { filterSourceFromTable, useDataTable, useTableData, useTableSearch } from "kokotable/engine";
import { summarizeSearch } from "kokotable/renderers/core";
import { AppliedFiltersButton, FilterArea, KokoTable } from "#kit";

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

/** 열은 평탄하게 두고 머리만 `tanstack.columns`(안쪽 `tableOptions.columns`)로 묶은 표 */
describe("평탄한 열에 묶음 머리만 얹은 표의 필터 이름표", () => {
  const flat = defineColumns<Row>([
    { type: "text", key: "name", header: "이름", props: { filterLabel: "사람" } },
    { type: "number", key: "q1_qty", header: "수량" },
    { type: "number", key: "q2_qty", header: "수량", props: { filterLabel: "둘째 수량" } },
    { type: "number", key: "total_qty", header: "수량" },
  ]);
  const [name, q1, q2, total] = flat as [TableColumnDefs<Row>[number], TableColumnDefs<Row>[number], TableColumnDefs<Row>[number], TableColumnDefs<Row>[number]];
  const declare = () => [
    name,
    { id: "byQuarter", header: "분기별", columns: [
      { id: "q1", header: "1분기", columns: [q1] }, { id: "q2", header: "2분기", columns: [q2] },
    ] },
    total,
  ] as unknown as TableColumnDefs<Row>;
  const LABELS = ["사람", "분기별 / 1분기 / 수량", "둘째 수량", "수량"];
  const filters = { name: "가", q1_qty: 1, q2_qty: 2, total_qty: 3 };
  const conditionNames = () => within(screen.getByRole("table", { name: "적용 조건" })).getAllByRole("row").slice(1)
    .map((row) => within(row).getAllByRole("cell")[0]!.textContent);

  it.each(["rows", "getRows"] as const)("필터 칸과 적용 조건 창이 묶음 이름부터 적고 요청은 그대로다 (%s)", async (mode) => {
    const requests: Record<string, unknown[]> = { plain: [], grouped: [] };
    function Harness({ grouped }: { grouped: boolean }) {
      const source = mode === "rows" ? { rows } : { getRows: async (request: unknown) => {
        requests[grouped ? "grouped" : "plain"]!.push(request);
        return { data: rows, meta: { total_count: 1 } };
      } };
      const table = useKokoTable<Row>({
        ...source, columns: flat, rowId: (row: Row) => String(row.idx), initial: { filters }, features: { appliedFilters: true },
        ...(grouped ? { tanstack: { columns: declare() as never } } : {}),
      } as never);
      return <KokoTable table={table} />;
    }
    const labels = (root: HTMLElement) => Array.from(root.querySelectorAll("[data-filter-field]"), (el) => el.getAttribute("aria-label"));

    const plain = render(<Harness grouped={false} />);
    await act(async () => {});
    expect(labels(plain.container)).toEqual(["사람", "수량", "둘째 수량", "수량"]);
    fireEvent.click(screen.getByRole("button", { name: "적용 조건 보기" }));
    // 묶지 않은 열의 조건 이름은 전처럼 머리글이다
    expect(conditionNames()).toEqual(["이름", "수량", "수량", "수량"]);
    plain.unmount();

    const grouped = render(<Harness grouped />);
    await act(async () => {});
    expect(labels(grouped.container)).toEqual(LABELS);
    fireEvent.click(screen.getByRole("button", { name: "적용 조건 보기" }));
    expect(conditionNames()).toEqual(["이름", "분기별 / 1분기 / 수량", "둘째 수량", "수량"]);
    expect(requests.grouped).toEqual(requests.plain);
    expect(requests.grouped).toHaveLength(mode === "rows" ? 0 : 1);
  });

  it("직접 조립한 표도 표를 필터 소스로 넘기면 묶음 이름부터 적고, 값은 같은 검색 상태에 쌓인다", () => {
    let search!: ReturnType<typeof useTableSearch<Row>>;
    const declared = declare();
    const { result } = renderHook(() => {
      search = useTableSearch<Row>({ columns: flat });
      const data = useTableData<Row>({ columns: flat, request: search.request, data: rows });
      return useDataTable<Row>({ columns: flat, search, data, tableOptions: { columns: declared as never } });
    });
    const fields = filterSourceFromTable(result.current).getFilterFields();
    expect(fields.map((field) => field.header)).toEqual(LABELS);
    act(() => fields[1]!.onChange(7));
    expect(search.draft.columnFilters).toEqual([{ id: "q1_qty", value: 7 }]);
    act(() => search.apply());
    render(<AppliedFiltersButton search={result.current.search} />);
    fireEvent.click(screen.getByRole("button", { name: "적용 조건 보기" }));
    expect(conditionNames()).toEqual(["분기별 / 1분기 / 수량"]);
    expect(search.getFilterFields()[1]!.header).toBe("수량");
  });

  it("묶음 선언을 렌더마다 새로 써도 검색 상태는 같은 참조다", () => {
    const { result, rerender } = renderHook(() => useKokoTable<Row>({ rows, columns: flat, tanstack: { columns: declare() as never } }).tanstack.search);
    const before = result.current;
    rerender();
    expect(result.current).toBe(before);
  });
});

describe("적용 조건 요약의 열 이름", () => {
  it("묶음 안 열은 필터 칸과 같은 이름이고, 글자가 아닌 머리글은 전처럼 열 id 다", () => {
    const defs = [...columns, { id: "g", header: "묶음", columns: [
      { id: "icon", accessorKey: "q1_qty", header: () => null }, { id: "named", accessorKey: "q2_qty", header: "수량", filterLabel: "내 수량" },
    ] }] as unknown as TableColumnDefs<Row>;
    const ids = ["name", "q1_qty", "q2_qty", "total_qty", "icon", "named"];
    const summary = summarizeSearch({ columns: defs, params: {
      columnFilters: ids.map((id) => ({ id, value: 1 })), columnFilterFns: {}, globalFilter: "", sorting: [], pagination: { pageIndex: 0, pageSize: 10 },
    } });
    expect(summary.conditions.map((condition) => condition.header)).toEqual([...PATHS, "icon", "내 수량"]);
  });
});
