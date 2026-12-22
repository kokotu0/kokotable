import { createRequire } from "node:module";
import { build, preview } from "vite";
import { chooseMode } from "./site-runtimes.e2e.mjs";
import { mkdir } from "node:fs/promises";
const { chromium, expect } = createRequire(import.meta.url)("playwright/test");
const config = {
  configFile: "demo-site/vite.config.ts", base: "/", logLevel: "error",
  server: { host: "127.0.0.1", hmr: false }, build: { outDir: process.argv[2] },
};
await build(config);
const server = await preview({ ...config, preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch();
const base = server.resolvedUrls.local[0];
const shots = process.env.KOKO_SHOTS;
if (shots) await mkdir(shots, {recursive:true});
async function check(kit) {
  const page = await browser.newPage({ viewport: {width: 1440, height: 1200} });
  page.setDefaultTimeout(7000);
  page.on("pageerror", e => { console.error(kit, e.message); process.exitCode = 1; });
  const example = page.locator("#example-quick-basic");
  const table = example.locator(".shop-table");
  const rows = table.locator("tbody tr[data-row-id]");
  const url = base + "?backend=rust&renderer=" + kit + "&demoSearch=button#/docs/examples/basic#example-quick-basic";
  try {
    await page.goto(url);
    await expect(rows).toHaveCount(10, { timeout: 20000 });
    await page.evaluate(() => document.fonts.ready);
    const snap = async name => {
      if (shots) await table.screenshot({ path: shots + "/" + kit + name + ".png", animations: "disabled" });
    };
    const button = (name, scope = table) => scope.getByRole("button", { name, exact: true });
    const size = table.getByLabel("페이지당 행 수", { exact: true });
    const status = button("상태", table.locator('[data-filter-field="status"]'));
    const values = () => rows.locator('[data-column-id="status"]').allTextContents();
    const first = rows.first().locator('[data-column-id="order_no"]');
    const order = await first.innerText();
    const press = key => page.keyboard.press(key);
    await snap("");
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1200 });
      for (const colorScheme of ["dark", "light"]) {
        await page.emulateMedia({ colorScheme });
        await expect.poll(() => table.evaluate(el => getComputedStyle(el).colorScheme)).toContain(colorScheme);
        await expect(rows).toHaveCount(10);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
        if (colorScheme === "dark") await snap("-dark-" + width);
      }
      await size.scrollIntoViewIfNeeded();
      await size.focus();
      await press(kit === "mantine" ? "Enter" : "ArrowDown");
      const options = page.getByRole(kit === "tailwind" ? "menuitemradio" : "option");
      await expect(options.first()).toBeVisible();
      await press("ArrowDown");
      await press("Escape");
      await expect(options.first()).toBeHidden();
      await expect(size).toBeFocused();
    }
    await page.setViewportSize({width:1440,height:1200});
    await size.scrollIntoViewIfNeeded();
    await size.focus();
    await press(kit === "mantine" ? "Enter" : "ArrowDown");
    const choices = page.getByRole(kit === "tailwind" ? "menuitemradio" : "option");
    await expect(choices.first()).toBeVisible();
    if (kit !== "mantine") await expect(choices.first()).toBeFocused();
    await press("ArrowDown");
    if (kit !== "mantine") await expect(choices.nth(1)).toBeFocused();
    else if (await choices.first().getAttribute("data-combobox-selected") !== null) await press("ArrowDown");
    await press("Enter");
    await expect.poll(() => rows.count()).toBeGreaterThan(10);
    await expect(size).toBeFocused();
    await table.locator("nav").getByText("2", { exact: true }).click();
    await expect(first).not.toHaveText(order);
    await page.reload();
    await expect(rows).toHaveCount(10);
    await button("대기만 보기").click();
    await expect.poll(values).toEqual(Array(10).fill("대기"));
    await button("전체 보기").click();
    await expect.poll(async () => (await values()).includes("취소")).toBeTruthy();
    await status.click();
    for (const name of ["대기", "진행"]) await page.getByRole("option", {name,exact:true}).click();
    await press("Escape");
    await expect(status).toBeFocused();
    await button("검색").click();
    await expect.poll(async () => [...new Set(await values())].sort()).toEqual(["대기","진행"]);
    await button("초기화").click();
    await expect.poll(async () => (await values()).includes("취소")).toBeTruthy();
    await button("필터 방식 변경", table.locator('[data-filter-field="status"]')).click();
    await page.getByRole("menuitem", { name: "제외", exact: true }).click();
    await status.click();
    await page.getByRole("option", { name: "대기", exact: true }).click();
    await press("Escape");
    await button("검색").click();
    await expect.poll(values).not.toContain("대기");
    await expect(rows).toHaveCount(10);
    await expect(button("전체 보기")).toHaveCount(0);
    await button("초기화").click();
    await expect.poll(values).toContain("대기");
    const failure = route => route.continue({
      postData: JSON.stringify({ ...route.request().postDataJSON(), columnFilters: [{ id: "customer_idx", value: 1 }] }),
    });
    await page.route("**/orders/query*", failure);
    const [rejected] = await Promise.all([
      page.waitForResponse("**/orders/query*"), button("금액", table.locator("thead")).click(),
    ]);
    expect(rejected.status()).toBe(400);
    await expect(table.getByRole("alert")).toContainText("이전 결과");
    await expect(table.getByRole("table", {name:"이전 주문 조회 결과"})).toContainText(order);
    await snap("-failure");
    await page.unroute("**/orders/query*", failure);
    await button("다시 시도").click();
    await expect(rows).toHaveCount(10);
    await expect(table.locator("th[aria-sort]")).toHaveCount(1);
    await example.getByText("행 선택", {exact:true}).click();
    const checkbox = rows.first().getByRole("checkbox");
    await checkbox.check();
    await expect(checkbox).toBeChecked();
    await checkbox.uncheck();
    await chooseMode(page, "client");
    await expect(rows).toHaveCount(10);
    await button("대기만 보기").click();
    await expect.poll(values).toEqual(Array(10).fill("대기"));
    await button("전체 보기").click();
    const input = table.getByRole("textbox",{name:"주문번호",exact:true});
    await input.fill("X".repeat(500));
    await button("검색").click();
    await expect(rows).toHaveCount(0);
    await input.clear();
    await button("검색").click();
    await expect(rows).toHaveCount(10);
    await page.goto(url.replace("?", "?demoDensity=compact&demoSpacing=wide&demoStriped=1&"));
    await expect(first).toHaveCSS("padding-left","18px");
    await expect(table.locator('th[data-column-id="order_no"]')).toHaveCSS("padding-left","18px");
    await expect(first).toHaveCSS("padding-top","2px");
    await expect(rows.first()).not.toHaveCSS("background-image","none");
    await page.goBack();
    await expect(rows).toHaveCount(10);
    await page.goto(base + "?backend=rust&renderer=" + kit + "#demo");
    const landing = page.locator("#demo");
    const channel = landing.locator('[data-filter-field="channel"]').getByLabel("채널",{exact:true});
    await channel.click();
    if (kit === "mantine") await channel.fill("전화");
    const phone = page.getByRole(kit === "tailwind" ? "menuitemradio" : "option", {name:"전화", exact:true});
    await phone.click();
    await expect(landing.locator('td[data-column-id="channel"]').first()).toHaveText("전화");
    console.log("PASS",kit);
  } catch(e) { console.error(kit, e.stack.slice(0,850)); process.exitCode=1; }
  finally { await page.close(); }
}
try { await Promise.all((process.env.KOKO_KITS || "mui,shadcn,tailwind,mantine").split(",").map(check)); }
finally { await browser.close(); server.httpServer.close(); }
