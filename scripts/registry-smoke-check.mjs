/**
 * registry-smoke.sh 가 부르는 브라우저 점검 — shadcn 앱에 들여온 KokoTable 이 두 모드에서 실제로 도는지 본다.
 *
 *   node check.mjs <shots dir> <이름>=<주소> …
 *
 * 주소마다: 행이 그려진다 · 머리글을 누르면 정렬된다 · 텍스트 필터가 행을 줄인다 · 쪽을 넘긴다 · 콘솔 오류가 없다.
 * 이름이 `@390` 으로 끝나면 390 폭에서 그려지는지만 보고 사진을 남긴다.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const [shotsDir, ...targets] = process.argv.slice(2);
fs.mkdirSync(shotsDir, { recursive: true });

const ROWS = "tbody tr.koko-row";
const PAGE_SIZE = 10;
const failures = [];

async function waitRows(page, predicate, what) {
  const deadline = Date.now() + 15000;
  let count = -1;
  while (Date.now() < deadline) {
    count = await page.locator(ROWS).count();
    if (predicate(count)) return count;
    await page.waitForTimeout(150);
  }
  throw new Error(`${what}: 행 수 ${count}`);
}

const firstRowText = (page) => page.locator(ROWS).first().innerText();

async function check(browser, name, url) {
  const narrow = name.endsWith("@390");
  const context = await browser.newContext({ viewport: narrow ? { width: 390, height: 844 } : { width: 1440, height: 900 }, locale: "ko-KR" });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  const step = async (label, fn) => {
    try {
      await fn();
      console.log(`  ok  ${name}: ${label}`);
    } catch (error) {
      failures.push(`${name}: ${label} — ${error.message.split("\n")[0]}`);
      console.log(`  FAIL ${name}: ${label} — ${error.message.split("\n")[0]}`);
    }
  };

  if (name.startsWith("vite") && !narrow) {
    await page.goto(new URL("/?mode=guide", url).href);
    await step("공통 주문 예제", async () => {
      await waitRows(page, n => n === 2, "주문 2행");
      await page.locator("tbody").getByText("ORD-002").first().waitFor();
    });
  }
  await page.goto(url, { waitUntil: "networkidle" });
  await step("행이 그려진다", async () => {
    await waitRows(page, (n) => n === PAGE_SIZE, "첫 쪽 10행");
    if (!(await firstRowText(page)).includes("김민준")) throw new Error(`첫 행: ${await firstRowText(page)}`);
    if ((await page.locator(".koko-root .koko-table").count()) === 0) throw new Error("koko-root · koko-table class 가 없다");
  });
  await page.screenshot({ path: path.join(shotsDir, `${name.replace("@", "-")}.png`), fullPage: true });

  if (!narrow) {
    await step("머리글을 누르면 정렬된다", async () => {
      const header = page.locator('th.koko-header-cell[data-column-id="name"]');
      await header.click();
      const deadline = Date.now() + 10000;
      let first = "";
      while (Date.now() < deadline) {
        first = await firstRowText(page);
        if (first.includes("강지유") || first.includes("홍예린")) break;
        await page.waitForTimeout(150);
      }
      if (!(first.includes("강지유") || first.includes("홍예린"))) throw new Error(`정렬 뒤 첫 행: ${first}`);
      const sort = await header.getAttribute("aria-sort");
      if (!sort) throw new Error("aria-sort 가 없다");
      // 다음 단계가 기본 순서에서 시작하게 정렬을 푼다 — 세 번 누르면 정렬 없음으로 돈다
      for (let i = 0; i < 2 && (await header.getAttribute("aria-sort")); i++) {
        await header.click();
        await page.waitForTimeout(300);
      }
    });

    await step("텍스트 필터가 행을 줄인다", async () => {
      const input = page.locator('.koko-filter input[aria-label="이름"]').first();
      await input.fill("김");
      // 검색 방식이 단추면 눌러야 나가고, 자동이면 단추가 없다
      const searchButton = page.locator(".koko-search-bar button", { hasText: "검색" });
      if (await searchButton.count()) await searchButton.first().click();
      else await input.press("Enter");
      await waitRows(page, (n) => n === 2, "'김' 으로 거른 2행");
      const resetButton = page.locator(".koko-search-bar button", { hasText: "초기화" });
      await resetButton.first().click();
      await waitRows(page, (n) => n === PAGE_SIZE, "초기화 뒤 10행");
    });

    await step("쪽을 넘긴다", async () => {
      // 쪽 단추의 접근명은 문구(ui.goToPage)라 언어마다 다르다 — 보이는 숫자로 찾는다
      await page.locator(".koko-pagination button").filter({ hasText: /^2$/ }).first().click();
      const deadline = Date.now() + 10000;
      let first = "";
      while (Date.now() < deadline) {
        first = await firstRowText(page);
        if (first.includes("한예준")) break;
        await page.waitForTimeout(150);
      }
      if (!first.includes("한예준")) throw new Error(`2쪽 첫 행: ${first}`);
    });
    await page.screenshot({ path: path.join(shotsDir, `${name}-page2.png`), fullPage: true });

    // 메뉴 · 팝오버는 shadcn ui 의 판(radix · base)마다 속이 달라, 여는 것만으로도 한쪽 판의 오류가 드러난다
    await step("열 메뉴가 열린다", async () => {
      const header = page.locator('th.koko-header-cell[data-column-id="name"]');
      await header.hover();
      await header.locator(".koko-column-menu-button").click();
      await page.getByRole("menu").first().waitFor({ state: "visible", timeout: 5000 });
      await page.screenshot({ path: path.join(shotsDir, `${name}-column-menu.png`) });
      await page.keyboard.press("Escape");
      await page.getByRole("menu").first().waitFor({ state: "hidden", timeout: 5000 });
    });

    await step("열 표시 메뉴로 열을 숨기고 되살린다", async () => {
      const amountHeader = page.locator('th.koko-header-cell[data-column-id="amount"]');
      const trigger = page.locator(".koko-toolbar button:has(svg[data-icon='columns'])").first();
      const toggleAmount = async () => {
        await trigger.click();
        await page.locator("[cmdk-item]").filter({ hasText: "금액" }).first().click();
        await page.keyboard.press("Escape");
      };
      await toggleAmount();
      await amountHeader.waitFor({ state: "detached", timeout: 5000 });
      await toggleAmount();
      await amountHeader.waitFor({ state: "attached", timeout: 5000 });
    });

    await step("행을 고르면 선택 막대가 뜬다", async () => {
      const box = page.locator(ROWS).first().locator('input[type="checkbox"]').first();
      await box.check();
      await page.locator(".koko-selection-bar").waitFor({ state: "visible", timeout: 5000 });
      await box.uncheck();
      await page.locator(".koko-selection-bar").waitFor({ state: "detached", timeout: 5000 });
    });

    await step("행 오른쪽 클릭 메뉴가 열린다", async () => {
      await page.locator(ROWS).first().click({ button: "right" });
      await page.getByRole("menu").first().waitFor({ state: "visible", timeout: 5000 });
      await page.keyboard.press("Escape");
    });
  }

  await step("콘솔 오류가 없다", async () => {
    if (errors.length) throw new Error(errors.join(" | "));
  });
  await context.close();
}

const browser = await chromium.launch();
try {
  for (const target of targets) {
    const eq = target.indexOf("=");
    await check(browser, target.slice(0, eq), target.slice(eq + 1));
  }
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(`\n브라우저 점검 실패 ${failures.length}건:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log(`\n브라우저 점검 통과 — ${targets.length}곳`);
