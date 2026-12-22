import { defineColumns, type TableRowAction } from "kokotable";
import { KokoTable, useKokoTable, copyToClipboard } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "주문 열기 · 주문번호 복사",
  try: "작업 열의 ⋮에서 '열기'를 누르면 주문 내용이 나옵니다. '버튼 두 개'로 바꾸면 ⋮ 대신 버튼이 바로 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "actionCount", label: "작업 표시", default: 4,
    choices: [
      { value: 4, label: "메뉴 하나" },
      { value: 2, label: "버튼 두 개" },
      { value: 3, label: "상태별" },
    ],
  },
  {
    kind: "radio", key: "position", label: "작업 열", default: "first", remount: true,
    choices: [
      { value: "first", label: "맨 앞" },
      { value: "last", label: "맨 뒤" },
    ],
  },
];


const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태", size: 100 },
  { type: "text", key: "customer.name", header: "고객", size: 110 },
  { type: "number", key: "amount", header: "금액", size: 130 },
]);

const actions: TableRowAction<OrderRow>[] = [
  {
    id: "open", label: "열기",
    onClick: (row) => window.alert(
      `주문 ${row.order_no} · ${row.status}\n${row.customer.name} · ${row.channel}\n${row.quantity}개 · ${row.amount.toLocaleString("ko-KR")}원`,
    ),
  },
  { id: "copy", label: "주문번호 복사", onClick: (row) => copyToClipboard(row.order_no) },
  {
    id: "cancel", label: "취소하기", danger: true, show: (row) => row.status !== "취소",
    onClick: (row) => window.alert(`주문 ${row.order_no}은 읽기 전용 예제라 취소되지 않습니다.`),
  },
  { id: "amount", label: "금액만 복사", onClick: (row) => copyToClipboard(String(row.amount)) },
];

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    rowActions: {
      header: "작업",
      position: opts.position,
      size: opts.actionCount === 4 ? 68 : 164,
      items: actions.slice(0, opts.actionCount),
    },
    initial: { pageSize: 10 },
  });
  return <KokoTable table={table} layoutProps={{ collapsible: true, defaultCollapsed: true }} />;
}
