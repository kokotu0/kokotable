import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleFile, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "브라우저가 필터와 정렬을 적용하고 페이지로 나눈다",
  try: "전역 검색에 ‘경비실’을 입력하세요. 서버에 묻지 않고 이미 받은 30,000행에서 찾습니다.",
  modes: ["client", "server"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "debounceMs", disabled: (_, { searchMode }) => searchMode === "button" && "검색 버튼을 쓸 때는 검색을 눌러야 적용됩니다.", label: "자동 검색 대기 시간", default: 300,
    choices: [{ value: 0, label: "즉시" }, { value: 300, label: "0.3초" }, { value: 1000, label: "1초" }],
  },
];

// 입력 후 대기는 표 옵션이 아니라 앱 기본값 — Provider 의 defaults 로 준다
export const defaults: ExampleFile["defaults"] = (opts) => ({ debounceMs: opts.debounceMs });

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "text", key: "status", header: "상태", options: STATUS, filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액" },
  { type: "text", key: "memo", header: "메모", size: 200, cell: { ellipsis: true, placeholder: "-" } },
]);

export default function Example({ source }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    searchIn: ["order_no", "customer.name", "memo"],
    initial: { sort: "-amount", pageSize: 10 },
  });
  return <KokoTable table={table} />;
}
