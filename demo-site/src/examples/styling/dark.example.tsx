import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { HtmlTable, type RendererStyles } from "kokotable/renderers/core";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "다크 테마 — 표에만 적용하는 색과 모서리",
  try: "'다크'를 끄면 이 표만 밝아집니다. 행을 고르고 '강조 색'을 바꾸면 고른 행과 금액의 색이 바뀝니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "dark", label: "다크", default: true },
  {
    kind: "radio",
    key: "accent",
    label: "강조 색",
    default: "#8b5cf6",
    choices: [
      { value: "#8b5cf6", label: "보라" },
      { value: "#14b8a6", label: "청록" },
      { value: "#f59e0b", label: "호박" },
      { value: "#ec4899", label: "분홍" },
    ],
  },
  { kind: "number", key: "radius", label: "모서리", default: 12, min: 0, max: 20, step: 2, unit: "px" },
  { kind: "switch", key: "htmlTable", label: "기본 HTML", default: false },
];

const STATUSES = ["대기", "진행", "완료", "취소"];
const STATUS_COLOR = {
  대기: "light-dark(#92400e, #fbbf24)", 진행: "light-dark(#075985, #7dd3fc)",
  완료: "light-dark(#065f46, #6ee7b7)", 취소: "inherit",
};
const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "text", key: "customer.name", header: "고객", filter: false },
  {
    type: "text",
    key: "status",
    header: "상태",
    options: STATUSES,
    filter: "multiSelect",
    cell: { render: ({ row }) => (
      <span style={{ color: STATUS_COLOR[row.status], border: "1px solid", borderRadius: 12, padding: "1px 8px" }}>
        {row.status}
      </span>
    ) },
  },
  { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } }, filter: false },
  { type: "date", key: "ordered_at", header: "주문일", filter: false },
]);

const themeCss = `
.order-theme {
  --paper: light-dark(#fff, #111833);
  --ink: light-dark(#172033, #f3f4ff);
  --line: light-dark(#cbd5e1, #475569);
  color: var(--ink);
  background-color: var(--paper);
  padding: 12px;
}
/* 화면 키트가 정한 색 이름을 표 안에서만 바꾼다. 버튼 · 입력칸 · 필터가 함께 따라온다 */
.order-theme :is(.koko-root, .koko-root *) {
  --background: var(--paper);
  --foreground: var(--ink);
  --muted: color-mix(in srgb, var(--ink) 8%, var(--paper));
  --muted-foreground: color-mix(in srgb, var(--ink) 70%, var(--paper));
  --border: var(--line);
  --input: var(--line);
  /* Mantine 은 이름이 다르다 */
  --input-bg: var(--paper);
  --input-color: var(--ink);
  --mantine-primary-color-light: color-mix(in srgb, var(--accent) 24%, transparent);
  border-color: var(--line);
}
.order-theme :is(.koko-root, .koko-table, .koko-header-cell, .koko-toolbar, .koko-filter, .koko-pagination) {
  color: var(--ink);
  background-color: var(--paper);
}
.order-theme :is(.koko-header-cell, .koko-toolbar, .koko-filter, .koko-pagination) :is(button, label, input, p, svg, [role="combobox"]) {
  color: inherit;
}
.order-theme tr.koko-row:hover { background-color: color-mix(in srgb, var(--accent) 10%, transparent); }
.order-theme tr.koko-row.koko-selected { background-color: color-mix(in srgb, var(--accent) 24%, transparent); }
.order-theme tr.koko-selected > td:first-child { box-shadow: inset 3px 0 0 var(--accent); }
`;

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    rowNumbers: true,
    select: { multi: true, onRowClick: true },
    initial: { pageSize: 10 },
  });
  const styles: RendererStyles = {
    table: { style: { border: "1px solid var(--line)", borderRadius: opts.radius } },
    headerCell: { style: { fontWeight: 700, letterSpacing: 0.6 } },
    cell: ({ columnId }) => ({
      style: {
        color: columnId === "amount" ? "color-mix(in srgb, var(--accent) 45%, var(--ink))" : "var(--ink)",
        fontWeight: columnId === "amount" ? 700 : 400,
        borderColor: "var(--line)",
      },
    }),
  };
  return (
    <div className="order-theme" style={{ colorScheme: opts.dark ? "dark" : "light", borderRadius: opts.radius, ...{ "--accent": opts.accent } }}>
      <style>{themeCss}</style>
      {opts.htmlTable ? <HtmlTable table={table} styles={styles} /> : <KokoTable table={table} styles={styles} />}
    </div>
  );
}
