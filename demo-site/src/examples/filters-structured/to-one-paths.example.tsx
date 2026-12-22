import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "주문에 연결된 고객으로 거르기 — 점으로 이은 열",
  try: "‘처음 고객 등급’을 ‘VIP’로 바꾸세요. VIP 고객의 주문만 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "grade",
    label: "처음 고객 등급",
    default: "",
    remount: true,
    resetConditions: true,
    choices: [
      { value: "", label: "전체" },
      { value: "VIP", label: "VIP" },
      { value: "GOLD", label: "GOLD" },
      { value: "NORMAL", label: "NORMAL" },
    ],
  },
];

// 고객은 행마다 하나라 자식 목록이 아니다 — relation 열이 아니라 점 경로 열로 거른다
const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "text", key: "customer.grade", header: "고객 등급", options: ["VIP", "GOLD", "NORMAL"], filter: "multiSelect" },
  { type: "text", key: "customer.region", header: "지역" },
  { type: "number", key: "amount", header: "금액" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { filters: opts.grade ? { "customer.grade": [opts.grade] } : {} },
  });
  return <KokoTable table={table} />;
}
