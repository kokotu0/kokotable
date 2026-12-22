import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "문자 코드의 범위 — 고른 두 값도 포함",
  try: "GOLD부터 VIP까지 찾으므로 그 사이의 NORMAL도 나옵니다. ‘경계 순서’를 ‘VIP → GOLD’로 바꾸면 결과가 비게 됩니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "order", label: "경계 순서", default: "asc", remount: true, resetConditions: true,
    choices: [{ value: "asc", label: "GOLD → VIP" }, { value: "desc", label: "VIP → GOLD" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "customer.grade", header: "고객 등급", options: ["GOLD", "NORMAL", "VIP"], filter: { operators: ["between"], defaultValue: opts.order === "asc" ? ["GOLD", "VIP"] : ["VIP", "GOLD"], variant: "multiSelect" } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
  ]), [opts.order]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
