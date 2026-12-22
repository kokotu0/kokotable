import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "이하 — lessThanOrEqualTo",
  try: "‘경계’를 ‘미만’으로 바꾸세요. 금액이 정확히 100,000원인 주문 4건이 빠집니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "operator", label: "경계", default: "lessThanOrEqualTo", remount: true, resetConditions: true,
    choices: [{ value: "lessThanOrEqualTo", label: "이하" }, { value: "lessThan", label: "미만" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "number", key: "amount", header: "금액", filter: { operators: ["equals", "notEquals", "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo"], defaultOperator: opts.operator, defaultValue: 100000 } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
    { type: "text", key: "memo", header: "메모", filter: false },
  ]), [opts.operator]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
