import { PAGE_SIZE_ALL, defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "한 페이지에 전체 보기 — PAGE_SIZE_ALL",
  try: "‘전체 보기’를 끄세요. 한 페이지가 50행으로 바뀌고 다음 페이지로 넘길 수 있습니다.",
  modes: ["client", "server"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "all", label: "전체 보기", default: true, remount: true },
];

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태", options: STATUS, filter: "multiSelect" },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "amount", header: "금액" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    rowNumbers: true,
    initial: { filters: { status: ["대기"] }, pageSize: opts.all ? PAGE_SIZE_ALL : 50 },
  });
  return <KokoTable table={table} />;
}
