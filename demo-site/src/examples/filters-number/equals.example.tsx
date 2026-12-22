import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "같음 — equals",
  try: "수량이 3개인 주문만 나옵니다. 연산자를 ‘이상’으로 바꾸면 3개보다 많은 주문도 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "value", label: "처음 수량", default: 3, remount: true, resetConditions: true,
    choices: [{ value: 3, label: "3" }, { value: 1, label: "1" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "number", key: "quantity", header: "수량", filter: { operators: ["equals", "notEquals", "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo"], defaultValue: opts.value } },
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
