import { defineColumns } from "kokotable";
import { useKokoTable } from "kokotable/table";
import { VirtualKokoTable } from "kokotable/table/virtual";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "가상화 — 한 페이지에 수천 행",
  try: "‘한 페이지 행 수’를 5,000으로 바꾸고 빠르게 스크롤하세요. 5,000행이 끊기지 않고 이어집니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "pageSize",
    label: "한 페이지 행 수",
    default: 1000,
    remount: true,
    choices: [
      { value: 100, label: "100" },
      { value: 1000, label: "1,000" },
      { value: 5000, label: "5,000" },
    ],
  },
  { kind: "number", key: "overscan", label: "앞뒤에 더 그릴 행", default: 10, min: 1, max: 30, unit: "행" },
  { kind: "number", key: "height", label: "표 높이", default: 480, min: 240, max: 720, step: 60, unit: "px" },
  { kind: "switch", key: "columns", label: "열 가상화", default: false, remount: true, hint: "고정하지 않은 가운데 열만" },
];


// 열 가상화는 폭을 재지 않고 size 를 믿는다 — 열마다 폭을 준다
const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200, pin: "left" },
  { type: "text", key: "customer.name", header: "고객", size: 110 },
  { type: "text", key: "customer.grade", header: "등급", size: 100 },
  { type: "text", key: "customer.region", header: "지역", size: 100 },
  { type: "text", key: "status", header: "상태", size: 90 },
  { type: "text", key: "channel", header: "채널", size: 90 },
  { type: "date", key: "ordered_at", header: "주문일", withTime: true, size: 160 },
  { type: "number", key: "quantity", header: "수량", size: 90 },
  { type: "boolean", key: "paid", header: "입금", size: 90 },
  { type: "text", key: "memo", header: "메모", size: 220, cell: { ellipsis: true } },
  { type: "number", key: "amount", header: "금액", size: 130 },
]);

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    rowNumbers: true,
    initial: { pageSize: opts.pageSize },
  });
  // KokoTable 과 props 가 같고 본문만 보이는 줄만 그린다(@tanstack/react-virtual 필요)
  return (
    <VirtualKokoTable table={table} maxHeight={opts.height} overscan={opts.overscan} virtualizeColumns={opts.columns}
      paginationProps={{ pageSizeOptions: [100, 1000, 5000] }} />
  );
}
