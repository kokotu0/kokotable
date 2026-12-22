import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "서버 그룹핑 — 펼칠 때마다 보내는 groupExpansion",
  try: "‘완료’를 펼치고 그 안의 ‘온라인’을 펼치세요. 응답 탭의 내용이 그룹(groups.nodes)에서 주문(data)으로 바뀝니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "firstGroup", label: "묶는 순서", default: "status", remount: true,
    choices: [{ value: "status", label: "상태 → 채널" }, { value: "channel", label: "채널 → 상태" }],
  },
];

const STATUS = ["대기", "진행", "완료", "취소"];
const CHANNELS = ["온라인", "매장", "전화"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "status", group: true, header: "상태", align: "center", options: STATUS },
  { type: "text", key: "channel", group: true, header: "채널", options: CHANNELS },
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "customer.name", group: true, header: "고객" },
  { type: "date", key: "ordered_at", group: true, header: "주문일" },
  { type: "number", key: "amount", header: "금액", agg: ["sum", "avg"] },
]);

// 11월 한 달로 좁혀 시작한다 — 펼친 그룹은 그 안의 행을 모두 그리므로(클라이언트 모드)

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    features: { group: true },
    ...source,
    columns,
    initial: { groupBy: opts.firstGroup === "status" ? ["status", "channel"] : ["channel", "status"], filters: { ordered_at: ["2026-11-01", "2026-11-30"] }, pageSize: 10 },
  });
  return <KokoTable table={table} />;
}
