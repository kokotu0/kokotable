import { useMemo } from "react";
import { defineColumns, defineFilterKind } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "예정 기간이나 실제 기간에 조회일이 든 주문",
  try: "‘처음 조회일’을 ‘3월 10일’로 바꾸세요. A는 예정 기간에, B는 실제 기간에 그날이 있어 남고 C는 빠집니다.",
  modes: ["client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "day", label: "처음 조회일", default: "", remount: true, resetConditions: true,
    choices: [{ value: "", label: "전체" }, { value: "2025-03-10", label: "3월 10일" }, { value: "2025-03-11", label: "3월 11일" }],
  },
];

export const schedules = [
  { ref: "A", plan_from: "2025-03-09", plan_to: "2025-03-10", done_from: null, done_to: null },
  { ref: "B", plan_from: "2025-03-06", plan_to: "2025-03-07", done_from: "2025-03-10", done_to: "2025-03-11" },
  { ref: "C", plan_from: "2025-03-11", plan_to: "2025-03-12", done_from: null, done_to: null },
];
type Purchase = Pick<OrderRow, "order_no"> & typeof schedules[number];
const purchaseDay = defineFilterKind<"purchaseDay", string, "onDay", Purchase>({
  id: "purchaseDay",
  dataKind: "date",
  defaultOperator: "onDay",
  operators: {
    onDay: {
      client: (_cell, day, { row }) =>
        (row.plan_from <= day && day <= row.plan_to) ||
        (row.done_from != null && row.done_to != null && row.done_from <= day && day <= row.done_to),
      describe: (day) => `예정 또는 실제 기간에 ${day} 포함`,
    },
  },
});

export const purchaseColumns = defineColumns<Purchase>([
  { type: "display", id: "ref", header: "예시", size: 64, cell: ({ row }) => row.ref },
  {
    type: "date",
    key: "plan_from", header: "발주일(예정)", size: 218,
    filter: { kind: purchaseDay },
    cell: ({ row }) => `${row.plan_from} ~ ${row.plan_to}`,
  },
  { type: "display", id: "actual", header: "실제 기간", size: 240, cell: ({ row }) => row.done_from ? `${row.done_from} ~ ${row.done_to}` : "미기록" },
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  // 받은 주문 앞 세 줄에 연습용 일정을 붙인다
  const orders = source.rows;
  const data = useMemo(() => orders?.slice(0, schedules.length).map((row, index) => ({ ...row, ...schedules[index]! })), [orders]);
  const table = useKokoTable({
    rows: data,
    columns: purchaseColumns,
    initial: { filters: opts.day ? { plan_from: opts.day } : {} },
  });
  return <KokoTable table={table} />;
}
