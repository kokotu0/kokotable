import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "포함 — contains",
  try: "‘메모 일치 방식’을 ‘정확히’로 바꾸세요. 메모 전체가 ‘배송’인 주문은 없어서 결과가 비게 됩니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "match", label: "메모 일치 방식", default: "contains", remount: true, resetConditions: true,
    choices: [
      { value: "contains", label: "포함" }, { value: "fuzzy", label: "공백 무시" }, { value: "equals", label: "정확히" },
    ],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "memo", header: "메모", filter: { operators: ["contains", "fuzzy", "equals"], defaultValue: "배송" } },
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "number", key: "amount", header: "금액", filter: false },
  { type: "date", key: "ordered_at", header: "주문일", filter: false },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { operators: { memo: opts.match } },
  });
  return <KokoTable table={table} />;
}
