import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "식 열을 언제 조회에 반영할지 정하기",
  try: "데모 설정의 필터 적용을 '검색 버튼'로 바꾸고 식 열을 추가하세요. '검색'을 눌러야 열에 값이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "slots", label: "추가 슬롯", default: 3,
    choices: [{ value: 1, label: "1개" }, { value: 3, label: "3개" }],
    hint: "슬롯 수를 줄여도 이미 만든 카드는 지우지 않습니다.",
  },
  { kind: "switch", key: "filter", label: "카드에 필터 표시", default: false },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태" },
  { type: "number", key: "quantity", header: "수량" },
  { type: "number", key: "amount", header: "금액" },
  // never 열은 수식이 참조할 수 있는 필드에서도 빠진다
  { type: "text", key: "memo", header: "메모", hidden: "always", filter: false },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    formulaColumns: { apply: opts.searchMode === "auto" ? "instant" : "button", max: opts.slots, filter: opts.filter },
  });
  return <KokoTable table={table} />;
}
