import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "식 열 켜기 — 식을 적으면 표가 값을 계산한다",
  try: "'평균 단가' 헤더를 누르면 계산한 단가순으로 정렬됩니다. '식 열 추가'로 다른 식도 더할 수 있습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "formula", label: "첫 식 열", default: "price", remount: true, resetConditions: true,
    choices: [{ value: "price", label: "평균 단가" }, { value: "points", label: "적립금" }],
  },
];

// 이 열 id 들이 수식에서 참조할 수 있는 필드가 된다
const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "date", key: "ordered_at", header: "주문일" },
  { type: "number", key: "quantity", header: "수량" },
  { type: "number", key: "amount", header: "금액" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    formulaColumns: { apply: opts.searchMode === "auto" ? "instant" : "button" },
    // 처음 식 열 하나 — 첫 자리(vc_1)에 놓이고 첫 요청부터 실린다
    initial: {
      formulaColumns: [opts.formula === "price"
        ? { name: "평균 단가", expr: "{amount} / {quantity}", type: "number" }
        : { name: "적립금", expr: "{amount} * 0.1", type: "number" }],
    },
  });
  return <KokoTable table={table} />;
}
