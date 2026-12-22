import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow, OrderStatus } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "정렬 — 여러 열로 정렬하기",
  try: "고객 헤더의 ⋯에서 오름차순 정렬 추가를 고르세요. 상태와 금액 다음에 고객이 세 번째 기준으로 더해집니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "secondary",
    label: "상태 다음 정렬",
    default: "amount",
    remount: true,
    resetConditions: true,
    choices: [
      { value: "amount", label: "금액" },
      { value: "ordered_at", label: "주문일" },
    ],
  },
  { kind: "switch", key: "desc", label: "두 번째 기준 내림차순", default: true, remount: true, resetConditions: true },
];

const STATUSES = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태", options: STATUSES },
  { type: "text", key: "customer.name", header: "고객" },
  // 금액은 큰 것부터 보는 일이 많아 첫 누름을 내림차순으로
  { type: "number", key: "amount", header: "금액", sort: { descFirst: true }, cell: { format: { currency: "KRW" } } },
  { type: "date", key: "ordered_at", header: "주문일" },
  // 자유 글은 정렬해도 뜻이 없어 끈다
  { type: "text", key: "memo", header: "메모", sort: false, cell: { ellipsis: true } },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { sort: ["status", opts.desc ? `-${opts.secondary}` : opts.secondary] },
  });
  return <KokoTable table={table} />;
}
