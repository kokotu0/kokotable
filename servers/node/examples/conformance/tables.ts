// 공통 시험 묶음(tests/conformance/)의 서버 표 선언 — tests/conformance/seed/tables.json 을 이 패키지의 선언으로 옮긴 것.
// Python 의 같은 선언은 servers/python/examples/conformance/app.py 의 TABLES 다. 시험(tests/)과 Express 예제가 함께 쓴다.
import { p90 } from "../p90.js";
import { defineTable, type KokoTableOptions } from "../../src/index.js";

export const customers = defineTable({
  name: "customers",
  columns: {
    idx: { type: "integer" },
    name: { type: "text" },
    grade: { type: "enum", values: ["VIP", "GOLD", "NORMAL"] },
    region: { type: "text", nullable: true },
  },
  globalSearch: ["name", "grade", "region"],
});

export const orderItems = defineTable({
  name: "order_items",
  columns: {
    idx: { type: "integer" },
    order_idx: { type: "integer" },
    sku: { type: "text" },
    unit_price: { type: "integer" },
    qty: { type: "integer" },
    deleted: { type: "boolean", hidden: true },
  },
  // DB 에 없는 열 — 응답 행에 싣고 필터 · 정렬 · 묶기 · 집계에 같은 값으로 쓴다
  computed: { line_total: { type: "integer", expr: "unit_price * qty" } },
  softDelete: "deleted",
  globalSearch: ["sku"],
});

export const orders = defineTable({
  name: "orders",
  aggregations: [p90],
  columns: {
    idx: { type: "integer" },
    order_no: { type: "text" },
    name: { type: "text", nullable: true },
    status: { type: "enum", values: ["대기", "진행", "완료", "취소"] },
    amount: { type: "integer", nullable: true },
    rate: { type: "number", nullable: true },
    region: { type: "text", nullable: true },
    memo: { type: "text", nullable: true },
    paid: { type: "boolean", nullable: true },
    created_at: { type: "datetime" },
    due_date: { type: "date", nullable: true },
    planned_process_date: { type: "datetime", nullable: true },
    // 서버만 쓰는 열 — 응답에 싣지 않고 요청이 이름 대면 400
    customer_idx: { type: "integer", hidden: true },
    secret: { type: "text", hidden: true },
    deleted: { type: "boolean", hidden: true },
  },
  relations: {
    customer: { kind: "manyToOne", table: customers, localKey: "customer_idx", remoteKey: "idx", columns: ["idx", "name", "grade", "region"] },
    items: { kind: "oneToMany", table: orderItems, localKey: "idx", remoteKey: "order_idx", columns: ["idx", "sku", "unit_price", "qty"], softDelete: "deleted" },
  },
  softDelete: "deleted",
  // 클라이언트 실행기와 같은 칸만 — 자동 탐색에 맡기면 답이 갈린다
  globalSearch: ["order_no", "name", "status", "region", "memo", "customer.name"],
});

export const parityRows = defineTable({
  name: "parity_rows",
  columns: {
    idx: { type: "integer" },
    name: { type: "text", nullable: true },
    amount: { type: "integer", nullable: true },
  },
  globalSearch: ["name"],
});

export const stageRows = defineTable({
  name: "stage_rows",
  columns: {
    idx: { type: "integer" },
    name: { type: "text" },
    region: { type: "text", nullable: true },
    score: { type: "integer", nullable: true },
    amount: { type: "number", nullable: true },
  },
  globalSearch: ["name", "region"],
});

export const percentileRows = defineTable({
  name: "percentile_rows",
  aggregations: [p90],
  columns: {
    idx: { type: "integer" },
    name: { type: "text" },
    amount: { type: "integer", nullable: true },
  },
  globalSearch: ["name"],
});

export const periodRows = defineTable({
  name: "period_rows",
  columns: {
    idx: { type: "integer" },
    name: { type: "text" },
    created_at: { type: "datetime" },
  },
  globalSearch: ["name"],
});

const shipmentParts = defineTable({
  name: "shipment_parts",
  columns: {
    idx: { type: "integer" },
    line_idx: { type: "integer" },
    part: { type: "text" },
    qty: { type: "integer" },
    deleted: { type: "boolean", hidden: true },
  },
  softDelete: "deleted",
  globalSearch: ["part"],
});

const shipmentLines = defineTable({
  name: "shipment_lines",
  columns: {
    idx: { type: "integer" },
    shipment_idx: { type: "integer" },
    product: { type: "text" },
    qty: { type: "integer" },
    deleted: { type: "boolean", hidden: true },
  },
  relations: {
    parts: { kind: "oneToMany", table: shipmentParts, localKey: "idx", remoteKey: "line_idx", columns: ["idx", "part", "qty"], softDelete: "deleted" },
  },
  softDelete: "deleted",
  globalSearch: ["product"],
});

const shipments = defineTable({
  name: "shipments",
  columns: {
    idx: { type: "integer" },
    no: { type: "text" },
    status: { type: "enum", values: ["대기", "완료"] },
    amount: { type: "integer" },
    customer_idx: { type: "integer", nullable: true, hidden: true },
  },
  relations: {
    customer: { kind: "manyToOne", table: customers, localKey: "customer_idx", remoteKey: "idx", columns: ["idx", "name", "grade", "region"] },
    lines: { kind: "oneToMany", table: shipmentLines, localKey: "idx", remoteKey: "shipment_idx", columns: ["idx", "product", "qty"], softDelete: "deleted" },
  },
  globalSearch: ["no", "status"],
});

export const TABLES: Record<string, KokoTableOptions> = {
  customers,
  orders,
  order_items: orderItems,
  parity_rows: parityRows,
  percentile_rows: percentileRows,
  stage_rows: stageRows,
  period_rows: periodRows,
  shipments,
  shipment_lines: shipmentLines,
  shipment_parts: shipmentParts,
};
