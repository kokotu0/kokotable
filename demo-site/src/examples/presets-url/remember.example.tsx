import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "사용자 설정 기억 — 열 너비, 순서, 표시, 페이지 크기",
  try: "툴바의 '컬럼'에서 열 하나를 숨기고 잠시 뒤 새로고침하세요. 열은 숨겨진 그대로입니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "rememberPageSize", label: "페이지 크기 기억", default: true },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객", size: 120 },
  { type: "text", key: "channel", header: "채널", size: 100 },
  { type: "number", key: "amount", header: "금액", size: 120 },
  { type: "date", key: "ordered_at", header: "주문일", size: 120 },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    key: "presets-remember",
    columns,
    remember: {
      include: opts.rememberPageSize
        ? ["columnSizing", "columnOrder", "columnVisibility", "pageSize"]
        : ["columnSizing", "columnOrder", "columnVisibility"],
    },
  });
  return <KokoTable table={table} />;
}
