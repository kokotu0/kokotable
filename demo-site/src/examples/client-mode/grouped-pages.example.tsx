import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "그룹으로 묶으면 페이지는 맨 바깥 그룹의 수로 나눈다",
  try: "‘한 페이지의 지역 수’를 10으로 바꾸세요. 지역 17곳이 4페이지에서 2페이지로 줄고, 지역별 건수와 합계는 그대로입니다.",
  modes: ["client", "server"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "pageSize", label: "한 페이지의 지역 수", default: 5, remount: true,
    choices: [{ value: 5, label: "5" }, { value: 10, label: "10" }],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "customer.region", group: true, header: "고객 지역" },
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "customer.name", group: true, header: "고객" },
  { type: "date", key: "ordered_at", group: true, header: "주문일" },
  { type: "number", key: "amount", header: "금액", agg: "sum" },
]);

// 11월 한 달로 좁혀 시작한다 — 펼친 그룹은 그 안의 행을 모두 그리므로(클라이언트 모드)

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    features: { group: true },
    ...source,
    columns,
    initial: { groupBy: ["customer.region"], filters: { ordered_at: ["2026-11-01", "2026-11-30"] }, pageSize: opts.pageSize },
  });
  return <KokoTable table={table} />;
}
