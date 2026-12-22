import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "필터가 많을 때 — 한 줄에 놓을 수와 요약 필터",
  try: "‘필터 배치’를 ‘최대 2개’로 바꾸세요. 한 줄에 놓이는 필터가 줄고 입력칸이 넓어집니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "grid", label: "필터 배치", default: "responsive",
    choices: [
      { value: "responsive", label: "너비에 따라 1~6개" },
      { value: "narrow", label: "최대 2개" },
    ],
  },
];


const STATUS = ["대기", "진행", "완료", "취소"];
const CHANNEL = ["온라인", "매장", "전화"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "text", key: "status", header: "상태", options: STATUS, filter: "multiSelect" },
  { type: "text", key: "channel", header: "채널", options: CHANNEL },
  // 금액과 날짜의 범위 입력이 좁은 칸을 넘지 않게 접어 둔다.
  { type: "number", key: "amount", header: "금액", filter: { layout: "compact" } },
  { type: "number", key: "quantity", header: "수량" },
  { type: "date", key: "ordered_at", header: "주문일", filter: { layout: "compact" } },
  { type: "text", key: "memo", header: "메모" },
  // 표에는 없고 필터로만
  { type: "text", key: "customer.region", header: "지역", hidden: "always" },
]);

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
  });
  return (
    <KokoTable table={table} filterProps={{
      gridCols: opts.grid === "responsive" ? { xs: 1, sm: 2, md: 3, lg: 4, xl: 6 } : { xs: 1, sm: 2, md: 2, lg: 2, xl: 2 },
    }} />
  );
}
