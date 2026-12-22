import { createRequire } from "node:module";
import { join } from "node:path";
import assert from "node:assert/strict";
import { preview } from "vite";
import { copyBoth } from "../e2e/site-copy.e2e.mjs";
const { chromium, expect } = createRequire(import.meta.url)("playwright/test");
const shots = process.env.KOKO_SHOTS;
// 브라우저 문맥을 나눠도 시스템 클립보드는 하나다.
let clipboard = Promise.resolve();
function copyExample(page, example) {
  const copied = clipboard.then(() => copyBoth(page, example));
  clipboard = copied.catch(() => {});
  return copied;
}
const id = "ORD-20261127-29885";
async function check(browser, name) {
  const deck = name.startsWith("deck"),
    solo = !["normal", "deck-full", "remote"].includes(name);
  const server = await preview({
    configFile: false,
    root: process.cwd(),
    build: { outDir: name },
    preview: { host: "127.0.0.1", port: 0 },
  });
  const base = server.resolvedUrls.local[0];
  const p = await browser.newPage({
    viewport: { width: 1280, height: 850 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const errors = [];
  const pivots = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/orders/pivot")) pivots.push(r.url());
    if (r.url().includes("/orders/") && (deck || (solo && !r.url().includes(":8767/")))) errors.push(r.url());
  });
  p.setDefaultTimeout(9000);
  const chip = p.locator(".demo-settings-open[data-ready]"),
    root = p.locator(deck ? ".ex-live" : "#demo").first();
  const cells = root.getByRole("cell", { name: /^ORD-/ });
  const first = cells.first(),
    search = root.locator("input[type=search]").first();
  const button = (el, name) => el.getByRole("button", { name, exact: true }).first();
  const view = async (url = "") => {
    await p.goto(base + url);
    await expect(chip).toContainText(solo ? "Rust" : "Python");
  };
  const ready = async () => expect(first).toBeVisible({ timeout: 15000 });
  try {
    await view();
    await ready();
    console.log(name, "first", await first.innerText(), await chip.innerText());
    if (name === "remote") {
      assert.deepEqual(errors, []);
      return;
    }
    if (!deck) {
      for (const key of solo ? ["java", "node", "python"] : ["invalid"]) {
        await view("?backend=" + key + "&renderer=mui&x=keep#demo");
        await ready();
        assert(!p.url().includes("backend=") && p.url().includes("x=keep"));
      }
      await chip.press("Enter");
      if (solo) await expect(p.locator("dialog[open] input[name=demo-backend]")).toHaveCount(1);
      await button(p, "기본값 복원").press("Enter");
      await p.keyboard.press("Escape");
      await p.reload();
      await ready();
      const amount = button(root, "금액");
      for (const sort of ["ascending", "descending"]) {
        await amount.press("Enter");
        await expect(root.locator(`th[aria-sort="${sort}"]`)).toContainText("금액");
      }
      const customer = root.getByRole("textbox", { name: "고객", exact: true });
      await customer.fill("김");
      await expect(root.locator("tbody tr").filter({ hasText: "김" }).first()).toBeVisible();
      await button(root, "페이지로 이동 2").press("Enter");
      await expect(root.getByRole("button", { name: "페이지로 이동 2", exact: true })).toHaveAttribute("aria-current", "page");
      await button(root, "초기화").press("Enter");
      await expect(customer).toHaveValue("");
      await search.fill("불일치".repeat(100));
      await expect(root.locator(".koko-empty-state")).toBeVisible({ timeout: 18000 });
      await search.fill("");
      await ready();
      await search.pressSequentially("x");
      await search.press("Control+z");
      await expect(search).toHaveValue("");
    }
    await search.fill(id);
    await search.press("Enter");
    await expect(cells).toHaveCount(1, { timeout: 16000 });
    await expect(first).toHaveText(id);
    const row = first.locator("xpath=ancestor::tr");
    await expect(row).toContainText("1,764,700");
    console.log(name, "match", await row.innerText());
    await first.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await p.waitForTimeout(350);
    await p.screenshot({ path: join(shots, name + ".png") });
    await row.getByRole("checkbox").press("Space");
    await p.setViewportSize({ width: 390, height: 844 });
    await chip.press("Enter");
    await p.locator("dialog[open]").getByText("A-001").first().waitFor();
    await p.screenshot({ path: join(shots, name + "-settings.png") });
    await p.locator("dialog[open] input[name=demo-spacing]:checked").focus();
    await p.keyboard.press("ArrowRight");
    await p.keyboard.press("Escape");
    await expect(chip).toBeFocused();
    await expect(search).toHaveValue(id);
    await expect(row.getByRole("checkbox")).toBeChecked();
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await p.setViewportSize({ width: 1280, height: 850 });
    if (deck) {
      await p.evaluate(() => window.story({ tab: "model" }));
      await expect(p.locator(".ex-model")).toBeVisible();
      assert(!(await p.locator(".ex-model").innerText()).includes("덱에 이 서버의 코드가 없습니다"));
      await p.evaluate(() => window.story({ mode: "client" }));
      await ready();
      await p.evaluate(() => window.story({ reply: "empty" }));
      await expect(p.locator(".koko-empty-state")).toBeVisible();
    } else {
      if (name === "normal") {
        await p.goto(base + "?backend=java#demo");
        await expect(chip).toContainText("Java");
        await ready();
        await search.fill(id);
        await expect(cells).toHaveCount(1);
        await expect(first).toHaveText(id);
        await expect(row).toContainText("1,764,700");
        await first.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await p.screenshot({ path: join(shots, "java.png") });
        await p.goto(base + "?backend=python");   // 고른 서버는 브라우저에 남으므로 되돌려 놓는다
      }
      await view("#/docs/api");
      await expect(p.locator('a[href*="api-table-components"]').first()).toBeAttached();
      if (solo) assert.equal(await p.locator('a[href*="api-mui"]').count(), 0);
      await p.keyboard.press("Control+k");
      const q = p.getByRole("combobox", { name: "찾을 말" });
      for (const term of ["마이그레이션", "codemod", "유지보수"]) {
        await q.fill(term);
        await p.waitForTimeout(300);
        await expect(
          p.getByRole("option").filter({ hasText: /마이그레이션|codemod|유지보수 · 배포 기록/ }),
        ).toHaveCount(0);
      }
      await q.fill("MUI");
      await p.waitForTimeout(500);
      console.log(
        name,
        "MUI",
        await p
          .getByRole("option")
          .allTextContents()
          .then((a) => a.slice(0, 1)),
      );
      await q.press("Enter");
      await p.waitForTimeout(300);
      if (solo) assert(!p.url().includes("api-mui"));
      await p.keyboard.press("Escape");
      await view("#/docs/api-mui-components#kokotable");
      await expect(p.locator("#kokotable")).toBeVisible();
      assert(p.url().includes("api-table-components"));
      if (solo) {
        await expect(p.locator(".doc-body")).not.toContainText("shadcn 부품");
        await view("#/docs/guides/shadcn#23-old");
        await expect(p.locator('[id="기본-사용법"]')).toBeVisible();
        assert(p.url().includes("guides/mantine"));
        await view("#/docs/guides/server-quickstart");
        await expect(p.locator(".doc-body")).toContainText("8767/orders/query");
        await view("#/docs/guides/pagination-virtualization#가상화--virtualkokotable");
        await expect(p.locator('[id="가상화--virtualkokotable"]')).toBeVisible();
        await view("#/docs/guides/pivot-server");
        await expect(p.locator(".doc-body")).toContainText("8767/orders/pivot");
        await p.locator(".doc-body").getByRole("link", { name: "서버에 연결하기 › 백엔드" }).click();
        await expect(p.locator('[id="백엔드--rust"]')).toBeVisible();
      }
      await view("#/docs/getting-started");
      await expect(p.locator("body")).toContainText("@tanstack/react-table");
      if (solo) {
        await expect(p.locator("body")).toContainText("@mantine/core");
        assert(!(await p.locator("body").innerText()).includes("@mui/material"));
      }
      await view("#/docs/examples/basic");
      const example = p.locator("#example-quick-basic");
      await expect(example.getByRole("cell", { name: /^ORD-/ }).first()).toBeVisible();
      const [code] = await copyExample(p, example);
      if (solo) assert(code.includes("renderers/mantine") && code.includes("8767"));
      await p.goBack();
      await expect(p.locator("body")).toContainText("@tanstack/react-table");
      await view("?mode=client#demo");
      await ready();
      await search.fill(id);
      await expect(cells).toHaveCount(1);
    }
    if (deck) {
      await p.evaluate(() => window.story({ mode: "server" }, "quick/pivot"));
    } else {
      await p.goto(base + "?backend=rust&renderer=mantine#/docs/examples/pivot");
      await expect(chip).toContainText("Rust");
    }
    const pivot = p.locator(deck ? "body" : "#example-quick-pivot");
    const table = pivot.getByRole("table").filter({ hasText: "합계" });
    await expect(table).toContainText("완료", { timeout: 15000 });
    await expect(pivot.getByRole("cell", { name: /^ORD-/ }).first()).toBeVisible();
    await button(pivot.locator(".exf-opts"), "주문 수").press("Enter");
    const total = deck ? "13" : "30,000";
    await expect(table.locator("tfoot td").last()).toHaveText(total);
    if (!deck) assert(pivots.some(url => url.includes(":8767/orders/pivot")));
    const [source] = await copyExample(p, pivot);
    assert(source.includes("/orders/pivot") && source.includes("usePivot("));
    assert(!source.includes("/orders/all") && !source.includes("../_shared/"));
    if (solo || !deck) assert(source.includes("renderers/mantine") && source.includes("8767"));
    console.log(name, "pivot", total, "copied", source.length);
    if (name === "normal" || name === "minimal") {
      for (const kit of solo ? ["mantine"] : ["mui", "shadcn", "tailwind", "mantine"]) {
        await p.goto(base + "?mode=server&backend=rust&renderer=" + kit + "#demo");
        await ready();
        const live = root.locator(".ex-live").first();
        await expect(live).toHaveAttribute("data-renderer", kit);
        const shop = live.locator(".shop-table").first();
        await expect(shop).toHaveCSS("container-name", "shop");
        const layout = shop.locator(".koko-root").first();
        await expect(layout).toHaveCSS("display", "flex");
        await expect(layout).toHaveCSS("flex-direction", "column");
        await expect(shop.locator(".grid:has(> [data-filter-field])").first()).toHaveCSS("display", "grid");
        await first.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
        await expect(first).toBeInViewport({ ratio: 0.9 });
        await p.screenshot({ path: join(shots, "style-" + (solo ? "solo" : kit) + ".png") });
        console.log(name, kit, "style OK");
      }
    }
    assert.deepEqual(errors, []);
    console.log("PASS", name);
  } catch (e) {
    console.error(
      "FAIL",
      name,
      p.url(),
      errors,
      String(e).slice(0, 500),
      (await p.locator("body").innerText()).slice(-260),
    );
    process.exitCode = 1;
  } finally {
    await p.close();
    await server.close();
  }
}
const browser = await chromium.launch();
try {
  await Promise.all(
    ["normal", "minimal", "empty", "remote", "deck-full", "deck-solo"].map((name) => check(browser, name)),
  );
} finally {
  await browser.close();
}
