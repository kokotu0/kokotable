import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "최소 예제 — 열 네 개, 나머지는 기본값",
  try: "필터에서 고객 이름을 넣으면 그 고객의 주문만 남습니다. '정렬'을 끄면 열 헤더를 눌러도 순서가 바뀌지 않습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "sorting", label: "정렬", default: true },
  {
    kind: "radio",
    key: "pageSize",
    label: "페이지 크기",
    default: 10,
    remount: true,
    choices: [
      { value: 10, label: "10" },
      { value: 25, label: "25" },
      { value: 50, label: "50" },
    ],
  },
  { kind: "switch", key: "filters", label: "필터 구역", default: true },
];


const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { pageSize: opts.pageSize },
    // 끄면 그 도구가 화면에서 빠진다 — 필터를 끄면 필터 구역째
    features: { sort: opts.sorting, filters: opts.filters },
  });
  return <KokoTable table={table} />;
}
