import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "경계 포함 범위 — betweenInclusive",
  try: "‘금액 범위’를 ‘범위 밖’으로 바꾸세요. 10만 원 미만인 주문과 50만 원을 넘는 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "range", label: "금액 범위", default: "betweenInclusive", remount: true, resetConditions: true,
    choices: [
      { value: "betweenInclusive", label: "경계 포함" }, { value: "between", label: "경계 제외" },
      { value: "outsideRange", label: "범위 밖" },
    ],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "number", key: "amount", header: "금액", filter: { operators: ["betweenInclusive", "between", "outsideRange"], defaultValue: [100000, 500000] } },
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "date", key: "ordered_at", header: "주문일", filter: false },
  { type: "text", key: "memo", header: "메모", filter: false },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { operators: { amount: opts.range } },
  });
  return <KokoTable table={table} />;
}
