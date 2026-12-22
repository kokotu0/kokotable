import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "여러 값 중 하나 — inArray",
  try: "상태가 ‘접수 대기’이거나 ‘처리 중’인 주문입니다. ‘처리 중도 고르기’를 끄면 ‘접수 대기’만 남습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "withProgress", label: "처리 중도 고르기", default: true, remount: true, resetConditions: true },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "status", header: "상태", options: [{ label: "접수 대기", value: "대기" }, { label: "처리 중", value: "진행" }, { label: "처리 완료", value: "완료" }, { label: "취소", value: "취소" }], filter: { operators: ["inArray", "notInArray"], defaultValue: opts.withProgress ? ["대기", "진행"] : ["대기"], variant: "multiSelect" } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
  ]), [opts.withProgress]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
