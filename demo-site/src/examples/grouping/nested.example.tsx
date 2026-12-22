import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "채널로 묶고 그 안을 고객 등급으로 묶기",
  try: "고객 등급부터 묶기를 켜세요. 바깥 그룹이 채널에서 고객 등급으로 바뀝니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "gradeFirst", label: "고객 등급부터 묶기", default: false, remount: true },
  { kind: "switch", key: "expanded", label: "처음부터 펼치기", default: true, remount: true },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "channel", group: true, header: "채널", options: ["온라인", "매장", "전화"] },
  { type: "text", key: "customer.grade", group: true, header: "고객 등급", options: ["VIP", "GOLD", "NORMAL"] },
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "customer.name", group: true, header: "고객" },
  { type: "date", key: "ordered_at", group: true, header: "주문일" },
  { type: "number", key: "amount", header: "금액", agg: ["sum", "avg"] },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    features: { group: true },
    ...source,
    columns,
    initial: {
      groupBy: opts.gradeFirst ? ["customer.grade", "channel"] : ["channel", "customer.grade"],
      expand: opts.expanded ? "all" : 0,
      // 하루로 좁혀 시작한다 — 클라이언트 모드는 처음부터 모든 행을 펼쳐 그리므로
      filters: { ordered_at: ["2026-11-30", "2026-11-30"] },
      pageSize: 10,
    },
  });
  // 묶인 열은 머리 · 본문에서 빼고 그룹 줄에만 둔다 — 단계 펼치기 아이콘은 그려지는 첫 데이터 열(주문번호) 머리에 붙는다
  return <KokoTable table={table} />;
}
