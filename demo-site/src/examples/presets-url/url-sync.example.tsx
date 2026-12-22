import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "URL 동기화 — 지금 조건을 주소에 담기",
  try: "고객 이름을 입력하면 주소창의 orders_tp 값이 바뀝니다. 이 주소를 새 탭에서 열면 같은 결과가 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
  features: ["presets"],
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "history", label: "표의 실행 취소 기록", default: false, remount: true },
];

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태", options: STATUS },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    key: "presets-url-sync",
    columns,
    history: opts.history,
    urlSync: { paramKey: "orders_tp" },
  });
  return <KokoTable table={table} />;
}
