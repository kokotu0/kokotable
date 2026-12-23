import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "끝까지 내리면 다음 주문을 이어 받기",
  try: "표를 끝까지 내려 보세요. 주문이 이어서 나오고 표 아래의 받은 건수가 늘어납니다. 필터를 걸면 맨 위에서 다시 시작합니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "pageSize", label: "한 번에 받을 행", default: 30, remount: true,
    choices: [{ value: 15, label: "15행" }, { value: 30, label: "30행" }, { value: 100, label: "100행" }],
  },
  {
    kind: "radio", key: "height", label: "표 높이", default: 480,
    choices: [{ value: 320, label: "320px" }, { value: 480, label: "480px" }],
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
    infinite: true,
    rowNumbers: true,
    initial: { pageSize: opts.pageSize, sort: "-ordered_at" },
  });
  return <KokoTable table={table} contentProps={{ maxHeight: opts.height }} />;
}
