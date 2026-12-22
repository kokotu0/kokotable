import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "단가 × 수량을 한 열로 — 필터, 정렬, 집계까지",
  try: "품목 금액의 최솟값에 300000을 넣고 '10% 할인'을 켜 보세요. 할인한 금액으로 다시 거릅니다.",
  modes: ["client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "discount", label: "10% 할인", default: false, remount: true },
];

/** 주문 하나를 품목 줄로 펼친 행 — 단가 · 수량은 원래 필드, 품목 금액은 없다 */
type LineRow = OrderRow & { unit_price: number; line_quantity: number };

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  // 주문 하나를 품목 줄로 펼친다
  const orders = source.rows;
  const lines = useMemo(() => orders?.flatMap((order) => order.items.map((item): LineRow => ({
    ...order,
    idx: item.idx,
    unit_price: item.unit_price,
    line_quantity: item.quantity,
  }))), [orders]);
  const columns = useMemo(() => defineColumns<LineRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 210 },
    { type: "number", key: "unit_price", header: "단가", group: true },
    { type: "number", key: "line_quantity", header: "품목 수량" },
    {
      type: "number", id: "lineTotal", header: "품목 금액", agg: ["sum", "avg"],
      value: (row) => opts.discount ? Math.round(row.unit_price * row.line_quantity * 0.9) : row.unit_price * row.line_quantity,
    },
  ]), [opts.discount]);
  const table = useKokoTable({
    features: { group: true },
    rows: lines,
    columns,
  });
  return <KokoTable table={table} />;
}
