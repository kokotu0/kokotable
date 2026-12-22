import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "열 정의는 그대로 — rows를 넘기면 클라이언트, getRows를 넘기면 서버",
  try: "상단 데모 설정에서 데이터 모드를 바꿔 보세요. 열 정의와 화면은 그대로이고, 행을 거르고 정렬하는 곳만 바뀝니다.",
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

// 열 · 행 · 검색 기본값은 두 모드가 같다
const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "text", key: "customer.grade", header: "고객 등급", options: GRADES, filter: "multiSelect" },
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
