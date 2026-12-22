import { defineColumns } from "kokotable";
import { useKokoTable } from "kokotable/table";
import { VirtualKokoTable } from "kokotable/table/virtual";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "한 페이지에 1,000행 — 보이는 행만 그리기",
  try: "표를 빠르게 스크롤해 보세요. 1,000행이 끊기지 않고 이어지지만, 브라우저는 보이는 행과 그 앞뒤 몇 행만 그립니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "number", key: "overscan", label: "앞뒤에 미리 그릴 행", default: 10, min: 0, max: 20, step: 5, unit: "행" },
  {
    kind: "radio", key: "height", label: "표 높이", default: 480,
    choices: [{ value: 320, label: "320px" }, { value: 480, label: "480px" }, { value: 720, label: "720px" }],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객", size: 110 },
  { type: "text", key: "customer.region", header: "지역", size: 80 },
  { type: "number", key: "amount", header: "금액", size: 110 },
  { type: "date", key: "ordered_at", header: "주문일", withTime: true, size: 170 },
]);

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    rowNumbers: true,
    initial: { pageSize: 1000 },
  });
  // KokoTable 과 props 가 같고 본문만 보이는 줄만 그린다(@tanstack/react-virtual 필요)
  return <VirtualKokoTable table={table} maxHeight={opts.height} overscan={opts.overscan} paginationProps={{ pageSizeOptions: [100, 500, 1000] }} />;
}
