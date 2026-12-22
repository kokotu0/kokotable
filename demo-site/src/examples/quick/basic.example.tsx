import { defineColumns } from "kokotable";
import { useKokoTable } from "kokotable/table";
import { OrderBadge, OrderScreen } from "../_shared/orderStatus";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "기본 — 주문 30,000건",
  try: "상태에서 ‘완료’를 고르세요. 완료된 주문만 남습니다. ‘행 선택’을 켜면 행 앞에 체크박스가 생깁니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "numbers", label: "행 번호", default: true },
  { kind: "switch", key: "select", label: "행 선택", default: false, remount: true },
  {
    kind: "radio", key: "selection", label: "선택 개수", default: "multi", remount: true,
    choices: [{ value: "single", label: "하나" }, { value: "multi", label: "여러 개" }],
    when: (v) => !!v.select,
  },
  { kind: "switch", key: "click", label: "행을 눌러 선택", default: false, when: (v) => !!v.select },
  { kind: "switch", key: "columns", label: "열 표시 메뉴", default: false },
  {
    kind: "radio",
    key: "pageSize",
    label: "페이지 크기",
    default: 10,
    remount: true,
    choices: [
      { value: 10, label: "10" },
      { value: 20, label: "20" },
      { value: 50, label: "50" },
    ],
  },
];

const STATUSES = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "text", key: "status", header: "상태", cell: { render: ({ row }) => <OrderBadge value={row.status} /> }, options: STATUSES, filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    rowNumbers: opts.numbers,
    select: opts.select && { multi: opts.selection === "multi", onRowClick: opts.click },
    initial: { pageSize: opts.pageSize },
    features: { columnVisibility: opts.columns },
  });
  return <OrderScreen table={table} />;
}
