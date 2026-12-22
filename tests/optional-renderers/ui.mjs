import assert from "node:assert/strict";
import { join } from "node:path";

const role = (root, type, name) => root.getByRole(type, { name, exact: true });
const sizes = [{ width: 1366, height: 900 }, { width: 390, height: 844 }];

async function visit(browser, viewport, use) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(12000);
  try {
    await use(page);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(page.url(), errors, (await page.locator("body").innerText().catch(() => "")).slice(-700));
    throw error;
  } finally {
    await page.close();
  }
}

export async function checkConsumer(browser, base, keep) {
  await visit(browser, sizes[0], async page => {
    await page.goto(base);
    for (const kit of keep) {
      const tables = page.locator("#" + kit);
      await tables.locator(".guide tbody").getByText("ORD-002").first().waitFor();
      const group = tables.locator(".koko-group-row").first();
      await group.waitFor();
      assert(await group.evaluate(el => {
        const style = getComputedStyle(el);
        return style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.backgroundColor !== "transparent";
      }), kit + " 그룹 행 배경");
      const rows = tables.locator(".custom-row").filter({ hasText: "ORD-001" });
      for (let i = 0; i < 2; i++) {
        const row = rows.nth(i);
        await row.waitFor();
        assert.equal(await row.evaluate(el => getComputedStyle(el).fontSize), "17px");
        const box = row.getByRole("checkbox");
        await box.press("Space");
        assert(await box.isChecked());
      }
    }
  });
}

async function selectKit(page, active, wanted, expect) {
  const chip = page.locator(".demo-settings-open:visible").first();
  await chip.press("Enter");
  const radios = page.locator('dialog[open] input[name="demo-renderer"]');
  await expect(radios).toHaveCount(active.length);
  assert.deepEqual((await radios.evaluateAll(list => list.map(el => el.value))).sort(), [...active].sort());
  const current = await page.locator('dialog[open] input[name="demo-renderer"]:checked').inputValue();
  assert(active.includes(current), current);
  if (wanted !== undefined) await page.locator('dialog[open] input[name="demo-renderer"][value="' + wanted + '"]').check();
  await page.keyboard.press("Escape");
  await expect(chip).toBeFocused();
  return current;
}

async function orders(page, { name, active, base, expect, api, shots }, mode, kit) {
  const width = page.viewportSize().width;
  const root = page.locator("#demo");
  const status = role(root, "status", "주문 조회 상태");
  const cells = root.getByRole("cell", { name: /^ORD-/ });
  const first = cells.first();
  const endpoint = api + "/orders/" + (mode === "client" ? "all" : "query");
  const response = page.waitForResponse(r => r.url().split("?")[0] === endpoint && r.request().method() !== "OPTIONS");
  const [result] = await Promise.all([response, page.goto(base + "/?mode=" + mode + "&renderer=" + kit + "#demo")]);
  assert(result.ok(), result.status());
  await expect(first).toBeVisible({ timeout: 20000 });
  assert.equal(await selectKit(page, active, undefined, expect), kit);
  const initial = await first.innerText();
  await role(root, "button", "금액").press("Enter");
  await expect(status).toContainText("금액 오름차순");
  const expand = role(root, "button", "필터 펼치기");
  if (await expand.isVisible()) await expand.press("Enter");
  const customer = role(root, "textbox", "고객");
  // 정렬 응답도 첫 행을 바꾼다. 필터와 쪽에 해당하는 서버 응답의 주문번호가 렌더링된 뒤 선택한다.
  async function filteredPage(index, act) {
    if (mode === "client") return act();
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().split("?")[0] === endpoint && r.request().method() === "POST"
        && r.request().postData()?.includes("김") && r.request().postDataJSON().pagination.pageIndex === index),
      act(),
    ]);
    assert(response.ok(), response.status());
    await expect(first).toHaveText((await response.json()).data[0].order_no);
  }
  await filteredPage(0, () => customer.fill("김"));
  await expect(status).toContainText("필터 1개");
  await expect(first).not.toHaveText(initial);
  await expect(root.locator("tbody tr").filter({ hasText: "김" }).first()).toBeVisible();
  const before = await first.innerText();
  await filteredPage(1, () => role(root, "button", "페이지로 이동 2").first().press("Enter"));
  await expect(status).toContainText("2쪽");
  await expect(first).not.toHaveText(before);
  const order = await first.innerText();
  const box = root.getByRole("row").filter({ hasText: order }).getByRole("checkbox");
  await box.press("Space");
  await expect(box).toBeChecked();
  await expect(status).toContainText("1행 선택");
  await box.evaluate(el => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: join(shots, [name, kit, mode, width].join("-") + ".png") });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (name === "full") {
    await customer.fill("없는고객".repeat(32));
    await expect(root.locator(".koko-empty-state")).toBeVisible({ timeout: 12000 });
    await customer.fill("");
    await expect(status).toContainText("필터 0개");
    await expect(first).toBeVisible();
    await customer.pressSequentially("x");
    await customer.press("Control+z");
    await expect(customer).toHaveValue("");
    await page.reload();
    await expect(first).toBeVisible({ timeout: 15000 });
    assert.equal(await selectKit(page, active, undefined, expect), kit);
    if (mode === "server" && width > 760) {
      // 이 실행의 FastAPI에 없는 경로를 요청해 실제 404 응답을 받은 뒤 재시도한다.
      const missing = api + "/missing/query";
      const matches = url => url.origin + url.pathname === endpoint;
      let failures = 0;
      const failRequest = async route => {
        const result = await route.fetch({ url: missing });
        assert.equal(result.status(), 404);
        failures++;
        await route.fulfill({ response: result });
      };
      await page.route(matches, failRequest);
      await page.reload();
      await expect(root.getByRole("alert").first()).toBeVisible({ timeout: 20000 });
      assert(failures > 0, "404 응답이 없습니다");
      await page.unroute(matches, failRequest);
      await role(root, "button", "다시 시도").first().press("Enter");
      await expect(root.getByRole("alert")).toHaveCount(0);
      await expect(first).toBeVisible();
    }
  }
}

export async function checkSite(opts) {
  const { browser, name, active, base, expect } = opts;
  const missing = ["mui", "mantine", "tailwind", "shadcn"].find(k => !active.includes(k)) ?? "invalid";
  await visit(browser, sizes[0], async page => {
    await page.goto(base + "/?renderer=" + missing + "#demo");
    await expect(page.locator("#demo").getByRole("cell", { name: /^ORD-/ }).first()).toBeVisible({ timeout: 20000 });
    await selectKit(page, active, active.at(-1), expect);
    await page.reload();
    assert.equal(await selectKit(page, active, undefined, expect), active.at(-1));
    await page.goto(base + "/#/docs/examples/basic");
    await expect(page.locator("#example-quick-basic")).toBeVisible();
    await page.goBack();
    await expect(page.locator("#demo")).toBeVisible();
  });
  const failed = [];
  for (const kit of active) for (const mode of ["server", "client"]) for (const viewport of sizes) {
    const label = [name, kit, mode, viewport.width].join("/");
    try {
      await visit(browser, viewport, page => orders(page, opts, mode, kit));
      console.log(label, "OK");
    } catch (e) {
      console.error(label, e.message);
      failed.push(label);
    }
  }
  assert.deepEqual(failed, []);
}
