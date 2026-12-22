import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "숫자 NULL 찾기",
  try: "예제의 주문에는 모두 금액이 있어서 결과가 비어 있습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "operator", label: "처음 조건", default: "isEmpty", remount: true, resetConditions: true,
    choices: [{ value: "isEmpty", label: "비어 있음" }, { value: "equals", label: "0과 같음" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "number", key: "amount", header: "금액", filter: { operators: ["isEmpty", "equals", "betweenInclusive"], defaultOperator: opts.operator, defaultValue: opts.operator === "isEmpty" ? true : 0 } },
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
