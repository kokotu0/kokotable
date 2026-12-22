import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "미확인 · NULL과 거짓",
  try: "예제의 주문에는 모두 입금 여부가 있어서 결과가 비어 있습니다. ‘처음 값’을 ‘거짓’으로 바꾸면 입금하지 않은 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "value", label: "처음 값", default: "EMPTY", remount: true, resetConditions: true,
    choices: [{ value: "EMPTY", label: "(비어 있음)" }, { value: "false", label: "거짓" }, { value: "true", label: "참" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "boolean", key: "paid", header: "입금", filter: { operators: ["equals"], defaultValue: opts.value } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
  ]), [opts.value]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
