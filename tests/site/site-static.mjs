// 서버 없이 올리는 사이트 — GitHub Pages 처럼 파일만 주는 서버에서 예제가 도는지 본다.
//   VITE_DEMO_STATIC=1 SITE_BASE=/kokotable/ npm run site:build
//   node scripts/demo-data.mjs http://127.0.0.1:8765 site-dist/demo-data
//   node tests/site/site-static.mjs [site-dist]        (playwright 는 NODE_PATH 에서 찾는다)
import assert from "node:assert/strict";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { expect } = require("playwright/test");
const root = resolve(process.argv[2] ?? "site-dist");
const base = process.env.SITE_BASE ?? "/kokotable/";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".wasm": "application/wasm" };

// Pages 의 규칙 — 파일 그대로, 없으면 `.html` 을 붙여서, 폴더면 index.html, 그 밖은 404. POST 는 405
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = path.startsWith(base) && [path, path + ".html", join(path, "index.html")]
    .map((p) => join(root, p.slice(base.length))).find((p) => existsSync(p) && statSync(p).isFile());
  res.writeHead(req.method !== "GET" ? 405 : file ? 200 : 404, { "Content-Type": types[extname(file || "")] ?? "application/octet-stream" });
  if (file && req.method === "GET") createReadStream(file).pipe(res); else res.end();
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const problems = [];

// 화면에 들어온 예제만 자료를 받으므로 끝까지 한 번 내려간다
const scrollThrough = (page) => page.evaluate(async () => {
  for (let y = 0; y < document.documentElement.scrollHeight; y += 500) {
    window.scrollTo(0, y);
    await new Promise((done) => setTimeout(done, 60));
  }
});

async function open(path, check) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("pageerror", (e) => problems.push(`${path}: ${e.message}`));
  page.on("response", (r) => { if (r.url().startsWith(origin) && r.status() >= 400) problems.push(`${path}: ${r.status()} ${r.url()}`); });
  page.on("request", (r) => { if (/127\.0\.0\.1:87\d\d|run\.app/.test(r.url())) problems.push(`${path}: 데모 서버를 부름 ${r.url()}`); });
  await page.goto(origin + base + path);
  try {
    await check(page);
    console.log("통과", path || "첫 화면");
  } catch (error) {
    problems.push(`${path || "첫 화면"}: ${String(error.message).split("\n").slice(0, 4).join(" ")}`);
  }
  await page.close();
}
const order = (root) => root.getByRole("cell", { name: /^ORD-/ }).first();
const slow = { timeout: 30_000 };

try {
  await open("", async (page) => {
    // 예시는 소개 영상 아래에 있고, 화면에 들어와야 자료를 받는다
    await page.locator("#demo").scrollIntoViewIfNeeded();
    await expect(order(page.locator("#demo"))).toBeVisible(slow);
    await expect(page.locator(".nav .demo-settings-open")).toContainText("클라이언트 · MUI");
    await expect(page.locator("#copy-demo")).toContainText(`${origin}${base}demo-data`);
  });
  // 서버 모드 링크로 와도 브라우저가 처리하고, 설정 창은 서버를 고를 수 없게 한다
  await open("?mode=server#/docs/features", async (page) => {
    await expect(page.locator(".ex").first()).toBeAttached(slow);
    await scrollThrough(page);
    await expect(order(page)).toBeVisible(slow);
    await page.locator(".nav .demo-settings-open").click();
    const dialog = page.getByRole("dialog", { name: "데모 설정" });
    await expect(dialog.getByRole("radio", { name: "서버", exact: true })).toBeDisabled();
    await expect(dialog.getByRole("group", { name: "백엔드" })).toHaveCount(0);
    await dialog.getByRole("link", { name: "켜는 법" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { name: "서버 모드를 내 컴퓨터에서 켜기" })).toBeInViewport(slow);
  });
  // 선택지를 따로 받는 필터
  await open("#/docs/guides/filters-cascade", async (page) => {
    await expect(page.locator(".ex").first()).toBeAttached(slow);
    await scrollThrough(page);
    await expect(order(page)).toBeVisible(slow);
    const found = await page.evaluate(async (url) => (await (await fetch(url)).json()).length, `${origin}${base}demo-data/lookups/categories`);
    assert(found > 0);
  });
  // 서버 모드로만 여는 예제도 브라우저가 답해 표가 뜬다
  await open("#/docs/guides/editing", async (page) => {
    await expect(page.locator(".ex").first()).toBeAttached(slow);
    await scrollThrough(page);
    await expect(page.getByRole("button", { name: "서버 모드로 전환" })).toHaveCount(0);
    await expect(page.locator(".ex").getByRole("link", { name: "켜는 법" })).toHaveCount(0);
    await expect(page.locator(".ex").getByRole("table").first()).toBeVisible(slow);
  });
  // 보이지 않는 서버의 옛 주소는 Python 글로 온다. 서버가 꼭 필요한 예제는 어디서 볼 수 있는지 알린다
  await open("#/docs/guides/backend-node-api", async (page) => {
    await expect(page.getByRole("heading", { name: "Python 백엔드 API", level: 1 })).toBeVisible(slow);
  });
  await open("#/docs/guides/backend-node", async (page) => {
    await expect(page.getByRole("heading", { name: "Python 백엔드", level: 1 })).toBeVisible(slow);
    await expect(page.locator(".ex").first()).toBeAttached(slow);
    await scrollThrough(page);
    await page.locator(".ex").getByRole("link", { name: "켜는 법" }).first().click();
    await expect(page.getByRole("heading", { name: "서버 모드를 내 컴퓨터에서 켜기" })).toBeInViewport(slow);
    await expect(page.locator("main")).toContainText("npm run demo:server");
  });
  await open("#/docs/guides/pivot", async (page) => {
    await expect(page.locator(".ex").first()).toBeAttached(slow);
    await scrollThrough(page);
    await expect(page.getByRole("table").first()).toBeVisible(slow);
  });
  await open("#/share", async (page) => {
    await expect(order(page)).toBeVisible(slow);
    await expect(page.getByText("채널 \\ 주문일").first()).toBeVisible(slow);
  });
  await open("#/docs/examples/seoul", async (page) => {
    await expect(page.locator(".ex").first()).toBeAttached(slow);
    await scrollThrough(page);
    await expect(page.getByRole("table").first()).toBeVisible(slow);
  });
  assert.deepEqual(problems, []);
} finally {
  await browser.close();
  server.close();
}
