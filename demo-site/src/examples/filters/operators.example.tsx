import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "고를 수 있는 연산자, 기본 연산자, 처음 값",
  try: "금액을 고쳐 검색한 뒤 ‘초기화’를 누르세요. ‘처음 금액’과 ‘비교’에서 정한 조건으로 돌아갑니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "amount",
    label: "처음 금액",
    default: 1000000,
    remount: true,
    resetConditions: true,
    choices: [
      { value: 100000, label: "10만 원" },
      { value: 500000, label: "50만 원" },
      { value: 1000000, label: "100만 원" },
    ],
  },
  {
    kind: "radio",
    key: "operator",
    label: "비교",
    default: "greaterThanOrEqualTo",
    remount: true,
    resetConditions: true,
    choices: [
      { value: "greaterThanOrEqualTo", label: "이상" },
      { value: "lessThan", label: "미만" },
    ],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: { operators: ["startsWith", "equals"] } },
    // 값 없는 연산자(empty · notEmpty)는 고르는 순간 값 true 인 조건이 된다
    { type: "text", key: "memo", header: "메모", filter: { operators: ["contains", "notContains", "empty", "notEmpty"] } },
    {
      type: "number",
      key: "amount",
      header: "금액",
      filter: {
        operators: ["greaterThanOrEqualTo", "lessThan", "betweenInclusive"],
        defaultOperator: opts.operator,
        defaultValue: opts.amount,
      },
    },
    // 후보가 하나뿐이면 연산자 메뉴를 숨긴다
    { type: "number", key: "quantity", header: "수량", filter: { operators: ["equals"] } },
  ]), [opts.amount, opts.operator]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
