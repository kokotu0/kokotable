import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "이상 — greaterThanOrEqualTo",
  try: "‘기준 금액’을 ‘500,000원’으로 바꾸세요. 고액 주문만 남습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "value", label: "기준 금액", default: 100000, remount: true, resetConditions: true,
    choices: [{ value: 100000, label: "100,000원" }, { value: 500000, label: "500,000원" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "number", key: "amount", header: "금액", filter: { operators: ["equals", "notEquals", "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo"], defaultOperator: "greaterThanOrEqualTo", defaultValue: opts.value } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
    { type: "text", key: "memo", header: "메모", filter: false },
  ]), [opts.value]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
