// PostgreSQL 에서만 드러나는 것 — KOKO_CONFORMANCE_PG_URL 이 있을 때만 돈다(tests/conformance/conformance-pg.sh).
// 가상 열 이름: 63바이트를 넘는 이름을 SQL 별칭으로 쓰면 잘려 값이 빈다.
// 값의 타입: 열의 타입과 다른 값을 그대로 견주면 500 이다.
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

  it("값은 열의 타입으로 견준다 — 들어갈 수 없는 값의 그룹은 없다", async () => {
    const run = async (request: object) => (await runTableRequest(seeded.db, TABLES.orders!, { sorting: [{ id: "idx", desc: false }], pagination: page, ...request })).data.map((row) => row.idx);
    const open = (key: string, value: unknown) => run({ grouping: [key], groupExpansion: { path: [{ key, value }], offset: 0, limit: 100 } });
    expect(await open("amount", "1500")).toEqual([1, 6, 13]);
    for (const [key, value] of [["amount", "abc"], ["amount", ""], ["amount", true], ["created_at", "abc"], ["created_at", 5], ["created_at", "0000-01-01"], ["region", 1]] as const) {
      expect(await open(key, value)).toEqual([]);
    }
    const filter = (id: string, operator: string, value: unknown) => run({ columnFilters: [{ id, value }], columnFilterFns: { [id]: operator } });
    expect(await filter("region", "inArray", [1])).toEqual([]);
    expect(await filter("amount", "inArray", [true, 1500])).toEqual([1, 6, 13]);
    expect(await filter("items", "hasAny", { groups: [{ conditions: [{ column: "qty", operator: "lessThan", value: true }] }] })).toEqual([]);
    await expect(filter("created_at", "equals", "0000-01-01")).rejects.toThrow("year 0 is out of range");
  });

  it("63바이트를 넘는 이름도 값이 그대로 온다", async () => {
    const long = "가".repeat(40);
    const request = { virtualColumns: { [long]: { expr: "{amount} * 2", type: "number" } }, sorting: [{ id: "idx", desc: false }], pagination: page };
    const body = await runTableRequest(seeded.db, TABLES.orders!, request);
    expect(body.data[0]![long]).toBe(3000);
  });
});
