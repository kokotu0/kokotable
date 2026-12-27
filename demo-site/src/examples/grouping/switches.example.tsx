import { useMemo } from "react";
import { lookup } from "../_shared/lookup";
import { defineColumns, cascade, load } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, ExamplePreset, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "어디까지 묶을 수 있게 할지 정하기",
  try: "상태 묶기 허용을 끄세요. ‘열을 골라 묶기’ 목록에서 상태가 빠집니다. 표의 그룹핑을 끄면 그룹핑 바도 사라집니다.",
  modes: ["server", "client"],
  resource: "orders",
  features: ["presets"],
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "status", label: "상태 묶기 허용", default: true, remount: true },
  { kind: "switch", key: "grouping", label: "표의 그룹핑", default: true, remount: true },
  { kind: "switch", key: "drag", label: "헤더 끌기", default: true },
];

export const presets: ExamplePreset[] = [
  {
    name: "금액 10만 원 단위 › 지역",
    description: "금액을 10만 원 단위로 묶고 그 안을 '시·도 / 시·군' 하나로 나눈다.",
    state: {
      grouping: ["amount", "customer.region"],
      groupingTransforms: { amount: "range_100k" },
      groupingCascade: { "customer.region": "leaf" },
    },
  },
  {
    name: "경기도 시·군별 월 주문",
    description: "지역을 경기도로 좁히고 시·도 › 시·군 › 주문 월 세 단계로 묶는다. 취소 주문은 뺀다.",
    state: {
      columnFilters: [
        { id: "customer.region", value: ["경기"] },
        { id: "status", value: ["대기", "진행", "완료"] },
      ],
      columnFilterFns: { "customer.region": "inArray", status: "inArray" },
      grouping: ["customer.region", "ordered_at"],
      groupingTransforms: { ordered_at: "year_month" },
      groupingCascade: { "customer.region": "levels" },
    },
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 210 },
    { type: "text", key: "status", header: "상태", align: "center", options: ["대기", "진행", "완료", "취소"], filter: "multiSelect", group: opts.status },
    { type: "text", key: "channel", group: true, header: "채널", options: ["온라인", "매장", "전화"] },
    { type: "text", key: "customer.grade", group: true, header: "고객 등급", options: ["VIP", "GOLD", "NORMAL"] },
    {
      type: "text", key: "customer.region", group: true, header: "지역",
      options: cascade({
        levels: ["customer.region", "customer.city"], tree: true,
        items: load(async () => {
          const customers = await lookup("/lookups/customers");
          const regions = [...new Set(customers.map((c) => c.region))].sort();
          const cities = [...new Map(customers.map((c) => [`${c.region}/${c.city}`, c])).values()];
          return [
            ...regions.map((r) => ({ value: r, label: r })),
            ...cities.map((c) => ({ value: c.city, label: c.city, parent: c.region })),
          ];
        }),
      }),
      cell: { render: ({ row }) => `${row.customer.region} › ${row.customer.city}` },
    },
    { type: "date", key: "ordered_at", group: true, header: "주문일" },
    { type: "number", key: "amount", header: "금액", agg: "sum", group: { transforms: ["range_100k", "range_1m"] } },
  ]), [opts.status]);
  const table = useKokoTable({
    ...source,
    columns,
    // 11월 한 달로 좁혀 시작한다 — 펼친 그룹은 그 안의 행을 모두 그리므로(클라이언트 모드)
    initial: { filters: { ordered_at: ["2026-11-01", "2026-11-30"] }, pageSize: 10 },
    // 머리 끌기를 끄면 열 순서 바꾸기와 머리를 그룹 바로 끌기가 함께 꺼진다
    features: { group: opts.grouping, columnDrag: opts.drag },
  });
  return <KokoTable table={table} showEmptyGroupingBar />;
}
