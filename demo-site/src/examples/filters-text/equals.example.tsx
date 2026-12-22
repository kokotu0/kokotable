import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "정확히 일치 — equals",
  try: "‘처음 값’을 ‘vip’로 바꾸세요. 대소문자가 달라서 결과가 비게 됩니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "value", label: "처음 값", default: "VIP", remount: true, resetConditions: true,
    choices: [{ value: "VIP", label: "VIP" }, { value: "vip", label: "vip" }, { value: "VI", label: "VI" }, { value: " VIP ", label: "앞뒤 공백 VIP" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "customer.grade", header: "고객 등급", filter: { operators: ["equals", "contains", "fuzzy"], defaultValue: opts.value } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
  ]), [opts.value]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
