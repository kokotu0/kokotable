// npm run build 뒤 같은 쇼핑몰 DB를 읽는 네 데모 주소로 실행한다.
import assert from "node:assert/strict";
import { defineColumns } from "kokotable";
import { filterAndSortRows, runClientPivot, transposePivot } from "kokotable/engine";
import { serverPivotResultFromLong } from "kokotable/engine";

const apis = ["VITE_DEMO_API", "VITE_DEMO_NODE_API", "VITE_DEMO_RUST_API", "VITE_DEMO_JAVA_API"].map(name => {
  assert(process.env[name], name);
  return process.env[name];
});
const orders = await (await fetch(`${apis[0]}/orders/all`)).json();
assert.equal(orders.length, 30000);

const columns = defineColumns([
  { type: "date", key: "ordered_at", header: "주문일" },
  { type: "text", key: "customer.grade", header: "고객 등급" },
]);
const labelOf = (key, value) => key === "paid" ? (value ? "입금" : "미입금") : undefined;
const channel = { source: "channel" };
const grade = { source: "customer.grade" };
const status = { source: "status" };
const values = [{ source: "amount", agg: "SUM" }, { source: "amount", agg: "AVG" }, { source: "order_no", agg: "COUNT" }];
const nested = { axes: [[channel, grade], [status]], values };
const date = transform => ({ source: "ordered_at", transform });
const filter = (id, fn, value) => ({ columnFilters: [{ id, value }], columnFilterFns: { [id]: fn } });
const cases = [
  ["채널·상태", { axes: [[channel], [status]], values }, {}],
  ["등급·입금", { axes: [[grade], [{ source: "paid" }]], values }, {}],
  ["기간", nested, filter("ordered_at", "betweenInclusive", ["2026-11-01", "2026-11-30"])],
  ["축 뒤집기", transposePivot(nested), {}],
  ...["quarter", "month"].map(period => [period, { axes: [[channel], [date("year"), date(period)]], values },
    filter("customer.grade", "inArray", ["VIP"])]),
];

// count는 각 엔진이 접은 입력 건수(원본 주문 또는 집계 레코드)다. 주문 수는 cells와 total의 order_no_COUNT로 비교한다.
function comparable({ rows, ...rest }) {
  const row = ({ count, children, ...node }) => ({ ...node, children: children?.map(row) });
  return { ...rest, rows: rows.map(row) };
}

for (const [name, spec, request] of cases) {
  const rows = filterAndSortRows(orders, columns, request);
  assert(rows.length && (!request.columnFilters || rows.length < orders.length));
  const expected = comparable(runClientPivot(rows, spec, { columns, labelOf }));
  await Promise.all(apis.map(async api => {
    const response = await fetch(`${api}/orders/pivot`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request, spec }),
    });
    if (!response.ok) throw new Error(`${api} ${name}: ${response.status} ${await response.text()}`);
    const body = await response.json();
    assert.equal(body.total_source_rows, rows.length, `${api} ${name}`);
    const actual = comparable(serverPivotResultFromLong(body, spec, { labelOf }));
    assert.deepEqual(actual, expected, `${api} ${name}`);
  }));
  console.log(name, expected.grandTotal);
}
