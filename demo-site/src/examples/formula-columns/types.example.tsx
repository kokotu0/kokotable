import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "결과 타입 세 가지 — 숫자, 문자열, 참/거짓",
  try: "'여러 개' 카드에서 '참'을 고르세요. 수량이 1이 아닌 주문만 남습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "channelFirst", label: "채널 먼저 표시", default: false, remount: true },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "text", key: "channel", header: "채널" },
  { type: "date", key: "ordered_at", header: "주문일" },
  { type: "number", key: "quantity", header: "수량" },
  { type: "number", key: "amount", header: "금액" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    formulaColumns: { apply: opts.searchMode === "auto" ? "instant" : "button", max: 4 },
    // 처음 식 열 셋 — 순서대로 vc_1 · vc_2 · vc_3 자리에 놓인다
    initial: {
      formulaColumns: [
        // 날짜에서 숫자를 꺼낸다 — DATE_TRUNC 처럼 결과가 날짜인 식은 받지 않는다
        { name: "주문월", expr: "EXTRACT('month', {ordered_at})", type: "number" },
        // 템플릿은 {필드} 만 바뀌고 나머지 글자는 그대로 나온다
        opts.channelFirst
          ? { name: "채널 / 고객", expr: "{channel} / {customer.name}", type: "string" }
          : { name: "고객 / 채널", expr: "{customer.name} / {channel}", type: "string" },
        // 참/거짓은 '0 이 아닌가' — 수량이 1 이 아니면 참
        { name: "여러 개", expr: "{quantity} - 1", type: "boolean" },
      ],
    },
  });
  return <KokoTable table={table} />;
}
