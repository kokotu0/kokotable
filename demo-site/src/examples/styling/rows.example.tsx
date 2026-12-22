import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { HtmlTable, type RendererStyles } from "kokotable/renderers/core";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "행 스타일 — 주문에 따라 배경색 바꾸기",
  try: "'조건 색'에서 '금액'을 고르고 '강조 기준'을 낮추세요. 색이 들어간 주문이 늘어납니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "tone",
    label: "조건 색",
    default: "priority",
    choices: [
      { value: "priority", label: "취소 · VIP" },
      { value: "none", label: "없음" },
      { value: "status", label: "상태" },
      { value: "grade", label: "등급" },
      { value: "amount", label: "금액" },
    ],
    hint: "같은 조건으로 행에 배경색을 넣습니다.",
  },
  {
    kind: "number", key: "threshold", label: "강조 기준", default: 1000000,
    min: 0, max: 3000000, step: 100000, unit: "원", when: (v) => v.tone === "amount",
  },
  {
    kind: "radio", key: "color", label: "강조 색", default: "error", when: (v) => v.tone === "amount",
    choices: [{ value: "error", label: "빨강" }, { value: "info", label: "파랑" }, { value: "secondary", label: "보라" }],
  },
  { kind: "switch", key: "hover", label: "마우스를 올린 행 강조", default: true },
  { kind: "switch", key: "selected", label: "선택 색", default: true, hint: "고른 행(.koko-selected)의 바탕을 바꾼다" },
  { kind: "switch", key: "htmlTable", label: "기본 HTML", default: false },
];

const STATUSES = ["대기", "진행", "완료", "취소"];
const GRADES = ["VIP", "GOLD", "NORMAL"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "text", key: "customer.name", header: "고객", filter: false },
  { type: "text", key: "customer.grade", header: "등급", options: GRADES, filter: "multiSelect", props: { filterLabel: "등급 (선택)" } },
  { type: "text", key: "status", header: "상태", options: STATUSES, filter: "multiSelect", props: { filterLabel: "상태 (선택)" } },
  { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } }, filter: false },
  { type: "date", key: "ordered_at", header: "주문일", filter: false },
]);

function toneOf(row: OrderRow, by: string, threshold: number, color: string) {
  if (by === "priority") return [row.status === "취소" && "cancel", row.customer.grade === "VIP" && "vip"].filter(Boolean).join(" ");
  if (by === "status") return ({ 대기: "", 진행: "info", 완료: "success", 취소: "cancel" })[row.status];
  if (by === "grade") return ({ VIP: "vip", GOLD: "gold", NORMAL: "" })[row.customer.grade];
  if (by === "amount" && row.amount >= threshold) return `amount ${color}`;
  return "";
}

const rowCss = `
.order-row.info { --band: #0284c7; }
.order-row.success { --band: #059669; }
.order-row.vip, .order-row.secondary { --band: #a855f7; }
.order-row.gold { --band: #d97706; }
.order-row.error { --band: #ef4444; }
.order-row.cancel > td { text-decoration: line-through; }
.order-row.amount > td { font-weight: 700; }
.order-row.highlight:hover { --band: #3b82f6; }
.order-row.chosen, .order-row.chosen:hover { --band: #f59e0b; --strength: 28%; }
.order-row.chosen > td { font-weight: 600; }
tr.koko-row.order-row:is(.info, .success, .vip, .gold, .amount, .highlight:hover, .chosen) {
  background-color: color-mix(in srgb, var(--band) var(--strength, 16%), transparent);
}
.order-row > td:first-child { box-shadow: inset 4px 0 0 var(--band, transparent); }
`;

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    select: { multi: true, onRowClick: true },
    initial: { pageSize: 10 },
  });
  const styles: RendererStyles = {
    row: ({ original, selected }) => {
      const tone = toneOf(original as OrderRow, opts.tone, opts.threshold, opts.color);
      return {
        className: ["order-row", tone, opts.hover && "highlight", opts.selected && selected && "chosen"].filter(Boolean).join(" "),
      };
    },
  };
  return (
    <>
      <style>{rowCss}</style>
      {opts.htmlTable ? <HtmlTable table={table} styles={styles} /> : <KokoTable table={table} styles={styles} />}
    </>
  );
}
