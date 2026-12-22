import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "달력과 한쪽 범위",
  try: "입력칸 옆의 달력을 열고 날짜 두 개를 누르세요. 그 사이의 주문만 남습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "from", label: "시작일 3월 1일", default: true, remount: true, resetConditions: true },
  { kind: "switch", key: "to", label: "종료일 3월 31일", default: false, remount: true, resetConditions: true },
  {
    kind: "radio", key: "layout", label: "필터 입력칸", default: "inline",
    choices: [{ value: "inline", label: "바로 입력" }, { value: "compact", label: "요약 후 열기" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "date", key: "ordered_at", header: "주문일", filter: { operators: ["betweenInclusive", "between"], defaultValue: [opts.from ? "2026-03-01" : null, opts.to ? "2026-03-31" : null], layout: opts.layout } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "text", key: "memo", header: "메모", filter: false },
  ]), [opts.from, opts.layout, opts.to]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
