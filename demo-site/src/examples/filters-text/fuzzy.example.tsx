import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "공백을 무시한 포함 — fuzzy",
  try: "‘처음 값’을 ‘문 앞’으로 바꾸세요. 띄어쓰기가 달라도 같은 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "value", label: "처음 값", default: "문앞", remount: true, resetConditions: true,
    choices: [{ value: "문앞", label: "문앞" }, { value: "문 앞", label: "문 앞" }, { value: "문   앞", label: "문 + 공백 셋 + 앞" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "memo", header: "메모", filter: { operators: ["fuzzy", "contains", "equals"], defaultValue: opts.value } },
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
