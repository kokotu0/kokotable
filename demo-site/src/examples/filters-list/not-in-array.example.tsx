import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "여러 값 제외 — notInArray",
  try: "상태가 ‘처리 완료’와 ‘취소’인 주문을 뺀 결과입니다. ‘취소도 제외’를 끄면 취소된 주문이 다시 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "withCancel", label: "취소도 제외", default: true, remount: true, resetConditions: true },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "status", header: "상태", options: [{ label: "접수 대기", value: "대기" }, { label: "처리 중", value: "진행" }, { label: "처리 완료", value: "완료" }, { label: "취소", value: "취소" }], filter: { operators: ["notInArray", "inArray"], defaultValue: opts.withCancel ? ["완료", "취소"] : ["완료"], variant: "multiSelect" } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
  ]), [opts.withCancel]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
