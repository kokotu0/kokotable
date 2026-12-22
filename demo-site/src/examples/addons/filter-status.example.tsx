import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "적용한 조건과 아직 적용하지 않은 조건 보기",
  try: "데모 설정의 필터 적용을 '검색 버튼'로 바꾸고 완료 주문을 검색하세요. 상태를 지운 뒤 '적용 조건'을 누르면 아직 적용하지 않은 변경이 보입니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "status", label: "적용 조건 보기", default: true },
];

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태", options: STATUS },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "amount", header: "금액" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    features: { appliedFilters: opts.status },
  });
  return <KokoTable table={table} />;
}
