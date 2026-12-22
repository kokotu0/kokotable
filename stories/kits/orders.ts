import { defineColumns, type GroupByEntry } from "kokotable";
import { useKokoTable } from "kokotable/table";

interface Order {
  number: string;
  product: string;
  amount: number;
}

const goods = ["수건", "연필", "책갈피", "장바구니", "머그잔"];

const rows: Order[] = Array.from({ length: 200 }, (_, index) => ({
  number: "ORD-" + String(index + 1).padStart(3, "0"),
  product: goods[index % goods.length]!,
  amount: ((index * 13) % 41 + 1) * 1000,
}));

const columns = defineColumns<Order>([
  { type: "text", key: "number", header: "주문번호" },
  { type: "text", key: "product", group: true, header: "상품" },
  { type: "number", key: "amount", header: "금액", agg: "sum" },
]);

/** 키트마다 같은 주문 표 — 고르기를 켜고, 처음 쪽 크기 · 묶기만 이야기마다 다르다 */
export function useOrders(initial?: { pageSize?: number; groupBy?: GroupByEntry<Order>[] }) {
  return useKokoTable({ features: { group: true }, rows: rows, columns, select: true, initial });
}

/** 고른 행을 옅게 칠한다 */
export const orderStyles = {
  row: ({ selected }: { selected?: boolean }) => selected ? { style: { backgroundColor: "#2563eb22" } } : undefined,
};
