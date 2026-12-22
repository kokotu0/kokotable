import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "양끝 날짜 포함 — betweenInclusive",
  try: "‘양끝 날짜’를 ‘제외’로 바꾸세요. 3월 1일과 31일의 주문이 빠집니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "bounds", label: "양끝 날짜", default: "betweenInclusive", remount: true, resetConditions: true,
    choices: [{ value: "betweenInclusive", label: "포함" }, { value: "between", label: "제외" }],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "date", key: "ordered_at", header: "주문일", filter: { operators: ["betweenInclusive", "between"], defaultValue: ["2026-03-01", "2026-03-31"] } },
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "number", key: "amount", header: "금액", filter: false },
  { type: "text", key: "memo", header: "메모", filter: false },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { operators: { ordered_at: opts.bounds } },
  });
  return <KokoTable table={table} />;
}
