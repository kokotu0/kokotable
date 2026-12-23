import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "어느 백엔드든 같은 요청 본문 — TableRequest",
  try: "'고객별 묶기'를 켜세요. 요청에 grouping이 더해지고, 응답이 주문 대신 고객별 그룹으로 바뀝니다.",
  modes: ["server"],
  backendOnly: true,
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "byCustomer", label: "고객별 묶기", default: false, remount: true },
];

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "customer.name", group: true, header: "고객" },
  { type: "text", key: "status", group: true, header: "상태", align: "center", options: STATUS, filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액", agg: ["sum", "avg"] },
  { type: "date", key: "ordered_at", group: true, header: "주문일" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    features: { group: true },
    ...source,
    columns,
    initial: {
      groupBy: opts.byCustomer ? ["customer.name"] : [],
      filters: { status: ["완료", "진행"], amount: [1000, null] },
      operators: { amount: "betweenInclusive" },
      sort: "-amount",
      pageSize: 10,
    },
  });
  return <KokoTable table={table} />;
}
