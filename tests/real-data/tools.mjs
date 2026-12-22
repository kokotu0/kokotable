import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";

const { expect } = createRequire(import.meta.url)("playwright/test");
const desktop = { width: 1440, height: 960 };
const mobile = { width: 390, height: 844 };
const path = "#/docs/examples/";

async function shot(page, name) {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
  if (!process.env.KOKO_SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(process.env.KOKO_SHOTS, (process.env.KOKO_KITS ? "mantine-" : "") + "tools-" + name + ".png"), animations: "disabled" });
}

export async function toolChecks(browser, base, expected) {
  const stripped = !!process.env.KOKO_KITS;
  const page = await browser.newPage({ viewport: desktop });
  page.setDefaultTimeout(10000);
  const ex = page.locator(".practice");
  const byName = (root, name) => root.getByRole("button", { name, exact: true });
  const tool = name => byName(ex.locator(".practice-tools").first(), name);
  const press = name => byName(page, name).press("Enter");
  const label = name => page.getByLabel(name, { exact: true });
  const total = n => expect(ex.locator("[data-total]")).toHaveAttribute("data-total", String(n), { timeout: 15000 });
  const editor = page.getByTestId("relation-filter-editor");
  const inputs = editor.getByLabel("조건 값");
  const panel = label("행 1 필드");
  const matrix = ex.locator(".practice-pivot");
  const grandTotal = n => expect(matrix.locator("tr").last().locator("td,th").last())
    .toHaveText(n.toLocaleString("ko-KR"), { timeout: 15000 });
  const errors = [];
  const group = ex.locator(".practice-result").getByRole("group", { name: "피벗 값", exact: true });
  const selected = group.locator('[aria-pressed="true"]');
  const run = byName(page, "피벗 실행");
  const mode = label("실행 방식");
  const tab = name => ex.getByRole("tab", { name, exact: true });
  let expectedFailure = false;
  const pivots = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", req => {
    if (req.method() === "POST" && req.url().endsWith("/pivot")) pivots.push([req.url(), req.postDataJSON()]);
  });
  page.on("response", r => {
    if (r.status() === 503 && expectedFailure && r.url().endsWith("/seoul/pivot")) {
      expectedFailure = false;
      return;
    }
    if (r.status() >= 400 && /\/(query|pivot)$/.test(r.url())) errors.push([r.status(), r.url()]);
  });

  async function open(name) {
    await tool(name).press("Enter");
    await expect(name === "관계 필터" ? byName(page, "조건 묶음 추가") : panel).toBeVisible();
  }

  async function selectLast(name, option) {
    await editor.getByRole("combobox", { name }).last().click();
    await page.getByRole("option", { name: option, exact: true }).click();
  }

  async function estate(sales, capture) {
    const { name } = sales.complexes.reduce((a, b) => a.count > b.count ? a : b);
    const count = sales.complexes.filter(row => row.name.includes(name)).reduce((sum, row) => sum + row.count, 0);
    await open("관계 필터");
    await expect(byName(ex, "거래 내역")).toHaveAttribute("aria-pressed", "true");
    await press("조건 묶음 추가");
    await inputs.fill(name);
    await inputs.press("Enter");
    await total(count);
    const row = ex.locator("tbody tr").first();
    const toggle = row.locator("button[aria-expanded]").first();
    await toggle.press("Enter");
    const detail = ex.getByRole("region", { name: "거래 상세" });
    await expect(detail).toContainText(name);
    await expect(detail).toContainText("단지 코드");
    if (capture) {
      await detail.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await shot(page, "detail");
    }
    await toggle.press("Enter");
    await expect(detail).toBeHidden();
    await tab("피벗").press("Enter");
    await grandTotal(count);
    const summary = ex.locator("summary").filter({ hasText: "요청" });
    await summary.click();
    const { request } = JSON.parse(await summary.locator("..").locator("pre").last().textContent());
    const condition = request.columnFilters.find(f => f.id === "estate").value.groups[0].conditions[0];
    assert.equal(condition.column, "name");
    assert.equal(condition.value, name);
    await summary.click();
    await tab("표").press("Enter");
    await press("조건 초기화");
    await total(sales.count);
    console.log("단지명으로 거래 조회 · 상세 · 피벗", name, count);
  }

  async function sales(backend, scope, capture) {
    const { sales, relations } = expected[scope];
    const client = scope === "sample";
    const query = client ? "?mode=client" : backend === "python" ? "" : "?backend=" + backend;
    await page.goto(base + query + path + "seoul");
    await total(sales.count);
    await expect(ex).toHaveAttribute("data-renderer", stripped ? "mantine" : "mui");
    if (capture) {
      for (const name of ["관계 필터", "피벗 설정"]) await expect(tool(name)).toBeInViewport({ ratio: 1 });
      await shot(page, "entry");
      await page.setViewportSize(mobile);
      for (const name of ["관계 필터", "피벗 설정"]) await expect(tool(name)).toBeInViewport({ ratio: 1 });
      await shot(page, "entry-mobile");
      await page.setViewportSize(desktop);
    }
    await estate(sales, capture);
    await byName(ex, "단지별 가격").click();
    await total(sales.distinct);
    await open("관계 필터");
    await press("조건 묶음 추가");
    let count;
    if (stripped) {
      await inputs.fill("85000");
      count = relations.complexes.equals;
    } else {
      await selectLast("조건 연산자", "미만");
      await inputs.fill("100000");
      await press("조건 추가 (그룹 안은 AND)");
      await selectLast("하위 컬럼", "전용면적(㎡)");
      await selectLast("조건 연산자", "초과");
      await inputs.last().fill("80");
      count = relations.complexes.same.length;
      assert(count < relations.complexes.both);
    }
    if (capture) {
      await total(count);
      await shot(page, "relation");
      await page.setViewportSize(mobile);
      const done = byName(editor.locator(".."), "완료");
      await done.scrollIntoViewIfNeeded();
      await expect(done).toBeInViewport({ ratio: 1 });
      await expect(inputs.last()).toBeInViewport();
      await shot(page, "relation-mobile");
    }
    await inputs.last().press("Enter");
    await expect(editor).toBeHidden();
    await total(count);
    if (capture) await page.setViewportSize(desktop);
    const before = pivots.length;
    await open("피벗 설정");
    await expect(panel).toHaveValue("sales");
    await press("행·열 교환");
    await expect(panel).toHaveValue("district");
    await press("실행 취소");
    await expect(panel).toHaveValue("sales");
    if (capture) {
      await press("집계 조건 추가");
      const threshold = label("집계 조건 1 기준");
      for (const text of ["", "잘못된 입력".repeat(64)]) {
        await threshold.fill(text);
        await expect(run).toBeDisabled();
      }
      await threshold.press("Escape");
      await expect(run).toBeEnabled();
      await press("피벗 초기화");
    }
    let sum = count;
    if (!stripped) {
      // 조건에 맞는 단지를 한 번씩 골라 그 단지의 전체 거래를 더한다.
      const parents = new Set(relations.complexes.same.map(row => row.id));
      sum = sales.complexes.filter(row => parents.has(row.complexId)).reduce((n, row) => n + row.count, 0);
      assert(sum > count);
      await label("값 1 필드").selectOption("sales");
      await label("값 1 집계").selectOption("sum");
    }
    await press("행 정렬 추가");
    await label("행 정렬 1 방향").selectOption({ label: "내림차순" });
    if (capture) {
      const name = stripped ? "단지 개수" : "단지별 총 거래";
      await label("프리셋 이름").fill(name);
      await press("프리셋 저장");
      await press("피벗 초기화");
      await label("프리셋 복원").selectOption({ label: name });
      await expect(label("값 1 집계")).toHaveValue(stripped ? "count" : "sum");
      await shot(page, "pivot");
      await page.setViewportSize(mobile);
      await expect(label("행 정렬 1 방향")).toHaveValue("내림차순");
      await panel.scrollIntoViewIfNeeded();
      await shot(page, "pivot-mobile");
    }
    assert.equal(pivots.length, before);
    await expect(mode).toHaveValue("manual");
    await expect(matrix).toHaveCount(0);
    await run.press("Enter");
    await expect(panel).toBeVisible();
    await grandTotal(sum);
    await expect(selected).toHaveText(stripped ? "단지 코드 개수" : "거래 건수 합계");
    if (capture) {
      await page.setViewportSize(desktop);
      await matrix.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      const corner = matrix.locator('[data-pivot-head="corner"]');
      await expect.poll(() => corner.evaluate(el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return x >= 0 && el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      })).toBe(true);
      await page.waitForTimeout(350);
      assert(await corner.evaluate(el => el.getBoundingClientRect().width >= 140));
      await shot(page, "result");
    }
    if (client) assert.equal(pivots.length, before);
    else {
      assert.equal(pivots.length, before + 1);
      const [url, { spec, request }] = pivots.at(-1);
      const api = process.env[backend === "python" ? "VITE_DEMO_API" : "VITE_DEMO_" + backend.toUpperCase() + "_API"];
      assert.equal(url, api + "/complexes/pivot");
      assert.equal(spec.values[0].agg, stripped ? "COUNT" : "SUM");
      const conditions = request.columnFilters.find(f => f.id === "transactions").value.groups[0].conditions;
      assert.deepEqual(conditions.map(c => c.column), stripped ? ["price"] : ["price", "area"]);
    }
    await tab("표").press("Enter");
    await total(count);
    await open("관계 필터");
    await inputs.first().fill(stripped ? "987654321" : "1");
    await inputs.first().press("Enter");
    await total(0);
    await press("조건 초기화");
    await total(sales.distinct);
    if (capture || client) {
      await byName(ex, "거래 내역").click();
      await total(sales.count);
      await exerciseMetrics(client, sales.count);
    }
    console.log("관계 필터와 피벗", scope, backend, count, sum);
  }

  async function exerciseMetrics(client, count) {
    const price = "가격(만원)";
    const before = pivots.length;
    await tool("피벗 설정").click();
    await expect(panel).toHaveValue("district");
    await panel.selectOption("name");
    await expect(run).toBeDisabled();
    await expect(page.getByText(/예상 조합이 너무 많습니다/)).toBeVisible();
    await press("실행 취소");
    await expect(panel).toHaveValue("district");
    await byName(page, "값 1 이동").press("Alt+ArrowDown");
    await expect(label("값 1 집계")).toHaveValue("avg");
    await press("열 추가");
    await label("열 2 필드").selectOption("matchStatus");
    await press("값 추가");
    await label("값 4 필드").selectOption("price");
    await label("값 4 집계").selectOption("sum");
    assert.equal(pivots.length, before);
    await expect(mode).toHaveValue("manual");
    await page.waitForTimeout(500);
    await expect(matrix).toHaveCount(0);
    const start = Date.now();
    await run.press("Enter");
    await expect(matrix.locator("tbody td").first()).toBeVisible({ timeout: 15000 });
    console.log(client ? "클라이언트 표본" : "서버 거래 전체", count, "건 → 피벗 첫 표시", Date.now() - start, "ms");
    await expect(selected).toHaveText(price + " 합계");
    await byName(group, price + " 개수").press("Space");
    await grandTotal(count);
    assert.equal(pivots.length, before + (client ? 0 : 1));
    if (!client) await shot(page, "metrics");
    await page.setViewportSize(mobile);
    await checkHeaders(matrix.locator("table"), true, true);
    await page.setViewportSize(desktop);
    if (client) {
      await mode.selectOption("auto");
      await byName(page, "값 2 이동").press("Alt+ArrowUp");
      await expect(group.getByRole("button").first()).toHaveText(price + " 개수");
      await expect(selected).toHaveText(price + " 개수");
      await press("값 1 제거");
      await expect(group.getByRole("button")).toHaveCount(3);
      await expect(selected).not.toHaveText(price + " 개수");
      await press("실행 취소");
      await expect(group.getByRole("button")).toHaveCount(4);
      await expect(selected).toHaveText(price + " 개수");
      await press("피벗 초기화");
      await grandTotal(count);
      await expect(group.getByRole("button")).toHaveCount(3);
    } else {
      const api = "**/seoul/pivot";
      const existing = await matrix.locator("table").innerText();
      let release;
      const gate = new Promise(resolve => { release = resolve; });
      let fail = true;
      await page.route(api, async route => {
        if (route.request().method() !== "POST") return route.continue();
        if (fail) {
          fail = false;
          return route.fulfill({ status: 503, body: "", headers: { "Access-Control-Allow-Origin": "*" } });
        }
        const response = await route.fetch();
        await gate;
        await route.fulfill({ response });
      });
      try {
        await press("열 2 제거");
        await press("값 4 제거");
        assert.equal(pivots.length, before + 1);
        await tab("피벗").press("Enter");
        assert.equal(pivots.length, before + 1);
        expectedFailure = true;
        await run.press("Enter");
        await expect(byName(page, "다시 실행")).toBeVisible({ timeout: 15000 });
        assert(!expectedFailure);
        assert.equal(await matrix.locator("table").innerText(), existing);
        await press("다시 실행");
        await expect.poll(() => pivots.length).toBe(before + 3);
        await expect(run).toBeDisabled();
        await label("프리셋 이름").fill("응답 대기 중");
        await page.waitForTimeout(550);
        await expect(label("프리셋 이름")).toHaveValue("응답 대기 중");
        assert.equal(await matrix.locator("table").innerText(), existing);
        release();
        await expect(matrix.locator("thead tr")).toHaveCount(1, { timeout: 15000 });
        await expect(group.getByRole("button")).toHaveCount(3);
        assert.equal(pivots.length, before + 3);
        console.log("편집·값 전환 요청 0건, 실행 1건, 오류·지연 동안 이전 표 유지, 재실행 성공");
      } finally {
        release();
        await page.unroute(api);
      }
    }
    const prior = pivots.length;
    await mode.selectOption("auto");
    await press("값 추가");
    await label("값 4 필드").selectOption("price");
    await label("값 4 집계").selectOption("max");
    await expect(selected).toHaveText(price + " 최댓값", { timeout: 15000 });
    await page.waitForTimeout(500);
    assert.equal(pivots.length, prior + (client ? 0 : 1));
    if (!client) assert.equal(pivots.at(-1)[1].spec.values[3].agg, "MAX");
    await mode.selectOption("manual");
    await press("설정 닫기");
    await expect(panel).toBeHidden();
    await expect(matrix).toBeVisible();
  }

  async function music(scope) {
    const source = expected[scope];
    // 고른 데모 설정은 브라우저에 남는다 — 표본(클라이언트) 다음에 전체를 열 때 서버 모드를 주소로 정한다
    const query = scope === "sample" ? "?mode=client" : stripped ? "?backend=rust" : "?mode=server";
    await page.goto(base + query + path + "music");
    await total(source.music.songs.length);
    if (scope === "sample") await shot(page, "music");
    for (const title of ["곡별 기록", "일간 순위", "아티스트별", "소속사별", "가온 곡별", "가온 주간 순위"]) {
      await byName(ex, title).press("Enter");
      await open("피벗 설정");
      await expect(mode).toHaveValue("manual");
      await run.press("Enter");
      await expect(matrix.locator("tbody td").first()).toBeVisible();
      await tab("표").press("Enter");
      await tool("관계 필터").press("Enter");
      await expect(byName(ex.locator(".practice-base"), title)).toHaveAttribute("aria-pressed", "true");
      if (["일간 순위", "소속사별", "가온 주간 순위"].includes(title)) {
        await expect(ex.locator("[data-related-fields]")).toHaveCount(3);
        const joined = ex.locator('[data-related-fields][data-filter-field="title"] input:visible').first();
        await joined.fill("존재하지 않는 곡");
        await joined.press("Enter");
        await total(0);
        await press("조건 초기화");
        await total(title === "일간 순위" ? source.music.daily : title === "소속사별" ? 1402 : 515);
        continue;
      }
      await expect(byName(page, "조건 묶음 추가")).toBeVisible();
      if (title === "아티스트별") {
        await press("조건 묶음 추가");
        await inputs.fill("존재하지 않는 곡");
        await inputs.press("Enter");
        await total(0);
        await press("조건 초기화");
        await total(source.music.artists.length);
        continue;
      }
      const weekly = title.startsWith("가온");
      if (!(await inputs.count())) await press("조건 묶음 추가");
      await inputs.fill(weekly ? "24" : "14");
      await inputs.press("Enter");
      await total(source.relations[weekly ? "weekly_hits" : "hits"].equals);
      await press("조건 초기화");
      await total(weekly ? 15 : source.music.songs.length);
    }
    console.log("음악 여섯 보기에서 조건과 피벗 적용", scope);
  }

  try {
    for (const backend of stripped ? ["rust"] : ["python", "node", "rust", "java"]) {
      await sales(backend, "full", backend === "python" || stripped);
    }
    await sales(null, "sample", false);
    await music("sample");
    await music("full");
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(page.url(), errors, (await ex.innerText({ timeout: 1000 }).catch(() => "")).slice(0, 1000));
    throw error;
  } finally {
    await page.close();
  }
}

// 모서리와 합계는 머리 전체를 덮고, 각 단계는 바로 위 줄 아래에 붙어야 한다.
export async function checkHeaders(table, totals, horizontal, depth = 2) {
  await expect(table.locator("thead tr")).toHaveCount(depth);
  await expect(table.locator('[data-pivot-head="total"]')).toHaveCount(totals ? 1 : 0);
  const read = () => table.evaluate((el, horizontal) => {
    const box = el.parentElement;
    box.scrollTop = 68;
    box.scrollLeft = horizontal ? box.scrollWidth : 0;
    const { x, y } = box.getBoundingClientRect();
    const heads = [...el.querySelectorAll("thead th")].map(th => {
      const { x: left, y: top, height } = th.getBoundingClientRect();
      const { backgroundColor, textAlign, position, zIndex, borderLeftWidth, borderRightWidth, boxShadow } = getComputedStyle(th);
      return { name: th.dataset.pivotHead, level: th.parentElement.rowIndex, x: left - x, y: top - y, height, span: th.rowSpan,
        textAlign, position, z: Number(zIndex), backgroundColor,
        rule: parseFloat(borderLeftWidth) + parseFloat(borderRightWidth) > 0 || boxShadow !== "none" };
    });
    return { heads, left: box.scrollLeft, top: box.scrollTop };
  }, horizontal);
  await expect.poll(async () => {
    const { heads } = await read();
    return heads.every(h => {
      if (!h.level) return Math.abs(h.y) <= 2;
      const parent = heads.find(p => p.level === h.level - 1 && p.name === "group");
      return parent && Math.abs(parent.y + parent.height - h.y) <= 2;
    });
  }).toBe(true);
  const { heads, left, top } = await read();
  assert(top > 0 && (!horizontal || left > 0), JSON.stringify({ left, top }));
  const corner = heads.find(h => h.name === "corner");
  assert(Math.abs(corner.x) <= 2);
  assert(heads.some(h => h.name === "group" && h.rule));
  for (const h of heads) {
    assert.equal(h.position, "sticky");
    assert(!h.backgroundColor.startsWith("rgba"), h.backgroundColor);
    if (h.name === "group") assert.equal(h.textAlign, "left");
    // 행 이름과 합계는 맨 아랫줄에 있고 그 위는 빈 칸이다. 고정한 두 칸이 스크롤하는 열 위에 온다
    if (h.name === "corner" || h.name === "total") assert.equal(h.level, depth - 1);
    if (h.name === "group" || h.name === "column") assert(h.z < corner.z);
  }
}
