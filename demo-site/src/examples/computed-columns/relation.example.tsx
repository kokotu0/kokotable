import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "여러 필드를 합친 열 — 고객 이름과 등급",
  try: "'고객 표시' 헤더를 눌러 정렬한 뒤 '등급 먼저 표시'를 켜 보세요. 이름순이던 주문이 등급순으로 바뀝니다.",
  modes: ["client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "gradeFirst", label: "등급 먼저 표시", default: false, remount: true },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 210 },
    { type: "text", key: "customer.name", group: true, header: "고객 이름" },
    { type: "text", key: "customer.grade", group: true, header: "등급" },
    // 행에 없는 값 — value 가 필터 · 정렬 · 묶기에 쓰인다
    {
      type: "text", id: "customerLabel", group: true, header: "고객 표시",
      value: (row) => opts.gradeFirst ? `${row.customer.grade} (${row.customer.name})` : `${row.customer.name} (${row.customer.grade})`,
    },
    { type: "number", key: "amount", header: "주문 금액", agg: "sum" },
  ]), [opts.gradeFirst]);
  const table = useKokoTable({
    features: { group: true },
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
