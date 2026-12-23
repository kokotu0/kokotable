import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const { expect } = createRequire(import.meta.url)("playwright/test");
import { utils, write } from "@e965/xlsx";

const folder = process.env.KOKO_SHOTS ?? "/tmp/fp-shots";
await mkdir(folder, { recursive: true });
const base = process.env.BASE;
const kits = process.env.KITS.split(",");
const marker = "PrivateOrder74926";
const file = (name, data) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.from(data) });
const book = utils.book_new();
utils.book_append_sheet(book, utils.aoa_to_sheet([["번호", "등급"], ["001", "VIP"], ["002", "일반"]]), "고객");
utils.book_append_sheet(book, utils.aoa_to_sheet([["이름", "수량"], ["상품", 2]]), "재고");
const files = [
  file("주문.csv", `주문번호,고객번호,상태,금액
"${marker},01",001,완료,1000
ORD02,001,대기,2000
ORD03,002,완료,4000
ORD04,009,취소,8000
ORD05,,취소,16000`),
  file("고객.xlsx", write(book, { type: "buffer", bookType: "xlsx" })),
  file("재무.json", '[{"월":"2025-01-01","매출":10}]'),
];
const button = (root, name) => root.getByRole("button", { name, exact: true });
const browser = await chromium.launch();
try {
  for (const [i, kit] of kits.entries()) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    page.setDefaultTimeout(6000);
    const violations = [];
    page.on("pageerror", err => violations.push(err.message));
    page.on("console", msg => { if (msg.text().includes(marker)) violations.push("console"); });
    const font = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";
    await page.route(font, route => route.abort());
    page.on("request", req => {
      if (req.url() === font && req.method() === "GET") return;
      if (req.url().includes(marker) || req.postDataBuffer()?.includes(marker) ||
          (req.url().startsWith("http") && new URL(req.url()).origin !== new URL(base).origin) ||
          req.method() === "POST") violations.push("request " + req.method() + " " + new URL(req.url()).origin);
    });
    await page.addInitScript(() => {
      window.schemas = [];
      addEventListener("message", event => {
        if (event.data?.app === "drawdb-local" && event.data.action === "init") window.schemas.push(event.data);
      });
    });
    const root = page.locator(".own-data");
    const press = name => button(root, name).press("Enter");
    const status = root.locator(".ex-live strong[role=status]");
    const upload = (...data) => root.locator('input[type="file"]').setInputFiles(data);
    const frame = page.frameLocator('iframe[title="drawDB 관계 편집기"]');
    const edit = () => press("drawDB에서 관계 설정");
    const action = name => button(frame, name).press("Enter");
    async function shot(name, element) {
      if (i > 0) return;
      await element.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await page.screenshot({ path: folder + "/" + name + ".png", animations: "disabled" });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    try {
      await page.goto(base + "?mode=server&renderer=" + kit + "#/docs/examples/own-data");
      await expect(root).toHaveAttribute("data-renderer", kit, { timeout: 20000 });
      await press("파일 열기");
      if (!i) {
        for (const [name, data, reason] of [
          ["빈.csv", "", "빈 파일"],
          ["행.json", "{", "파일 형식"],
          ["긴.csv", "제목\n" + "가".repeat(8193), "8,192자"],
        ]) {
          await upload(file(name, data));
          await expect(root.getByRole("alert").filter({ hasText: reason })).toBeVisible();
        }
      }
      await upload(...files);
      await expect(status).toContainText("5건 · 금액 합계 31,000", { timeout: 20000 });
      if (!i) {
        const baseTable = root.getByRole("combobox", { name: "기준 표" });
        await baseTable.selectOption({ label: "재무.json" });
        await expect(status).toContainText("1건 · 매출 합계 10");
        await baseTable.selectOption({ label: "주문.csv" });
        await root.locator(".fp-columns summary").click();
        const type = root.getByLabel("주문번호 자료형", { exact: true });
        await type.selectOption("date");
        await expect(root.getByRole("alert")).toContainText("변환할 수 없습니다");
        await type.selectOption("text");
        await root.locator(".fp-columns summary").click();
        await expect(status).toContainText("31,000");
      }
      await edit();
      await action("주문.csv · 고객번호");
      await action("고객.xlsx / 고객 · 번호");
      await expect(button(frame, "고객.xlsx / 재고 · 수량")).toHaveCount(1);
      await expect(button(frame, "재무.json · 매출")).toHaveCount(1);
      await expect(button(frame, "고객.xlsx / 고객 · 번호")).toContainText("PK");
      await shot("diagram", root.locator("iframe"));
      const messages = await frame.locator("body").evaluate(() => window.schemas);
      assert(messages.length && !JSON.stringify(messages).includes(marker));
      for (const message of messages) assert(message.tables.every(t => !("rows" in t)));
      await action("연결 해제");
      await action("실행 취소");
      await expect(button(frame, "연결 해제")).toBeVisible();
      await action("관계 적용");
      await expect(root).toContainText("연결 3건 · 빈 키 1건 · 미연결 1건");
      if (!i) {
        await edit();
        await action("연결 해제");
        await action("취소");
        await expect(root).toContainText("연결 3건");
      }
      const search = root.locator('.ex-live input[type=search][aria-label="전역검색"]');
      await search.fill("VIP");
      await search.press("Enter");
      await expect(status).toContainText("2건 · 금액 합계 3,000");
      await button(root.locator(".ex-live thead"), "금액").click();
      await expect(root.locator(".ex-live th[aria-sort]")).toHaveCount(1);
      await press("피벗 보기");
      const pivot = root.locator(".ex-live table").first();
      await expect(pivot).toContainText("VIP");
      await expect(pivot).toContainText(/3,?000/);
      await button(root.locator(".ex-live thead"), "c2 컬럼 메뉴").click();
      await page.getByRole("menuitem", { name: "그룹 기준에 추가" }).click();
      await expect(root.getByText("1. 상태", { exact: true })).toBeVisible();
      await expect(status).toContainText("2건 · 금액 합계 3,000");
      await expect(pivot).toContainText(/3,?000/);
      await shot("desktop", pivot);
      if (!i) {
        await page.setViewportSize({ width: 390, height: 844 });
        await shot("narrow", pivot);
        await page.setViewportSize({ width: 1440, height: 1000 });
      }
      await press("코드 보기");
      await press("파일 전체 복사");
      await expect(root.locator(".ld-example-code").getByRole("status")).toContainText("복사했습니다");
      const source = await page.evaluate(() => navigator.clipboard.readText());
      assert(source.includes("joinFiles") && source.includes("kokotable/renderers/" + kit));
      assert(!source.includes(marker) && !source.includes("VIP") && source.includes('"groupBy":["c2"]'));
      if (!i) await writeFile(folder + "/MyTable.tsx", source);
      assert(!(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href]))).includes(marker));
      await page.reload();
      await root.waitFor();
      await expect(root).not.toContainText(marker);
      if (!i) {
        await press("파일 열기");
        await upload(...files);
        await expect(status).toContainText("31,000");
        await edit();
        await action("주문.csv · 고객번호");
        await action("고객.xlsx / 고객 · 번호");
        await frame.getByLabel("관계 유형").selectOption("true");
        await action("관계 적용");
        await expect(root).toContainText("중복 1건");
        await press("설정 복원");
        await expect(status).toContainText("31,000");
        await press("비우기");
        await expect(status).toHaveCount(0);
        for (const [values, outcome] of [
          ["001,VIP\n001,GOLD", "중복 1건"],
          ["009,VIP", "연결 0건 · 빈 키 0건 · 미연결 1건"],
        ]) {
          await upload(file("주문.csv", "번호,금액\n001,600"), file("고객.csv", "번호,등급\n" + values));
          await edit();
          await action("주문.csv · 번호");
          await action("고객.csv · 번호");
          await action("관계 적용");
          await expect(root).toContainText(outcome);
          if (values === "009,VIP") await expect(status).toContainText("1건 · 금액 합계 600");
          await press("비우기");
        }
        await press("주문·고객 예시");
        await expect(status).toContainText("8,700");
        await expect(root).toContainText("연결 5건");
        await edit();
        await action("연결 해제");
        await action("관계 적용");
        await expect(root.locator(".ex-live")).not.toContainText("등급");
        await press("JSON 직접 입력");
        const rows = root.getByLabel("행 JSON");
        const original = await rows.inputValue();
        await rows.press("ControlOrMeta+a");
        await page.keyboard.insertText("{");
        await press("표에 적용");
        await expect(root.getByRole("alert")).toContainText("따옴표");
        await rows.press("ControlOrMeta+z");
        await expect(rows).toHaveValue(original);
        await rows.fill('[{"order_no":"Manual-1","amount":123}]');
        await press("표에 적용");
        await expect(root.getByRole("cell", { name: "Manual-1" })).toBeVisible();
        await page.goto(page.url().split("#")[0] + "#/docs/column-definition");
        await root.waitFor({ state: "detached" });
        await page.goBack();
        await root.waitFor();
        await expect(root).not.toContainText("Manual-1");
      }
      assert.deepEqual(violations, []);
      console.log("file playground OK", kit);
    } catch (err) {
      console.error("file playground failure", kit, violations, (await root.innerText({ timeout: 1500 }).catch(() => "")).slice(0, 800));
      throw err;
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
