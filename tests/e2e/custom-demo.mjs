// 쇼핑몰 전체 주문에서 직접 고른 값과 서버 응답·화면 칩을 대조한다.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "vite";
import { chooseMode, inspectCode } from "./site-runtimes.e2e.mjs";

const { chromium, expect } = createRequire(import.meta.url)("playwright/test");
export async function checkCustom(browser, base) {
  const all = await fetch(`${process.env.VITE_DEMO_API}/orders/all`);
  assert.equal(all.status, 200);
  const rows = (await all.json()).filter((row) => row.ordered_at.startsWith("2026-11"));
  const expected = (done) => ["매장", "온라인", "전화"].map((channel) => {
    const values = rows.filter((row) => row.channel === channel && (!done || row.status === "완료"))
      .map((row) => row.amount).sort((a, b) => a - b);
    assert(values.length > 10);
    return { channel, count: values.length, sum: values.reduce((a, b) => a + b, 0), p90: values[Math.floor(values.length * 0.9)] };
  });
  assert.notDeepEqual(expected(true), expected(false));
  for (const [backend, api] of Object.entries({
    python: process.env.VITE_DEMO_API, node: process.env.VITE_DEMO_NODE_API, rust: process.env.VITE_DEMO_RUST_API,
  })) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, locale: "ko-KR" });
    page.setDefaultTimeout(60000);
    const errors = [];
    const requests = [];
    const responses = [];
    page.on("pageerror", (error) => {
      errors.push(error.message);
      console.error(backend, error.message);
    });
    page.on("console", (message) => {
      if (message.type() === "error") console.error(backend, message.text().slice(0, 500));
    });
    page.on("requestfailed", (r) => console.error(backend, r.url(), r.failure()?.errorText));
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().split("?")[0].endsWith("/orders/query")) requests.push([r.url(), r.postDataJSON()]);
    });
    page.on("response", (r) => {
      if (r.status() >= 400) console.error(backend, r.url(), r.status());
      if (r.request().method() === "POST" && r.url().split("?")[0] === `${api}/orders/query`) responses.push(r);
    });
    await page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" }));
    const example = page.locator("#example-aggregation-custom");
    const toggle = example.locator('[data-option="done"] input');
    const checkRows = async (done) => {
      const groups = example.locator("tbody tr[data-group-depth]");
      await expect(groups).toHaveCount(3, { timeout: 60000 });
      for (const { channel, p90 } of expected(done)) {
        const group = groups.filter({ hasText: channel });
        await expect(group).toContainText(p90.toLocaleString("ko-KR"), { timeout: 30000 });
      }
    };
    const checkCode = (done, mode) => inspectCode(example, async (code) => {
      await expect(example.getByRole("button", { name: "전체 파일", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(code).toContainText('agg: ["p90", "sum"]');
      // 검색 단추는 기본이라 apply 를 적지 않는다
      await expect(code).not.toContainText("apply:");
      if (done) await expect(code).toContainText('status: ["완료"]');
      else await expect(code).not.toContainText('status: ["완료"]');
      // 그룹 더 보기 개수는 두 모드 모두 코드에 실린다
      await expect(code).toContainText("groupBatchSize: 20");
      if (mode === "server") await expect(code).toContainText(api);
      else await expect(code).toContainText("{ rows }: { rows: OrderRow[] | undefined }");
    });
    try {
      await page.goto(`${base}?backend=${backend}&demoSearch=button&demoBatch=20#/docs/guides/aggregation#example-aggregation-custom`);
      await example.scrollIntoViewIfNeeded();
      await chooseMode(page, "server");
      await expect(toggle).toBeVisible({ timeout: 30000 });
      for (const done of [false, true]) {
        await toggle.setChecked(done);
        await checkRows(done);
        await checkCode(done, "server");
        const response = responses.findLast((r) => {
          const request = r.request().postDataJSON();
          return request.aggregation?.amount?.includes("p90")
            && request.columnFilters.some((f) => f.id === "status" && f.value?.includes("완료")) === done;
        });
        assert(response, `${backend} 완료 필터 ${done}의 그룹 응답이 없습니다`);
        assert.equal(response.status(), 200);
        const payload = await response.json();
        const groups = payload.groups.nodes.map((node) => ({
          channel: node.group_value, count: node.count, ...node.aggregates.amount,
        }));
        assert.deepEqual(groups, expected(done));
      }
      for (const [name, text] of [["요청", "aggregation"], ["응답", "groups"]]) {
        await example.getByRole("tab", { name, exact: true }).click();
        await expect(example.getByRole("tabpanel")).toContainText(text);
      }
      await example.getByRole("button", { name: "예제 실행", exact: true }).click();
      await chooseMode(page, "client");
      await example.scrollIntoViewIfNeeded();
      for (const done of [false, true]) {
        await toggle.setChecked(done);
        await checkRows(done);
        await checkCode(done, "client");
      }
      await toggle.press("Space");
      await checkRows(false);
      await toggle.press("Space");
      await checkRows(true);
      const number = example.getByRole("textbox", { name: "주문번호", exact: true });
      const search = example.getByRole("button", { name: "검색", exact: true });
      await number.fill("ORD ∧ 1 ∨ 2");
      await expect(number).toHaveAttribute("aria-invalid", "true");
      await expect(example).toContainText("섞을 수 없습니다");
      await number.fill("없는주문".repeat(128));
      await expect(number).toHaveValue("없는주문".repeat(128));
      await expect(number).toHaveAttribute("aria-invalid", "false");
      await expect(example).not.toContainText("섞을 수 없습니다");
      await search.click();
      await expect(example.locator("tbody tr[data-group-depth]")).toHaveCount(0);
      await number.fill("");
      await search.click();
      await checkRows(true);
      await page.reload();
      await expect(toggle).toBeVisible({ timeout: 30000 });
      await checkRows(await toggle.isChecked());
      await page.goto(`${base}?backend=${backend}#/docs/guides/conformance`);
      await expect(example).toHaveCount(0);
      await page.goBack();
      await expect(toggle).toBeVisible({ timeout: 30000 });
      await checkRows(await toggle.isChecked());
      assert.deepEqual(errors, []);
      console.log(`${backend} 주문 금액 90분위, 필터 전후·두 모드·앱 코드·요청과 응답 확인`, api);
    } catch (error) {
      console.error(backend, api, page.url(), "요청", JSON.stringify(requests.slice(-5)), "응답", responses.map((r) => r.status()));
      console.error("진단", await page.evaluate(() => (
        document.querySelector("#example-aggregation-custom") ?? document.body
      ).innerText.replace(/\s+/g," ").slice(0, 1200)).catch(String));
      throw error;
    }
    await page.close();
  }
}

if (import.meta.main) {
  const vite = await createServer({
    configFile: "demo-site/vite.config.ts", base: "/",
    server: { host: "127.0.0.1", port: 0, open: false }, logLevel: "warn",
  });
  let browser;
  try {
    await vite.listen();
    browser = await chromium.launch();
    await checkCustom(browser, `http://127.0.0.1:${vite.httpServer.address().port}/`);
  } finally {
    await browser?.close();
    await vite.close();
  }
}
