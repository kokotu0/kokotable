import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "그 날 전 — lessThan",
  try: "주문일의 헤더를 눌러 최근 순으로 정렬하세요. 가장 늦은 주문이 3월 14일입니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "operator", label: "기준일 하루", default: "lessThan", remount: true, resetConditions: true,
    choices: [{ value: "lessThan", label: "빼기" }, { value: "lessThanOrEqualTo", label: "넣기" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "date", key: "ordered_at", header: "주문일", filter: { operators: ["equals", "notEquals", "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo"], defaultOperator: opts.operator, defaultValue: "2026-03-15" } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "text", key: "memo", header: "메모", filter: false },
  ]), [opts.operator]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
