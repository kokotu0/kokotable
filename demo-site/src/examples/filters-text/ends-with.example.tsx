import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "끝나는 글자 — endsWith",
  try: "‘처음 값’을 ‘요’로 바꾸세요. ‘주세요’뿐 아니라 ‘부탁드려요’로 끝나는 메모도 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "value", label: "처음 값", default: "주세요", remount: true, resetConditions: true,
    choices: [{ value: "주세요", label: "주세요" }, { value: "요", label: "요" }, { value: "주세요 ", label: "주세요 + 끝 공백" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "memo", header: "메모", filter: { operators: ["endsWith", "contains", "fuzzy", "equals"], defaultValue: opts.value } },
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
