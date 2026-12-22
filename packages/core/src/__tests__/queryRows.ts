import type { TableColumnDefs } from "../types/column";
import type { TableRequest } from "../contract";

interface Row {
  idx: number;
  customer: string;
  amount: number | null;
  status: string | null;
  ordered_at: string;
  supplier?: { name: string };
}

export const columns: TableColumnDefs<Row> = [
  { id: "customer", header: "거래처", meta: { dataType: "text" } },
  { id: "amount", header: "금액", meta: { dataType: "number" } },
  { id: "status", header: "상태", meta: { dataType: "enum" }, filter: { variant: "select" } },
  { id: "ordered_at", header: "주문일", meta: { dataType: "date" } },
  { id: "supplier.name", header: "공급사", meta: { dataType: "text" } },
];

export const rows: Row[] = [
  { idx: 1, customer: "도 담 상사", amount: 1000, status: "완료", ordered_at: "2025-01-05T09:00:00", supplier: { name: "가나" } },
  { idx: 2, customer: "ACME Corp", amount: 5000, status: "진행", ordered_at: "2025-01-31T14:30:00", supplier: { name: "다라" } },
  { idx: 3, customer: "무진상사", amount: null, status: null, ordered_at: "2025-02-01T00:00:00", supplier: { name: "가나" } },
  { idx: 4, customer: "도담물산", amount: 300, status: "완료", ordered_at: "2024-12-31T23:00:00" },
];

export const req = (r: Partial<TableRequest>): TableRequest => r;
export const ids = (list: Row[]) => list.map((r) => r.idx);
