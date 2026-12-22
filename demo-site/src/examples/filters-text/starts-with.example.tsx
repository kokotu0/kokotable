import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "시작하는 글자 — startsWith",
  try: "2026년 3월에 만든 주문번호만 나옵니다. ‘처음 값’을 ‘앞 공백 + ORD-202603’으로 바꾸면 공백까지 비교하므로 결과가 비게 됩니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "value", label: "처음 값", default: "ORD-202603", remount: true, resetConditions: true,
    choices: [{ value: "ORD-202603", label: "ORD-202603" }, { value: "ord-202603", label: "ord-202603" }, { value: " ORD-202603", label: "앞 공백 + ORD-202603" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: { operators: ["startsWith", "contains", "fuzzy", "equals"], defaultValue: opts.value } },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
    { type: "text", key: "memo", header: "메모", filter: false },
  ]), [opts.value]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
