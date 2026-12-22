import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "참 — equals",
  try: "입금한 주문만 나옵니다. ‘처음 입금 조건’을 ‘미입금’으로 바꾸면 입금하지 않은 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "paid", label: "처음 입금 조건", default: "true", remount: true, resetConditions: true,
    choices: [{ value: "true", label: "입금" }, { value: "false", label: "미입금" }],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "boolean", key: "paid", header: "입금", filter: { operators: ["equals"] } },
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "number", key: "amount", header: "금액", filter: false },
  { type: "date", key: "ordered_at", header: "주문일", filter: false },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { filters: { paid: opts.paid } },
  });
  return <KokoTable table={table} />;
}
