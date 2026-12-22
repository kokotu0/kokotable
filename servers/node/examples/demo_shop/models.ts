import type { ColumnOptions } from "../../src/index.js";

export type ShopColumn = ColumnOptions & { references?: string; unique?: boolean };

export const models = {
  customers: {
    idx: { type: "integer" },
    name: { type: "text" },
    grade: { type: "enum", values: ["VIP", "GOLD", "NORMAL"] },
    region: { type: "text" },
    city: { type: "text" },
    created_at: { type: "datetime" },
  },
  orders: {
    idx: { type: "integer" },
    order_no: { type: "text", unique: true },
    customer_idx: { type: "integer", references: "customers" },
    status: { type: "enum", values: ["대기", "진행", "완료", "취소"] },
    channel: { type: "enum", values: ["온라인", "매장", "전화"] },
    ordered_at: { type: "datetime" },
    amount: { type: "integer" },
    quantity: { type: "integer" },
    memo: { type: "text", nullable: true },
    paid: { type: "boolean" },
  },
  order_items: {
    idx: { type: "integer" },
    order_idx: { type: "integer", references: "orders" },
    product_idx: { type: "integer", references: "products" },
    quantity: { type: "integer" },
    unit_price: { type: "integer" },
  },
  products: {
    idx: { type: "integer" },
    name: { type: "text" },
    category: { type: "text" },
    price: { type: "integer" },
  },
} as const satisfies Record<string, Record<string, ShopColumn>>;
