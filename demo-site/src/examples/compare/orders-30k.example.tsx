import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "같은 표를 두 모드로 — 클라이언트와 서버",
  try: "클라이언트 표를 열고 두 표에서 금액 헤더를 누르세요. 요약 표의 요청 수는 서버에서만 늘어납니다.",
  modes: ["client", "server"],
  resource: "orders",
  compare: true,
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "pageSize", label: "한 페이지 행 수", default: 10, remount: true,
    choices: [{ value: 10, label: "10" }, { value: 50, label: "50" }, { value: 100, label: "100" }],
    hint: "바꾸면 두 표 모두 처음 조건으로 돌아갑니다.",
  },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "customer.grade", header: "등급", size: 90, options: ["VIP", "GOLD", "NORMAL"], filter: "multiSelect" },
  { type: "text", key: "status", header: "상태", align: "center", size: 90, options: ["대기", "진행", "완료", "취소"], filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액", size: 110, agg: "sum" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { pageSize: opts.pageSize, sort: "-order_no" },
  });
  return <KokoTable table={table} />;
}
