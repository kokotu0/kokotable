import type { ComponentType } from "react";
import { defineColumns } from "kokotable";
import { RendererProvider } from "kokotable/renderers/core";
import { CardContent, KokoTable, useKokoTable, type KokoRegionProps } from "kokotable/table";
import { OrderBadge } from "../_shared/orderStatus";
import type { ExampleControl, ExampleMeta, ExampleProps, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "한 표를 네 모양으로",
  try: "'모양'에서 '표'와 '카드'를 번갈아 고르세요. 본문만 바뀌고 주문은 그대로입니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "shape", label: "모양", default: "cards",
    choices: [
      { value: "table", label: "표" },
      { value: "cards", label: "카드" },
      { value: "slip", label: "카드 한 장씩" },
      { value: "tiles", label: "그림 타일" },
    ],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "customer.name", header: "고객" },
  { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료", "취소"], cell: ({ value }) => <OrderBadge value={value as OrderRow["status"]} /> },
  { type: "text", key: "channel", header: "채널", options: ["온라인", "매장", "전화"] },
  { type: "date", key: "ordered_at", header: "주문일" },
  { type: "number", key: "amount", header: "금액" },
]);

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

/** 휴대폰 한 화면에 한 장 — 큰 글씨, 할 일 하나 */
function OrderSlip({ row }: { row: OrderRow }) {
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ fontSize: 17 }}>{row.customer.name}</strong>
        <OrderBadge value={row.status} />
      </div>
      <div style={{ fontSize: 24, fontWeight: 700 }}>{won(row.amount)}</div>
      <div style={{ opacity: 0.7 }}>{row.ordered_at.slice(0, 10)} · {row.channel} · {row.order_no}</div>
    </div>
  );
}

const tone = { 대기: "#d97706", 진행: "#2563eb", 완료: "#059669", 취소: "#dc2626" } as const;

/** 그림 타일 — 수량을 고리로, 상태를 색으로 */
function OrderTile({ row }: { row: OrderRow }) {
  const filled = Math.min(1, row.quantity / 10);
  return (
    <div style={{ display: "grid", justifyItems: "center", gap: 4, textAlign: "center" }}>
      <svg width="72" height="72" viewBox="0 0 36 36" role="img" aria-label={`수량 ${row.quantity}`}>
        <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="5" />
        <circle cx="18" cy="18" r="15" fill="none" stroke={tone[row.status]} strokeWidth="5"
          strokeDasharray={`${filled * 94.2} 94.2`} transform="rotate(-90 18 18)" strokeLinecap="round" />
        <text x="18" y="22" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">{row.quantity}</text>
      </svg>
      <strong>{row.customer.name}</strong>
      <span style={{ fontSize: 12, opacity: 0.7 }}>{won(row.amount)}</span>
    </div>
  );
}

type Body = ComponentType<KokoRegionProps<"TableContent", OrderRow>>;

// 모양마다 본문 부품 하나 — 행을 그리는 방식만 바꾸고 표 정의는 그대로 둔다
const SHAPES: Record<string, Body | undefined> = {
  table: undefined,
  cards: ({ table, emptyMessage }) => <CardContent source={table!} emptyMessage={emptyMessage} />,
  slip: ({ table }) => <CardContent source={table!} columns={{ xs: 12, md: 6 }} renderCard={(row: OrderRow) => <OrderSlip row={row} />} />,
  tiles: ({ table }) => <CardContent source={table!} columns={{ xs: 6, sm: 4, md: 3, lg: 2 }} renderCard={(row: OrderRow) => <OrderTile row={row} />} />,
};

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { pageSize: 12, sort: "-ordered_at" },
  });
  return (
    <RendererProvider components={{ TableContent: SHAPES[opts.shape] }}>
      <KokoTable table={table} />
    </RendererProvider>
  );
}
