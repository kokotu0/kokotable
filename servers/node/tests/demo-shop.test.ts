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
import { registerSqliteFunctions, type TableResponse } from "../src/index.js";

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

function post(table: string, body: unknown) {
  return fetch(`${base}/${table}/query`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

async function query(table: string, body: unknown) {
  const response = await post(table, body);
  const result = await response.json();
  expect(response.status, JSON.stringify(result)).toBe(200);
  return result as TableResponse & { meta: { debug: { sql: string; statements: number } } };
}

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

it("주문 검색은 품목의 상품명까지 찾되 한 주문과 그 전체 품목을 한 번만 돌려준다", async () => {
  const result = await query("orders", {
    globalFilter: "무선이어폰",
    columnFilters: [{ id: "customer.grade", value: ["VIP"] }],
    columnFilterFns: { "customer.grade": "inArray" },
  });
  expect(result.meta.total_count).toBe(1);
  expect(result.data).toEqual([{
    idx: 10, order_no: "A", status: "완료", channel: "매장", ordered_at: "2025-01-02T10:00:00",
    amount: 1700, quantity: 7, memo: null, paid: true,
    customer: { idx: 1, name: "김민준", grade: "VIP", region: "제주", city: "제주시" },
    items: [
      { idx: 1, product_idx: 7, product: { idx: 7, name: "무선 이어폰", category: "전자" }, quantity: 1, unit_price: 500 },
      { idx: 2, product_idx: 8, product: { idx: 8, name: "원목 책상", category: "가구" }, quantity: 6, unit_price: 200 },
    ],
  }]);
});

it("관계 조건 한 그룹은 상품과 수량이 같은 품목에서 맞아야 한다", async () => {
  const conditions = [{ column: "product.name", operator: "contains", value: "이어폰" }, { column: "quantity", operator: "greaterThan", value: 5 }];
  const result = await query("orders", { columnFilters: [{ id: "items", value: { groups: [{ conditions }] } }], columnFilterFns: { items: "hasAny" } });
  expect(result.data.map((row) => row.idx)).toEqual([20]);
});

it("선형결합은 상품 키를 기준으로 수량 무관 · 최소 수량 · 여분 없는 정확한 수량을 구별한다", async () => {
  const filter = async (operator: string, quantity: number) => {
    const value = { relation: "items", target_fk: "product_idx", quantity_field: "quantity", terms: [{ target_idx: 7, quantity }] };
    const rows = await query("orders", { columnFilters: [{ id: "items", value }], columnFilterFns: { items: operator } });
    return rows.data.map((row) => row.idx);
  };
  expect(await filter("linearExists", 7)).toEqual([20, 10]);
  expect(await filter("linearContains", 3)).toEqual([20]);
  expect(await filter("linearExact", 1)).toEqual([]);
  expect(await filter("linearExact", 6)).toEqual([20]);
});

it("응답 밖의 열과 데모의 최대 쪽 크기를 넘는 요청은 거절한다", async () => {
  for (const id of ["customer_idx", "customer.created_at", "items.order_idx", "items.line_total", "items.product.price"]) {
    expect((await post("orders", { columnFilters: [{ id, value: 1 }] })).status).toBe(400);
  }
  const masked = { virtualColumns: { "items.order_idx": { expr: "1" } }, columnFilters: [{ id: "items.order_idx", value: 10 }] };
  expect((await post("orders", masked)).status).toBe(400);
  expect((await post("orders", { pagination: { pageSize: 1_000_000 } })).status).toBe(400);
  expect((await post("other", {})).status).toBe(404);
});

it("상품 분류별로 계산 금액을 합산하고 펼친 잎에도 필터와 정렬을 적용한다", async () => {
  const body = {
    grouping: ["product.category"],
    aggregation: { line_total: ["sum"] },
    columnFilters: [{ id: "line_total", value: 500 }],
    columnFilterFns: { line_total: "greaterThanOrEqualTo" },
    sorting: [{ id: "line_total", desc: true }],
  };
  const grouped = await query("order_items", body);
  expect(grouped.groups?.nodes).toMatchObject([
    { group_value: "가구", count: 1, aggregates: { line_total: { sum: 1200 } } },
    { group_value: "전자", count: 2, aggregates: { line_total: { sum: 3500 } } },
  ]);
  const leaf = await query("order_items", { ...body, groupExpansion: { path: [{ key: "product.category", value: "전자" }] } });
  expect(leaf.data).toMatchObject([{ idx: 3, line_total: 3000, product: { name: "무선 이어폰" } }, { idx: 1, line_total: 500 }]);
});

it("SQLAlchemy 의 소수 초 0 을 날짜 필터와 그룹 경로에서도 같은 시각으로 읽는다", async () => {
  const stamp = "2025-01-02T10:00:00";
  const rows = await query("orders", {
    columnFilters: [{ id: "ordered_at", value: stamp }],
    columnFilterFns: { ordered_at: "equals" },
    grouping: ["ordered_at"],
    groupExpansion: { path: [{ key: "ordered_at", value: stamp }] },
  });
  expect(rows.data.map((row) => row.idx)).toEqual([10]);
});

it("겹친 요청의 SQL 은 각각의 조건을 채운 채 독립적으로 다시 실행할 수 있다", async () => {
  const trace = async (globalFilter: string) => (await query("products", { globalFilter })).meta.debug;
  const [hit, miss] = await Promise.all([trace("전자"), trace("없는'상품")]);
  const reader = registerSqliteFunctions(new Database(file, { readonly: true }));
  try {
    for (const [debug, count] of [[hit, 1], [miss, 0]] as const) {
      const statements = debug.sql.split(";\n\n");
      expect(statements).toHaveLength(2);
      expect(debug.statements).toBe(statements.length);
      expect(reader.prepare(statements[0]!).pluck().get()).toBe(count);
      expect(reader.prepare(statements[1]!).all()).toHaveLength(count);
    }
  } finally {
    reader.close();
  }
});

it("네 표의 전체 행과 내보내기가 같은 모양과 기본 순서를 쓴다", async () => {
  for (const [table, ids] of [["orders", [30, 20, 10]], ["customers", [2, 1]], ["products", [8, 7]], ["order_items", [4, 3, 2, 1]]] as const) {
    const { data } = await query(table, { pagination: { pageSize: 999_999 } });
    expect(data.map((row) => row.idx)).toEqual(ids);
    const packed = await fetch(`${base}/${table}/all`, { headers: { "Accept-Encoding": "gzip" } });
    expect(packed.headers.get("Content-Encoding")).toBe("gzip");
    expect(await packed.json()).toEqual(data);
    const plain = await fetch(`${base}/${table}/all`, { headers: { "Accept-Encoding": "identity" } });
    expect(plain.headers.get("Content-Encoding")).toBeNull();
    expect(await plain.json()).toEqual(data);
  }
});

it("선택지는 중복 없이 정렬하고 종속 조건과 이름 속 와일드카드 문자를 구별한다", async () => {
  const lookup = async (route: string) => (await fetch(`${base}/lookups/${route}`)).json();
  expect(await lookup("regions")).toEqual(["서울", "제주"]);
  expect(await lookup("categories")).toEqual(["가구", "전자"]);
  expect(await lookup("products?category=가구")).toEqual([{ idx: 8, name: "원목 책상", category: "가구" }]);
  expect(await lookup("customers?region=서울&q=민준&limit=1")).toEqual([{ idx: 2, name: "박민준", grade: "GOLD", region: "서울", city: "마포구" }]);
  expect(await lookup("customers?q=%25")).toEqual([]);
  expect((await fetch(`${base}/lookups/customers?limit=2001`)).status).toBe(422);
});

it("스키마는 파일의 실제 건수와 응답용 가공 전의 표본을 보여 준다", async () => {
  const payload = await (await fetch(`${base}/schema`)).json();
  expect(payload).toMatchObject({
    modelsSource: expect.any(String), tableQuerySource: expect.any(String), erDiagram: expect.stringContaining('customers ||--o{ orders : "customer_idx"'),
    counts: { orders: 3, customers: 2, order_items: 4, products: 2 },
    samples: {
      orders: expect.arrayContaining([expect.objectContaining({ idx: 10, customer_idx: 1, paid: true })]),
      customers: expect.arrayContaining([expect.objectContaining({ idx: 1, created_at: "2024-04-01T01:02:03" })]),
    },
  });
  expect(await (await fetch(`${base}/health`)).json()).toMatchObject({ ok: true, contractVersion: expect.any(String) });
});

it("브라우저의 사전 요청에는 루프백 출처만 허용한다", async () => {
  for (const origin of ["http://localhost:5173", "http://127.0.0.1:4173", "http://localhost.example"]) {
    const response = await fetch(`${base}/orders/query`, { method: "OPTIONS", headers: { Origin: origin, "Access-Control-Request-Method": "POST" } });
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(origin === "http://localhost.example" ? null : origin);
  }
});
