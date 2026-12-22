import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "열 너비 정하고 조절하기 — size, minSize, maxSize",
  try: "금액 헤더의 오른쪽 끝을 끌어 보세요. '안내선'에서는 손을 놓을 때, '실시간'에서는 끄는 동안 너비가 바뀝니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "resizeMode", label: "너비 조절", default: "guide",
    choices: [
      { value: "guide", label: "안내선" },
      { value: "onChange", label: "실시간" },
    ],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "date", key: "ordered_at", header: "주문일", size: 120 },
  { type: "text", key: "customer.name", header: "고객", size: 120 },
  { type: "number", key: "amount", header: "금액", size: 140, minSize: 100, maxSize: 240 },
  // 폭을 주지 않은 열은 남는 자리를 받는다. 긴 글은 폭이 아니라 셀 정의의 말줄임으로 자른다
  { type: "text", key: "memo", header: "메모", cell: { ellipsis: true, tooltip: true } },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
  });
  // 폭 조절 방식은 화면 몫 — 앱 전체는 Provider defaults.columnResizeMode 로
  return <KokoTable table={table} contentProps={{ columnResizeMode: opts.resizeMode }} />;
}
