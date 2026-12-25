import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { build, preview } from "vite";
import { chooseDemo, chooseMode, inspectCode } from "./site-runtimes.e2e.mjs";

const { chromium, expect } = createRequire(import.meta.url)("playwright/test");
const config = { configFile: "demo-site/vite.config.ts", logLevel: "error", base: "/" };
await build(config);
const site = await preview({ ...config, preview: { host: "127.0.0.1", port: 0, open: false } });
const base = `http://127.0.0.1:${site.httpServer.address().port}/`;
const button = (root, name) => root.getByRole("button", { name, exact: true });
const cells = table => table.locator("th, td").allTextContents();
const pivot = root => root.getByRole("table").filter({ hasText: /합계|평균/ });
const single = process.env.KOKO_KITS === "mantine";
const shot = async (page, root, name) => {
  if (!process.env.KOKO_SHOTS) return;
  await root.evaluate(el => el.scrollIntoView({ block: el.tagName === "TABLE" ? "center" : "start", behavior: "instant" }));
  await page.screenshot({ path: `${process.env.KOKO_SHOTS}/${name}.png`, animations: "disabled" });
};

async function matrix(page, backend, requests) {
  await page.goto(`${base}?backend=${backend}&renderer=mantine#/docs/examples/pivot`);
  const root = page.locator("#example-quick-pivot");
  const table = pivot(root);
  await expect(table).toContainText("완료", { timeout: 15000 });
  const initial = await cells(table);
  assert(initial.includes("매장"));
  if (backend === "rust") {
    console.log("채널 × 상태", initial);
    await shot(page, root, "quick");
  }
  const endpoint = process.env[backend === "python" ? "VITE_DEMO_API" : `VITE_DEMO_${backend.toUpperCase()}_API`];
  assert(requests.some(r => r.url().startsWith(endpoint + "/orders/pivot") && r.method() === "POST"));
  const kits = single ? ["mantine"] : ["mantine", "mui", "shadcn", "tailwind"];
  for (const kit of kits) {
    if (kit !== "mantine") await chooseDemo(page, "렌더러", kit);
    await expect(table.locator("th,td")).toHaveText(initial);
    await inspectCode(root, async code => {
      await expect(code).toContainText("/orders/pivot");
      await expect(code).toContainText("usePivot(table, spec");
      await expect(code).toContainText("getPivot:");
      await expect(code).not.toContainText("/orders/all");
    });
  }
  assert(!requests.some(r => r.url().includes("/orders/all")));
  await chooseMode(page, "client");
  for (const kit of kits.reverse()) {
    if (!single) await chooseDemo(page, "렌더러", kit);
    await expect(table.locator("th,td")).toHaveText(initial, { timeout: 30000 });
  }
  console.log(backend, kits, "두 모드 셀 일치");
}

async function controls(page, backend, requests) {
  const quick = `${base}?backend=${backend}&renderer=mantine&demoSearch=button#/docs/examples/pivot`;
  await page.goto(quick);
  const root = page.locator("#example-quick-pivot");
  const table = pivot(root);
  const options = root.locator(".exf-opts");
  await expect(table).toContainText("완료", { timeout: 15000 });
  const initial = await cells(table);
  const firstOrder = root.getByRole("cell", { name: /^ORD-/ }).first();
  await firstOrder.waitFor();
  const first = await firstOrder.textContent();
  await root.getByRole("button").filter({ hasText: /^2$/ }).click();
  await expect(firstOrder).not.toHaveText(first);
  assert.deepEqual(await cells(table), initial);
  for (const label of ["고객 등급", "입금", "주문 수"]) await button(options, label).press("Enter");
  await expect(table).toContainText("30,000");
  await expect(table).toContainText("미입금");
  await expect(table).toContainText("VIP");
  const before = await cells(table);
  const from = root.getByRole("textbox", { name: "시작일" });
  const count = () => requests.filter(r => r.url().includes("/orders/pivot")).length;
  const n = count();
  await from.fill("20261342");
  await from.blur();
  assert.equal(count(), n);
  await from.fill("20261101");
  await from.blur();
  await page.waitForTimeout(650);
  assert.equal(count(), n);
  assert.deepEqual(await cells(table), before);
  await button(root, "검색").press("Enter");
  await expect(table).toContainText("VIP");
  await expect(table).not.toContainText("30,000");
  const filtered = await cells(table);
  assert.notDeepEqual(filtered, before);
  console.log("기간 필터", filtered);
  assert(!requests.some(r => r.url().includes("/orders/all")));
  await chooseMode(page, "client");
  await expect(table.locator("th,td")).toHaveText(filtered, { timeout: 30000 });
  await chooseMode(page, "server");
  await expect(table.locator("th,td")).toHaveText(filtered);
  requests.length = 0;
  await button(options, "금액 평균").click();
  await expect(table).toContainText("평균");
  await button(root.locator(".ex-live"), "초기화").click();
  await expect(from).toHaveValue("");
  await button(options, "예제 설정 초기화").click();
  await expect(table.locator("th,td")).toHaveText(initial);
  await page.setViewportSize({ width: 390, height: 844 });
  await button(options, "고객 등급").press("Enter");
  await expect(table).toContainText("VIP");
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot(page, root, "narrow");
  await page.route("**/orders/pivot*", route => route.fulfill({ status: 400, json: { detail: "예제 오류" } }), { times: 1 });
  await page.reload();
  await expect(root.getByRole("alert")).toContainText("예제 오류");
  await button(root, "다시 시도").click();
  await expect(table.locator("th,td")).toHaveText(initial);
  assert(!requests.some(r => r.url().includes("/orders/all")));
}

async function guide(page, backend, requests) {
  await page.goto(`${base}?backend=${backend}&renderer=mantine#/docs/guides/pivot#example-pivot-channel-quarter`);
  const root = page.locator("#example-pivot-channel-quarter");
  const table = pivot(root);
  await expect(table).toContainText("분기", { timeout: 15000 });
  await root.getByRole("cell", { name: /^ORD-/ }).first().waitFor();
  await page.setViewportSize({ width: 1980, height: 1000 });
  await shot(page, table, "quarter");
  const total = table.locator("tbody td").last();
  const all = await total.innerText();
  await button(root, "고객 등급").first().click();
  await page.getByRole("option", { name: "VIP" }).click();
  await page.keyboard.press("Escape");
  await expect(total).not.toHaveText(all);
  const vip = await total.innerText();
  await button(root.locator(".exf-opts"), "월").click();
  await expect(table).toContainText("월");
  await expect(total).toHaveText(vip);
  const input = root.locator(".ex-live").getByRole("textbox").first();
  await input.focus();
  await page.keyboard.insertText("wrong");
  await expect(input).toHaveValue("wrong");
  await input.press("ControlOrMeta+z");
  await expect(input).toHaveValue("");
  await input.fill("없는주문".repeat(50));
  await input.blur();
  await expect(root.getByRole("table").last()).toContainText("표시할 데이터가 없습니다");
  await expect(root.getByRole("cell", { name: /^ORD-/ })).toHaveCount(0);
  await input.fill("");
  await expect(total).toHaveText(vip);
  await button(root.locator(".ex-live"), "초기화").click();
  await expect(total).toHaveText(all);
  const axes = page.locator("#example-pivot-axes-values");
  await axes.scrollIntoViewIfNeeded();
  const grid = pivot(axes);
  await expect(grid).toContainText("VIP");
  await page.setViewportSize({ width: 1560, height: 1000 });
  await grid.locator("button[aria-expanded=true]").last().click();
  await grid.locator("button[aria-expanded=true]").last().click();
  await expect(grid.locator("button[aria-expanded=true]")).toHaveCount(1);
  await shot(page, grid, "axes");
  await grid.locator("button[aria-expanded=true]").first().click();
  await grid.locator("button[aria-expanded=false]").first().click();
  await button(axes, "주문 수").click();
  await expect(grid).toContainText("30,000");
  await button(axes, "금액 평균").click();
  const mean = await grid.locator("tfoot td").last().innerText();
  await button(axes, "축 뒤집기").click();
  await expect(grid.locator("thead")).toContainText("VIP");
  await expect(grid.locator("tfoot td").last()).toHaveText(mean);
  assert(!requests.some(r => r.url().includes("/orders/all")));
  console.log("VIP 분기·월", vip, "축 뒤집기 평균", mean);
}

try {
  const browser = await chromium.launch();
  async function run(test, backend) {
    const page = await browser.newPage({ locale: "ko-KR", viewport: { width: 1560, height: 1040 } });
    page.setDefaultTimeout(12000);
    const requests = [], errors = [];
    await page.route("https://**/*", route => route.abort());
    page.on("request", r => { if (r.url().includes("/orders/")) requests.push(r); });
    page.on("pageerror", e => errors.push(e.message));
    page.on("response", async r => {
      if (r.status() >= 400 && r.url().includes("/orders/")) console.error(backend, r.url(), (await r.text()).slice(0, 500));
    });
    try {
      await test(page, backend, requests);
      assert.deepEqual(errors, []);
    } catch (error) {
      console.error(backend, test.name, errors, (await page.locator(".ex-live").allInnerTexts()).join(" ").slice(0, 450));
      throw error;
    } finally {
      await page.close();
    }
  }
  try {
    const results = await Promise.allSettled([
      ...(single ? ["rust"] : ["rust", "python", "java", "node"]).map(key => run(matrix, key)),
      run(controls, "rust"), run(guide, "rust"),
    ]);
    for (const result of results) if (result.status === "rejected") console.error(result.reason);
    assert(results.every(r => r.status === "fulfilled"));
  } finally {
    await browser.close();
  }
} finally {
  await site.close();
}
