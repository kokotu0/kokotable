// PostgreSQL 에서만 드러나는 것 — KOKO_CONFORMANCE_PG_URL 이 있을 때만 돈다(tests/conformance/conformance-pg.sh).
// 가상 열 이름: 63바이트를 넘는 이름을 SQL 별칭으로 쓰면 잘려 값이 빈다.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openPostgres, type SeededDb } from "../examples/conformance/seed.js";
import { TABLES } from "../examples/conformance/tables.js";
import { assertContract } from "../src/request.js";
import { runTableRequest } from "../src/index.js";

const PG_URL = process.env.KOKO_CONFORMANCE_PG_URL;
const page = { pageIndex: 0, pageSize: 100 };

it("폐지된 분위 묶기 요청은 쿼리를 만들기 전에 거절한다", () => {
  expect(() => assertContract({ grouping: ["amount"], groupingTransforms: { amount: "quantile:4" }, pagination: page }, "request"))
    .toThrow(/groupingTransforms/);
});

describe.skipIf(!PG_URL)("Postgres 가상 열 이름", () => {
  let seeded: SeededDb;
  beforeAll(async () => {
    seeded = await openPostgres(PG_URL!, `virtual_alias_${process.pid}`);
  });
  afterAll(async () => seeded?.close());

  it("63바이트를 넘는 이름도 값이 그대로 온다", async () => {
    const long = "가".repeat(40);
    const request = { virtualColumns: { [long]: { expr: "{amount} * 2", type: "number" } }, sorting: [{ id: "idx", desc: false }], pagination: page };
    const body = await runTableRequest(seeded.db, TABLES.orders!, request);
    expect(body.data[0]![long]).toBe(3000);
  });
});
