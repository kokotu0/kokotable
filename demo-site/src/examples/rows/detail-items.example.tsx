import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderItemRow, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "상세 영역 — 주문을 펼쳐 품목 보기",
  try: "행 앞의 화살표를 누르면 주문에 든 품목이 나옵니다. '1개 이상'으로 바꾸면 품목이 하나인 주문도 펼칠 수 있습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "minItems", label: "펼칠 주문의 품목 수", default: 2, remount: true,
    choices: [
      { value: 1, label: "1개 이상" },
      { value: 2, label: "2개 이상" },
      { value: 3, label: "3개 이상" },
    ],
  },
];

const won = (n: number) => n.toLocaleString("ko-KR");

// 패널 내용은 그냥 React 요소다 — 행 자료(T)를 받는다
function OrderItems({ items }: { items: OrderItemRow[] }) {
  return (
    <table style={{ borderCollapse: "collapse", fontSize: 13 }}>
      <thead>
        <tr><th align="left">상품</th><th align="left">분류</th><th align="right">수량</th><th align="right">단가</th><th align="right">소계</th></tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.idx}>
            <td style={{ paddingRight: 16 }}>{item.product.name}</td>
            <td style={{ paddingRight: 16 }}>{item.product.category}</td>
            <td align="right">{item.quantity}</td>
            <td align="right">{won(item.unit_price)}</td>
            <td align="right">{won(item.quantity * item.unit_price)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "quantity", header: "수량" },
  { type: "number", key: "amount", header: "금액" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    detail: {
        render: (row) => <OrderItems items={row.items} />,
        can: (row) => row.items.length >= opts.minItems,
      },
    initial: { pageSize: 10 },
  });
  return <KokoTable table={table} />;
}
