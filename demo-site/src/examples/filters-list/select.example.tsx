import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "하나만 고르기 — 보이는 이름과 저장된 값",
  try: "상태 목록에는 ‘처리 완료’라고 나오지만 ‘요청’ 탭의 값은 저장된 값인 ‘완료’입니다. ‘선택한 상태’를 ‘제외’로 바꾸면 나머지 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "operator", label: "선택한 상태", default: "inArray", remount: true, resetConditions: true,
    choices: [{ value: "inArray", label: "포함" }, { value: "notInArray", label: "제외" }],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "status", header: "상태", options: [{ label: "접수 대기", value: "대기" }, { label: "처리 중", value: "진행" }, { label: "처리 완료", value: "완료" }, { label: "취소", value: "취소" }], filter: { operators: ["inArray", "notInArray"], defaultValue: "완료" } },
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "number", key: "amount", header: "금액", filter: false },
  { type: "date", key: "ordered_at", header: "주문일", filter: false },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { operators: { status: opts.operator } },
  });
  return <KokoTable table={table} />;
}
