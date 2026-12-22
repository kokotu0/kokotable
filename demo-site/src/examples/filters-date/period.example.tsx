import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "최근 7일처럼 오늘을 기준으로 바뀌는 기간",
  try: "‘요청’ 탭을 열어 보면 날짜 대신 lastMonth가 들어 있습니다. 예제의 주문은 2024년 12월부터 2026년 11월까지라서, 조회하는 날에 따라 결과가 비어 있을 수 있습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "period", label: "처음 기간", default: "lastMonth", remount: true, resetConditions: true,
    choices: [{ value: "lastMonth", label: "지난 달" }, { value: "last12months", label: "최근 12개월" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "date", key: "ordered_at", header: "주문일", filter: { operators: ["inPeriod", "betweenInclusive"], defaultValue: opts.period } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "text", key: "memo", header: "메모", filter: false },
  ]), [opts.period]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
