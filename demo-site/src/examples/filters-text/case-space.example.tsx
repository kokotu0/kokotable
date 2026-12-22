import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "대소문자와 공백",
  try: "소문자 ‘ord-’로 찾아도 주문이 나옵니다. 연산자를 ‘같음’으로 바꾸면 주문번호 전체가 같아야 하므로 결과가 비게 됩니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "value", label: "처음 주문번호 값", default: "ord-", remount: true, resetConditions: true,
    choices: [{ value: "ord-", label: "ord-" }, { value: "ORD-", label: "ORD-" }, { value: " ORD-", label: "앞 공백 + ORD-" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: { operators: ["contains", "equals", "fuzzy", "startsWith"], defaultValue: opts.value } },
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
