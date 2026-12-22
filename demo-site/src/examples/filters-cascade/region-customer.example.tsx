import { useMemo } from "react";
import { defineColumns, cascade, load } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { lookup } from "../_shared/lookup";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "지역 → 고객 — 화면에는 이름, 요청에는 번호",
  try: "지역을 고른 뒤 고객 목록을 여세요. 그 지역의 고객만 이름으로 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "customerImmediate", label: "고객 즉시 조회", default: false, disabledValue: false, disabled: (_, { searchMode }) => searchMode === "button" && "검색 버튼을 쓸 때는 검색을 눌러야 적용됩니다." },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200 },
    {
      type: "text",
      key: "customer.region", header: "지역",
      options: load(async () => (await lookup("/lookups/regions")).map((r) => ({ value: r, label: r }))),
    },
    // 값은 idx, 라벨은 이름 — 칸도 라벨로 그린다. 서버는 종속을 모르고 평범한 inArray 만 받는다
    {
      type: "number",
      key: "customer.idx",
      header: "고객",
      options: cascade({
        dependsOn: "customer.region",
        items: load(async () => (await lookup("/lookups/customers")).map((c) => ({ value: c.idx, label: c.name, parent: c.region }))),
      }),
      filter: { variant: "multiSelect", apply: opts.searchMode === "auto" ? "instant" : undefined, debounceMs: opts.customerImmediate ? 0 : undefined },
    },
    { type: "number", key: "amount", header: "금액" },
  ]), [opts.customerImmediate, opts.searchMode]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
