import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "행 번호, 선택, 펼침, 작업 열",
  try: "행 앞의 펼침 버튼을 누르면 주문한 품목이 나옵니다. '작업 열 위치'를 '앞쪽'으로 바꾸면 작업 버튼이 맨 앞으로 옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "actionPosition", label: "작업 열 위치", default: "last", remount: true,
    choices: [
      { value: "first", label: "앞쪽" },
      { value: "last", label: "뒤쪽" },
    ],
  },
  { kind: "switch", key: "numbers", label: "행 번호 열", default: true },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태" },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "amount", header: "금액" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    rowNumbers: opts.numbers,
    select: { multi: true, can: (row) => row.status !== "취소" },
    detail: {
        render: (row) => (
          <ul style={{ margin: 0 }}>
            {row.items.map((item) => (
              <li key={item.idx}>{item.product.name} × {item.quantity}</li>
            ))}
          </ul>
        ),
        can: (row) => row.items.length > 0,
      },
    rowActions: {
        position: opts.actionPosition,
        items: [{ id: "open", label: "상세", onClick: (row) => window.alert(`${row.order_no} 상세`) }],
      },
  });
  return <KokoTable table={table} />;
}
