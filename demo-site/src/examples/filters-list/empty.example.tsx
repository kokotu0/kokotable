import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "빈 값 선택지",
  try: "메모가 없는 주문만 나옵니다. 목록에서 ‘선물 포장’을 함께 고르면 선물 포장을 부탁한 주문도 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "allowEmpty", label: "(비어 있음) 선택지", default: true },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "memo", header: "메모", options: [{ label: "선물 포장", value: "선물 포장 부탁드립니다" }], filter: { operators: ["inArray", "notInArray"], defaultValue: ["EMPTY"], variant: "multiSelect", allowEmpty: opts.allowEmpty } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
  ]), [opts.allowEmpty]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
