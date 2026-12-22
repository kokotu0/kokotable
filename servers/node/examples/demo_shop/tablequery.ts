import { p90 } from "../p90.js";
import { sql } from "kysely";
import { type ColumnRef, defineTable, PAGE_SIZE_ALL } from "../../src/index.js";
import { models } from "./models.js";

export const limits = { maxPageSize: PAGE_SIZE_ALL };

// SQLAlchemy 는 정각에도 .000000 을 저장한다. 필터 경계와 그룹 경로가 쓰는 초 단위 값과 맞춘다.
const timestamp = (name: string) => (col: ColumnRef) => sql`replace(${col(name)}, '.000000', '')`;
const { created_at, ...customerColumns } = models.customers;
const { ordered_at, ...orderColumns } = models.orders;

const customers = defineTable({
  name: "customers",
  columns: customerColumns,
  computed: { created_at: { ...created_at, expr: timestamp("created_at") } },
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
  columns: { ...orderColumns, customer_idx: { ...orderColumns.customer_idx, hidden: true } },
  computed: { ordered_at: { ...ordered_at, expr: timestamp("ordered_at") } },
  relations: {
    customer: { kind: "manyToOne", table: customers, localKey: "customer_idx", remoteKey: "idx", columns: ["idx", "name", "grade", "region", "city"] },
    items: { kind: "oneToMany", table: order_items, localKey: "idx", remoteKey: "order_idx", columns: ["idx", "product_idx", "product", "quantity", "unit_price"] },
  },
  globalSearch: ["order_no", "memo", "customer.name", "items.product.name", "status", "channel"],
});

export const tables = { orders, customers, products, order_items };
