import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "화면의 조건이 요청, SQL, 응답이 되는 과정",
  try: "금액 헤더를 누르세요. 요청 탭의 sorting과 SQL 탭의 ORDER BY가 함께 바뀝니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "pageSize", label: "한 페이지 행 수", default: 10, remount: true,
    choices: [{ value: 10, label: "10" }, { value: 50, label: "50" }],
  },
];

const GRADES = ["VIP", "GOLD", "NORMAL"];
const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  // 점 경로는 응답 모델(OrderRow)의 관계 — 서버가 고객 표를 이어 거른다
  { type: "text", key: "customer.grade", header: "고객 등급", options: GRADES, filter: "multiSelect" },
  { type: "text", key: "status", header: "상태", options: STATUS, filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { pageSize: opts.pageSize },
  });
  return <KokoTable table={table} />;
}
