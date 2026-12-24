// 데모의 '서버 코드' 탭이 보여 주는 연결 예시(examples/connect). DB 파일마다 연결 파일을 하나씩 붙여 실제로 묻는다.
// SQLite 는 늘, Postgres 는 KOKO_CONFORMANCE_PG_URL 이 있을 때(tests/conformance/conformance-pg.sh).
import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";
import { type Kysely, sql } from "kysely";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listen } from "../examples/http.js";
import type { TableResponse } from "../src/index.js";

const PG_URL = process.env.KOKO_CONFORMANCE_PG_URL;
const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function open(name: "sqlite" | "postgres"): Promise<Kysely<any>> {
  const dir = mkdtempSync(path.join(tmpdir(), "koko-connect-"));
  cleanups.push(() => rmSync(dir, { recursive: true }));
  vi.stubEnv("DATABASE_URL", name === "sqlite" ? path.join(dir, "shop.db") : `${PG_URL}?options=-csearch_path%3Dkoko_connect_node`);
  const { db }: { db: Kysely<any> } = await import(`../examples/connect/${name}.ts`);
  cleanups.push(() => db.destroy());
  const at = name === "sqlite" ? "DATETIME" : "TIMESTAMP";
  for (const statement of [
    ...(name === "postgres" ? ["DROP SCHEMA IF EXISTS koko_connect_node CASCADE", "CREATE SCHEMA koko_connect_node"] : []),
    `CREATE TABLE customers (idx INTEGER PRIMARY KEY, name TEXT, grade TEXT, region TEXT, city TEXT, created_at ${at})`,
    "CREATE TABLE products (idx INTEGER PRIMARY KEY, name TEXT, category TEXT, price INTEGER)",
    `CREATE TABLE orders (idx INTEGER PRIMARY KEY, order_no TEXT, customer_idx INTEGER, status TEXT, channel TEXT,
      ordered_at ${at}, amount INTEGER, quantity INTEGER, memo TEXT, paid BOOLEAN)`,
    "CREATE TABLE order_items (idx INTEGER PRIMARY KEY, order_idx INTEGER, product_idx INTEGER, quantity INTEGER, unit_price INTEGER)",
    "INSERT INTO customers VALUES (1, '김하늘', 'VIP', '서울', '마포구', '2026-01-01 09:00:00'), (2, '이바다', 'GOLD', '제주', '제주시', '2026-01-01 09:00:00')",
    "INSERT INTO products VALUES (7, '무선 이어폰', '전자', 500)",
    `INSERT INTO orders VALUES (1, 'A', 1, '완료', '매장', '2026-01-02 09:00:00', 500, 1, NULL, TRUE),
      (2, 'B', 2, '완료', '매장', '2026-01-02 09:00:00', 1000, 2, NULL, FALSE), (3, 'C', 1, '완료', '매장', '2026-01-02 09:00:00', 1500, 3, NULL, FALSE)`,
    "INSERT INTO order_items VALUES (1, 1, 7, 1, 500), (2, 2, 7, 2, 500), (3, 3, 7, 3, 500)",
  ]) await sql.raw(statement).execute(db);
  return db;
}

describe.each(["sqlite", "postgres"] as const)("%s", (name) => {
  it.skipIf(name === "postgres" && !PG_URL).each(["route", "route_scoped"])("%s 로 연 주소가 주문을 준다", async (connection) => {
    const db = await open(name);
    const app = express();
    (await import(`../examples/connect/${connection}.ts`)).connect(app, db);
    const server = await listen(app, 0);
    cleanups.push(() => new Promise((resolve) => server.close(resolve)));
    const scoped = connection === "route_scoped";
    const post = (body: unknown, headers: Record<string, string> = scoped ? { "X-Customer": "1" } : {}) =>
      fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/orders/query`, {
        method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body),
      });
    const ask = async (body: unknown) => (await post(body)).json() as Promise<TableResponse>;

    const page = await ask({});
    expect(page.data.map((row) => row.idx)).toEqual(scoped ? [3, 1] : [3, 2, 1]);
    expect(page.meta.total_count).toBe(page.data.length);
    expect(page.data.at(-1)).toMatchObject({
      ordered_at: "2026-01-02T09:00:00", paid: true, customer: { name: "김하늘" }, items: [{ product: { name: "무선 이어폰" } }],
    });
    // 띄어쓰기를 무시하는 검색은 SQLite 에서는 등록한 함수로 돈다
    expect((await ask({ globalFilter: "무선이어폰" })).meta.total_count).toBe(page.data.length);
    // 조건은 남의 행을 콕 집어 물어도 걸린다
    const other = await ask({ columnFilters: [{ id: "customer.name", value: "이바다" }] });
    expect(other.data.map((row) => row.idx)).toEqual(scoped ? [] : [2]);
    expect((await post({ columnFilters: [{ id: "customer_idx", value: 1 }] })).status).toBe(400);
    if (scoped) expect((await post({}, {})).status).toBe(401);
  });
});
