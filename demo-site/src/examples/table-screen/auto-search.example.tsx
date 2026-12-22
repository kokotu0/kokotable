import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleFile, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "자동 조회 대기 시간",
  try: "데모 설정에서 ‘자동’을 고르세요. 대기 시간을 1000ms로 늘리고 주문번호에 zzz를 입력하면 마지막 글자를 친 뒤 1초 후에 빈 결과가 나타납니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "number", key: "debounceMs", disabled: (_, { searchMode }) => searchMode === "button" && "검색 버튼을 쓸 때는 검색을 눌러야 적용됩니다.", label: "입력 후 대기", default: 400, min: 0, max: 1000, step: 100, unit: "ms" },
];

// 입력 후 대기는 표 옵션이 아니라 앱 기본값 — Provider 의 defaults 로 준다
export const defaults: ExampleFile["defaults"] = (opts) => ({ debounceMs: opts.debounceMs });

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

export default function Example({ source }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
