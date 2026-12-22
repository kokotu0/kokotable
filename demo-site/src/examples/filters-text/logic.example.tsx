import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "입력칸 하나에 여러 검색어 — ∨ ∧ ¬",
  try: "‘처음 값’을 바꿔 조합마다 어떤 메모가 남는지 비교하세요. ‘섞은 식(오류)’을 고르면 오류 화면이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "value", label: "처음 값", default: "배송 ∧ ¬주말", remount: true, resetConditions: true,
    choices: [
      { value: "배송 ∧ ¬주말", label: "배송 ∧ ¬주말" }, { value: "배송 ∨ 선물", label: "배송 ∨ 선물" },
      { value: "¬배송", label: "¬배송" }, { value: "배송 ∨ 선물 ∧ 포장", label: "섞은 식(오류)" },
    ],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "memo", header: "메모", filter: { operators: ["contains", "fuzzy", "equals", "notContains"], defaultValue: opts.value } },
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
