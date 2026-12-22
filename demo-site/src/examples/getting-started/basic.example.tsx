import { defineColumns } from "kokotable";
import { useKokoTable } from "kokotable/table";
import { OrderBadge, OrderScreen } from "../_shared/orderStatus";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "주문 3만 건을 거르고 정렬하기",
  try: "상태에서 완료를 고르세요. 완료된 주문만 남습니다. 데이터 모드를 서버로 바꿔도 같은 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "pageSize", label: "페이지 크기", default: 10, remount: true,
    choices: [{ value: 10, label: "10" }, { value: 20, label: "20" }, { value: 50, label: "50" }],
    hint: "처음 페이지 크기(initial.pageSize)는 표를 열 때만 읽어 표를 새로 띄웁니다.",
  },
];

// 본문 '2. 클라이언트 모드' 의 열 다섯 그대로
const STATUSES = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "text", key: "status", header: "상태", cell: { render: ({ row }) => <OrderBadge value={row.status} /> }, options: STATUSES, filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

// 본문의 표와 같고, 모드에 따라 data 만 다르다(행 배열 · 백엔드 주소)
export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { pageSize: opts.pageSize },
  });
  return <OrderScreen table={table} />;
}
