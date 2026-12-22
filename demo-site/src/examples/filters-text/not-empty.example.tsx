import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "값 있음 — notEmpty",
  try: "메모가 있는 주문만 나옵니다. ‘처음 연산자’를 ‘비어 있음’으로 바꾸면 메모가 없는 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "operator", label: "처음 연산자", default: "notEmpty", remount: true, resetConditions: true,
    choices: [{ value: "notEmpty", label: "값 있음" }, { value: "empty", label: "비어 있음" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "memo", header: "메모", filter: { operators: ["empty", "notEmpty", "contains"], defaultOperator: opts.operator, defaultValue: true } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
  ]), [opts.operator]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
