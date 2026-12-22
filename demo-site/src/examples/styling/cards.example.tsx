import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { CardContent, KokoTable, SortControl, useKokoTable, type KokoTableProps } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow, OrderStatus } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "카드 보기 — 같은 표를 카드로",
  try: "'보기'를 '표'로 바꾸면 본문만 바뀝니다. 필터와 페이지는 그대로입니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "view",
    label: "보기",
    default: "cards",
    choices: [
      { value: "table", label: "표" },
      { value: "cards", label: "카드" },
    ],
  },
  {
    kind: "radio",
    key: "perRow",
    when: (v) => v.view === "cards",
    label: "한 줄에",
    default: 3,
    choices: [
      { value: 2, label: "2장" },
      { value: 3, label: "3장" },
      { value: 4, label: "4장" },
    ],
    hint: "카드 보기일 때 — 넓은 화면에서 한 줄에 놓을 카드 수",
  },
];

const STATUSES = ["대기", "진행", "완료", "취소"];
const GRADES = ["VIP", "GOLD", "NORMAL"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "text", key: "customer.name", header: "고객", filter: false },
  { type: "text", key: "customer.grade", header: "등급", options: GRADES, filter: "multiSelect" },
  { type: "text", key: "status", header: "상태", options: STATUSES, filter: "multiSelect" },
  { type: "text", key: "channel", header: "채널", filter: false },
  { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } }, filter: false },
  { type: "date", key: "ordered_at", header: "주문일", filter: false },
  { type: "boolean", key: "paid", header: "입금", filter: false },
]);

// ── 카드 하나 ──

const STATUS_COLOR = { 대기: "#ca8a04", 진행: "#0284c7", 완료: "#16a34a", 취소: "#dc2626" };
const won = new Intl.NumberFormat("ko-KR", { style: "currency", currency: "KRW" });

function OrderCard({ row }: { row: OrderRow }) {
  return (
    <article style={{ borderTop: "4px solid " + STATUS_COLOR[row.status as OrderStatus], display: "grid", gap: 8, padding: 12, opacity: row.status === "취소" ? 0.55 : 1 }}>
      <strong>{row.customer.name} · {row.status}</strong>
      <small>{row.customer.grade} · {row.customer.region}</small>
      <b style={{ fontSize: 24 }}>{won.format(row.amount)}</b>
      <span>{row.ordered_at.slice(0, 10)} · {row.channel} · {row.paid ? "입금" : "미입금"}</span>
      <code>{row.order_no}</code>
    </article>
  );
}

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { pageSize: 12 },
  });
  // 표 본문 자리에 카드 격자를 그린다 — 카드 폭이 바뀔 때만 부품을 새로 만든다(새 부품이면 본문이 다시 마운트된다)
  const md = 12 / opts.perRow;
  const components = useMemo<NonNullable<KokoTableProps<OrderRow>["components"]>>(() => ({
    TableContent: () => (
      <CardContent columns={{ xs: 12, sm: 6, md }} renderCard={(row: OrderRow) => <OrderCard row={row} />} />
    ),
  }), [md]);
  return opts.view === "cards"
    ? <KokoTable table={table} toolbarRight={<SortControl />} components={components} />
    : <KokoTable table={table} />;
}
