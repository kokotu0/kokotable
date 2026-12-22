import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "전역 검색과 열 필터",
  try: "‘처음 전역 검색어’를 ‘선물’로 바꾸고 주문번호에 ‘ORD-202603’을 넣으세요. 두 조건에 모두 맞는 주문만 남습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "keyword", label: "처음 전역 검색어", default: "", remount: true, resetConditions: true,
    choices: [{ value: "", label: "없음" }, { value: "선물", label: "선물" }, { value: "배송 ∨ 선물", label: "배송 ∨ 선물" }],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: { operators: ["startsWith", "contains"] } },
  { type: "number", key: "amount", header: "금액", filter: false },
  { type: "date", key: "ordered_at", header: "주문일", filter: false },
  { type: "text", key: "memo", header: "메모", filter: false },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    searchIn: ["order_no", "customer.name", "memo", "status", "channel", "items.product.name"],
    initial: { search: opts.keyword },
  });
  return <KokoTable table={table} />;
}
