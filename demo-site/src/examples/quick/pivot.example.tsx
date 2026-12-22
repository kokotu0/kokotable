import { useMemo } from "react";
import { defineColumns, type PivotSpec } from "kokotable";
import { KokoTable, PivotTable, useKokoTable } from "kokotable/table";
import { useOrderPivot, orderSearchFields } from "../_shared/orderPivot";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "피벗으로 주문 금액과 건수 비교하기",
  try: "값을 주문 수로 바꾸세요. 셀마다 해당하는 주문이 몇 건인지 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
  pivot: true,
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "rows", label: "행 축", default: "channel",
    choices: [{ value: "channel", label: "채널" }, { value: "customer.grade", label: "고객 등급" }],
  },
  {
    kind: "radio", key: "columns", label: "열 축", default: "status",
    choices: [{ value: "status", label: "상태" }, { value: "paid", label: "입금" }],
  },
  {
    kind: "radio", key: "value", label: "값", default: "sum",
    choices: [
      { value: "sum", label: "금액 합계" }, { value: "avg", label: "금액 평균" }, { value: "count", label: "주문 수" },
    ],
  },
  { kind: "switch", key: "total", label: "합계 표시", default: true },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "text", key: "channel", header: "채널", filter: false },
  { type: "text", key: "customer.grade", header: "고객 등급", filter: false },
  { type: "text", key: "status", header: "상태", filter: false },
  { type: "boolean", key: "paid", header: "입금", filter: false },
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
    axes: [[{ source: opts.rows }], [{ source: opts.columns }]],
    values: [opts.value === "count" ? { agg: "count", source: "order_no" } : { agg: opts.value === "avg" ? "avg" : "sum", source: "amount" }],
  }), [opts.rows, opts.columns, opts.value]);
  // 표에 적용한 검색 조건을 쓴다. 현재 페이지 밖의 주문도 피벗에 포함한다.
  const pivot = useOrderPivot(table, spec);
  return (
    <>
      <PivotTable
        pivot={pivot}
        corner={opts.rows === "channel" ? "채널" : "고객 등급"}
        showTotal={opts.total}
        totalLabel={opts.value === "avg" ? "평균" : "합계"}
        formatValue={(n) => typeof n === "number" ? Math.round(n).toLocaleString("ko-KR") : ""}
      />
      <KokoTable table={table} title="집계에 사용한 주문" />
    </>
  );
}
