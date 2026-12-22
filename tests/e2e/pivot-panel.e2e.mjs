// 피벗 설정 패널 예제(안내서 피벗 · pivot/config-panel)를 사람처럼 쓴다 — 데모 서버(VITE_DEMO_API)에 묻는 서버 모드와 클라이언트 모드,
// 네 키트에서. 패널로 행 · 열을 바꾸면 /orders/pivot 에 바뀐 축이 실리고, 표와 차트가 같은 합계를 보이며, 두 모드의 칸이 같다.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { build, preview } from "vite";
import { chooseDemo, chooseMode } from "./site-runtimes.e2e.mjs";

const { chromium, expect } = createRequire(import.meta.url)("playwright/test");
const config = { configFile: "demo-site/vite.config.ts", logLevel: "error", base: "/", build: { outDir: process.env.KOKO_PANEL_OUT } };
await build(config);
const site = await preview({ ...config, preview: { host: "127.0.0.1", port: 0, open: false } });
const base = `http://127.0.0.1:${site.httpServer.address().port}/`;
const api = process.env.VITE_DEMO_API;
assert(api, "VITE_DEMO_API 가 없습니다");

const browser = await chromium.launch();
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 1200 } });
    const pivots = [];
    page.on("request", (r) => {
      if (r.url().split("?")[0] === `${api}/orders/pivot` && r.method() === "POST") pivots.push(JSON.parse(r.postData() ?? "{}"));
    });
    await page.goto(`${base}?backend=python&renderer=mantine#/docs/guides/pivot-panel#example-pivot-config-panel`);
    const root = page.locator("#example-pivot-config-panel");
    const panel = root.getByRole("region", { name: "피벗 설정" });
    const table = root.locator("table").filter({ hasText: "합계" }).first();
    const result = root.getByRole("region", { name: "집계 결과" });
    const view = name => result.getByRole("radio", { name, exact: true });
    const chart = result.locator("[data-koko-pivot-chart]");
    await expect(table).toContainText("합계", { timeout: 20000 });
    assert(pivots.length > 0, "서버 모드는 /orders/pivot 에 묻는다");
    const kits = ["mantine", "mui", "shadcn", "tailwind"];
    for (const kit of kits) {
      if (kit !== "mantine") await chooseDemo(page, "렌더러", kit);
      await expect(panel).toBeVisible();
      await expect(table).toContainText("합계", { timeout: 20000 });
      const capture = async mode => {
        if (!process.env.KOKO_SHOTS) return;
        await page.evaluate(() => document.fonts.ready);
        await panel.locator("..").screenshot({
          path: `${process.env.KOKO_SHOTS}/${kit}-${width}-${mode}.png`, animations: "disabled",
        });
      };
      const header = table.locator("thead");
      await expect(header.locator("tr")).toHaveCount(2);
      await expect(header.locator("tr").first()).toContainText(/20\d\d년/);
      await expect(header.locator("tr").last()).not.toContainText("년");
      await expect(header.locator("tr").last()).toContainText("월");
      await expect(panel.locator('[data-pivot-area="columns"] [data-koko-pivot-item]')).toHaveCount(1);
      // 데이터 필터 구역 — 표의 필터 입력이 패널 안에 접혀 있다
      const filters = panel.getByRole("button", { name: /데이터 필터/ });
      if ((await filters.getAttribute("aria-expanded")) !== "true") await filters.click();
      await expect(filters).toHaveAttribute("aria-expanded", "true");
      await expect(panel.locator("[data-filter-field]").first()).toBeVisible();
      // 데이터 필터로 거르면(결과 필터링) 같은 조건이 /orders/pivot 에 실리고 칸이 줄어든다
      if (kit === "mantine") {
        const unfiltered = await table.locator("th, td").allTextContents();
        const n = pivots.length;
        const from = panel.getByRole("textbox", { name: "시작일" });
        await from.fill("20261001");
        await from.blur();
        const apply = panel.getByRole("button", { name: "필터 적용" });
        if (await apply.isVisible() && await apply.isEnabled()) await apply.click();
        await expect.poll(() => pivots.length, { timeout: 15000 }).toBeGreaterThan(n);
        assert.match(JSON.stringify(pivots[pivots.length - 1].request), /ordered_at/, "필터가 피벗 요청에 실린다");
        await expect.poll(async () => JSON.stringify(await table.locator("th, td").allTextContents()), { timeout: 15000 }).not.toBe(JSON.stringify(unfiltered));
        console.log("필터: 피벗 요청과 칸이 거른 주문만");
      }
      // 렌더러만 바꾸면 적용된 날짜 조건은 유지된다.
      await expect(filters).toContainText("1개 적용");
      await expect(header.locator("tr").first()).toContainText("2026년");
      await expect(header.locator("tr").last()).toContainText("11월");
      await expect(header.locator("tr").last()).toContainText("10월");
      await filters.click();
      await expect(filters).toHaveAttribute("aria-expanded", "false");
      await expect(panel.locator("[data-filter-field]")).toHaveCount(0);
      await expect(result.getByRole("heading", { name: "금액 합계" })).toBeVisible();
      await capture("table");
      await view("차트").click();
      const type = result.getByLabel("차트 종류", { exact: true });
      if (kit === "mantine") await expect(type).toHaveValue(/^자동 · /);
      else await expect(type).toHaveText(/^자동 · /);
      const legend = chart.locator("[data-koko-chart-legend]");
      const swap = legend.getByRole("button", { name: "가로축과 색 바꾸기" });
      await expect(legend).toContainText(/가로 채널\s*색 주문일/);
      await swap.click();
      await expect(legend).toContainText(/가로 주문일.*색 채널/);
      await capture("chart");
      await swap.click();
      await view("표").click();
      await panel.getByRole("button", { name: "주문일(연-월) 빼기" }).click();
      await expect(panel).toContainText("전체로 셉니다");
      await expect(header).toContainText("전체");
      await expect(header.locator("tr")).toHaveCount(1);
      await capture("rows");
      await view("차트").click();
      await expect(chart).toBeVisible();
      await expect(chart).not.toHaveAttribute("data-koko-pivot-chart", "empty");
      await expect(swap).toHaveCount(0);
      await view("표").click();
      await panel.getByRole("button", { name: "초기화", exact: true }).click();
      await expect(header.locator("tr")).toHaveCount(2);
      await expect(table).toContainText("합계");
      console.log(width, kit, "패널 · 표 · 차트 범례에서 축 전환");
    }
    if (width === 1280) {
      // 수동 — 바꿔도 묻지 않고, 「실행」 에서 묻는다
      await root.locator(".exf-opts").getByRole("button", { name: "수동", exact: true }).press("Enter");
      const manualPanel = root.getByRole("region", { name: "피벗 설정" });
      await expect(manualPanel.locator("[data-koko-pivot-run]")).toBeVisible();
      await expect(table).toContainText("합계", { timeout: 20000 });
      const quiet = pivots.length;
      await manualPanel.getByRole("button", { name: "행·열 바꾸기" }).click();
      await page.waitForTimeout(900);
      assert.equal(pivots.length, quiet, "수동은 실행 전에 묻지 않는다");
      await expect(manualPanel.getByRole("status")).toHaveText("실행하지 않은 변경이 있습니다");
      await manualPanel.locator("[data-koko-pivot-run]").click();
      await expect.poll(() => pivots.length, { timeout: 15000 }).toBeGreaterThan(quiet);
      console.log("수동: 실행에서만 묻는다");
    }
    // 초기화는 캐시를 쓸 수 있다. 마지막 요청과 현재 표를 맞추고 두 축의 바뀐 요청을 비교한다.
    await page.goto("about:blank");
    await page.goto(`${base}?backend=python&renderer=mantine#/docs/guides/pivot-panel#example-pivot-config-panel`);
    await expect(table.locator("thead tr")).toHaveCount(2, { timeout: 20000 });
    const initialCells = await table.locator("th, td").allTextContents();
    // 행 · 열 바꾸기 — 바뀐 축으로 다시 묻는다
    const sortable = table.locator('thead [data-pivot-head="column"]').first();
    await sortable.locator(".koko-header-sort").click();
    await expect(sortable).toHaveAttribute("aria-sort", "descending");
    assert.equal(pivots.at(-1).spec.sort.direction, "desc");
    assert.ok(pivots.at(-1).spec.sort.column);
    await panel.getByRole("button", { name: "초기화", exact: true }).click();
    await expect(sortable).not.toHaveAttribute("aria-sort", /.+/);
    const before = pivots.length;
    const first = pivots[pivots.length - 1];
    await panel.getByRole("button", { name: "행·열 바꾸기" }).click();
    await expect.poll(() => pivots.length, { timeout: 15000 }).toBeGreaterThan(before);
    const swapped = pivots[pivots.length - 1];
    assert.deepEqual(swapped.spec.axes[0], first.spec.axes[1]);
    assert.deepEqual(swapped.spec.axes[1], first.spec.axes[0]);
    await expect(table).toContainText("합계", { timeout: 20000 });
    const grand = (await table.locator("[data-pivot-total] td").last().textContent())?.trim();
    assert(grand && /\d/.test(grand), "총합계가 보인다");
    // 표 / 차트 — 오른쪽 위 전환, 같은 결과를 차트로
    await view("차트").click();
    await expect(chart).toBeVisible();
    assert.notEqual(await chart.getAttribute("data-koko-pivot-chart"), "empty");
    await view("표").click();
    const serverCells = await table.locator("th, td").allTextContents();
    // 클라이언트 모드 — 같은 명세 · 같은 조건이면 같은 칸
    await chooseMode(page, "client");
    await expect(table).toContainText("합계", { timeout: 30000 });
    const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    let shown = [];
    await expect.poll(async () => {
      shown = await table.locator("th, td").allTextContents();
      return same(shown, serverCells) || same(shown, initialCells);
    }, { timeout: 30000 }).toBe(true);
    // 모드를 바꾸면 예제가 처음 명세로 다시 그려진다 — 그때는 처음 칸과 같고, 다시 바꾸면 바꾼 칸과 같다
    if (!same(shown, serverCells)) {
      await page.getByRole("button", { name: "행·열 바꾸기" }).first().click();
      await expect(table.locator("th, td")).toHaveText(serverCells, { timeout: 30000 });
    }
    console.log(width, "두 모드 칸 일치", serverCells.length);
    // 클라이언트 모드에서도 표 / 차트
    await view("차트").click();
    await expect(chart).toBeVisible();
    assert.notEqual(await chart.getAttribute("data-koko-pivot-chart"), "empty");
    await view("표").click();
    const pick = async (trigger, name) => {
      await trigger.click();
      await page.getByRole("option", { name, exact: true }).click();
    };
    // 표 모양 — 행 단계가 둘일 때만 놓는 방법과 소계 위치를 고른다
    const shape = page.getByRole("dialog", { name: "표 모양" });
    const shaping = async run => {
      await result.getByRole("button", { name: "표 모양" }).click();
      await run();
      await page.keyboard.press("Escape");
      await expect(shape).toHaveCount(0);
    };
    const add = async (section, item) => {
      await panel.getByRole("button", { name: `${section} 추가`, exact: true }).click();
      await page.getByRole("menuitem", { name: item, exact: true }).click();
    };
    await shaping(async () => {
      await expect(shape.getByRole("checkbox")).toHaveCount(2);
      await shape.getByLabel("열 총계", { exact: true }).uncheck();
      await expect(table.locator("[data-pivot-total]")).toHaveCount(0);
      await expect(table.locator('[data-pivot-head="total"]')).toHaveCount(1);
      await shape.getByLabel("열 총계", { exact: true }).check();
    });
    await add("행", "고객 등급");
    await expect(table.getByRole("button", { name: "접기" }).first()).toBeVisible();
    await shaping(async () => {
      await pick(shape.getByLabel("행을 놓는 방법", { exact: true }), "단계마다 열 나누기");
      await pick(shape.getByLabel("소계 위치", { exact: true }), "소계 아래");
      // 앞에서 축을 바꿔 행은 연도 › 월 › 고객 등급 세 단계다
      await expect(table.locator('[data-pivot-head="row-level"]')).toHaveCount(3);
    });
    const captureResult = async name => {
      if (process.env.KOKO_SHOTS && width === 1280) {
        await page.evaluate(() => document.fonts.ready);
        await result.screenshot({ path: `${process.env.KOKO_SHOTS}/${name}.png`, animations: "disabled" });
      }
    };
    await panel.getByRole("button", { name: "패널 접기" }).click();
    await captureResult("layout");
    await pick(result.getByLabel("표시 방식", { exact: true }), "행 대비 %");
    await expect(table).toContainText("100%");
    await captureResult("show-as");
    await panel.getByRole("button", { name: "피벗 설정 펼치기" }).click();
    await add("값", "금액");
    await add("값", "계산 값");
    await expect(panel.locator('[data-pivot-area="values"] [data-koko-pivot-item]')).toHaveCount(3);
    await pick(result.getByLabel("집계값", { exact: true }), "값 나란히");
    await expect(table.locator("thead")).toContainText("÷");
    await panel.locator('[data-pivot-area="values"] [data-koko-pivot-toggle-item]').last().click();
    await panel.getByLabel(/ 단위$/).fill("원");
    await expect(table.locator("tbody")).toContainText("원");
    const downloading = page.waitForEvent("download");
    await result.getByRole("button", { name: "CSV 내보내기" }).click();
    const csv = await downloading;
    assert.equal(csv.suggestedFilename(), "pivot.csv");
    const { readFile } = await import("node:fs/promises");
    assert.match(await readFile(await csv.path(), "utf8"), /÷/);
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.copied = text; } } });
    });
    await result.getByRole("button", { name: "셀 선택" }).click();
    await table.locator('[data-pivot-role="subtotal"] [data-pivot-cell]').first().click();
    await shaping(() => pick(shape.getByLabel("소계 위치", { exact: true }), "소계 끔"));
    await expect(result.getByRole("button", { name: "셀 선택" })).toHaveAttribute("aria-pressed", "false");
    await result.getByRole("button", { name: "셀 선택" }).click();
    const cell = table.locator("[data-pivot-cell]").first();
    const text = await cell.textContent();
    await cell.click();
    await result.getByRole("button", { name: "선택 복사 (1)" }).click();
    assert.equal(await page.evaluate(() => window.copied), text);
    await pick(panel.getByLabel("표시 개수", { exact: true }), "상위");
    await panel.getByLabel("개수", { exact: true }).fill("1");
    await expect(table.locator("tbody")).toContainText("100%");
    await expect(root.locator("details pre").filter({ hasText: '"spec"' }).first()).toContainText(/"topN":\s*\{[^}]*"count": 1[,\s}]/);
    await expect.poll(() => new URL(page.url()).searchParams.has("analysis_pv")).toBe(true);
    await root.getByRole("button", { name: "프리셋 저장", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("#koko-preset-name").fill("주문 비율");
    await dialog.getByRole("button", { name: "확인" }).click();
    const saved = root.getByRole("button", { name: "주문 비율", exact: true });
    await expect(saved).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(panel.locator('[data-pivot-area="values"] [data-koko-pivot-item]')).toHaveCount(3, { timeout: 20000 });
    await expect(saved).toHaveAttribute("aria-pressed", "true");
    await panel.getByRole("button", { name: "초기화", exact: true }).click();
    await expect(saved).toHaveAttribute("aria-pressed", "false");
    await saved.click();
    await expect(result.getByLabel("집계값", { exact: true })).toBeVisible();
    const axis = side => panel.locator(`[data-koko-pivot-section="${side}"]`);
    await panel.getByRole("button", { name: "초기화", exact: true }).click();
    await expect(result.getByLabel("집계값", { exact: true })).toHaveCount(0);
    const drag = axis("행").locator("[data-koko-pivot-item]").first();
    await drag.getByRole("button", { name: "채널", exact: true }).click();
    await panel.getByLabel("채널 이름", { exact: true }).fill("온라인");
    await expect(table.locator("tbody")).toContainText("온라인");
    await expect(table.locator("tbody")).not.toContainText("매장");
    // 좁은 화면은 놓을 자리가 화면 끝에 걸린다 — 끄는 도중 스크롤하면 브라우저가 끌기를 시작하지 않는다
    await axis("행").evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await drag.locator("[draggable=true]").dragTo(axis("열"), { sourcePosition: { x: 12, y: 18 } });
    await expect(axis("행").locator("[data-koko-pivot-item]")).toHaveCount(0);
    await expect(axis("열").locator("[data-koko-pivot-item]")).toHaveCount(2);
    // 앱이 자른 그룹 쪽에서 전체 내보내기와 조건 적용을 확인한다.
    await page.goto(`${base}?backend=python&renderer=mantine#/docs/guides/pivot-pages#example-pivot-group-pages`);
    const groups = page.locator("#example-pivot-group-pages [data-group-pages]");
    const action = name => groups.getByRole("button", { name, exact: true });
    await page.locator("#example-pivot-group-pages").scrollIntoViewIfNeeded();
    await expect(groups.locator("tbody")).toContainText("매장", { timeout: 20000 });
    // 페이지 넘김은 일반 표와 같은 부품이다 — 범위 · 페이지 크기 · 이동 단추
    const turnTo = page => action(`페이지로 이동 ${page}`).first().click();
    await expect(groups).toContainText("1–1 / 3개 그룹");
    await turnTo(2);
    await expect(groups.locator("tbody")).toContainText("온라인");
    await pick(groups.getByLabel("페이지당 그룹 수", { exact: true }), "15개 그룹");
    await expect(groups.locator("tbody tr")).toHaveCount(3);
    await expect(groups).toContainText("1–3 / 3개 그룹");
    await pick(groups.getByLabel("페이지당 그룹 수", { exact: true }), "1개 그룹");
    await expect(groups.locator("tbody tr")).toHaveCount(1);
    await turnTo(2);
    await expect(groups.locator("tbody")).toContainText("온라인");
    // 열 순서도 일반 표처럼 머리를 끌거나 열 메뉴에서 바꾼다
    const columnMenu = async (label, item) => {
      await action(`${label} 컬럼 메뉴`).click();
      await page.getByRole("menuitem", { name: item }).click();
    };
    const headers = groups.locator('thead [data-pivot-head="column"]');
    if (width === 1280) await headers.nth(1).dragTo(headers.first(), { targetPosition: { x: 6, y: 12 } });
    else await columnMenu("완료", "왼쪽으로 이동");
    await expect(headers.first()).toContainText("완료");
    await action("보기 저장").click();
    await action("전월 비교 예시").click();
    await expect(headers.first()).not.toContainText("완료");
    await action("보기 복원").click();
    await expect(headers.first()).toContainText("완료");
    await action("전체 화면").click();
    await expect(action("전체 화면 닫기")).toBeVisible();
    await page.keyboard.press("Escape");
    await turnTo(2);
    await expect(groups.locator("tbody")).toContainText("온라인");
    if (process.env.KOKO_SHOTS) await groups.screenshot({ path: `${process.env.KOKO_SHOTS}/groups-${width}.png`, animations: "disabled" });
    const checkAll = text => {
      for (const label of ["매장", "온라인", "전화", "2010000"]) assert.ok(text.replaceAll(",", "").includes(label), label);
      assert.ok(text.indexOf("완료") < text.indexOf("대기"));
    };
    const exportAs = async format => {
      await action("내보내기").click();
      await page.getByRole("menuitem", { name: format, exact: true }).click();
    };
    for (const format of ["CSV", "Excel"]) {
      const download = page.waitForEvent("download");
      await exportAs(format);
      const bytes = await readFile(await (await download).path());
      if (format === "CSV") checkAll(bytes.toString());
      else {
        const { read, utils } = await import("@e965/xlsx");
        const book = read(bytes);
        checkAll(utils.sheet_to_csv(book.Sheets[book.SheetNames[0]]));
      }
    }
    await page.evaluate(() => {
      const append = document.body.append.bind(document.body);
      document.body.append = (...nodes) => {
        append(...nodes);
        for (const node of nodes) if (node instanceof HTMLIFrameElement)
          node.contentWindow.print = () => { window.printed = node.contentDocument.body.textContent; };
      };
    });
    await exportAs("인쇄");
    await expect.poll(() => page.evaluate(() => window.printed)).toBeTruthy();
    checkAll(await page.evaluate(() => window.printed));
    // 집계 조건은 열 메뉴에서 연다. 창은 바로 쓸 수 있게 기준값에 초점을 두고, 닫으면 그 열의 메뉴 단추로 돌아온다
    const menu = page.locator("[data-koko-portal]").filter({ has: page.locator("[data-koko-pivot-criteria]") });
    const head = label => headers.or(groups.locator('thead [data-pivot-head="total"]')).filter({ hasText: label });
    await columnMenu("완료", "집계 조건");
    await expect(menu.getByLabel("집계 조건 1 기준값")).toBeFocused();
    await menu.getByLabel("집계 조건 1 기준값").fill("900000");
    await menu.getByRole("button", { name: "적용", exact: true }).click();
    await expect(action("완료 컬럼 메뉴")).toBeFocused();
    await action("피벗 설정 열기").click();
    await groups.getByRole("button", { name: /900,000/ }).click();
    await expect(groups.getByLabel("집계 조건 1 기준값")).toHaveValue("900000");
    await groups.getByLabel("집계 조건 1 기준값").fill("1000000");
    await expect(groups.locator("tbody")).toContainText("온라인");
    await expect(groups).toContainText("/ 1개 그룹");
    await expect(head("완료").locator('[data-icon="filter"]')).toHaveCount(1);
    await action("피벗 설정 닫기").click();
    const addPercent = async (label, op, value) => {
      await columnMenu(label, "집계 조건");
      await pick(menu.getByLabel("집계 조건 1 비교"), op);
      await menu.getByLabel("집계 조건 1 기준값").fill(value);
      await menu.getByRole("button", { name: "적용", exact: true }).click();
    };
    await addPercent("합계", "하위 %", "100");
    await expect(head("합계").locator('[data-icon="filter"]')).toHaveCount(1);
    await columnMenu("완료", "집계 조건 (1)");
    await menu.getByRole("button", { name: "집계 조건 1 빼기" }).click();
    await menu.getByRole("button", { name: "적용", exact: true }).click();
    await expect(head("완료").locator('[data-icon="filter"]')).toHaveCount(0);
    await expect(head("합계").locator('[data-icon="filter"]')).toHaveCount(1);
    await expect(groups).toContainText("/ 3개 그룹");
    await addPercent("완료", "상위 %", "12.5");
    await expect(groups.locator("tbody")).toContainText("온라인");
    await expect(groups).toContainText("/ 1개 그룹");
    await action("피벗 설정 열기").click();
    await groups.getByRole("button", { name: /상위 12\.5%/ }).click();
    await expect(groups.getByLabel("집계 조건 2 기준값")).toHaveValue("12.5");
    if (process.env.KOKO_SHOTS) await groups.screenshot({ path: `${process.env.KOKO_SHOTS}/criteria-${width}.png`, animations: "disabled" });
    console.log(width, "그룹 전체 파일 · 인쇄와 특정 열 조건, 비율과 열별 지우기 확인");
    await page.goto(`${base}?backend=python&renderer=mui#/docs/guides/pivot-visuals#example-pivot-heat-cell`);
    const heat = page.locator("#example-pivot-heat-cell");
    await heat.locator("[data-pivot-cell]").first().click();
    const detail = heat.getByRole("region", { name: "원본 행" });
    await expect(detail.locator("tbody tr").first()).toBeVisible({ timeout: 15000 });
    await detail.getByRole("button", { name: /집계 셀/ }).click();
    await expect(detail).toHaveCount(0);
    await page.goto(`${base}?backend=python&renderer=mui#/docs/guides/grouping#example-grouping-switches`);
    const switches = page.locator("#example-grouping-switches");
    await switches.getByText("금액 10만 원 단위 › 지역", { exact: true }).first().click();
    await switches.getByRole("button", { name: "그룹 설정", exact: true }).click();
    const units = page.getByRole("radiogroup", { name: "금액 묶는 단위" });
    await expect(units).toBeVisible();
    await expect(units).not.toContainText("분위");
    await units.getByRole("radio", { name: "10만", exact: true }).click();
    await expect(units.getByRole("radio", { name: "10만", exact: true })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("radiogroup", { name: "주문일 묶는 단위" })).toBeVisible();
    console.log(width, "그룹 설정의 금액 구간과 날짜 단위 확인");
    await page.close();
  }
} finally {
  await browser.close();
  site.httpServer.close();
}
