import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "날짜 입력 방식 — 월 고르기와 상대 기간",
  try: "‘주문일 입력’을 ‘분기’로 바꾸고 2026년 1분기를 고르세요. 1월 1일부터 3월 31일까지의 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "dateMode",
    label: "주문일 입력",
    default: "month",
    remount: true,
    resetConditions: true,
    choices: [
      { value: "month", label: "월" },
      { value: "quarter", label: "분기" },
      { value: "year", label: "연도" },
      { value: "range", label: "시작일과 종료일" },
    ],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200 },
    { type: "date", key: "ordered_at", header: "주문일", filter: { dateMode: opts.dateMode } },
    { type: "number", key: "amount", header: "금액" },
  ]), [opts.dateMode]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
