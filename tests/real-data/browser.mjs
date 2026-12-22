import { toolChecks } from "./tools.mjs";
import { orderChecks } from "./orders.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { build, preview } from "vite";
import { copyBoth, runCopied } from "../e2e/site-copy.e2e.mjs";
import { chooseMode } from "../e2e/site-runtimes.e2e.mjs";

const { chromium, expect } = createRequire(import.meta.url)("playwright/test");
const expected = JSON.parse(await readFile(process.argv[2]));
const config = {
  configFile: "demo-site/vite.config.ts", base: "/koko-table/", logLevel: "error",
  build: { outDir: dirname(process.argv[2]) + "/site" },
};
await build(config);
const site = await preview({ ...config, preview: { host: "127.0.0.1", port: 0, open: false } });
const base = site.resolvedUrls.local[0];
const browser = await chromium.launch();
const page = await browser.newPage({ permissions: ["clipboard-read", "clipboard-write"], viewport: { width: 1360, height: 930 } });
page.setDefaultTimeout(8000);
const errors = [];
const network = [];
const copied = {};
page.on("pageerror", e => { errors.push(e.message); console.error(e.message); });
page.on("response", async r => {
  const path = new URL(r.url()).pathname;
  if (r.request().method() === "OPTIONS" || !/\/real-data\/|\/(query|pivot|all)$/.test(path)) return;
  if (!r.ok() || path.endsWith(".csv")) return;
  const body = await r.body().catch(() => null);
  if (!body) return;

  const json = JSON.parse(body);
  const n = (json.groups?.nodes ?? json.data ?? json.facts ?? json).length;
  network.push([path, n, body.length]);
  assert(n <= (path.endsWith(".json") ? 3000 : path.endsWith("/pivot") ? 1000 : 50));
});
const ex = page.locator(".practice");
const button = name => ex.getByRole("button", { name, exact: true });
const total = n => expect(ex.locator("[data-total]")).toHaveAttribute("data-total", String(n), { timeout: 15000 });
const click = name => button(name).press("Enter");
const view = async name => {
  await ex.getByRole("tab", { name, exact: true }).press("Enter");
  if (name === "피벗" && await button("피벗 실행").isVisible()) await click("피벗 실행");
};
const pivot = ex.locator(".practice-pivot");
// 서버 · 클라이언트 모드는 데모 설정 창에서 고른다
const tab = mode => chooseMode(page, mode === "서버" ? "server" : "client");
const shot = async name => {
  await ex.evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
  await page.screenshot({ path: (process.env.KOKO_SHOTS || "/tmp") + "/" + name + ".png", animations: "disabled" });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
};
async function copies(name) {
  const [code] = await copyBoth(page, ex);
  copied[name] = [code];
  assert(code.includes("kokotable/renderers/mantine") && !code.includes("useKit"));
  assert(code.includes(name.endsWith("Sample") ? "/sample/" : process.env.VITE_DEMO_RUST_API));
}
async function downloads() {
  const samples = new Map();
  await ex.locator("summary").filter({ hasText: "CSV" }).click();
  for (const link of await ex.locator("a[download]").all()) {
    // Chromium은 한 초에 같은 출처에서 열 건이 넘는 다운로드를 막는다.
    await page.waitForTimeout(150);
    console.log("download", await link.getAttribute("href"));
    const [file] = await Promise.all([page.waitForEvent("download"), link.press("Enter")]);
    const path = new URL(await link.evaluate(a => a.href)).pathname.split("/real-data/")[1];
    const buffer = await readFile(await file.path());
    assert.deepEqual(buffer, await readFile("demo-site/public/real-data/" + path));
    if (path.includes("/sample/")) {
      const name = file.suggestedFilename();
      samples.set(name, { name, mimeType: "text/csv", buffer });
    }
  }
  return samples;
}
async function joinSamples(topic, samples) {
  const link = name => page.locator(`.doc-body a[href="#/docs/examples/${name}"]`).first().click();
  const [child, parent, key, matched] = topic === "seoul"
    ? ["sales.csv", "complexes.csv", "complexId", 1586]
    : ["daily.csv", "songs.csv", "songId", 3000];
  await link("own-data");
  const root = page.locator(".own-data");
  const frame = root.frameLocator('iframe[title="drawDB 관계 편집기"]');
  const press = (scope, name) => scope.getByRole("button", { name, exact: true }).press("Enter");
  await press(root, "파일 열기");
  const requests = [];
  const observe = req => {
    if (req.method() !== "GET" || new URL(req.url()).origin !== new URL(base).origin) requests.push(req.url());
  };
  page.on("request", observe);
  const files = [samples.get(child), samples.get(parent)];
  if (topic === "seoul") files.push(samples.get("regions.csv"));
  await root.locator('input[type="file"]').setInputFiles(files);
  if (topic === "seoul") {
    await root.locator("summary").filter({ hasText: "열 설정" }).click();
    await root.getByLabel("price 표시", { exact: true }).selectOption({ label: "기본" });
  }
  await press(root, "drawDB에서 관계 설정");
  await press(frame, child + " · " + key);
  await press(frame, parent + " · " + key);
  if (topic === "seoul") {
    await press(frame, "sales.csv · regionId");
    await press(frame, "regions.csv · regionId");
  }
  await press(frame, "관계 적용");
  if (topic === "seoul") await expect(root).toContainText("연결 3000건 · 빈 키 0건 · 미연결 0건");
  await expect(root).toContainText(`연결 ${matched}건 · 빈 키 ${3000 - matched}건 · 미연결 0건`);
  if (topic === "seoul") {
    await root.getByLabel("합계 열").selectOption({ label: "건수만" });
    await press(root, "피벗 보기");
    await root.getByLabel("행 기준").selectOption({ label: "regions.csv · district" });
    await root.getByLabel("열 기준").selectOption({ label: "match" });
    const matrix = root.locator(".ex-live table").first();
    await expect(matrix).toContainText("joined");
    await expect(matrix).toContainText(/1,?586/);
    await expect(matrix).toContainText(/3,?000/);
  }
  page.off("request", observe);
  assert.deepEqual(requests, []);
  await link(topic);
  await total(topic === "seoul" ? 3000 : 95);
  console.log(topic, "표본 파일 연결", matched);
}
async function run(topic) {
  const sales = topic === "seoul";
  const rows = s => sales ? s.sales.count : s.music.songs.length;
  const start = Date.now();
  await page.goto(base + "?mode=client&renderer=mantine&backend=rust#/docs/examples/" + topic);
  await total(rows(expected.sample));
  await ex.locator("tbody td").first().waitFor();
  console.log(topic, "첫 표시 ms", Date.now()-start, network.at(-1));
  assert.deepEqual(network.map(r => r[1]).sort((a,b) => a-b), sales ? [expected.sample.sales.distinct, 3000] : [95, 3000]);
  await schema(sales);
  await shot(topic);
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    const colors = await ex.locator(".practice-scope").evaluate(el => {
      const rgb = s => s.match(/[0-9]+/g).slice(0,3).map(Number);
      const fg = rgb(getComputedStyle(el).color);
      let parent = el;
      while (getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)") parent = parent.parentElement;
      return [fg, rgb(getComputedStyle(parent).backgroundColor)];
    });
    const [a,b] = colors.map(c => c.map(v => v/255).reduce((s,v,i) =>
      s + [0.2126,0.7152,0.0722][i]*(v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4), .05));
    assert(Math.max(a,b)/Math.min(a,b) >= 4.5, JSON.stringify(colors));
  }
  await page.emulateMedia({ colorScheme: "light" });
  for (const scope of ["sample", "full"]) {
    const s = expected[scope];
    if (scope === "full") {
      const switched = Date.now();
      await tab("서버");
      await total(rows(s));

      console.log(topic, "서버 전환 ms", Date.now()-switched);
    }
    await pageSize(rows(s));
    if (sales) await district(s.sales, scope);
    else await relation("hits", scope, rows(s));
    const t = Date.now();
    await click(sales ? "신축 대단지" : "10주 이상");
    await total(sales ? s.sales.filtered : s.music.long);
    console.log(scope, "필터 ms", Date.now()-t);
    await ex.locator("summary").filter({ hasText: "요청" }).click();
    await expect(ex.locator("pre").first()).toContainText("greaterThanOrEqualTo");
    await click("조건 초기화");
    await total(rows(s));
    const first = ex.locator("table").last().locator("tbody tr").first();
    const before = await first.innerText();
    await button("페이지로 이동 2").first().press("Enter");
    await expect.poll(() => first.innerText()).not.toBe(before);
    await button("페이지로 이동 1").first().press("Enter");
    await expect.poll(() => first.innerText()).toBe(before);
    const sort = Date.now();
    await ex.getByRole("columnheader", { name: sales ? /법정동/ : /곡명/ }).last().click();
    await expect(ex.locator("pre").first()).toContainText(sales ? '"id": "dong"' : '"id": "title"');
    await total(rows(s));
    await expect.poll(() => first.innerText()).not.toBe(before);
    console.log(scope, "정렬 ms", Date.now()-sort);
    await click("조건 초기화");
    const p = Date.now();
    if (sales) {
      await view("피벗");
      await click("가격(만원) 평균");
      await expect(pivot).toContainText(scope === "sample" ? "174,167.11" : "164,304.1");
      await click("단지 코드 고유 개수");
      await click("가격(만원) 개수");
      await expect(pivot).toContainText(scope === "sample" ? "45" : "1,125");
    } else {
      await click("소속사별");
      await total(1402);
      await pageSize(1402);
      await view("피벗");
      await click("순위 평균");
      await expect(pivot).toContainText("34.38");
      await click("곡 ID 고유 개수");
    }
    await view("표");
    console.log(scope, "피벗 전환 ms", Date.now()-p);
    for (const [title, n] of sales ? [["단지별 가격", s.sales.distinct]] :
      [["일간 순위", s.music.daily], ["아티스트별", s.music.artists.length], ["가온 곡별", 15], ["가온 주간 순위", 515]]) {
      await click(title);
      await total(n);
      await pageSize(n);
      if (sales || title === "가온 곡별") await relation(sales ? "complexes" : "weekly_hits", scope, n);
    }
    await click(sales ? "거래 내역" : "곡별 기록");
    await total(rows(s));
    if (scope === "full") await copies(topic);
  }
  await click(sales ? "신축 대단지" : "10주 이상");
  await total(sales ? expected.full.sales.filtered : expected.full.music.long);
  const second = button("페이지로 이동 2").first();
  await second.press("Enter");
  await expect(second).toHaveAttribute("aria-current", "page");
  await tab("클라이언트");
  await total(sales ? expected.sample.sales.filtered : expected.sample.music.long);
  await expect(ex.locator('button[aria-current="page"]')).toHaveText("1");
  await expect(ex.locator("table").last().locator("tbody tr").first()).toBeVisible();
  await click("조건 초기화");
  await total(rows(expected.sample));
  await copies(topic + "Sample");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(topic + "-mobile");
  await click("필터·표로 이동 ↓");
  const input = ex.locator(sales ? '[data-filter-field="dong"] input:visible' : '[data-filter-field="artist"] input:visible').first();
  await expect(input).toBeFocused();
  await input.fill("없음".repeat(128));
  await total(0);
  await input.fill("");
  await total(rows(expected.sample));
  await input.pressSequentially("x");
  await input.press("Control+z");
  await expect(input).toHaveValue("");
  await click("조건 초기화");
  await total(rows(expected.sample));
  await page.reload();
  await total(rows(expected.sample));
  await page.setViewportSize({ width: 1360, height: 930 });
  await joinSamples(topic, await downloads());
  console.log(network.splice(0));
}
try {
  const checks = await Promise.allSettled([toolChecks(browser, base, expected), orderChecks(browser, base)]);
  for (const check of checks) if (check.status === "rejected") console.error(check.reason);
  await run("seoul");
  await run("music");
  await page.locator('a[href*="examples/seoul"]').last().click();
  await total(3000);
  await page.goBack();
  // 글 아래 링크로 돌아오면 화면 근처에 온 예제만 마운트된다.
  await page.locator('.ex-mount[data-example="real/music"]').scrollIntoViewIfNeeded();
  await total(95);
  if (!process.env.KOKO_KITS) {
    await defaultScreen();
    for (const [renderer, backend] of Object.entries({ mantine: "rust", mui: "python", tailwind: "node", shadcn: "java" })) {
      await keyboard(renderer, backend);
    }
  }
  assert.deepEqual(errors, []);
  if (process.env.KOKO_COPY_PACKAGE) await runCopied(browser, copied);
  for (const check of checks) if (check.status === "rejected") throw check.reason;
} catch (error) {
  console.error((await ex.innerText({timeout:1000}).catch(() => "")).slice(0,700));
  console.error(page.url(), (await page.locator("body").innerText()).slice(0, 1000), network.slice(-4));
  throw error;
} finally {
  await browser.close();
  await site.close();
}

async function schema(sales) {
  // 관계도는 원본 drawDB 캔버스다: 표는 #diagram 의 foreignObject, 열은 36px 줄, 기본 키는 열쇠 그림, 빈 값 허용은 ‘?’.
  const frame = ex.frameLocator('iframe[title="drawDB 원본 스키마"]');
  const tables = frame.locator("#diagram > foreignObject");
  await expect(tables).toHaveCount(sales ? 3 : 6);
  const source = JSON.parse(await readFile("scripts/real-data/schema.json"))[sales ? "sales" : "music"];
  for (const { name, fields, primary, missing } of source) {
    const table = tables.filter({ has: frame.locator(".font-bold", { hasText: new RegExp("^" + name + "$") }) });
    const rows = table.locator(".h-\\[36px\\]");
    await expect(rows.locator("span[title]")).toHaveText(Object.keys(fields));
    await expect(rows.filter({ has: frame.locator('[aria-label="key_stroked"]') }).locator("span[title]")).toHaveText(primary);
    await expect(rows.filter({ has: frame.locator(".font-mono", { hasText: /^\?$/ }) }).locator("span[title]")).toHaveText(missing);
  }
  await expect(frame.locator("#diagram path.relationship-path"))
    .toHaveCount(source.reduce((n, t) => n + Object.keys(t.references).length, 0));
  await expect(frame.locator("input, textarea, [contenteditable=true]")).toHaveCount(0);
  const zoom = () => frame.locator(".drawdb-view").getAttribute("data-zoom");
  const panel = ex.locator(".practice-schema > summary");
  const svg = frame.locator("#diagram");
  const first = await zoom();
  await expect.poll(() => frame.locator(".drawdb-view").evaluate(el => el.clientHeight)).toBeGreaterThan(300);
  await shot(sales ? "sales-schema" : "music-schema");
  const before = await svg.getAttribute("viewBox");
  await frame.locator(".drawdb-view").press("+");
  await expect.poll(zoom).not.toBe(first);
  await frame.locator(".drawdb-view").press("ArrowRight");
  await expect.poll(() => svg.getAttribute("viewBox")).not.toBe(before);
  await panel.press("Enter");
  await expect(ex.locator(".practice-schema iframe")).toBeHidden();
  await panel.press("Enter");
  await expect.poll(zoom).toBe(first);
  await expect.poll(() => svg.getAttribute("viewBox")).toBe(before);
}

async function pageSize(n) {
  await expect(ex.locator("tbody tr")).toHaveCount(Math.min(n, 50));
  await click("필터 더 보기");
  const tables = JSON.parse(await readFile("scripts/real-data/tables.json"));
  const name = await ex.locator(".schema-output").getAttribute("data-resource");
  const ids = await ex.locator("[data-filter-field]").evaluateAll(els => els.map(el => el.dataset.filterField));
  if (name === "seoul" || name === "performers" || expected.sample.relations[name]) {
    const key = { seoul: "estate", performers: "tracks", complexes: "transactions" }[name] ?? "entries";
    assert(ids.includes(key));
    ids.splice(ids.indexOf(key), 1);
  }
  assert.deepEqual(ids.sort(), Object.keys(tables[name]).filter(key => key !== "idx").sort());
  await click("필터 접기");
}

async function relation(name, scope, n, capture = false) {
  const trigger = ex.locator("[data-relation-filter] input:visible").first();
  await trigger.press("Enter");
  const editor = page.getByTestId("relation-filter-editor");
  await expect(editor).toBeVisible();
  await page.getByRole("button", { name: "조건 묶음 추가" }).click();
  const input = editor.getByLabel("조건 값");
  await input.fill(String({ complexes: 85000, hits: 14, weekly_hits: 24 }[name]));
  if (capture) await page.screenshot({ path: (process.env.KOKO_SHOTS || "/tmp") + "/mui-relation.png", animations: "disabled" });
  await input.press("Enter");
  await expect(editor).toBeHidden();
  const count = expected[scope].relations[name].equals;
  await total(count);
  await view("피벗");
  await expect(pivot.locator("tr").last().locator("td,th").last()).toHaveText(String(count));
  await view("표");
  await trigger.click();
  await input.fill("987654321");
  await input.press("Enter");
  await total(0);
  await click("조건 초기화");
  await total(n);
  console.log(name, scope, "관계 필터·피벗·초기화 통과", count);
}

async function multi(id, ...labels) {
  const trigger = ex.locator('[data-filter-field="' + id + '"]').getByRole("button").last();
  await trigger.press("Enter");
  const list = page.getByRole("listbox").filter({ visible: true }).last();
  for (const name of labels) await list.getByRole("option", { name, exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  return trigger;
}

async function district(sales, scope) {
  const reset = async () => { await click("조건 초기화"); await total(sales.count); };
  const link = ex.locator('[data-filter-field="link"] [aria-label="단지 연결 여부"]:visible').first();
  const sample = scope === "sample";
  for (const [choice, value, n] of [["예", true, sample ? 1586 : 39652], ["아니요", false, sample ? 1414 : 35477]]) {
    await link.click();
    await page.getByRole("option", { name: choice, exact: true }).click();
    await total(n);
    const summary = ex.locator("summary").filter({ hasText: "요청" });
    const details = summary.locator("..");
    const open = await details.evaluate(el => el.open);
    if (!open) await summary.click();
    const { request, response } = JSON.parse(await details.locator("pre").first().textContent());
    assert([value, String(value)].includes(request.columnFilters.find(f => f.id === "link").value));
    assert(response.data.length && response.data.every(row => row.link === value));
    if (!open) await summary.click();
    if (!value) {
      const toggle = ex.locator("tbody tr").first().locator("button[aria-expanded]").first();
      await toggle.press("Enter");
      const detail = ex.getByRole("region", { name: "거래 상세" });
      await expect(detail).toHaveAttribute("data-detail-id", String(response.data[0].idx));
      await expect(detail).toContainText(response.data[0].matchStatus);
      await expect(detail).not.toContainText("단지 코드");
      await toggle.press("Enter");
      await expect(detail).toBeHidden();
    }
  }
  await reset();
  for (const [status, n] of [["연결", sample ? 1586 : 39652], ["미연결", sample ? 1309 : 32534], ["판별 보류", sample ? 105 : 2943]]) {
    await multi("matchStatus", status);
    await total(n);
    await reset();
  }
  await multi("matchStatus", "미연결", "판별 보류");
  await total(sample ? 1414 : 35477);
  await reset();
  await multi("band", "① 60 이하");
  await total(sales.pivot.filter(row => row.band === 1).reduce((sum, row) => sum + row.count, 0));
  await reset();
  const count = sales.nowon.reduce((sum, row) => sum + row.count, 0);
  const input = await multi("district", "노원구");
  await total(count);
  await input.press("Tab");
  await expect(input).not.toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(input).toBeFocused();
  await ex.locator(".practice-schema > summary").click();
  await shot("nowon-" + scope);
  // 묶음이 없으면 그룹 막대가 없다 — 열 메뉴에서 묶는다
  await button("법정동 컬럼 메뉴").click();
  await page.getByRole("menuitem", { name: "그룹 기준에 추가", exact: true }).click();
  await total(sales.nowon.length);
  const group = ex.locator("tbody tr").filter({ hasText: "상계동" }).first();
  const sanggye = sales.nowon.find(d => d.dong === "상계동");
  await expect(group).toContainText("(" + sanggye.count + ")");
  await expect(group).toContainText(sanggye.mean.toLocaleString("ko-KR", { maximumFractionDigits: 2 }));
  console.log("동별 집계", await group.innerText(), sanggye);
  await group.getByRole("button", { name: "이 그룹 펼치기" }).click();
  await expect(ex.locator("[data-total]")).toContainText(count.toLocaleString("ko-KR") + "행");
  await expect(ex.getByRole("cell", { name: "노원구", exact: true }).first()).toBeVisible();
  await shot("group-" + scope);
  await view("피벗");
  await expect(pivot).toContainText(count.toLocaleString("ko-KR"));
  await shot("pivot-" + scope);
  await view("표");
  await click("조건 초기화");
  await total(sales.count);
  await ex.locator(".practice-schema > summary").click();
}

async function keyboard(renderer, backend) {
  const url = base + "?mode=server&demoSearch=button&renderer=" + renderer + "&backend=" + backend + "#/docs/examples/seoul";
  await page.goto(url);
  await total(expected.full.sales.count);
  await expect(ex).toHaveAttribute("data-renderer", renderer);
  const requests = [];
  const observe = request => {
    if (request.method() === "POST" && request.url().endsWith("/seoul/query")) requests.push(request.postDataJSON());
  };
  page.on("request", observe);
  const field = ex.locator('[data-filter-field="dong"]');
  const input = field.locator("input").first();
  const menu = field.getByRole("button").first();
  await menu.click();
  await page.keyboard.press("Escape");
  await menu.click();
  await page.getByText("같음", { exact: true }).filter({ visible: true }).last().click();
  await input.fill("상계동");
  await input.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(input).toBeFocused();
  assert.equal(requests.length, 0);
  await input.press("Enter");
  const sanggye = s => s.sales.nowon.find(row => row.dong === "상계동").count;
  await total(sanggye(expected.full));
  await page.waitForTimeout(400);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].columnFilterFns.dong, "equals");
  await click("신축 대단지");
  await expect.poll(() => requests.length).toBe(2);
  assert.equal(requests[1].columnFilterFns.dong, "equals");
  await click("조건 초기화");
  await total(expected.full.sales.count);
  await click("필터 더 보기");
  const bounds = ex.locator('[data-filter-field="price"] input:visible');
  await bounds.first().fill("100");
  await bounds.first().press("Tab");
  await expect(bounds.last()).toBeFocused();
  await bounds.last().fill("101");
  await bounds.last().press("Enter");
  await total(0);
  assert.deepEqual(requests.at(-1).columnFilters[0].value, [100, 101]);
  await click("조건 초기화");
  await total(expected.full.sales.count);
  await input.fill("상계동");
  await input.press("Enter");
  await total(sanggye(expected.full));
  await tab("클라이언트");
  await total(sanggye(expected.sample));
  await input.fill("");
  await input.press("Enter");
  await total(3000);
  await tab("서버");
  await total(expected.full.sales.count);
  await click("단지별 가격");
  await total(expected.full.sales.distinct);
  await relation("complexes", "full", expected.full.sales.distinct);
  await tab("클라이언트");
  await total(expected.sample.sales.distinct);
  await relation("complexes", "sample", expected.sample.sales.distinct);
  page.off("request", observe);
  console.log(renderer, backend, "연산자·Tab·Enter·범위·표본 전환 통과");
}

async function defaultScreen() {
  const url = base + "?mode=client#/docs/examples/seoul";
  const sample = "**/real-data/sales/sample/seoul.json";
  const reject = route => route.fulfill({ status: 503, body: "" });
  await page.route(sample, reject);
  await page.goto(url);
  await expect(ex.getByRole("alert").first()).toContainText("표본을 받지 못했습니다", { timeout: 15000 });
  await page.unroute(sample, reject);
  await click("다시 시도");
  await total(3000);
  await expect(ex).toHaveAttribute("data-renderer", "mui");
  await expect(ex.locator(".practice-tools").first().getByRole("button", { name: "피벗 설정" })).toHaveClass(/MuiButton/);
  await expect(pivot).toHaveCount(0);
  await expect(ex.frameLocator("iframe").locator("#diagram > foreignObject .h-\\[36px\\]")).toHaveCount(22);
  await shot("mui-seoul");
  await click("필터 더 보기");
  const dates = ex.locator('[data-filter-field="signed"] input:visible');
  await dates.first().fill("2025-12-31");
  await dates.last().fill("2025-12-31");
  await dates.last().press("Enter");
  const sampleRows = JSON.parse(await readFile("demo-site/public/real-data/sales/sample/seoul.json"));
  const day = sampleRows.filter(r => r.signed === "2025-12-31");
  await total(day.length);
  const one = day.find(r => day.filter(other => other.price === r.price).length === 1);
  const prices = ex.locator('[data-filter-field="price"] input:visible');
  await prices.first().fill(String(one.price));
  await prices.last().fill(String(one.price));
  await prices.last().press("Enter");
  await total(1);
  await click("조건 초기화");
  await total(3000);
  await click("필터 접기");
  const [source] = await copyBoth(page, ex);
  copied.seoulMui = [source];
  await ex.getByRole("combobox", { name: "페이지당 행 수" }).click();
  await page.getByRole("option", { name: "15행", exact: true }).click();
  const rows = ex.locator("tbody tr");
  await expect(rows).toHaveCount(15);
  await multi("district", "노원구");
  await total(215);
  await ex.locator(".practice-schema > summary").click();
  await shot("mui-nowon");
  await view("피벗");
  await expect(pivot).toContainText("215");
  await shot("mui-pivot");
  await view("표");
  await click("조건 초기화");
  await total(3000);
  await expect(rows).toHaveCount(15);
  await ex.getByRole("columnheader", { name: /법정동/ }).first().click();
  await ex.getByRole("columnheader", { name: /건물명/ }).first().click({ modifiers: ["Shift"] });
  await ex.locator("summary").filter({ hasText: "요청" }).click();
  const sorting = JSON.parse(await ex.locator("pre").first().textContent()).request.sorting;
  assert.deepEqual(sorting.map(item => item.id), ["dong", "name"]);
  const global = ex.locator('input[aria-label="전역검색"]');
  await global.fill("노원구");
  await global.press("Enter");
  await total(215);
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mui-mobile");
  await page.setViewportSize({ width: 1360, height: 930 });
  await ex.locator(".practice-schema > summary").click();
  await click("단지별 가격");
  await total(expected.sample.sales.distinct);
  await shot("mui-complexes");
  await relation("complexes", "sample", expected.sample.sales.distinct, true);
  await page.goto(base + "?mode=client#/docs/examples/music");
  await total(95);
  await expect(ex.frameLocator("iframe").locator("foreignObject")).toHaveCount(6);
  await shot("mui-music");
  await page.setViewportSize({ width: 390, height: 844 });
  const trigger = ex.locator("[data-relation-filter] input:visible").first();
  await trigger.click();
  await page.getByRole("button", { name: "조건 묶음 추가" }).click();
  const value = page.getByTestId("relation-filter-editor").getByLabel("조건 값");
  await value.fill("14");
  await expect(value).toBeInViewport({ ratio: 1 });
  await value.press("Enter");
  await total(12);
  await page.setViewportSize({ width: 1360, height: 930 });
}
