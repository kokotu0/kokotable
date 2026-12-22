import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "포함하지 않음 — notContains",
  try: "메모에 ‘배송’이 없는 주문입니다. ‘처음 연산자’를 ‘포함’으로 바꾸면 ‘배송’이 있는 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "operator", label: "처음 연산자", default: "notContains", remount: true, resetConditions: true,
    choices: [{ value: "notContains", label: "미포함" }, { value: "contains", label: "포함" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "memo", header: "메모", filter: { operators: ["notContains", "contains", "fuzzy", "equals"], defaultOperator: opts.operator, defaultValue: "배송" } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
  ]), [opts.operator]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
