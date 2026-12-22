import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "페이지 크기, 페이지 번호, 전체 건수",
  try: "다음 페이지로 넘기고 요청 탭을 보세요. pageIndex가 1로 바뀌고, 첫 행의 번호는 16입니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "pageSize", label: "처음 페이지 크기", default: 15, remount: true,
    choices: [{ value: 15, label: "15" }, { value: 30, label: "30" }, { value: 50, label: "50" }],
  },
];


const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일", withTime: true, size: 170 },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    rowNumbers: true,
    initial: { pageSize: opts.pageSize },
  });
  return <KokoTable table={table} />;
}
