import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "그 날 이후부터 — greaterThan",
  try: "주문일의 헤더를 눌러 오래된 순으로 정렬하세요. 가장 이른 주문이 3월 16일입니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "operator", label: "기준일 하루", default: "greaterThan", remount: true, resetConditions: true,
    choices: [{ value: "greaterThan", label: "빼기" }, { value: "greaterThanOrEqualTo", label: "넣기" }],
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
