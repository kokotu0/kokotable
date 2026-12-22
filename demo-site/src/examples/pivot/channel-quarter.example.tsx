import { useMemo } from "react";
import { defineColumns, type PivotSpec } from "kokotable";
import { KokoTable, PivotTable, useKokoTable } from "kokotable/table";
import { useOrderPivot, orderSearchFields } from "../_shared/orderPivot";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "채널별 주문 금액을 분기나 월로 비교하기",
  try: "열 단위를 분기에서 월로 바꾸세요. 열은 늘어나지만 채널별 합계는 그대로입니다.",
  modes: ["server", "client"],
  resource: "orders",
  pivot: true,
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "total", label: "합계 표시", default: true },
  {
    kind: "radio", key: "period", label: "열 단위", default: "quarter",
    choices: [{ value: "quarter", label: "분기" }, { value: "month", label: "월" }],
  },
];

const GRADES = ["VIP", "GOLD", "NORMAL"];
const CHANNELS = ["온라인", "매장", "전화"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "channel", header: "채널", options: CHANNELS },
  { type: "text", key: "customer.grade", header: "고객 등급", options: GRADES, filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    searchIn: orderSearchFields,
    initial: { pageSize: 5 },
  });
  const spec = useMemo<PivotSpec>(() => ({
    axes: [
      [{ source: "channel" }],
      [{ source: "ordered_at", transform: "year" }, { source: "ordered_at", transform: opts.period }],
    ],
    values: [{ agg: "sum", source: "amount" }],
  }), [opts.period]);
  // 표가 useKokoTable → KokoTable 이듯 피벗은 usePivot → PivotTable — 표의 조건을 그대로 센다
  const pivot = useOrderPivot(table, spec);
  return (
    <>
      <KokoTable table={table} filterProps={{ gridCols: { xs: 1, sm: 2, md: 2, lg: 2, xl: 2 } }} />
      <PivotTable pivot={pivot} showTotal={opts.total} maxHeight={360} corner={pivot.depth.columns === 1 ? "채널 \\ 연도" : opts.period === "quarter" ? "채널 \\ 분기" : "채널 \\ 월"} />
    </>
  );
}
