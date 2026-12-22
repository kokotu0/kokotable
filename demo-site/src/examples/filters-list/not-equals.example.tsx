import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "고른 값과 다름 — notEquals",
  try: "상태가 ‘처리 완료’가 아닌 주문입니다. ‘처음 연산자’를 ‘같음’으로 바꾸면 처리가 끝난 주문만 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "operator", label: "처음 연산자", default: "notEquals", remount: true, resetConditions: true,
    choices: [{ value: "notEquals", label: "다름" }, { value: "equals", label: "같음" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "status", header: "상태", options: [{ label: "접수 대기", value: "대기" }, { label: "처리 중", value: "진행" }, { label: "처리 완료", value: "완료" }, { label: "취소", value: "취소" }], filter: { operators: ["equals", "notEquals"], defaultOperator: opts.operator, defaultValue: "완료" } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
  ]), [opts.operator]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
