import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const [, , url, file] = process.argv;
const db = new DatabaseSync(file, { readOnly: true });

async function api(path, request, status = 200) {
  const response = await fetch(url + path, {
    method: request === undefined ? "GET" : "POST",
    body: JSON.stringify(request),
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30000),
  });
  const json = await response.json();
  assert.equal(response.status, status, path + " " + (json.detail ?? ""));
  if (status >= 400) assert.ok(json.detail);
  return json;
}

const { koko } = JSON.parse(readFileSync(new URL("../../../package.json", import.meta.url), "utf8"));
assert.deepEqual(await api("/health"), { ok: true, contractVersion: koko.contractVersion });
const schema = await api("/schema");
assert.deepEqual(Object.keys(schema).sort(), ["counts", "erDiagram", "samples"]);
assert.equal(schema.counts.orders, db.prepare("SELECT count(*) AS n FROM orders").get().n);

const order = db.prepare("SELECT * FROM orders ORDER BY idx DESC LIMIT 1").get();
const where = (id, value, op = "equals") => ({
  columnFilters: [{ id, value }], columnFilterFns: { [id]: op },
});
const result = await api("/orders/query", where("idx", order.idx));
assert.equal(result.meta.total_count, 1);
assert.ok(result.meta.debug.sql && result.meta.debug.statements);
const [row] = result.data;
assert.equal(row.order_no, order.order_no);
assert.equal(row.amount, order.amount);
assert.equal(row.customer.idx, order.customer_idx);
assert.equal(Object.hasOwn(row, "customer_idx"), false);
const items = db.prepare("SELECT * FROM order_items WHERE order_idx = ? ORDER BY idx").all(order.idx);
assert.deepEqual(row.items.map(item => item.product.idx), items.map(item => item.product_idx));

// 목록과 피벗에 같은 상태와 최소 금액 조건을 건다.
const selected = db.prepare("SELECT idx, amount FROM orders WHERE status = ? ORDER BY amount DESC").all(order.status);
const bound = order.amount;
const ids = selected.filter(o => o.amount >= bound).map(o => o.idx).sort((a, b) => b - a);
const stages = { filterStages: [where("status", order.status), where("amount", bound, "greaterThanOrEqualTo")] };
const staged = await api("/orders/query", { ...stages, pagination: { pageSize: 20 } });
assert.equal(staged.meta.total_count, ids.length);
assert.deepEqual(staged.data.map(o => o.idx), ids.slice(0, 20));

const pivot = await api("/orders/pivot", {
  request: stages,
  spec: { axes: [[{ source: "status" }], [{ source: "channel" }]], values: [{ source: "amount", agg: "SUM" }] },
});
assert.equal(pivot.total_source_rows, ids.length);
assert.equal(pivot.facts.reduce((n, f) => n + f.values["amount@@SUM"], 0), selected.filter(o => o.amount >= bound).reduce((n, o) => n + o.amount, 0));
assert.equal((await api("/products/all")).length, schema.counts.products);
for (const path of ["categories", "regions", "products", "customers?limit=1"]) {
  assert.ok((await api("/lookups/" + path)).length);
}
await api("/lookups/customers?limit=0", undefined, 422);
await api("/orders/query", where("customer_idx", 1), 400);
await api("/missing/query", {}, 404);
db.close();
console.log("데모 주문", order.order_no, "단계별 필터", ids.length, "건 · 피벗 · 조회 경로 통과");
