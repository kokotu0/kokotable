import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "숫자 입력과 한쪽 범위",
  try: "최소에 쉼표를 넣어 ‘200,000’을 입력하세요. 20만 원 이상인 주문만 남습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "min", label: "최소 100,000", default: true, remount: true, resetConditions: true },
  { kind: "switch", key: "max", label: "최대 500,000", default: false, remount: true, resetConditions: true },
  {
    kind: "radio", key: "layout", label: "필터 입력칸", default: "inline",
    choices: [{ value: "inline", label: "바로 입력" }, { value: "compact", label: "요약 후 열기" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "number", key: "amount", header: "금액", filter: { operators: ["betweenInclusive", "between", "outsideRange"], defaultValue: [opts.min ? 100000 : null, opts.max ? 500000 : null], layout: opts.layout } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
    { type: "text", key: "memo", header: "메모", filter: false },
  ]), [opts.layout, opts.max, opts.min]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
