import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";
import Database from "better-sqlite3";
import { sql } from "kysely";
import { afterAll, beforeAll, expect, it } from "vitest";
import { openDemoShop } from "../examples/demo-shop.js";
import { listen } from "../examples/http.js";

let dir: string;
let file: string;
let shop: Awaited<ReturnType<typeof openDemoShop>>;
let server: Server;
let base: string;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "koko-demo-shop-"));
  file = path.join(dir, "shop.db");
  const fixture = new Database(file);
  try {
    fixture.exec(`
      CREATE TABLE customers (idx INTEGER PRIMARY KEY, name TEXT, grade TEXT, region TEXT, created_at DATETIME, city TEXT);
      CREATE TABLE products (idx INTEGER PRIMARY KEY, name TEXT, category TEXT, price INTEGER);
      CREATE TABLE orders (idx INTEGER PRIMARY KEY, order_no TEXT UNIQUE, customer_idx INTEGER REFERENCES customers,
        status TEXT, channel TEXT, ordered_at DATETIME, amount INTEGER, quantity INTEGER, memo TEXT, paid BOOLEAN);
      CREATE TABLE order_items (idx INTEGER PRIMARY KEY, order_idx INTEGER REFERENCES orders, product_idx INTEGER REFERENCES products,
        quantity INTEGER, unit_price INTEGER);
      INSERT INTO customers VALUES (1, '김민준', 'VIP', '제주', '2024-04-01 01:02:03.000000', '제주시'),
                                   (2, '박민준', 'GOLD', '서울', '2024-05-01 02:00:00.000000', '마포구');
      INSERT INTO products VALUES (7, '무선 이어폰', '전자', 500), (8, '원목 책상', '가구', 200);
      INSERT INTO orders VALUES (10, 'A', 1, '완료', '매장', '2025-01-02 10:00:00.000000', 1700, 7, NULL, 1),
                                (20, 'B', 2, '대기', '전화', '2025-01-03 10:00:00.000000', 3000, 6, '배송', 0),
                                (30, 'C', 1, '완료', '온라인', '2025-01-04 10:00:00.000000', 200, 1, NULL, 1);
      INSERT INTO order_items VALUES (1, 10, 7, 1, 500), (2, 10, 8, 6, 200), (3, 20, 7, 6, 500), (4, 30, 8, 1, 200);
    `);
  } finally {
    fixture.close();
  }
  shop = await openDemoShop(file);
  server = await listen(shop.app, 0);
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("TCP 주소가 없다");
  base = `http://${address.address}:${address.port}`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  await shop?.db.destroy();
  rmSync(dir, { recursive: true });
});

it("저장소 루트에서 --port 0 으로 띄우면 첫 줄의 URL 로 바로 접속할 수 있다", async ({ onTestFinished }) => {
  const loader = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
  const child = spawn(process.execPath, ["--import", loader, "servers/node/examples/demo-shop.ts", "--db", file, "--port", "0"], {
    cwd: fileURLToPath(new URL("../../../", import.meta.url)),
    stdio: ["ignore", "pipe", "inherit"],
  });
  const closed = once(child, "close");
  onTestFinished(async () => {
    child.kill("SIGTERM");
    await closed;
  });
  const lines = createInterface({ input: child.stdout });
  const first = await lines[Symbol.asyncIterator]().next();
  const url = first.value?.match(/http:\/\/127\.0\.0\.1:[1-9]\d*/)?.[0];
  expect(url).toBeTruthy();
  expect(await (await fetch(`${url}/health`)).json()).toMatchObject({ ok: true });
});

it("지정한 SQLite 파일을 읽기 전용으로 열며 없는 파일을 만들지 않는다", async () => {
  await expect(sql`UPDATE orders SET paid = paid WHERE idx = 10`.execute(shop.db)).rejects.toMatchObject({ code: "SQLITE_READONLY" });
  await expect(openDemoShop(path.join(dir, "absent.db"))).rejects.toMatchObject({ code: "SQLITE_CANTOPEN" });
});

it("브라우저의 사전 요청에는 루프백 출처만 허용한다", async () => {
  for (const origin of ["http://localhost:5173", "http://127.0.0.1:4173", "http://localhost.example"]) {
    const response = await fetch(`${base}/orders/query`, { method: "OPTIONS", headers: { Origin: origin, "Access-Control-Request-Method": "POST" } });
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(origin === "http://localhost.example" ? null : origin);
  }
});
