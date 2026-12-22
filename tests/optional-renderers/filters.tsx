import { useState } from "react";
import { cascade, defineColumns, defineFilterKind, useKokoTable, type KokoColumn } from "kokotable";
import { KokoProvider, KokoTable, type KokoProviderProps } from "kokotable/table";

const products = [
  { idx: 11, name: "색연필", code: "P11" },
  { idx: 12, name: "공책", code: "P12" },
];
const rows = [
  { id: "ORD-A", name: "이하늘", amount: 100, ordered: "2025-01-01", shipped: "2025-01-01T00:00:00",
    paid: true, city: "서울", district: "강남", items: [{ product: 11, name: "색연필", quantity: 1 }] },
  { id: "ORD-B", name: "김바다", amount: 200, ordered: "2025-01-02", shipped: "2025-01-01T23:59:59",
    paid: false, city: "서울", district: "종로", items: [{ product: 11, name: "색연필", quantity: 3 }] },
  { id: "ORD-C", name: "이새봄", amount: 300, ordered: "2025-02-03", shipped: "2025-01-02T00:00:00",
    paid: true, city: "부산", district: "동래", items: [{ product: 12, name: "공책", quantity: 3 }] },
];
type Order = (typeof rows)[number];
const suffix = defineFilterKind({
  id: "suffix", dataKind: "text", variant: "text", defaultOperator: "endsWith",
  operators: {
    endsWith: {
      client: (cell, value: string) => String(cell).endsWith(value),
      describe: (value) => value,
    },
  },
});
const filterKinds: KokoProviderProps["filterKinds"] = {
  suffix: { editor: field => <input aria-label="이름 끝 글자" value={String(field.value ?? "")}
    onChange={event => field.onChange(event.currentTarget.value || undefined)} /> },
};
const city: KokoColumn<Order> = { type: "text", key: "city", header: "도시", options: ["서울", "부산"],
  filter: { variant: "select", allowEmpty: false } };
const id = defineColumns<Order>([{ type: "text", key: "id", header: "주문번호", filter: false }]);

const examples = {
  text: defineColumns<Order>([{ type: "text", key: "name", header: "이름" }]),
  number: defineColumns<Order>([{ type: "number", key: "amount", header: "금액",
    filter: { operators: ["equals"], defaultOperator: "equals" } }]),
  range: defineColumns<Order>([{ type: "number", key: "amount", header: "금액",
    filter: { operators: ["betweenInclusive"], defaultOperator: "betweenInclusive" } }]),
  date: defineColumns<Order>([{ type: "date", key: "ordered", header: "주문일",
    filter: { operators: ["equals"], defaultOperator: "equals" } }]),
  period: defineColumns<Order>([{ type: "date", key: "ordered", header: "주문일",
    filter: { operators: ["inPeriod"], defaultOperator: "inPeriod" } }]),
  datetime: defineColumns<Order>([{ type: "date", key: "shipped", header: "배송시각", withTime: true,
    filter: { operators: ["equals"], defaultOperator: "equals" } }]),
  boolean: defineColumns<Order>([{ type: "boolean", key: "paid", header: "입금", filter: { allowEmpty: false } }]),
  select: defineColumns<Order>([city]),
  multiSelect: defineColumns<Order>([{ type: "text", key: "district", header: "구",
    options: ["강남", "종로", "동래"], filter: { variant: "multiSelect", allowEmpty: false } }]),
  cascade: defineColumns<Order>([city, { type: "text", key: "district", header: "구",
    filter: { variant: "multiSelect", allowEmpty: false },
    options: cascade({ dependsOn: "city", items: rows.map(({ city, district }) =>
      ({ value: district, label: district, parent: city })) }),
  }]),
  relation: defineColumns<Order>([{
    type: "relation", key: "items", header: "품목", fields: [{ key: "name", header: "품목명" }],
    filter: { operators: ["hasAny"], defaultOperator: "hasAny" },
    cell: ({ row }) => row.items.map(item => item.name).join(", "),
  }]),
  linear: defineColumns<Order>([{
    type: "linear", key: "items", header: "구성", config: { relation: "items", target_fk: "product", quantity_field: "quantity" },
    editor: { label: "상품", searchFn: async keyword => products.filter(item => item.name.includes(keyword)) },
    cell: ({ row }) => row.items.map(item => item.name + " × " + item.quantity).join(", "),
  }]),
  custom: defineColumns<Order>([{ type: "text", key: "name", header: "이름", filter: { kind: suffix } }]),
};
type Example = keyof typeof examples;

const columnsOf = Object.fromEntries(Object.entries(examples).map(([key, columns]) => [key, [...id, ...columns]])) as Record<Example, typeof id>;

function ExampleTable({ active }: { active: Example }) {
  const table = useKokoTable({ key: "filter-" + active, columns: columnsOf[active], rows, apply: "instant" });
  return <KokoTable table={table} filterProps={{ collapseDetail: false }} />;
}

export default function Filters() {
  const [active, setActive] = useState<Example>("text");

  return <main>
    <nav aria-label="필터 종류">
      {Object.keys(examples).map(key =>
        <button key={key} type="button" aria-pressed={active === key} onClick={() => setActive(key as Example)}>{key}</button>)}
    </nav>
    <KokoProvider filterKinds={filterKinds} defaults={{ debounceMs: 0 }}>
      <ExampleTable key={active} active={active} />
    </KokoProvider>
  </main>;
}
