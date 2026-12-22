import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "여러 열을 한 헤더로 묶기",
  try: "'고객' 헤더를 '주문' 앞으로 끌어 놓으세요. 이름과 등급이 함께 옮겨집니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "grouped", label: "묶은 헤더", default: true, remount: true },
];

// 머리만 묶는다 — 필터 · 검색 · 컬럼 표시 메뉴는 묶음 안의 잎 열을 본다
const headerTree = defineColumns<OrderRow>([
  { header: "주문", columns: [
    { type: "text", key: "order_no", header: "번호", size: 150 },
    { type: "date", key: "ordered_at", header: "주문일", size: 120 },
  ] },
  { header: "고객", columns: [
    { type: "text", key: "customer.name", header: "이름", size: 110 },
    { type: "text", key: "customer.grade", header: "등급", size: 100 },
  ] },
  { header: "실적", columns: [
    { type: "number", key: "quantity", header: "수량", size: 90 },
    { type: "number", key: "amount", header: "금액", size: 130 },
  ] },
]);
// 한 줄 머리 — 묶음을 풀어 잎 열만 넘긴다
const leaves = headerTree.flatMap((group) => ("columns" in group && group.columns) || [group]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns: opts.grouped ? headerTree : leaves,
  });
  return <KokoTable table={table} />;
}
