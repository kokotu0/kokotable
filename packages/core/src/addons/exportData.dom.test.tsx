import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { buildColumns } from "../columns/ColumnBuilder";
import { createColumnHelper } from "../columns/helper";
import type { TableColumnDefs } from "../types/column";
import { useTableSearch } from "../state/useTableSearch";
import { useTableData } from "../hooks/useTableData";
import { useDataTable } from "../hooks/useDataTable";
import { extractTableData, isDisplayColumn, useTableExport } from "./exportData";

interface Row extends Record<string, unknown> {
  idx: number;
  name: string;
  supplier: { name: string } | null;
}

function columns(): TableColumnDefs<Row> {
  const h = createColumnHelper<Row>();
  return buildColumns([
    { id: "koko-select", header: "", cell: () => null },
    h.number({ key: "idx", header: "번호" }),
    h.text({ key: "name", header: "품명" }),
    h.text({ key: "supplier.name", header: "공급처" }),
    h.text({ key: "memo", header: "메모" }).setVisibility({ column: "hidden" }),
    { id: "mrt-row-actions", header: "액션", cell: () => null },
  ]);
}

const rows: Row[] = [
  { idx: 1, name: "A", supplier: { name: "도담" } },
  { idx: 2, name: "B", supplier: null },
  { idx: 3, name: "C", supplier: { name: "무진" } },
];

function setup(pageSize = 2) {
  const cols = columns();
  return renderHook(() => {
    const search = useTableSearch<Row>({ columns: cols, initial: { pagination: { pageIndex: 0, pageSize } } });
    const data = useTableData<Row>({ columns: cols, request: search.request, data: rows, mode: "client" });
    const table = useDataTable<Row>({
      columns: cols, search, data,
      tableOptions: { enableRowSelection: true, getRowId: (r) => String(r.idx) },
    });
    const exp = useTableExport(table);
    return { table, exp, search };
  });
}

describe("extractTableData — TanStack 인스턴스 기준", () => {
  it("보이는 컬럼 중 display(koko-/mrt-/accessor 없음) 를 빼고, 행은 현재 행 모델", () => {
    const { result } = setup();
    const data = extractTableData(result.current.table);
    expect(data.headers).toEqual(["번호", "품명", "공급처"]);
    expect(data.columnKeys).toEqual(["idx", "name", "supplier.name"]);
    // 2층이 페이지를 적용했으므로 getPrePaginationRowModel 도 현재 페이지(2행)다 — 서버 모드와 같은 제약
    expect(data.rows.map((r) => r.idx)).toEqual([1, 2]);
    expect(result.current.table.getAllLeafColumns().filter(isDisplayColumn).map((c) => c.id))
      .toEqual(["koko-select", "mrt-row-actions"]);
  });

  it("visibleOnly:false 면 숨김 컬럼도 포함", () => {
    const { result } = setup();
    expect(extractTableData(result.current.table, { visibleOnly: false }).columnKeys)
      .toEqual(["idx", "name", "supplier.name", "memo"]);
  });

  it("selectedRows 가 있으면 그 행만, rows 오버라이드가 있으면 그것을 쓴다 (서버 모드 전체 내보내기)", () => {
    const { result } = setup();
    act(() => result.current.table.getRow("2").toggleSelected(true));
    const selected = result.current.table.getSelectedRowModel().rows;
    expect(extractTableData(result.current.table, { selectedRows: selected }).rows.map((r) => r.idx)).toEqual([2]);
    expect(extractTableData(result.current.table, { rows }).rows.map((r) => r.idx)).toEqual([1, 2, 3]);
  });
});

describe("useTableExport", () => {
  it("getData / getSelectedData / toCsv 를 묶어 준다", () => {
    const { result } = setup(10);
    expect(result.current.exp.getData().columnKeys).toEqual(["idx", "name", "supplier.name"]);
    act(() => result.current.table.getRow("3").toggleSelected(true));
    expect(result.current.exp.getSelectedData().rows.map((r) => r.idx)).toEqual([3]);
    const csv = result.current.exp.toCsv(undefined, { bom: false });
    expect(csv.split("\r\n")).toEqual([
      '"번호","품명","공급처"',
      '"1","A","도담"',
      '"2","B",""',
      '"3","C","무진"',
    ]);
    expect(result.current.exp.adapter).toEqual({});
  });

  it("getSelectedData 는 다른 쪽에서 고른 행까지 낸다", () => {
    const { result } = setup(2);
    act(() => result.current.table.getRow("1").toggleSelected(true));
    act(() => result.current.search.setPageIndex(1));
    act(() => result.current.table.getRow("3").toggleSelected(true));
    expect(result.current.exp.getSelectedData().rows.map((r) => r.idx)).toEqual([1, 3]);
  });
});
