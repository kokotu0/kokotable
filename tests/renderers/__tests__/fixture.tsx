import { useMemo } from "react";
import type { TableOptions } from "@tanstack/react-table";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { useDataTable, useTableData, useTableSearch, type FieldErrors } from "kokotable/engine";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";

export interface Row {
  idx: number;
  customer: string;
  channel: string;
  amount: number | null;
  ordered_at: string;
  memo: string | null;
  ref_idx: number | null;
}

export const helper = createColumnHelper<Row>();

export function makeColumns(): TableColumnDefs<Row> {
  return buildColumns<Row>([
    helper.text({ key: "customer", header: "거래처", group: true }),
    helper.text({
      key: "channel", header: "채널", group: true,
      options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
    }),
    helper.number({ key: "amount", header: "금액" }),
    helper.date({ key: "ordered_at", header: "주문일" }),
    helper.text({ key: "memo", header: "메모" }),
    helper.number({ agg: false, cell: { chip: true }, filter: { operators: ["inArray", "equals"], defaultOperator: "inArray" }, key: "ref_idx", header: "참조", visibility: { filter: "hidden" } }),
  ]);
}

export const rows: Row[] = [
  { idx: 1, customer: "도 담 상사", channel: "쿠팡", amount: 1000, ordered_at: "2025-01-05", memo: null, ref_idx: 77 },
  { idx: 2, customer: "ACME", channel: "네이버", amount: 5000, ordered_at: "2025-01-31", memo: "x", ref_idx: null },
  { idx: 3, customer: "무진상사", channel: "쿠팡", amount: null, ordered_at: "2025-02-01", memo: null, ref_idx: 78 },
];

export function makeRows(count: number): Row[] {
  return Array.from({ length: count }, (_, i) => ({
    idx: i + 1,
    customer: `거래처 ${i + 1}`,
    channel: i % 2 === 0 ? "쿠팡" : "네이버",
    amount: (i + 1) * 100,
    ordered_at: "2025-01-05",
    memo: null,
    ref_idx: 1000 + i,
  }));
}

export interface ScreenOptions {
  columns?: TableColumnDefs<Row>;
  data?: Row[];
  pageSize?: number;
  pageIndex?: number;
  tableOptions?: Partial<TableOptions<Row>>;
  fieldErrors?: FieldErrors;
}

/** 1·2·3층을 한 번에 조립한다. `columns` 는 useDataTable 에만 표시 전용 컬럼이 섞여 들어갈 수 있다 */
export function useScreen(options: ScreenOptions = {}) {
  const {
    columns: given, data: given_data = rows, pageSize = 10, pageIndex = 0, tableOptions, fieldErrors,
  } = options;
  const columns = useMemo(() => given ?? makeColumns(), []);
  const searchColumns = useMemo(() => columns.filter((c) => !String(c.id ?? "").startsWith("koko-row-")), [columns]);
  const search = useTableSearch<Row>({
    columns: searchColumns,
    initial: { pagination: { pageIndex, pageSize } },
  });
  const data = useTableData<Row>({ columns: searchColumns, request: search.request, data: given_data });
  const table = useDataTable<Row>({ columns, search, data, tableOptions, fieldErrors });
  return { columns, search, data, table };
}
