import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "툴바에 전역 검색, 적용 조건, 열 표시 놓기",
  try: "상태를 고른 뒤 툴바의 눈 아이콘을 누르세요. 적용한 조건이 창에 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "appliedFilters", label: "적용 조건", default: true },
  { kind: "switch", key: "columnVisibility", label: "열 표시", default: true },
];


const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "text", key: "status", header: "상태", options: STATUS },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    features: { appliedFilters: opts.appliedFilters, columnVisibility: opts.columnVisibility },
  });
  return <KokoTable table={table} searchPlacement="toolbar" />;
}
