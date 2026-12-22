import { defineColumns, type TableRequest } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "달력 100종에서 가격과 판매량으로 거르기",
  try: "‘적용할 조건’을 ‘가격과 판매량’으로 바꾸세요. 2,900원 이하인 달력 20종 중 많이 팔린 두 종만 남습니다.",
  modes: ["client"],
  resource: "products",
  local: true,
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "order", label: "적용할 조건", default: "price", remount: true, resetConditions: true,
    choices: [
      { value: "price", label: "가격만" },
      { value: "both", label: "가격과 판매량" },
    ],
  },
];

const calendars = Array.from({ length: 100 }, (_, i) => ({
  name: `달력 ${i + 1}호`,
  price: 1000 + i * 100,
  sales: (i + 1) * 10,
}));
type Calendar = typeof calendars[number];

type Stage = NonNullable<TableRequest["filterStages"]>[number];
const price: Stage = {
  columnFilters: [{ id: "price", value: 2900 }],
  columnFilterFns: { price: "lessThanOrEqualTo" },
};
const sales: Stage = {
  columnFilters: [{ id: "sales", value: 190 }],
  columnFilterFns: { sales: "greaterThanOrEqualTo" },
};
const stages: Record<string, TableRequest["filterStages"]> = {
  price: [price],
  both: [price, sales],
};

const columns = defineColumns<Calendar>([
  { type: "text", key: "name", header: "상품명" },
  { type: "number", key: "price", header: "가격(원)" },
  { type: "number", key: "sales", header: "판매량(개)" },
]);

export default function Example({ opts }: ExampleProps<Calendar>) {
  const table = useKokoTable({
    rows: calendars,
    columns,
    initial: { filterStages: stages[opts.order] },
  });
  return <KokoTable table={table} />;
}
