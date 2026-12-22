import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "30,000건을 상태로 묶기 — 서버는 그룹만 보낸다",
  try: "‘상태별 묶기’를 껐다 켜고 응답 탭을 보세요. 주문 10행 대신 상태별 건수와 금액 합계가 옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "byStatus", label: "상태별 묶기", default: true, remount: true },
];

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "status", group: true, header: "상태", align: "center", options: STATUS },
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "customer.name", group: true, header: "고객" },
  { type: "date", key: "ordered_at", group: true, header: "주문일" },
  { type: "number", key: "amount", header: "금액", agg: "sum" },   // 그룹 줄에 합계
]);

// 11월 한 달로 좁혀 시작한다 — 펼친 그룹은 그 안의 행을 모두 그리므로(클라이언트 모드)

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    features: { group: true },
    ...source,
    columns,
    initial: { groupBy: opts.byStatus ? ["status"] : [], filters: { ordered_at: ["2026-11-01", "2026-11-30"] }, pageSize: 10 },
  });
  return <KokoTable table={table} />;
}
