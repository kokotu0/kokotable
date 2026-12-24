import { invalidSorting } from "./sorting.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "vite";
import { chooseDemo, demoChip } from "../e2e/site-runtimes.e2e.mjs";

const { chromium, expect } = createRequire(import.meta.url)("playwright/test");
const api = process.env.VITE_DEMO_JAVA_API;
const body = JSON.stringify({
  columnFilters: [{ id: "status", value: "완료" }], columnFilterFns: { status: "equals" },
  sorting: [{ id: "amount", desc: true }, { id: "idx", desc: true }], pagination: { pageSize: 2 },
});
const results = await Promise.all([process.env.VITE_DEMO_API, process.env.VITE_DEMO_NODE_API,
  process.env.VITE_DEMO_RUST_API, api].map(async url => {
  for (const [request, error] of invalidSorting) {
    const response = await fetch(url + "/orders/query", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request),
      signal: AbortSignal.timeout(30000),
    });
    assert.equal(response.status, 400, url + JSON.stringify(request));
    assert.deepEqual(await response.json(), error, url + JSON.stringify(request));
  }
  const result = await fetch(url + "/orders/query", {
    method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(30000),
  });
  assert.equal(result.status, 200);
  const { data, meta } = await result.json();
  assert.equal(meta.total_count, 27202);
  return data;
}));
for (const rows of results) assert.deepEqual(rows, results[0]);
console.log("네 서버 완료 주문 27,202건", results[0].map(row => [row.order_no, row.amount]));

const vite = await createServer({ configFile: "demo-site/vite.config.ts", base: "/",
  server: { host: "127.0.0.1", port: 0, open: false }, logLevel: "warn" });
let browser;
try {
  await vite.listen();
  browser = await chromium.launch();
  const page = await browser.newPage({ locale: "ko-KR", viewport: { width: 1360, height: 930 } });
  page.setDefaultTimeout(30000);
  const base = `http://127.0.0.1:${vite.httpServer.address().port}/`;
  await page.goto(base + "?backend=rust&renderer=mui#demo");
  const demo = page.locator("#demo");
  await demo.getByRole("cell", { name: /^ORD-/ }).first().waitFor();
  await chooseDemo(page, "백엔드", "java");
  await demo.getByRole("cell", { name: /^ORD-/ }).first().waitFor();
  const search = demo.getByPlaceholder("검색어를 입력하세요");
  const order = "ORD-20261127-29885";
  await search.waitFor();
  async function find(text, status) {
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().split("?")[0] === api + "/orders/query"
        && r.request().method() === "POST" && (r.request().postDataJSON().globalFilter ?? "") === text),
      search.fill(text).then(() => search.press("Enter")),
    ]);
    assert.equal(response.status(), status);
    return response.json();
  }
  assert.equal((await find("zzq-없는주문", 200)).meta.total_count, 0);
  assert.match((await find("x".repeat(1001), 400)).detail, /1001자/);
  const result = await find(order, 200);
  assert.equal(result.meta.total_count, 1);
  assert.equal(result.data[0].order_no, order);
  await demo.getByRole("cell", { name: order, exact: true }).waitFor();
  await demo.getByRole("cell", { name: "1,764,700", exact: true }).waitFor();
  await search.clear();
  await search.press("Enter");
  await demo.getByRole("cell", { name: "ORD-20261130-30000", exact: true }).waitFor();
  await page.reload();
  await expect(demoChip(page)).toContainText("Java");
  await page.goto(base + "?backend=java#/docs/guides/backend-rust");
  const menu = page.getByRole("navigation", { name: "문서 목록" });
  await menu.getByRole("button", { name: "Java 백엔드", exact: true }).click();
  await page.waitForURL(/guides\/backend-java/);
  const titles = await menu.locator(".docs-page").allTextContents();
  const i = titles.indexOf("Java 백엔드");
  assert.deepEqual(titles.slice(i - 1, i + 2), ["Rust 백엔드 API", "Java 백엔드", "Java 백엔드 API"]);
  await menu.getByRole("button", { name: "공통 시험 묶음", exact: true }).click();
  await page.waitForURL(/guides\/conformance/);
  await page.goBack();
  await page.waitForURL(/guides\/backend-java/);
  console.log("Java 실서버", order, result.data[0].amount, "Rust → Java → 공통 시험 묶음 → 뒤로");
} finally {
  await browser?.close();
  await vite.close();
}
