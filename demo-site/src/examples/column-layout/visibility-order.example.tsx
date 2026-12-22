import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "열 숨기기와 처음 순서",
  try: "툴바의 '컬럼'에서 메모를 켜 보세요. 고객 번호는 hidden: \"always\"라 목록에 없습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "memoHidden", label: "메모 처음엔 숨김", default: true, remount: true, hint: "hidden: true — 열 표시 메뉴에서 켤 수 있다" },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  // 처음 열 순서는 배열 순서다
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "date", key: "ordered_at", header: "주문일" },
    { type: "text", key: "order_no", header: "주문번호", size: 200 },
    { type: "text", key: "customer.name", header: "고객" },
    { type: "number", key: "amount", header: "금액" },
    { type: "text", key: "memo", header: "메모", hidden: opts.memoHidden },
    { type: "number", key: "customer.idx", header: "고객 번호", hidden: "always", filter: false }, // 표에는 영영 안 나온다
  ]), [opts.memoHidden]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
