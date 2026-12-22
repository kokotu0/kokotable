import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "전체와 조건 지우기",
  try: "채널을 하나 고른 뒤 다시 ‘전체’를 고르세요. 채널 조건이 없어져 모든 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "variant", label: "선택 방식", default: "select",
    choices: [{ value: "select", label: "하나만" }, { value: "multiSelect", label: "여러 개" }],
  },
  {
    kind: "radio", key: "channel", label: "처음 채널", default: "", remount: true, resetConditions: true,
    choices: [{ value: "", label: "전체" }, { value: "온라인", label: "온라인" }, { value: "매장", label: "매장" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "channel", header: "채널", options: ["온라인", "매장", "전화"], filter: { operators: ["inArray", "notInArray"], variant: opts.variant } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
  ]), [opts.variant]);
  const table = useKokoTable({
    ...source,
    columns,
    initial: { filters: opts.channel ? { channel: [opts.channel] } : {} },
  });
  return <KokoTable table={table} />;
}
