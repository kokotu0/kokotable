import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "검색어 하나로 여러 열 찾기",
  try: "전역 검색에 ‘매장’을 입력하고 Enter를 누르세요. 채널 열은 표에 없지만 searchIn에 있어서 매장 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "keyword",
    label: "처음 검색어",
    default: "",
    remount: true,
    resetConditions: true,
    choices: [
      { value: "", label: "없음" },
      { value: "매장", label: "매장" },
      { value: "이어폰", label: "이어폰" },
    ],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태" },
  { type: "number", key: "amount", header: "금액" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    searchIn: ["order_no", "customer.name", "memo", "status", "channel", "items.product.name"],
    initial: { search: opts.keyword },
  });
  return <KokoTable table={table} />;
}
