import type { Row } from "@tanstack/react-table";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "행 모양 — 취소는 흐리게, 큰 금액은 칠하기",
  try: "강조 기준을 '50만 원 이상'으로 바꾸면 색이 칠해진 주문이 늘어납니다. 행을 두 번 누르면 주문번호가 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "threshold", label: "강조 기준", default: 1_000_000,
    choices: [
      { value: 500_000, label: "50만 원 이상" },
      { value: 1_000_000, label: "100만 원 이상" },
    ],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태" },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "amount", header: "금액" },
]);

// 바깥에 둔다 — 렌더마다 새 함수면 모든 행이 다시 그려진다
const highlightFrom = (threshold: number) => (row: Row<OrderRow>) => ({
  onDoubleClick: () => window.alert(`${row.original.order_no} 을 엽니다`),
  style: {
    ...(row.original.status === "취소" ? { opacity: 0.45 } : {}),
    ...(row.original.amount >= threshold ? { backgroundColor: "color-mix(in srgb, currentColor 13%, transparent)" } : {}),
  },
});

const rowPropsByAmount: Record<number, ReturnType<typeof highlightFrom>> = {
  500_000: highlightFrom(500_000),
  1_000_000: highlightFrom(1_000_000),
};

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    rowNumbers: true,
    initial: { pageSize: 10 },
  });
  return <KokoTable table={table} contentProps={{ getRowProps: rowPropsByAmount[opts.threshold] }} />;
}
