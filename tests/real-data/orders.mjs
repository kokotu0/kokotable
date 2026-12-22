import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { copyFiles } from "../e2e/site-copy.e2e.mjs";

const { expect } = createRequire(import.meta.url)("playwright/test");

export async function orderChecks(browser, base) {
  const page = await browser.newPage({ permissions: ["clipboard-read", "clipboard-write"] });
  page.setDefaultTimeout(12000);
  const demo = page.locator("#demo");
  // 관계 필터는 다른 열 필터와 같이 필터 구역의 한 칸(품목)이다
  const bar = demo.getByRole("group", { name: "품목", exact: true });
  const rows = demo.getByRole("cell", { name: /^ORD-/ });
  const trigger = bar.getByRole("textbox");
  const editor = page.getByTestId("relation-filter-editor");
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const backends = process.env.KOKO_KITS ? ["rust"] : ["python", "node", "rust", "java"];
  let firstOrders;
  try {
    for (const backend of [...backends, "client"]) {
      const client = backend === "client";
      const mobile = client || backend === "rust";
      const api = process.env[backend === "python" ? "VITE_DEMO_API" : "VITE_DEMO_" + backend.toUpperCase() + "_API"];
      await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 });
      const query = client ? "?mode=client" : backend === "python" ? "" : "?backend=" + backend;
      await page.goto(base + query + "#demo");
      await expect(rows).toHaveCount(10, { timeout: 20000 });
      const initial = await rows.allTextContents();
      await expect(demo.getByRole("button", { name: "기본", exact: true })).toHaveAttribute("aria-pressed", "true");
      // 좁은 화면에서는 필터 칸이 접힌 채로 열린다 — 펼쳐서 품목 칸을 쓴다
      if (mobile) await demo.getByRole("button", { name: "필터 펼치기", exact: true }).press("Enter");
      await expect(bar).toContainText("품목");
      await bar.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      if (process.env.KOKO_SHOTS && (client || backend === backends[0])) {
        await page.screenshot({ path: join(process.env.KOKO_SHOTS, mobile ? "orders-mobile.png" : "orders.png"), animations: "disabled" });
      }
      await trigger.press("Enter");
      await editor.getByRole("button", { name: "조건 묶음 추가" }).click();
      const value = editor.getByLabel("조건 값");
      await value.fill("이어폰");
      await value.press("Tab");
      await expect(value).toHaveValue("이어폰");
      const result = client ? null : page.waitForResponse(res => res.url().startsWith(api + "/orders/query")
        && res.request().method() === "POST" && res.request().postData().includes("이어폰"));
      await value.press("Enter");
      await expect(editor).toBeHidden();
      if (result) {
        const response = await result;
        assert(response.ok(), backend);
        const filter = response.request().postDataJSON().columnFilters.find(f => f.id === "items");
        assert.deepEqual(filter.value.groups[0].conditions, [{ column: "product.name", operator: "contains", value: "이어폰" }]);
        const { data } = await response.json();
        assert(data.every(row => row.items.some(item => item.product.name.includes("이어폰"))));
        assert(data.some(row => row.items.some(item => !item.product.name.includes("이어폰"))));
        firstOrders ??= data.map(row => row.order_no);
      }
      await expect(rows).toHaveText(firstOrders);
      await bar.getByRole("button", { name: "품목 조건 지우기" }).press("Enter");
      await expect(rows).toHaveText(initial);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (backend === backends[0] || client) {
        const files = await copyFiles(page, demo);
        const file = files["columns.tsx"];
        assert(file.includes('type: "relation"') && file.includes("분류 › 상품") && !file.includes("useKit"));
      }
      assert.deepEqual(errors, []);
      console.log("주문 관계 필터 · 기본 컬럼", backend);
    }
  } finally {
    await page.close();
  }
}
