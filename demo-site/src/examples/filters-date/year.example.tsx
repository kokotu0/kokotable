import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "연도 선택",
  try: "연도를 2025년으로 바꾸세요. 2025년 주문만 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "layout", label: "필터 입력칸", default: "inline",
    choices: [{ value: "inline", label: "바로 입력" }, { value: "compact", label: "요약 후 열기" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "date", key: "ordered_at", header: "주문일", filter: { operators: ["betweenInclusive"], defaultValue: ["2026-01-01", "2026-12-31"], dateMode: "year", layout: opts.layout } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "text", key: "memo", header: "메모", filter: false },
  ]), [opts.layout]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
