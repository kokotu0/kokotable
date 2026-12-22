import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "페이지를 넘겨도 선택 유지하기 — 행 ID",
  try: "1페이지에서 두 행, 2페이지에서 한 행을 고르면 '3개 선택'과 '다른 페이지 2건 포함'이 나옵니다. '취소' 주문은 고를 수 없습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "multi", label: "여러 행 선택", default: true, remount: true },
  { kind: "switch", key: "onRowClick", label: "행을 눌러 선택", default: true },
];

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태", options: STATUS, filter: "multiSelect" },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "amount", header: "금액" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    rowNumbers: true,
    select: { multi: opts.multi, onRowClick: opts.onRowClick, can: (row) => row.status !== "취소" },
    initial: { pageSize: 10 },
  });
  return <KokoTable table={table} />;
}
