import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "입력하면 바로 조회하기, 툴바에 검색창 놓기",
  try: "‘검색어 위치’를 검색 바로 바꾸세요. 검색창이 표 툴바에서 필터 옆으로 옮겨 갑니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "position",
    label: "검색어 위치",
    default: "toolbar",
    choices: [
      { value: "toolbar", label: "표 툴바" },
      { value: "searchBar", label: "검색 바" },
    ],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료", "취소"] },
  { type: "number", key: "amount", header: "금액" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    // 클라이언트 모드만 읽는다 — 데모 서버의 global_filter_columns 와 같은 칸이라 같은 검색어에 두 모드가 같은 건수
    searchIn: ["order_no", "customer.name", "memo", "status", "channel", "items.product.name"],
  });
  return <KokoTable table={table} searchPlacement={opts.position} />;
}
