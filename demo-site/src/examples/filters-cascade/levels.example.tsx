import { useMemo } from "react";
import { defineColumns, cascade } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "열 하나로 여러 단계 정렬하기 — levels",
  try: "등급의 헤더를 눌러 정렬하세요. 같은 등급 안에서는 지역 순서로 놓입니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "region", label: "지역 레벨 추가", default: true },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200 },
    // 통합 컬럼의 key 는 실제 필드(첫 레벨)여야 걸린다. 선택지를 레벨로 좁히지는 않는다
    {
      type: "text",
      key: "customer.grade",
      header: "등급",
      options: cascade({
        levels: opts.region ? ["customer.grade", "customer.region"] : ["customer.grade"],
        items: (["VIP", "GOLD", "NORMAL"] as const).map((g) => ({ value: g, label: g })),
      }),
    },
    // 레벨 키(customer.region)는 따로 열을 두지 않는다 — 그 키의 연산자는 통합 컬럼이 이미 쥐고 있다
    { type: "display", id: "region_view", header: "지역", cell: ({ row }) => row.customer.region },
    { type: "number", key: "amount", header: "금액" },
  ]), [opts.region]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
