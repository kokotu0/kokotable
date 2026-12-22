import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderLineRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "두 모드에서 같은 계산 열 — 서버는 같은 ID의 필드를 SQL로 계산",
  try: "데이터 모드를 번갈아 바꿔 보세요. 클라이언트는 함수로, 서버는 SQL로 계산하지만 첫 행과 전체 건수가 같습니다.",
  modes: ["server", "client"],
  resource: "order_items",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "category", label: "분류별로 묶기", default: false, remount: true },
];

const columns = defineColumns<OrderLineRow>([
  { type: "text", key: "product.name", group: true, header: "상품" },
  { type: "text", key: "product.category", group: true, header: "분류" },
  { type: "number", key: "unit_price", header: "단가", group: true },
  { type: "number", key: "quantity", header: "수량", agg: "sum" },
  // 클라이언트 모드: 이 함수의 값으로 거르고 · 정렬하고 · 묶고 · 합계를 낸다.
  // 서버 모드: 요청에는 id "line_total" 과 조건만 실리고, 서버 응답 모델의 같은 이름 계산 열
  // (@computed_field, unit_price * quantity)이 SQL 로 계산한다. 정수끼리의 곱이라 두 모드의 값이 같다
  {
    type: "number",
    key: "line_total",
    header: "품목 금액",
    agg: ["sum", "avg"],
    filter: { operators: ["greaterThanOrEqualTo", "lessThanOrEqualTo", "betweenInclusive"], defaultValue: 3_000_000 },
    props: { accessorFn: (row) => row.unit_price * row.quantity },
  },
]);

export default function Example({ source, opts }: ExampleProps<OrderLineRow>) {
  const table = useKokoTable({
    features: { group: true },
    ...source,
    columns,
    initial: { groupBy: opts.category ? ["product.category"] : [], sort: "-line_total" },
  });
  return <KokoTable table={table} />;
}
