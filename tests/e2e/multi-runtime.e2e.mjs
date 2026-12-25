// 공개 문서의 새 안내서와 예제 틀을 두 폭·두 모드로 확인한다. Vite와 데모 DB도 이 실행이 소유한다.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "vite";
import { chooseMode, demoChip } from "./site-runtimes.e2e.mjs";

const { chromium, expect } = createRequire(import.meta.url)("playwright/test");
const work = await mkdtemp(path.join(os.tmpdir(), "koko-browser-"));
const shots = process.env.KOKO_MULTI_RUNTIME_SHOTS ?? "/tmp/koko-multi-runtime-shots";
await mkdir(shots, { recursive: true });
const socket = net.createServer();
socket.listen(0, "127.0.0.1");
await once(socket, "listening");
const api = `http://127.0.0.1:${socket.address().port}`;
await new Promise((resolve) => socket.close(resolve));
const backend = spawn("../../scripts/server-python.sh", ["-m", "uvicorn", "examples.demo_shop.app:app", "--host", "127.0.0.1", "--port", new URL(api).port], {
  cwd: "servers/python", env: { ...process.env, DEMO_DATA_DIR: work }, stdio: ["ignore", "ignore", "pipe"],
});
let backendLog = "";
backend.stderr.on("data", (chunk) => { backendLog = (backendLog + chunk).slice(-12000); });
let vite;
let browser;
try {
  let ready = false;
  for (let i = 0; i < 240; i++) {
    ready = await fetch(`${api}/health`).then((r) => r.ok, () => false);
    if (ready || backend.exitCode !== null) break;
    await delay(500);
  }
  assert(ready, `데모 서버가 뜨지 않았습니다: ${backendLog}`);
  process.env.VITE_DEMO_API = api;
  vite = await createServer({
    configFile: "demo-site/vite.config.ts", base: "/", cacheDir: path.join(work, "vite"),
    optimizeDeps: { include: ["prismjs/components/prism-bash", "prismjs/components/prism-toml", "prismjs/components/prism-diff"] },
    server: { host: "127.0.0.1", port: 0, open: false }, logLevel: "warn",
  });
  await vite.listen();
  const base = `http://127.0.0.1:${vite.httpServer.address().port}/`;
  browser = await chromium.launch();
  const pages = [
    "guides/shadcn", "guides/headless", "guides/backend-node", "guides/backend-rust", "guides/conformance",
    ...["basic", "minimal", "advanced", "styling", "filtering", "editing", "grouping", "pinning", "virtualized", "export", "compare"].map((name) => `examples/${name}`),
  ];
  let checked = 0;
  for (const width of [1440, 390]) {
    for (const slug of pages) {
      const page = await browser.newPage({ viewport: { width, height: 960 }, locale: "ko-KR" });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
      page.on("response", (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
      await page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" }));
      await page.goto(`${base}#/docs/${slug}`);
      await page.locator("article.prose h1").waitFor();
      let groupedTotal;
      let groupedLeaf;
      await expect(demoChip(page)).toHaveCount(1);
      for (const mode of ["server", "client"]) {
        await chooseMode(page, mode);
        assert.equal(new URL(page.url()).searchParams.get("mode"), mode === "client" ? "client" : null);
        const examples = page.locator(".ex-mount");
        for (let i = 0; i < await examples.count(); i++) {
          const example = examples.nth(i);
          await example.scrollIntoViewIfNeeded();
          // 고른 모드를 쓰지 않는 예제는 표 대신 그 모드로 바꾸는 단추를 보인다.
          const other = example.getByRole("status").getByRole("button", { name: /모드로 전환$/ });
          await example.locator(".ex-live").or(other).first().waitFor({ timeout: 60000 });
          if (await other.count()) continue;
          await example.locator(".ex-live").locator(".koko-group-row, tbody tr, article").first().waitFor({ timeout: 60000 });
          await expect(example.locator(".ex-alert")).toHaveCount(0);
        }
        if (slug === "guides/headless") {
          const plain = page.locator("#example-headless-plain");
          await plain.scrollIntoViewIfNeeded();
          await plain.getByRole("button", { name: "4행", exact: true }).click();
          await expect(plain.getByRole("cell", { name: /^ORD-/ })).toHaveCount(4, { timeout: 60000 });
          await expect(plain.locator("tbody tr")).toHaveCount(4);
        }
        if (mode === "server" && ["guides/backend-node", "guides/backend-rust", "guides/conformance"].includes(slug)) {
          const example = page.locator("#example-backends-same-request");
          await example.scrollIntoViewIfNeeded();
          const control = example.locator('[data-option="byCustomer"] input');
          await control.check();
          await expect(example.locator(".koko-group-row").first()).toBeVisible();
          await control.uncheck();
          await example.getByRole("cell", { name: /^ORD-/ }).first().waitFor();
        }
        if (slug === "guides/shadcn") {
          const image = page.locator("img.doc-img").first();
          await image.scrollIntoViewIfNeeded();
          await expect.poll(() => image.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
        }
        if (slug === "examples/grouping") {
          const example = page.locator("#example-quick-grouping");
          await expect(example.locator("tfoot")).toContainText("4,675", { timeout: 60000 });
          const footer = await example.locator("tfoot").innerText();
          assert(footer.includes("4,675") && footer.includes("907,050,200"), `11월 주문 합계: ${footer}`);
          if (mode === "server") groupedTotal = footer;
          else assert.equal(footer, groupedTotal, "두 모드의 그룹 바닥 합계");
          await example.locator(".koko-group-row").first().press("Enter");
          const leaves = example.getByRole("cell", { name: /^ORD-/ });
          await leaves.first().waitFor();
          const firstOrders = (await leaves.allTextContents()).slice(0, 5);
          if (mode === "server") groupedLeaf = firstOrders;
          else assert.deepEqual(firstOrders, groupedLeaf, "두 모드의 그룹 안 행 순서");
          assert.equal(await example.locator("tfoot").innerText(), footer, "그룹을 펼쳐도 바닥 합계 유지");
          await example.locator(".koko-group-row").first().press("Enter");
        }
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${slug} ${width} ${mode}: 가로 넘침`);
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({ path: path.join(shots, `${slug.replace("/", "-")}-${width}-${mode}.png`) });
        assert.deepEqual(errors, [], `${slug} ${width} ${mode}`);
        console.log(`브라우저 통과: ${slug} ${width} ${mode}`);
        checked++;
      }
      await page.close();
    }
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, locale: "ko-KR" });
  await page.goto(`${base}#/docs/examples/editing#example-quick-editing`);
  const editing = page.locator("#example-quick-editing");
  await editing.getByRole("button", { name: "행", exact: true }).click();
  const row = editing.locator("tbody tr").filter({ has: page.getByRole("cell", { name: /^ORD-/ }) }).first();
  await row.getByRole("cell", { name: /^ORD-/ }).dblclick();
  await expect(row.locator("input")).not.toHaveCount(0);
  const dateInput = row.locator('input[type="date"]');
  await expect(dateInput).toHaveCount(1);
  await dateInput.focus();
  await dateInput.press("Tab");
  await expect(dateInput).toBeVisible();
  await expect(row.getByRole("spinbutton")).toBeVisible();
  await page.screenshot({ path: path.join(shots, "date-row-edit-1440.png") });
  await page.keyboard.press("Escape");
  await expect(dateInput).toHaveCount(0);
  await page.close();
  console.log(`브라우저 ${checked}가지 조합과 날짜 열 행 편집 통과. 사진: ${shots}`);
} catch (error) {
  for (const [i, page] of (browser?.contexts().flatMap((context) => context.pages()) ?? []).entries()) {
    await page.screenshot({ path: path.join(shots, `failure-${i}.png`) }).catch(() => {});
  }
  throw error;
} finally {
  await browser?.close();
  await vite?.close();
  backend.kill("SIGTERM");
  if (backend.exitCode === null) await once(backend, "exit");
  await rm(work, { recursive: true, force: true });
}
