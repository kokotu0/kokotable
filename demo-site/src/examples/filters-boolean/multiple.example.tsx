import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, MultiSelectFilterInput, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "참거짓 여러 상태를 OR로",
  try: "‘참’과 ‘거짓’을 모두 골라 둔 상태입니다. 입금에서 ‘참’을 빼면 입금하지 않은 주문만 남습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "withEmpty", label: "(비어 있음)도 고르기", default: false, remount: true, resetConditions: true },
];

const paidColumns = (withEmpty: boolean) => defineColumns<OrderRow>([
  { type: "boolean", key: "paid", header: "입금", filter: { operators: ["equals"], defaultValue: withEmpty ? ["true", "false", "EMPTY"] : ["true", "false"], render: (field) => <MultiSelectFilterInput field={field} /> } },
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "number", key: "amount", header: "금액", filter: false },
  { type: "date", key: "ordered_at", header: "주문일", filter: false },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => paidColumns(opts.withEmpty), [opts.withEmpty]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
