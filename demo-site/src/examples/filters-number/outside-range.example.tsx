import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "범위 밖 — outsideRange",
  try: "‘범위’를 ‘범위 안’으로 바꾸세요. 지금 보이는 주문은 모두 사라지고 나머지 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "operator", label: "범위", default: "outsideRange", remount: true, resetConditions: true,
    choices: [{ value: "outsideRange", label: "범위 밖" }, { value: "betweenInclusive", label: "범위 안" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "number", key: "amount", header: "금액", filter: { operators: ["betweenInclusive", "between", "outsideRange"], defaultOperator: opts.operator, defaultValue: [100000, 500000] } },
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
