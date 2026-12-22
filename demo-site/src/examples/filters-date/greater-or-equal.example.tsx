import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "그 날부터 — greaterThanOrEqualTo",
  try: "주문일의 헤더를 눌러 오래된 순으로 정렬하세요. 가장 이른 주문이 3월 15일입니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "day", label: "기준일", default: "2026-03-15", remount: true, resetConditions: true,
    choices: [{ value: "2026-03-15", label: "3월 15일" }, { value: "2026-11-01", label: "11월 1일" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "date", key: "ordered_at", header: "주문일", filter: { operators: ["equals", "notEquals", "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo"], defaultOperator: "greaterThanOrEqualTo", defaultValue: opts.day } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "text", key: "memo", header: "메모", filter: false },
  ]), [opts.day]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
