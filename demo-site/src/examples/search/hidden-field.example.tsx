import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "입력칸 없이 적용한 검색어",
  try: "‘처음 검색어’를 온라인으로 바꾸세요. 검색창이 없어도 온라인 주문만 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "keyword",
    label: "처음 검색어",
    default: "매장",
    remount: true,
    resetConditions: true,
    choices: [
      { value: "매장", label: "매장" },
      { value: "온라인", label: "온라인" },
      { value: "전화", label: "전화" },
    ],
  },
  { kind: "switch", key: "showField", label: "검색어 입력칸 표시", default: false },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "channel", header: "채널" },
  { type: "number", key: "amount", header: "금액" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { search: opts.keyword },
    // 칸을 숨겨도 처음 검색어는 걸린다
    features: { search: opts.showField },
  });
  return <KokoTable table={table} />;
}
