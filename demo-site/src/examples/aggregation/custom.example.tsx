import { defineColumns, defineAggregation } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { aggregations } from "kokotable/engine";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "직접 만든 함수로 90분위수 보기",
  try: "상태를 완료로 거르세요. 채널마다 합계와 P90이 다시 계산됩니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "done", label: "완료 주문만", default: false, remount: true, resetConditions: true },
];

const p90 = defineAggregation({
  id: "p90", label: "90분위", shortLabel: "P90", server: true,
  applies: (type) => type === "number",
  inheritFormat: true, // 금액의 분위수도 금액이다 — 열의 ₩ 를 물려받는다
  compute(values) {
    const sorted = values.filter((v): v is number => typeof v === "number").sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.9)] ?? null;
  },
});
// 문서의 표들은 전역 목록을 공유한다. 이 예제의 금액 열에만 직접 지정하고 다른 표의 자동 후보에서는 숨긴다.
aggregations.register({ ...p90, applies: () => false });

const columns = defineColumns<OrderRow>([
  { type: "text", key: "channel", group: true, header: "채널", options: ["온라인", "매장", "전화"] },
  { type: "number", key: "amount", header: "금액", size: 210, agg: ["p90", "sum"], cell: { format: { currency: "KRW" } } },
  { type: "text", key: "status", group: true, header: "상태", options: ["대기", "진행", "완료", "취소"] },
  { type: "date", key: "ordered_at", group: true, header: "주문일" },
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    features: { group: true },
    ...source,
    columns,
    initial: {
      groupBy: ["channel"],
      filters: opts.done
        ? { ordered_at: ["2026-11-01", "2026-11-30"], status: ["완료"] }
        : { ordered_at: ["2026-11-01", "2026-11-30"] },
      operators: { status: "inArray", ordered_at: "betweenInclusive" },
      pageSize: 10,
    },
  });
  return <KokoTable table={table} />;
}
