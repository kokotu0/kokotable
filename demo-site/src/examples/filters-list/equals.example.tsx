import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "고른 값과 같음 — equals",
  try: "‘요청’ 탭에서 상태의 값이 배열이 아니라 문자열 하나인 것을 볼 수 있습니다. ‘처음 상태’를 바꾸면 값도 바뀝니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "status", label: "처음 상태", default: "완료", remount: true, resetConditions: true,
    choices: [{ value: "완료", label: "처리 완료" }, { value: "취소", label: "취소" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "status", header: "상태", options: [{ label: "접수 대기", value: "대기" }, { label: "처리 중", value: "진행" }, { label: "처리 완료", value: "완료" }, { label: "취소", value: "취소" }], filter: { operators: ["equals", "notEquals"], defaultValue: opts.status } },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
  ]), [opts.status]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
