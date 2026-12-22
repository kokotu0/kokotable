import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { HtmlTable, type RendererStyles } from "kokotable/renderers/core";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "열 스타일 — 헤더 색, 고정 열, 숫자 맞춤, 강조",
  try: "표를 가로로 밀어 보세요. 주문번호와 고객은 왼쪽에, 금액은 오른쪽에 남습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "headerColor", label: "헤더 색", default: true, hint: "styles.headerCell에서 열 ID로 색을 구분합니다." },
  { kind: "switch", key: "pin", label: "고정 열", default: true, remount: true, hint: "열의 pin 은 표를 처음 열 때 읽어 표를 새로 띄운다" },
  { kind: "switch", key: "numeric", label: "숫자 맞춤", default: true, hint: "숫자 열 오른쪽 정렬 · 자릿수 너비 고정" },
  { kind: "switch", key: "accent", label: "금액 열 강조", default: true },
  {
    kind: "radio", key: "color", label: "강조 색", default: "success", when: (v) => !!v.accent,
    choices: [{ value: "success", label: "초록" }, { value: "info", label: "파랑" }, { value: "secondary", label: "보라" }],
  },
  {
    kind: "radio", key: "weight", label: "글자 굵기", default: 700, when: (v) => !!v.accent,
    choices: [{ value: 400, label: "보통" }, { value: 600, label: "중간" }, { value: 700, label: "굵게" }],
  },
  { kind: "switch", key: "htmlTable", label: "기본 HTML", default: false },
];

const STATUSES = ["대기", "진행", "완료", "취소"];

const GROUP_OF: Record<string, "info" | "secondary" | "success"> = {
  order_no: "info", "customer.name": "info", "customer.grade": "info", "customer.region": "info",
  status: "secondary", channel: "secondary", ordered_at: "secondary",
  quantity: "success", amount: "success",
};

const COLORS: Record<string, string> = {
  info: "light-dark(#065985, #7dd3fc)",
  secondary: "light-dark(#6b21a8, #d8b4fe)",
  success: "light-dark(#065f46, #6ee7b7)",
};

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false, pin: opts.pin ? "left" : undefined },
    { type: "text", key: "customer.name", header: "고객", size: 110, filter: false, pin: opts.pin ? "left" : undefined },
    { type: "text", key: "customer.grade", header: "등급", size: 100, filter: false },
    { type: "text", key: "customer.region", header: "지역", size: 140, filter: false },
    { type: "text", key: "status", header: "상태", size: 100, options: STATUSES, filter: "multiSelect" },
    { type: "text", key: "channel", header: "채널", size: 100, filter: false },
    { type: "date", key: "ordered_at", header: "주문일", size: 130, filter: false },
    { type: "number", key: "quantity", header: "수량", size: 90, align: opts.numeric ? "right" : "left", cell: { format: { unit: "개" } }, filter: false },
    { type: "number", key: "amount", header: "금액", size: 150, align: opts.numeric ? "right" : "left", cell: { format: { currency: "KRW" } }, filter: false, pin: opts.pin ? "right" : undefined },
  ]), [opts.numeric, opts.pin]);
  const table = useKokoTable({
    ...source,
    columns,
    rowNumbers: true,
    initial: { pageSize: 10 },
  });
  const styles: RendererStyles = {
    ...(opts.headerColor ? {
      headerCell: ({ columnId }) => {
        const group = columnId && GROUP_OF[columnId];
        if (!group) return;
        const color = COLORS[group];
        return {
          style: {
            color, fontWeight: 800, borderBottom: `2px solid ${color}`,
            backgroundColor: `color-mix(in srgb, ${color} 12%, light-dark(white, #111827))`,
          },
        };
      },
    } : {}),
    cell: ({ columnId, pinned }) => ({
      style: {
        ...(pinned ? { backgroundColor: "light-dark(#eff6ff, #172538)" } : {}),
        ...(opts.numeric && (columnId === "amount" || columnId === "quantity")
          ? { fontVariantNumeric: "tabular-nums", letterSpacing: 0.2 } : {}),
        ...(opts.accent && columnId === "amount" ? {
          fontWeight: opts.weight, color: COLORS[opts.color], borderLeft: "3px solid currentColor",
        } : {}),
      },
    }),
  };
  return opts.htmlTable ? <HtmlTable table={table} styles={styles} /> : <KokoTable table={table} styles={styles} />;
}
