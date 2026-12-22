import { defineColumns } from "kokotable";
import { FilterArea, Pagination, SearchBar, SideFilterLayout, TableContent, TableRoot, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "TableRoot — 컴포넌트를 골라 직접 배치하기",
  try: "왼쪽 필터에서 상태를 고르고 검색하면 본문이 함께 바뀝니다. '페이지 막대'를 끄면 페이지 이동만 사라집니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "pagination", label: "페이지 막대", default: true },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료", "취소"] },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "date", key: "ordered_at", header: "주문일" },
  { type: "number", key: "amount", header: "금액", filter: false },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { pageSize: 10 },
  });
  // Root 안의 부품은 표를 props 로 받지 않는다 — 배치만 앱이 정한다
  return (
    <TableRoot table={table}>
      <SideFilterLayout
        filter={<><FilterArea /><SearchBar /></>}
        content={<TableContent />}
        pagination={opts.pagination ? <Pagination /> : undefined}
      />
    </TableRoot>
  );
}
