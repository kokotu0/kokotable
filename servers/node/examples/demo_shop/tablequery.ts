import { p90 } from "../p90.js";
import { defineTable, PAGE_SIZE_ALL } from "../../src/index.js";
import { models } from "./models.js";

export const limits = { maxPageSize: PAGE_SIZE_ALL };

const customers = defineTable({
  name: "customers",
  columns: models.customers,
  globalSearch: ["name", "region"],
});

const products = defineTable({
  name: "products",
  columns: models.products,
  globalSearch: ["name", "category"],
});

const order_items = defineTable({
  name: "order_items",
  columns: models.order_items,
  computed: { line_total: { type: "integer", expr: "unit_price * quantity" } },
  relations: {
    product: { kind: "manyToOne", table: products, localKey: "product_idx", remoteKey: "idx", columns: ["idx", "name", "category"] },
  },
  globalSearch: ["product.name", "product.category"],
});

const orders = defineTable({
  name: "orders",
  aggregations: [p90],
  columns: { ...models.orders, customer_idx: { ...models.orders.customer_idx, hidden: true } },
  relations: {
    customer: { kind: "manyToOne", table: customers, localKey: "customer_idx", remoteKey: "idx", columns: ["idx", "name", "grade", "region", "city"] },
    items: { kind: "oneToMany", table: order_items, localKey: "idx", remoteKey: "order_idx", columns: ["idx", "product_idx", "product", "quantity", "unit_price"] },
  },
  globalSearch: ["order_no", "memo", "customer.name", "items.product.name", "status", "channel"],
});

export const tables = { orders, customers, products, order_items };
