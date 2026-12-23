import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { HtmlTable, type RendererStyles } from "kokotable/renderers/core";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow, OrderStatus } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "셀 스타일 — 색, 막대, 배지, 아이콘",
  try: "금액 셀의 막대는 금액에 비례합니다. '금액'에서 '글자만'이나 '열지도'를 골라 비교하세요. '상태 배지'를 끄면 배지가 글자로 바뀝니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "amount",
    label: "금액",
    default: "bar",
    choices: [
      { value: "plain", label: "글자만" },
      { value: "heat", label: "열지도" },
      { value: "bar", label: "막대" },
    ],
  },
  {
    kind: "radio", key: "align", label: "금액 정렬", default: "right",
    choices: [{ value: "left", label: "왼쪽" }, { value: "center", label: "가운데" }, { value: "right", label: "오른쪽" }],
  },
  {
    kind: "radio", key: "weight", label: "글자 굵기", default: 600,
    choices: [{ value: 400, label: "보통" }, { value: 600, label: "중간" }, { value: 700, label: "굵게" }],
  },
  { kind: "switch", key: "badge", label: "상태 배지", default: true },
  { kind: "switch", key: "paidIcon", label: "입금 아이콘", default: true },
  { kind: "switch", key: "grade", label: "등급 표시", default: true },
  { kind: "switch", key: "htmlTable", label: "기본 HTML", default: false },
];

const STATUSES = ["대기", "진행", "완료", "취소"];

// ── 칸이 그리는 내용 — 정의의 cell.render ──

const STATUS_COLOR = { 대기: "#565f6c", 진행: "#0966a0", 완료: "#197348", 취소: "#b12c3b" } as const;

const statusBadge = ({ row }: { row: OrderRow }) => (
  <span style={{ backgroundColor: STATUS_COLOR[row.status as OrderStatus], color: "white", borderRadius: 12, padding: "2px 10px", fontWeight: 600 }}>
    {row.status}
  </span>
);

const paidIcon = ({ row }: { row: OrderRow }) => (
  <svg role="img" aria-label={row.paid ? "입금" : "미입금"} width="18" height="18" viewBox="0 0 20 20"
    style={{ verticalAlign: "middle" }} stroke={row.paid ? "light-dark(#197348, #6cd8a6)" : "currentColor"} strokeWidth="2" fill="none">
    <circle cx="10" cy="10" r="9" />
    <path d={row.paid ? "M5 10l3 3 7-7" : "M10 4v6l4 2"} />
  </svg>
);

const GRADE_COLOR = { VIP: "light-dark(#7c3bae, #d4a6ff)", GOLD: "light-dark(#945200, #ffbf60)", NORMAL: "GrayText" } as const;

const customerWithGrade = ({ row }: { row: OrderRow }) => (
  <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
    <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: GRADE_COLOR[row.customer.grade] }} />
    <span>{row.customer.name}</span>
    {row.customer.grade !== "NORMAL" && (
      <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 0.5, color: GRADE_COLOR[row.customer.grade] }}>
        {row.customer.grade}
      </span>
    )}
  </span>
);

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "text", key: "customer.name", header: "고객", size: 150, filter: false, cell: opts.grade ? { render: customerWithGrade } : undefined },
    { type: "text", key: "status", header: "상태", options: STATUSES, filter: "multiSelect", cell: opts.badge ? { render: statusBadge } : undefined },
    { type: "number", key: "amount", header: "금액", size: 180, align: opts.align, cell: { format: { currency: "KRW" } } },
    { type: "boolean", key: "paid", header: "입금", size: 80, cell: opts.paidIcon ? { render: paidIcon } : undefined },
  ]), [opts.align, opts.badge, opts.grade, opts.paidIcon]);
  const table = useKokoTable({
    ...source,
    columns,
    initial: { pageSize: 10 },
  });
  // 서버와 클라이언트 모두 현재 쪽의 행만 비교한다.
  const max = Math.max(1, ...table.rows.map((row) => row.amount));
  const styles: RendererStyles = {
    cell: ({ columnId, original }) => {
      if (columnId !== "amount") return;
      const ratio = (original as OrderRow).amount / max;
      const pct = Math.round(ratio * 100);
      return {
        style: {
          fontVariantNumeric: "tabular-nums",
          fontWeight: opts.weight,
          textAlign: opts.align,
          ...(opts.amount === "heat" ? {
            backgroundColor: `hsla(${Math.round(130 - 130 * ratio)}, 75%, 50%, ${0.1 + 0.3 * ratio})`,
          } : {}),
          ...(opts.amount === "bar" ? {
            backgroundImage: `linear-gradient(90deg, #3b82f652 ${pct}%, #3b82f60d ${pct}%)`,
            backgroundRepeat: "no-repeat",
            backgroundSize: "calc(100% - 12px) 62%",
            backgroundPosition: "6px center",
          } : {}),
        },
      };
    },
  };
  return opts.htmlTable ? <HtmlTable table={table} styles={styles} /> : <KokoTable table={table} styles={styles} />;
}
