import { defineColumns, type PivotSpec } from "kokotable";
import { KokoTable, PivotView, useKokoTable } from "kokotable/table";
import { useOrderPivot, orderSearchFields } from "../_shared/orderPivot";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "큰 값을 색으로 표시하고 셀을 눌러 주문 보기",
  try: "색이 진한 셀의 숫자를 누르세요. 아래에 그 셀에 들어간 주문만 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
  pivot: true,
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "heat", label: "셀 색칠", default: true },
  { kind: "switch", key: "bars", label: "합계 막대", default: true },
];

const CHANNELS = ["온라인", "매장", "전화"];
const GRADES = ["VIP", "GOLD", "NORMAL"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "channel", header: "채널", options: CHANNELS },
  { type: "text", key: "customer.grade", header: "고객 등급", options: GRADES, filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

const spec: PivotSpec = {
  axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "year_quarter" }]],
  values: [{ agg: "sum", source: "amount" }],
};

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    searchIn: orderSearchFields,
    initial: { pageSize: 5 },
  });
  const pivot = useOrderPivot(table, spec);
  const detailTable = {
    ...source,
    columns,
    searchIn: orderSearchFields,
    initial: { pageSize: 5 },
  };
  return (
    <>
      <KokoTable table={table} filterProps={{ gridCols: { xs: 1, sm: 2, md: 2, lg: 2, xl: 2 } }} />
      <PivotView
        pivot={pivot}
        spec={spec}
        table={table}
        detailTable={detailTable}
        tableProps={{ heatmap: opts.heat, totalBars: opts.bars, maxHeight: 300, corner: "채널 ＼ 분기" }}
      />
    </>
  );
}
