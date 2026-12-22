import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "적용한 조건을 문장으로 보기 — 이름, 범위, 즉시 적용 항목",
  try: "'적용 조건'을 눌러 등급이 '우수, 골드'로 나오는지 보세요. '등급을 한글로 표시'를 끄면 'VIP, GOLD'로 바뀝니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "gradeLabels", label: "등급을 한글로 표시", default: true },
];

// 저장값과 라벨이 다르면 칸 · 필터 · 적용 조건 모두 라벨을 보인다
const GRADE = [
  { value: "VIP", label: "우수" },
  { value: "GOLD", label: "골드" },
  { value: "NORMAL", label: "일반" },
] as const;

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200 },
    {
      type: "text",
      key: "customer.grade",
      header: "등급",
      options: opts.gradeLabels ? GRADE : ["VIP", "GOLD", "NORMAL"],
      filter: "multiSelect",
    },
    { type: "number", key: "amount", header: "금액" },
    { type: "date", key: "ordered_at", header: "주문일" },
  ]), [opts.gradeLabels]);
  const table = useKokoTable({
    ...source,
    columns,
    initial: { filters: { "customer.grade": ["VIP", "GOLD"], amount: [1_000_000, null] } },
  });
  return <KokoTable table={table} />;
}
