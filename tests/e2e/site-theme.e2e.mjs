/**
 * OS 테마를 바꿔도 문서와 랜딩의 실제 표·컨트롤이 읽히고 조작한 상태가 남아야 한다.
 * 별도 설치한 Playwright 의 node_modules 를 NODE_PATH 에 주고 npm run site:theme.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmdirSync } from "node:fs";
import { createRequire } from "node:module";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { build, preview } from "vite";
import { chooseDemo, chooseMode, demoChip, demoDialog } from "./site-runtimes.e2e.mjs";
import { checkReading, codeFixtures } from "./site-reading.e2e.mjs";
import { copyBoth, copyFiles } from "./site-copy.e2e.mjs";

const { chromium, expect: baseExpect } = createRequire(import.meta.url)("playwright/test");
// 기다리는 한도(ms) — 맥이 바빠 서버 답이 늦을 때 KOKO_SITE_WAIT=30000 처럼 늘린다. 확인하는 내용은 같다
const expect = baseExpect.configure({ timeout: Number(process.env.KOKO_SITE_WAIT) || 5000 });
const config = {
  configFile: "demo-site/vite.config.ts",
  base: "/",
  logLevel: "warn",
  plugins: [codeFixtures],
  build: { outDir: process.argv[2], emptyOutDir: false },
};

function contrast(element, minimum = 4.5) {
  // 첫 픽셀은 글자, 둘째는 바탕. 반투명 글자·선택색 뒤에 조상들의 바탕을 차례로 합성한다.
  const canvas = document.createElement("canvas");
  canvas.width = 2;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  const style = getComputedStyle(element);
  ctx.fillStyle = style.webkitTextFillColor || style.color;
  ctx.fillRect(0, 0, 1, 1);
  for (let node = element; node; node = node.parentElement) {
    const layer = getComputedStyle(node);
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = layer.backgroundColor;
    ctx.fillRect(0, 0, 2, 1);
    if (layer.opacity !== "1") {
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = `rgba(0,0,0,${layer.opacity})`;
      ctx.fillRect(0, 0, 2, 1);
    }
  }
  const pixels = Array.from(ctx.getImageData(0, 0, 2, 1).data);
  const luminance = (rgb) => {
    const [r, g, b] = rgb.map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const text = luminance(pixels.slice(0, 3));
  const bg = luminance(pixels.slice(4, 7));
  const ratio = (Math.max(text, bg) + 0.05) / (Math.min(text, bg) + 0.05);
  const scheme = text > bg ? "dark" : "light";
  return pixels[7] === 255 && ratio >= minimum ? scheme : `${scheme} 대비 ${ratio.toFixed(2)}:1 · 글자/바탕 RGBA ${pixels}`;
}

async function checkSchemes(page, surfaces, checkState) {
  for (const scheme of ["dark", "light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [label, locator] of Object.entries(surfaces)) {
      await locator.waitFor();
      // 미디어 쿼리 구독과 MUI 색 전환이 끝난 뒤의 실제 대비를 기다린다.
      await expect.poll(() => locator.evaluate(contrast), { message: `${page.url()} · ${scheme} · ${label}` })
        .toBe(scheme);
    }
    await checkState();
    console.log(`통과: ${page.url()} · ${scheme}`);
  }
}

async function openOrders(page, url, root = page) {
  const endpoint = new URL(`${process.env.VITE_DEMO_API}/orders/query`, url);
  const [response] = await Promise.all([
    page.waitForResponse((r) => {
      const { origin, pathname } = new URL(r.url());
      return origin === endpoint.origin && pathname === endpoint.pathname && r.request().method() === "POST";
    }),
    page.goto(url),
  ]);
  assert.equal(response.status(), 200);
  const { data } = await response.json();
  const order = data[0].order_no;
  assert.match(order, /^ORD-/);
  const row = root.getByRole("row").filter({ hasText: order });
  const cell = row.getByText(order, { exact: true });
  await cell.waitFor();
  return { row, cell, order, customer: data[0].customer.name };
}

async function basic(page, base) {
  const { row, cell } = await openOrders(page, `${base}#/docs/examples/basic#example-quick-basic`);
  const controls = page.getByRole("group", { name: "예제 컨트롤" });
  const toggle = controls.getByText("행 선택", { exact: true });
  await toggle.click();
  const selected = row.getByRole("checkbox");
  await selected.check();
  await page.mouse.move(0, 0);
  await checkSchemes(page, {
    주문번호: cell,
    행선택: toggle,
    쪽크기: controls.getByRole("button", { name: "20", exact: true }),
    필터: page.locator(".koko-filter-label").filter({ hasText: "주문번호" }),
  }, () => expect(selected).toBeChecked());
  const input = page.getByRole("button", { name: "상태", exact: true }).first();
  await input.click();
  const option = page.getByRole("option", { name: "완료", exact: true });
  await checkSchemes(page, { 상태목록: option }, () => expect(input).toHaveAttribute("aria-expanded", "true"));
  await input.press("Escape");
  await expect(option).toBeHidden();
}

async function mobilePinning(page, base) {
  await page.setViewportSize({ width: 390, height: 844 });
  const { row, customer } = await openOrders(page, `${base}#/docs/examples/pinning`);
  for (const cell of [row.getByRole("cell", { name: customer, exact: true }), row.getByRole("cell").last()]) {
    const reachable = await cell.evaluate((el) => {
      el.scrollIntoView({ behavior: "instant", block: "center", inline: "center" });
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        && document.documentElement.scrollWidth <= innerWidth;
    });
    assert(reachable, "모바일에서 고정 열이 고객·금액을 가리거나 페이지를 밀어냅니다.");
  }
  await page.setViewportSize({ width: 560, height: 844 });
  await page.getByText("왼쪽 고정", { exact: true }).first().click();
  const amount = row.getByRole("cell").last();
  const first = row.getByRole("cell").first();
  await first.scrollIntoViewIfNeeded();
  await expect(first).toBeInViewport({ ratio: 1 });
  await expect(amount).toBeInViewport({ ratio: 0.995 });
  const menu = page.getByRole("button", { name: "문서 목록" });
  await menu.click();
  const close = page.getByRole("button", { name: "닫기", exact: true });
  await expect(close).toBeFocused();
  await page.setViewportSize({ width: 999, height: 844 });
  await close.press("Escape");
  await expect(menu).toBeFocused();
  await menu.press("Enter");
  await expect(close).toBeFocused();
  await page.setViewportSize({ width: 1024, height: 844 });
  await expect(page.getByRole("dialog", { name: "문서 목록" })).toHaveCount(0);
  await expect(demoChip(page)).toBeVisible();
}

async function docsLayout(page, base) {
  await page.goto(`${base}#/docs/guides/column-layout#example-column-layout-pinning`);
  const example = page.locator("#example-column-layout-pinning");
  const table = example.locator(".koko-table");
  await example.getByRole("cell", { name: /^ORD-/ }).first().waitFor();
  const menu = page.getByRole("button", { name: "문서 목록", exact: true });
  const nav = page.getByRole("navigation", { name: "문서 목록" });
  const usable = () => table.evaluate((el) => el.clientWidth);
  await page.setViewportSize({ width: 999, height: 960 });
  await expect(nav).toBeHidden();
  await menu.press("Enter");
  const current = nav.getByRole("button", { name: "열 배치", exact: true });
  await expect(current).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await page.setViewportSize({ width: 1000, height: 960 });
  await expect(current).toHaveAttribute("aria-current", "page");
  // 넓은 창의 메뉴로 바뀐 뒤에 누른다 — 그 전에 누르면 좁은 창의 서랍을 여는 단추다
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await menu.press("Space");
  await expect(nav).toBeHidden();
  let previous = 0;
  for (const width of [1179, 1180, 1181, 1280, 1440, 1599, 1600]) {
    await page.setViewportSize({ width, height: 960 });
    const available = await usable();
    assert(available >= previous, `${width}px로 넓히자 표가 ${previous}px에서 ${available}px로 줄었습니다.`);
    if (width >= 1280) assert(available >= (width === 1440 ? 1200 : 1150), `${width}px에서 표가 ${available}px뿐입니다.`);
    previous = available;
  }
  await menu.press("Enter");
  await expect(nav).toBeVisible();
  const withSidebar = await usable();
  await menu.press("Space");
  await expect(nav).toBeHidden();
  assert(await usable() > withSidebar, "문서 목록을 접어도 표가 넓어지지 않습니다.");

  // 본문 위의 접힌 차례와 예제 쪽 탭은 뺐다 — 갈피는 위치 표시(crumb)만 남는다
  await expect(page.locator("summary").filter({ hasText: "이 문서의 차례" })).toHaveCount(0);
  await expect(page.locator(".docs-crumb:visible")).toHaveCount(1);

  await page.setViewportSize({ width: 1920, height: 960 });
  await page.goto(`${base}#/docs/guides/server-quickstart`);
  const list = page.getByRole("listitem").filter({ hasText: "테넌트 · 권한" }).first();
  const text = list.locator("p").first();
  const snippet = list.locator(".code-block").first();
  for (const area of [".nav-inner", ".docs"]) {
    assert(await page.locator(area).evaluate((el) => el.clientWidth === document.documentElement.clientWidth),
      `${area} 영역이 넓은 창의 폭을 쓰지 못합니다.`);
  }
  const listWidth = await list.evaluate((el) => el.clientWidth);
  assert(listWidth > 1440, "목록이 넓은 본문을 채우지 못합니다.");
  assert.equal(await text.evaluate((el) => el.clientWidth), listWidth, "목록의 설명이 가용 폭을 채우지 못합니다.");
  assert.equal(await snippet.evaluate((el) => el.clientWidth), listWidth, "목록 속 코드가 가용 폭을 채우지 못합니다.");

  await page.setViewportSize({ width: 1280, height: 960 });
  const anchored = async (target) => {
    await expect(target).toBeFocused();
    await expect.poll(() => target.evaluate((el) => {
      const doc = document.documentElement;
      // 문서 끝에 남은 높이가 창보다 작으면 맨 아래가 마지막으로 가능한 위치다.
      const targetY = el.getBoundingClientRect().top + window.scrollY - parseFloat(getComputedStyle(doc).scrollPaddingTop);
      return Math.abs(window.scrollY - Math.min(targetY, doc.scrollHeight - doc.clientHeight));
    })).toBeLessThanOrEqual(1);
  };
  const pivotTitle = "피벗으로 행과 열 비교하기";
  const pivot = page.getByRole("heading").filter({ hasText: pivotTitle });
  const orders = `${new URL(`${process.env.VITE_DEMO_API}/orders/query`, base).href}*`;
  const gate = Promise.withResolvers();
  const hold = async (route) => {
    await gate.promise;
    await route.fallback();
  };
  await page.route(orders, hold);
  try {
    await page.goto(`${base}#/docs/features`);
    // 예제는 화면 가까이 와야 띄운다 — 절로 건너뛰면 그 근처 예제가 조회를 시작하고(붙잡아 둔다) 그동안에도 제목이 제자리여야 한다
    const id = await pivot.getAttribute("id");
    await Promise.all([page.waitForRequest(orders), page.evaluate((id) => { location.hash = `#/docs/features#${encodeURIComponent(id)}`; }, id)]);
    await anchored(pivot);
  } finally {
    gate.resolve();
    await page.unroute(orders, hold);
  }
  // 바로 위 집계 예제가 늦게 채워져 높이가 바뀌어도 제목은 제자리다(멀리 위의 예제는 화면 가까이 오기 전까지 띄우지 않는다)
  await page.locator("#example-aggregation-sum-avg").getByRole("row").filter({ hasText: "매장" }).first().waitFor();
  await page.locator("#example-pivot-channel-quarter").getByRole("table").filter({ hasText: "채널 \\ 분기" }).waitFor();
  await anchored(pivot);
  // 맨 끝 예제로 간다 — 바닥으로만 밀면 위 예제가 늦게 채워지며 길어져 마지막 예제가 지연 로드 범위 밖으로 밀릴 수 있다
  const lastExample = page.locator("#example-theming-override");
  await lastExample.scrollIntoViewIfNeeded();
  await lastExample.getByRole("cell", { name: /^ORD-/ }).first().waitFor();
  await expect(pivot).not.toBeInViewport();

  await page.goto(`${base}#/docs/guides/filters`);
  const link = page.getByRole("link", { name: "필터 종류 예제", exact: true });
  await link.press("Enter");
  const filters = page.locator("#example-filters-kinds");
  await filters.getByRole("cell", { name: /^ORD-/ }).first().waitFor();
  await anchored(filters);
  await page.keyboard.press("Tab");
  await expect(filters.getByRole("button", { name: "예제 건너뛰기" })).toBeFocused();
  await page.keyboard.press("Enter");
  await anchored(page.getByText("‘처음 입금 조건’을 ‘전체’로 두고"));
  await link.press("Enter");
  await anchored(filters);

  await page.goto(`${base}#/docs/examples/advanced`);
  const editing = page.getByRole("link", { name: "클라이언트 편집", exact: true });
  const purchase = page.locator("#example-editing-purchase-lines");
  // 첫 방문과 모듈이 이미 로드된 재방문은 대기 화면이 사라지는 순서가 다르다.
  for (const revisit of [false, true]) {
    if (revisit) {
      await page.goBack();
      await expect(editing).toBeFocused();
    }
    await editing.press("Enter");
    await purchase.getByRole("button", { name: "클라이언트 모드로 전환" }).waitFor();
    await anchored(purchase);
  }
  await chooseDemo(page, "렌더러", "shadcn");
  await purchase.getByRole("button", { name: "클라이언트 모드로 전환" }).press("Enter");
  await expect(purchase.locator("[data-renderer=shadcn]").first()).toBeVisible();
  await expect(purchase.locator(".ex-live")).toBeFocused();
  await expect(purchase.getByRole("spinbutton").first()).toBeVisible();
}

async function sharedOrders(page, base) {
  await page.setViewportSize({ width: 375, height: 812 });
  const requests = [];
  page.on("request", (request) => {
    if (request.method() === "GET" && new URL(request.url()).pathname === "/orders/all") requests.push(request);
  });
  await page.goto(`${base}#/docs/features`);
  const compare = page.locator("#example-compare-orders-30k");
  await compare.scrollIntoViewIfNeeded();
  const local = compare.getByRole("tab", { name: "클라이언트 표", exact: true });
  await expect(local).toBeVisible();
  const global = () => expect.poll(() => new URL(page.url()).searchParams.get("mode")).toBe("client");
  await chooseMode(page, "client");
  await page.locator("#example-pagination-virtualization-page-size").scrollIntoViewIfNeeded();
  await expect(compare.getByText(/다른 예제가 받은 행/)).toBeAttached();
  await local.click();
  await compare.getByRole("button", { name: "공유한 행으로 표 열기" }).press("Enter");
  await expect(compare.getByRole("group", { name: "클라이언트 모드 결과" })).toBeFocused();
  await expect(compare.getByRole("cell", { name: /^ORD-/ }).first()).toBeVisible();
  await expect(compare.getByRole("cell", { name: /^공유 응답 [\d.]+/ })).toBeVisible();
  await compare.getByRole("tab", { name: "서버 표", exact: true }).click();
  await global();
  await page.setViewportSize({ width: 1280, height: 900 });
  await compare.getByRole("tab", { name: "요청" }).click();
  await compare.getByRole("button", { name: "클라이언트 표 상세" }).click();
  await expect(compare.getByRole("button", { name: "서버 표 상세" })).toHaveAttribute("aria-pressed", "false");
  await global();
  assert.equal(requests.length, 1);
}

async function mobileExample(page, base) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}#/docs/guides/column-layout#example-column-layout-pinning`);
  const example = page.locator("#example-column-layout-pinning");
  const table = example.locator(".koko-table");
  const amount = example.locator("tbody tr").first().getByRole("cell").last();
  const code = example.locator(".ld-example-code pre");
  await example.getByRole("cell", { name: /^ORD-/ }).first().waitFor();
  await expect(demoChip(page)).toHaveCount(1);
  const expand = example.getByRole("button", { name: "필터 펼치기" });
  await expand.press("Enter");
  await expect(example.getByRole("textbox", { name: "시작일" })).toBeVisible();
  await example.getByRole("button", { name: "필터 접기" }).press("Enter");
  await expect(expand).toBeVisible();
  for (const colorScheme of ["dark", "light"]) {
    await page.emulateMedia({ colorScheme });
    await table.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
      el.querySelector("tbody tr").scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    });
    await expect(amount).toBeInViewport({ ratio: 0.995 });
    await amount.click({ trial: true });
    const left = await table.evaluate((el) => el.scrollLeft);
    await example.getByRole("button", { name: "전체화면", exact: true }).press("Enter");
    await example.getByRole("button", { name: "전체화면 종료", exact: true }).press("Escape");
    await expect.poll(() => table.evaluate((el) => el.scrollLeft)).toBe(left);
    await example.getByRole("button", { name: "코드 보기", exact: true }).click();
    await example.getByRole("button", { name: "전체 파일", exact: true }).click();
    await code.evaluate((el) => {
      el.scrollIntoView({ block: "end", behavior: "instant" });
      el.scrollTop = el.scrollHeight;
    });
    await expect(code.locator(".token-line:has(.token)").last()).toBeInViewport();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${colorScheme} · 예제가 화면을 밀어냅니다.`);
    await example.getByRole("button", { name: "예제 실행", exact: true }).click();
    await expect.poll(() => table.evaluate((el) => el.scrollLeft)).toBe(left);
  }
}

async function editingPayment(page, base) {
  const { row } = await openOrders(page, `${base}#/docs/examples/editing#example-quick-editing`);
  const table = page.locator(".koko-table").filter({ has: row });
  const payment = row.getByRole("switch");
  const input = payment;
  for (const viewport of [page.viewportSize(), { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await table.hover();
    await page.mouse.wheel(await table.evaluate((el) => el.scrollWidth), 0);
    await expect(payment).toBeInViewport({ ratio: 1 });
    const reachable = await payment.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [r.left + 2, r.right - 2].every((x) => el.contains(document.elementFromPoint(x, r.top + r.height / 2)))
        && document.documentElement.scrollWidth <= innerWidth;
    });
    assert(reachable, `${viewport.width}px · 표를 가로로 끝까지 밀어도 입금 스위치가 가려집니다.`);
    const checked = await input.isChecked();
    await input.click();
    await expect(input).toBeChecked({ checked: !checked });
  }
}

async function dateWidth(input) {
  await document.fonts.ready;
  const style = getComputedStyle(input);
  const text = input.value || input.placeholder;
  const font = input.value ? style : getComputedStyle(input, "::placeholder");
  const sample = document.createElement("span");
  // tabular-nums를 쓰는 입력은 Chromium에서 font 단축 속성이 빈 문자열이다.
  for (const key of ["fontFamily", "fontSize", "fontStyle", "fontWeight", "fontVariantNumeric", "letterSpacing"]) {
    sample.style[key] = font[key];
  }
  Object.assign(sample.style, { position: "fixed", visibility: "hidden", whiteSpace: "pre" });
  sample.textContent = text;
  document.body.append(sample);
  const needed = sample.getBoundingClientRect().width;
  sample.remove();
  const available = input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  return { text, needed, available };
}

async function dateRanges(page, base) {
  const desktop = page.viewportSize();
  for (const [path, id, side] of [
    ["examples/advanced", "quick-advanced", true],
    ["examples/filtering", "quick-filtering", true],
    ["guides/pagination-virtualization", "pagination-virtualization-virtual-rows", false],
  ]) {
    await page.setViewportSize(desktop);
    await page.goto(`${base}#/docs/${path}#example-${id}`);
    const example = page.locator(`#example-${id}`);
    await example.getByRole("cell", { name: /^ORD-/ }).first().waitFor();
    if (side) await example.getByRole("button", { name: "옆", exact: true }).click();
    const calendar = example.getByRole("button", { name: "기간 달력", exact: true });
    for (const viewport of [desktop, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      const label = `${path} · ${viewport.width}px`;
      if (viewport.width === 390) {
        // 좁아지면 필터는 스스로 접힌다 — 접히기 전의 모습을 읽고 지나치지 않게 펼치기 단추를 기다려 누른다
        await example.getByRole("button", { name: "필터 펼치기" }).click();
        await expect(calendar).toBeVisible();
      }
      for (const [name, date] of [["시작일", "2026-11-01"], ["종료일", "2026-11-30"]]) {
        const input = example.getByRole("textbox", { name, exact: true });
        for (const value of ["", date]) {
          await input.fill(value.replaceAll("-", ""));
          await input.blur();
          await expect(input).toHaveValue(value);
          const { text, needed, available } = await input.evaluate(dateWidth);
          assert(needed <= available, `${label} · ${name} ${text}가 잘립니다: 필요 ${needed}px, 실제 ${available}px`);
        }
      }
      await calendar.click({ trial: true });
      const overflow = await calendar.evaluate((el) =>
        el.getBoundingClientRect().right - el.closest("[data-filter-field]").getBoundingClientRect().right);
      assert(overflow <= 0, `${label} · 달력 버튼이 필터 칸 오른쪽으로 ${overflow}px 넘칩니다.`);
    }
  }
}

async function fullscreen(page, base) {
  const button = (example, name) => example.getByRole("button", { name, exact: true });
  await page.goto(`${base}#/docs/guides/menus#example-menus-row-actions`);
  const actions = page.locator("#example-menus-row-actions");
  const open = button(actions, "전체화면");
  await open.press("Enter");
  for (const shortcut of ["/", "Control+k"]) {
    await page.keyboard.press(shortcut);
    await expect(page.locator(".search-panel")).toBeHidden();
    await expect(button(actions, "전체화면 종료")).toBeFocused();
  }
  const menu = button(actions, "행 작업").first();
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    for (const icon of [".koko-column-menu-button", ".koko-sort-indicator"]) {
      await expect.poll(() => actions.locator(icon).first().evaluate(contrast, 3)).toBe(colorScheme);
    }
  }
  await menu.press("Enter");
  const item = page.getByRole("menuitem", { name: "열기", exact: true });
  await item.click({ trial: true });
  const cancel = page.getByRole("menuitem", { name: "취소하기", exact: true });
  await expect.poll(() => cancel.evaluate(contrast)).toBe("dark");
  await page.keyboard.press("Escape");
  await expect(item).toBeHidden();
  await expect(button(actions, "전체화면 종료")).toBeVisible();
  await button(actions, "코드 보기").press("Enter");
  await button(actions, "전체 파일").press("Enter");
  await button(actions, "파일 전체 복사").press("Tab");
  const source = actions.locator(".ld-example-code pre");
  await expect(source).toBeFocused();
  await source.press("End");
  await expect(source.locator(".token-line:has(.token)").last()).toBeInViewport();
  await button(actions, "예제 실행").press("Enter");
  const original = actions.getByRole("tab", { name: "예제 파일 원본" });
  await original.press("Enter");
  await expect(actions.getByRole("tabpanel")).toContainText("ExampleMeta");
  await button(actions, "예제 실행").press("Enter");
  await expect(button(actions, "예제 실행")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();

  const { row, cell, order } = await openOrders(page, `${base}#/docs/examples/basic#example-quick-basic`);
  const example = page.locator("#example-quick-basic");
  const enter = button(example, "전체화면");
  const exit = button(example, "전체화면 종료");
  const filter = example.getByRole("textbox").first();
  await example.getByText("행 선택", { exact: true }).click();
  await filter.fill(order);
  await filter.press("Enter");
  await expect(example.getByRole("cell", { name: /^ORD-/ })).toHaveCount(1);
  const requestTab = example.getByRole("tab", { name: "요청" });
  const queries = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (/\/orders\/(query|all)$/.test(path) && request.method() !== "OPTIONS") queries.push(path);
  });
  for (const mode of ["서버 모드", "클라이언트 모드"]) {
    if (mode === "클라이언트 모드") {
      await chooseMode(page, "client");
      await page.setViewportSize({ width: 390, height: 844 });
      await cell.waitFor();
      const expand = button(example, "필터 펼치기");
      if (await expand.isVisible()) await expand.click();
    }
    const selected = row.getByRole("checkbox");
    await selected.check();
    await requestTab.click();
    const count = queries.length;
    const retained = async () => {
      await expect(example.getByRole("tab", { name: "요청", selected: true })).toBeVisible();
      await expect(example.getByRole("tabpanel")).toContainText(order);
      assert.deepEqual(queries.slice(count), [], `${mode} · 전체화면 전환으로 주문을 다시 요청했습니다.`);
    };
    await enter.focus();
    const scroll = await enter.evaluate((el) => {
      el.scrollIntoView({ block: "start", behavior: "instant" });
      return scrollY;
    });
    assert(scroll > 0);
    await page.keyboard.press("Enter");
    await expect(exit).toBeFocused();
    await expect(exit).toBeInViewport();
    assert(await example.evaluate((el) => [1, innerHeight - 1].every((y) =>
      el.contains(document.elementFromPoint(innerWidth / 2, y)))), "예제가 화면 위아래를 덮지 못합니다.");
    await page.mouse.move(0, 0);
    await retained();
    await button(example, "예제 실행").click();
    const checkLive = async () => {
      await expect(example.locator(".ex-stats")).toContainText(mode === "서버 모드" ? /요청 #|캐시에서 표시/ : "/orders/all");
      await expect(filter).toHaveValue(order);
      await expect(selected).toBeChecked();
    };
    await checkSchemes(page, { 전체화면: cell }, checkLive);
    await requestTab.click();
    await exit.focus();
    await page.keyboard.press("Space");
    await expect(enter).toBeFocused();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(scroll);
    await retained();
    await button(example, "예제 실행").click();
    await checkLive();
  }
}

async function explicitTheme(page, base) {
  const { row, cell } = await openOrders(page, `${base}#/docs/theming#example-theming-override`);
  const selected = row.getByRole("checkbox");
  await selected.check();
  await page.mouse.move(0, 0);
  await expect.poll(() => cell.evaluate(contrast)).toBe("light");
  await page.getByRole("button", { name: "어두운", exact: true }).click();
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => cell.evaluate(contrast)).toBe("dark");
  await expect(selected).toBeChecked();

  // 데모 설정의 테마를 어둡게 해도 자체 테마를 비교하는 예제는 예제의 밝은 테마를 지킨다
  const themed = await openOrders(page, `${base}?demoTheme=dark#/docs/theming#example-theming-override`);
  await expect.poll(() => page.locator("h1").first().evaluate(contrast)).toBe("dark");
  await expect.poll(() => themed.cell.evaluate(contrast)).toBe("light");
}

async function clearedFilter(page, base) {
  await page.goto(`${base}?demoSearch=button#/docs/guides/filters-boolean#example-filters-boolean-false`);
  const example = page.locator("#example-filters-boolean-false");
  const input = example.getByRole("combobox").first();
  await expect(input).toContainText("거짓");
  await input.click();
  await page.getByRole("option", { name: /^(전체|선택)$/ }).click();
  await example.getByRole("button", { name: "검색", exact: true }).click();
  await expect(example.getByRole("cell", { name: "참", exact: true }).first()).toBeVisible();
  await chooseMode(page, "client");
  await expect(example.locator(".ex-stats")).toContainText("/orders/all");
  await expect(input).not.toContainText("거짓");
  await expect(example.getByRole("cell", { name: "참", exact: true }).first()).toBeVisible();
}

async function ungroup(page, base) {
  await page.goto(`${base}#/docs/examples/advanced#example-quick-advanced`);
  const example = page.locator("#example-quick-advanced");
  // 묶음이 없으면 그룹 막대가 없다 — 열 메뉴에서 묶는다
  await example.getByRole("button", { name: "상태 컬럼 메뉴" }).click();
  await page.getByRole("menuitem", { name: "그룹 기준에 추가" }).click();
  await expect(example.locator("tbody")).toContainText("합계");
  await example.getByText("묶기", { exact: true }).click();
  await expect(example.getByRole("cell", { name: /^ORD-/ }).first()).toBeVisible();
}

async function headless(page, base) {
  const root = page.locator("#example-headless-plain");
  const { cell, order } = await openOrders(page, `${base}#/docs/guides/headless#example-headless-plain`, root);
  const input = root.getByRole("textbox");
  await input.fill(order);
  await checkSchemes(page, { 주문번호: cell, 검색어: input }, async () => {
    await expect(input).toHaveValue(order);
    await expect(root.getByRole("cell", { name: /^ORD-/ })).toHaveCount(1);
  });
}

async function homeLayout(page, base) {
  await page.setViewportSize({ width: 1280, height: 900 });
  let home;
  for (const route of ["", "#/docs/README", "#/docs/install"]) {
    await page.goto(base + route);
    await page.locator(route ? ".doc-body h1" : ".hero h1").first().waitFor();
    const positions = [];
    for (const selector of [".docs-side", ".docs-side .docs-page", ".docs-main"]) {
      const { x, width } = await page.locator(selector).first().boundingBox();
      positions.push([x, width]);
    }
    home ??= positions;
    assert.deepEqual(positions, home, route);
    assert(await page.locator(".library-docs > .docs").evaluate(el => parseFloat(getComputedStyle(el).paddingBottom) > 0));
    if (!route) {
      await expect(page.locator(".landing h2").filter({ hasText: /^(문서|패키지)$/ })).toHaveCount(0);
      await expect(page.locator('.footer a[href$="llms.txt"]')).toBeVisible();
    }
  }
}

async function examplePanels(page, base) {
  const demo = page.locator("#demo");
  await openOrders(page, base + "#demo", demo);
  const box = demo.locator(".ld-example");
  const height = async () => (await box.boundingBox()).height;
  const live = await height();
  const note = "데모 서버만 넣는 디버그 정보 — 실제 서버(라이브러리)의 응답에는 없습니다";
  const panel = demo.getByRole("tabpanel");
  for (const name of ["요청", "SQL", "응답", "데이터 모델", "서버 코드"]) {
    await demo.getByRole("tab", { name, exact: true }).click();
    await expect(panel).toBeVisible();
    assert.equal(await height(), live, name);
    if (name === "요청") {
      await expect(panel).toContainText(/화면 상태.*요청 JSON/s);
      await expect(panel.locator('[data-language="json"] .token.property').first()).toBeVisible();
    } else if (name === "데이터 모델") {
      const schema = panel.frameLocator(".shop-schema iframe");
      await expect(schema.locator("#diagram > foreignObject").first()).toBeVisible({ timeout: 15000 });
      await expect(schema.locator("#diagram path.relationship-path").first()).toBeAttached();
      await expect(panel.locator(".shop-schema > iframe:first-child")).toBeVisible();
    } else if (name === "서버 코드") {
      await expect(panel.locator('[data-language="python"] .token.keyword').first()).toBeVisible();
    } else {
      await expect(panel).toContainText(note);
      if (name === "SQL") await expect(panel.locator('[data-language="sql"] .token.keyword').first()).toBeVisible();
      else {
        const json = panel.locator('[data-language="json"]');
        await expect(json).toContainText("meta");
        await expect(json).not.toContainText('"debug"');
      }
    }
  }
  // 요청 JSON 은 이름 · 글자 · 숫자를 다른 색으로, SQL 예약어는 예약어 색으로
  await demo.getByRole("tab", { name: "요청", exact: true }).click();
  await expectColors(panel.locator('[data-language="json"]'), [["property", /^"/], ["string", /^"/], ["number", /^\d/]]);
  await demo.getByRole("tab", { name: "SQL", exact: true }).click();
  await expectColors(panel.locator('[data-language="sql"]'), [["keyword", /^SELECT$/i]]);
  await demo.getByRole("button", { name: "코드 보기", exact: true }).click();
  assert.equal(await height(), live);
}

// 코드 블록의 낱말 색 — VS Code 어두운 테마를 따른다(code.css)
const TOKEN_COLOR = {
  string: "rgb(206, 145, 120)", "attr-value": "rgb(206, 145, 120)", number: "rgb(181, 206, 168)", "attr-name": "rgb(156, 220, 254)",
  property: "rgb(156, 220, 254)", plain: "rgb(156, 220, 254)", keyword: "rgb(112, 183, 237)", tag: "rgb(112, 183, 237)",
  boolean: "rgb(112, 183, 237)", "tag.punctuation": "rgb(156, 163, 175)", "tag.class-name": "rgb(78, 201, 176)",
};
// 글자 · 숫자 · 속성 · 태그 · 부품 이름은 서로 다른 색이어야 한다
assert.equal(new Set(["string", "number", "attr-name", "tag", "tag.punctuation", "tag.class-name"].map((kind) => TOKEN_COLOR[kind])).size, 6);
/** `[갈래, 글자]` 마다 그 글자인 첫 낱말이 그 갈래의 색인지 본다 */
async function expectColors(block, pairs) {
  for (const [kind, text] of pairs) {
    const token = block.locator(`.token.${kind}`).filter({ hasText: text }).first();
    await expect(token).toBeAttached();
    assert.equal(await token.evaluate((el) => getComputedStyle(el).color), TOKEN_COLOR[kind], `${kind} ${text}`);
  }
}

/** 첫 예시의 코드 보기 — 테이블 · 컬럼 정의 · 데이터 · 렌더링 파일, 태그 안의 색, 컨트롤 값과 좁은 화면 */
async function landingCode(page, base) {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(base).origin });
  await openOrders(page, `${base}#demo`);
  const demo = page.locator("#demo");
  const box = demo.locator(".ld-example");
  const live = (await box.boundingBox()).height;
  const files = await copyFiles(page, demo);
  assert.equal((await box.boundingBox()).height, live);
  assert.match(files["table.tsx"], /useKokoTable\(\{/);
  assert.match(files["table.tsx"], /opts: Options = \{ rowNumbers: true, selection: true, grouping: true, columnSet: "basic" \}/);
  assert.match(files["columns.tsx"], /defineColumns<OrderRow>/);
  assert.match(files["data.ts"], /export async function getRows/);
  assert(files["data.ts"].includes(JSON.stringify(process.env.VITE_DEMO_API)), "데이터 파일에 지금 백엔드 주소가 없습니다");
  assert.match(files["App.tsx"], /<PresetBar[\s\S]*<KokoProvider renderer=\{\w+Renderer\}>/);
  for (const body of Object.values(files)) assert.doesNotMatch(body, /_shared|ExampleProps|OrdersPage/);
  const chipText = await page.locator("#demo .demo-chip-value").textContent();
  const chip = chipText.match(/^서버 설정: (.+) \| 프론트엔드 렌더링: (.+)$/);
  assert(chip, chipText);
  const tabs = demo.getByRole("tablist", { name: "코드 파일" }).getByRole("tab");
  const block = demo.locator(".ex-app-files [role=tabpanel]:not([hidden]) .code-block");
  for (const label of chip.slice(1)) await expect(block.locator(".code-note")).toContainText(label);
  await expect(block.locator(".code-note")).toContainText("서버 모드");

  // 태그 안의 스타일 값 — 글자 · 숫자 · 속성 · 태그 · 부품 이름이 서로 다른 색
  await tabs.first().click();
  await expectColors(block, [
    ["string", /^"flex"$/], ["number", /^13$/], ["attr-name", /^style$/], ["tag", /^section$/],
    ["tag.punctuation", /^<$/], ["tag.class-name", /^TableRow$/], ["keyword", /^return$/],
  ]);
  await shot(page, "landing-code-table", block);

  // 컨트롤을 끄면 테이블 파일의 그 줄이 바뀌어 밝아지고, 렌더링 파일에서 프리셋이 빠진다
  const controls = demo.getByRole("group", { name: "예제 컨트롤" });
  await controls.getByRole("switch", { name: "그룹핑" }).uncheck();
  const changed = block.locator(".ex-line-changed").filter({ hasText: "grouping: false" });
  await expect(changed).toHaveCount(1);
  // 코드 창이 바뀐 줄까지 스크롤해 둔다
  assert(await changed.evaluate((line) => {
    const pre = line.closest("pre");
    return line.offsetTop >= pre.scrollTop && line.offsetTop + line.offsetHeight <= pre.scrollTop + pre.clientHeight;
  }), "바뀐 줄이 코드 창 밖에 있습니다.");
  await tabs.last().click();
  await expect(block.locator("pre")).not.toContainText("PresetBar");
  await expect(block.locator("pre")).not.toContainText("showEmptyGroupingBar");
  await controls.getByRole("switch", { name: "그룹핑" }).check();
  await expect(block.locator("pre")).toContainText("<PresetBar");

  // 좁은 화면 — 네 탭과 복사 단추가 화면 안에 있다
  await page.setViewportSize({ width: 390, height: 844 });
  await tabs.first().click();
  for (const tab of await tabs.all()) await expect(tab).toBeInViewport();
  await expect(block.getByRole("button", { name: "코드 복사", exact: true })).toBeInViewport();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "좁은 화면에서 코드 보기가 화면을 밀어냅니다.");
  await shot(page, "landing-code-narrow", demo.locator(".ex-app-files"));

  // 문서 본문의 코드 펜스도 같은 색
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}#/docs/guides/filter-layout`);
  const fence = page.locator('article .code-block[data-language="tsx"]').filter({ hasText: "fillHeight" }).first();
  await expectColors(fence, [["string", /^"column"$/], ["attr-name", /^style$/], ["tag", /^div$/], ["tag.class-name", /^KokoTable$/], ["boolean", /^true$/]]);
  await shot(page, "docs-fence", fence);

  // 주문 배지(기본 예제의 전체 파일) — 스타일 값이 태그 색 하나로 뭉치지 않는다
  await openOrders(page, `${base}#/docs/examples/basic#example-quick-basic`);
  const basic = page.locator("#example-quick-basic");
  await basic.getByRole("button", { name: "코드 보기", exact: true }).press("Enter");
  await basic.getByRole("button", { name: "전체 파일", exact: true }).press("Enter");
  const source = basic.locator(".ld-example-code pre");
  await expectColors(source, [["string", /^"inline-flex"$/], ["number", /^5$/], ["attr-name", /^style$/], ["tag", /^span$/], ["tag.class-name", /^StatusIcon$/]]);
  const badge = source.locator(".token-line").filter({ hasText: "inline-flex" }).first();
  await badge.evaluate((line) => line.scrollIntoView({ block: "center" }));
  await shot(page, "order-badge", source);
}

/** 실행 화면 — KOKO_SHOTS 폴더가 있으면 그 부분을 찍어 둔다 */
async function shot(page, name, target) {
  if (!process.env.KOKO_SHOTS) return;
  await target.scrollIntoViewIfNeeded();
  await target.screenshot({ path: `${process.env.KOKO_SHOTS}/${name}.jpg`, type: "jpeg", quality: 70 });
}

async function landing(page, base) {
  const { cell } = await openOrders(page, `${base}#demo`);
  const demo = page.locator("#demo");
  const controls = demo.getByRole("group", { name: "예제 컨트롤" });
  await expect(controls.locator("[data-option]")).toHaveCount(5);
  const presets = controls.getByRole("switch", { name: "프리셋" });
  await expect(demo.locator(".koko-toolbar")).toContainText("프리셋");
  await presets.uncheck();
  await expect(demo.getByText("서울 강남·송파 미입금", { exact: true })).toHaveCount(0);
  await presets.check();
  for (const name of ["행 선택", "행 번호", "그룹핑"]) await expect(controls.getByRole("switch", { name })).toBeChecked();
  await expect(demo.locator(".koko-toolbar")).toContainText("서울 강남·송파 미입금");
  await expect(demo.locator(".ex-tools")).toHaveCount(0);
  // 첫 화면에서 그룹핑을 쓸 수 있다 — 묶음이 없어도 빈 그룹핑 바가 보이고, 그룹핑을 끄면 사라진다
  await expect(demo.getByTestId("grouping-bar")).toBeVisible();
  await expect(demo.getByTestId("grouping-bar")).toContainText("열을 골라 묶기");
  await demo.getByRole("button", { name: "열을 골라 묶기" }).click();
  await expect(page.getByRole("menuitem", { name: "채널", exact: true })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "주문번호", exact: true })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "상태", exact: true })).toBeVisible();
  const bar = demo.getByTestId("grouping-bar");
  const capture = async name => {
    if (process.env.KOKO_SHOTS) await bar.screenshot({ path: `${process.env.KOKO_SHOTS}/group-${name}.png`, animations: "disabled" });
  };
  await page.keyboard.press("Escape");
  await capture("before");
  await demo.getByRole("button", { name: "열을 골라 묶기" }).click();
  await page.getByRole("menuitem", { name: "채널", exact: true }).click();
  await expect(bar).toContainText("1. 채널");
  await expect(demo.locator("tbody").first()).toContainText("온라인");
  await capture("after");
  await bar.getByRole("button", { name: "해제", exact: true }).click();
  await expect(cell).toBeVisible();
  await demo.locator('th[data-column-id="status"]').dragTo(bar);
  await expect(bar).toContainText("1. 상태");
  await bar.getByRole("button", { name: "해제", exact: true }).click();
  await expect(cell).toBeVisible();
  await demo.getByRole("button", { name: "주문번호 컬럼 메뉴" }).click();
  await expect(page.getByRole("menuitem", { name: "그룹 기준에 추가" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await demo.getByRole("button", { name: "채널 컬럼 메뉴" }).click();
  await page.getByRole("menuitem", { name: "그룹 기준에 추가" }).click();
  await expect(bar).toContainText("1. 채널");
  const grouping = controls.getByRole("switch", { name: "그룹핑" });
  await grouping.uncheck();
  await expect(demo.getByTestId("grouping-bar")).toHaveCount(0);
  const online = demo.getByRole("row").filter({ hasText: "온라인" }).first();
  await expect(online.getByRole("button", { name: "이 그룹 펼치기" })).toBeVisible();
  await grouping.check();
  await expect(bar).toContainText("1. 채널");
  await bar.getByRole("button", { name: "해제", exact: true }).click();
  await expect(cell).toBeVisible();
  const first = demo.getByRole("row").filter({ hasText: "ORD-" }).first();
  await first.getByRole("button", { name: "펼치기", exact: true }).click();
  const detail = demo.getByLabel("주문 상세", { exact: true });
  for (const text of ["상품", "분류", "수량", "금액", "고객", "주문일", "입금", "합계"]) {
    await expect(detail).toContainText(text);
  }
  const columns = demo.getByRole("button", { name: "확장", exact: true });
  await columns.click();
  await page.mouse.move(0, 0);
  await checkSchemes(page, {
    주문번호: cell,
    판매채널: demo.getByRole("cell", { name: /^(온라인|매장|전화)$/ }).first(),
    확장: columns,
  }, () => expect(columns).toHaveAttribute("aria-pressed", "true"));
}

async function purchaseItems(page, base) {
  await page.goto(`${base}#/docs/guides/filters-structured#example-filters-structured-purchase-items`);
  const example = page.locator("#example-filters-structured-purchase-items");
  const pick = async (name) => {
    await example.getByRole("button", { name: "자재", exact: true }).click();
    const input = page.getByRole("combobox", { name: "자재", exact: true });
    await input.fill(name);
    await page.getByRole("option", { name, exact: true }).click();
    await input.press("Escape");
  };
  await pick("철제 책장");
  await expect(example.getByText(/조건에 맞는 217행/)).toBeVisible();
  await pick("프리미엄 커피 원두");
  await expect(example.getByText(/조건에 맞는 425행/)).toBeVisible();
  const numbers = example.getByRole("cell", { name: /^ORD-/ });
  const orders = await numbers.allTextContents();
  assert(orders.length > 0);
  for (const order of orders) {
    await expect(example.getByRole("row").filter({ hasText: order })).toContainText(/철제 책장|프리미엄 커피 원두/);
  }
  await example.getByRole("button", { name: "프리셋 저장" }).click();
  const name = page.getByRole("dialog").getByRole("textbox", { name: "이름" });
  await name.fill("두 자재");
  await name.press("Enter");
  const preset = example.getByRole("button", { name: "두 자재", exact: true });
  await expect(preset).toBeVisible();
  await example.locator(".ex-live").getByRole("button", { name: "초기화", exact: true }).click();
  await expect(example.getByText(/조건에 맞는 30,000행/)).toBeVisible();
  await preset.click();
  await expect(numbers).toHaveText(orders);
  await chooseDemo(page, "렌더러", "shadcn");
  const chosen = example.getByRole("button", { name: "자재", exact: true });
  await expect(chosen).toContainText("철제 책장");
  await expect(chosen).toContainText("프리미엄 커피 원두");
  await chooseMode(page, "client");
  await expect(numbers).toHaveText(orders);
  await chosen.click();
  await page.getByRole("option", { name: "철제 책장", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(chosen).toHaveText("프리미엄 커피 원두");
  await expect(example.getByRole("row").filter({ hasText: /^ORD-/ }).first()).toContainText("프리미엄 커피 원두");
}

async function cascadeProducts(page, base) {
  await page.goto(`${base}#/docs/guides/filters-cascade#example-filters-cascade-category-product`);
  const example = page.locator("#example-filters-cascade-category-product");
  const category = example.getByRole("button", { name: "분류", exact: true }).first();
  const product = example.getByRole("button", { name: "상품", exact: true }).first();
  const option = (name) => page.getByRole("option", { name, exact: true });
  const toggle = async (input, name) => {
    await input.click();
    await option(name).click();
    await input.press("Escape");
  };
  await toggle(category, "가구");
  await product.click();
  await expect(option("철제 책장")).toBeVisible();
  await expect(option("프리미엄 커피 원두")).toBeHidden();
  const productFilter = page.getByRole("combobox", { name: "상품", exact: true });
  await productFilter.focus();
  await page.keyboard.insertText("없는 상품".repeat(100));
  await expect(page.getByRole("listbox", { name: "상품" }).getByRole("option")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(productFilter).toHaveValue("");
  await option("철제 책장").click();
  await product.press("Escape");
  await toggle(category, "식품");
  await toggle(product, "프리미엄 커피 원두");
  const products = example.getByRole("cell", { name: /^(철제 책장|프리미엄 커피 원두)$/ });
  await expect(products).toHaveCount(2);
  await toggle(category, "가구");
  await expect(products).toHaveText(["프리미엄 커피 원두"]);
  await expect(example.getByRole("group", { name: "상품", exact: true })).not.toContainText("철제 책장");
}

async function dateFilters(page, base) {
  await page.goto(`${base}#/docs/guides/filters-date#example-filters-date-between-inclusive`);
  const range = page.locator("#example-filters-date-between-inclusive");
  await expect(range.getByText(/조건에 맞는 1,276행/)).toBeVisible();
  await range.getByRole("button", { name: "제외", exact: true }).press("Enter");
  await expect(range.getByText(/조건에 맞는 1,202행/)).toBeVisible();
  const period = page.locator("#example-filters-date-period");
  await period.scrollIntoViewIfNeeded();
  await period.getByRole("tab", { name: "요청" }).click();
  const request = period.getByRole("tabpanel");
  await expect(request).toContainText("lastMonth");
  await period.getByRole("button", { name: "최근 12개월", exact: true }).press("Enter");
  await expect(request).toContainText("last12months");
  await expect(request).toContainText("inPeriod");
}

async function purchaseSchedule(page, base) {
  await page.goto(`${base}#/docs/examples/advanced`);
  const guide = page.getByRole("link", { name: "예정·실제 기간 비교", exact: true });
  await guide.press("Enter");
  const example = page.locator("#example-filters-structured-purchase-schedule");
  await example.getByRole("button", { name: "클라이언트 모드로 전환" }).click();
  const refs = example.getByRole("cell", { name: /^[ABC]$/ });
  await expect(refs).toHaveText(["A", "B", "C"]);
  await example.getByRole("button", { name: "3월 10일" }).press("Enter");
  await expect(refs).toHaveText(["A", "B"]);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(base).origin });
  const [source] = await copyBoth(page, example);
  assert.match(source, /defineFilterKind/);
  assert.match(source, /kind:\s*purchaseDay/);
  assert.match(source, /initial: \{ filters: \{ plan_from: "2025-03-10" \} \}/);
  await example.getByRole("button", { name: "3월 11일" }).click();
  await expect(refs).toHaveText(["B", "C"]);
  const day = example.locator('input[value="2025-03-11"]');
  await day.fill("20250307");
  await expect(refs).toHaveText(["B"]);
  await example.getByRole("button", { name: "전체", exact: true }).click();
  await expect(refs).toHaveText(["A", "B", "C"]);
  await page.goBack();
  await expect(guide).toBeVisible();
  await page.goForward();
  await expect(refs).toHaveText(["A", "B", "C"]);
  await page.reload();
  await expect(refs).toHaveText(["A", "B", "C"]);
}

async function purchaseDraft(page, base) {
  await page.goto(`${base}?mode=client#/docs/examples/editing#example-editing-purchase-lines`);
  const example = page.locator("#example-editing-purchase-lines");
  const total = example.getByText(/^발주 합계 [\d,]+원$/);
  await expect(total).toHaveText("발주 합계 36,000원");
  const inputs = example.getByRole("spinbutton");
  const qty = inputs.first();
  await qty.fill("4");
  await qty.press("Enter");
  await expect(total).toHaveText("발주 합계 60,000원");
  await inputs.nth(1).fill("10000");
  await inputs.nth(1).press("Tab");
  await expect(total).toHaveText("발주 합계 52,000원");
  await qty.fill("0");
  await qty.press("Enter");
  const rejection = example.getByRole("alert");
  await expect(rejection).toContainText("수량 입력값 ‘0’ 대신 이전 값 4");
  await expect(qty).toHaveValue("4");
  await expect(total).toHaveText("발주 합계 52,000원");
  const lock = example.getByText("읽기 전용", { exact: true });
  await lock.click();
  await expect(rejection).toHaveCount(0);
  await lock.click();
  await qty.press("Escape");
  await expect(rejection).toHaveCount(0);
  await qty.fill("0");
  await qty.press("Enter");
  // 경고가 먼저 뜨고 비동기 저장 거절이 처리된 뒤 입력값이 돌아온다.
  await expect(rejection).toContainText("수량 입력값 ‘0’ 대신 이전 값 4");
  await expect(qty).toHaveValue("4");
  await expect(qty).toBeFocused();
  await expect(total).toHaveText("발주 합계 52,000원");
  await qty.fill("5");
  await expect(qty).toHaveValue("5");
  await qty.press("Enter");
  await expect(rejection).toHaveCount(0);
  await expect(total).toHaveText("발주 합계 62,000원");
  await lock.click();
  await expect(inputs).toHaveCount(0);
  await lock.click();
  await qty.fill("7");
  await qty.press("Escape");
  await expect(qty).toHaveValue("5");
  await example.getByRole("button", { name: "초안 버리기" }).click();
  await expect(qty).toHaveValue("2");
  await expect(total).toHaveText("발주 합계 36,000원");
}

export async function purchaseDraftReturn(page, base) {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${base}#/docs/examples/advanced`);
  const tabTo = async (target) => {
    await expect(target).toBeVisible();
    const visited = await page.evaluateHandle(() => new Set());
    while (!await target.evaluate((el) => el === document.activeElement)) {
      assert(await visited.evaluate((seen) => {
        if (seen.has(document.activeElement)) return false;
        seen.add(document.activeElement);
        return true;
      }), `Tab으로 도달할 수 없습니다: ${target}`);
      await page.keyboard.press("Tab");
    }
    await visited.dispose();
    await expect(target).toBeInViewport();
  };
  const link = page.getByRole("link", { name: "구매 상세 초안", exact: true });
  await tabTo(link);
  await page.keyboard.press("Enter");
  const example = page.locator("#example-editing-purchase-lines");
  await tabTo(example.getByRole("button", { name: "클라이언트 모드로 전환" }));
  await page.keyboard.press("Enter");
  const qty = example.getByRole("spinbutton").first();
  const total = example.getByText(/^발주 합계 [\d,]+원$/);
  await expect(total).toHaveText("발주 합계 36,000원");
  await tabTo(qty);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("0");
  await page.keyboard.press("Enter");
  await expect(example.getByRole("alert")).toContainText("이전 값 2");
  await expect(qty).toHaveValue("2");
  await expect(qty).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("4");
  await page.keyboard.press("Enter");
  await expect(total).toHaveText("발주 합계 60,000원");
  await expect(example.getByRole("alert")).toHaveCount(0);
  await expect(qty).toBeFocused();
  await page.goBack();
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(example).toBeFocused();
  await expect(example).toBeInViewport();
  await expect(page.getByText(/처음 값\(발주 합계 36,000원\)부터 다시 시작/)).toBeVisible();
  await expect(total).toHaveText("발주 합계 36,000원");
  await expect(qty).toHaveValue("2");
  await expect(example.getByRole("alert")).toHaveCount(0);
  await page.goBack();
  await expect(link).toBeFocused();
  const otherLink = page.getByRole("link", { name: "클라이언트 편집", exact: true });
  await tabTo(otherLink);
  await page.keyboard.press("Enter");
  await expect(example).toBeFocused();
  await page.goBack();
  await expect(otherLink).toBeFocused();
  await expect(otherLink).toBeInViewport();
}

/** 데모 설정 창: 현재 값 칩 · 키보드 · 미리보기 · 테마 · 링크 복사와 실패 시 직접 선택 · 주소 복원 · 기본값 복원 */
async function demoSettingsAt(page, base, width) {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
  const api = new URL(`${process.env.VITE_DEMO_API}/`, base).origin;
  const target = `${base}?keep=1&orders_tp=foreign#/docs/examples/basic#example-quick-basic`;
  const { row, cell, order } = await openOrders(page, target);
  const example = page.locator("#example-quick-basic");
  const chip = demoChip(page);
  const dialog = demoDialog(page);
  const radio = (name) => dialog.getByRole("radio", { name, exact: true });
  // 밀도와 여백은 둘 다 '기본' 을 두므로 묶음 이름으로 가른다
  const choice = (group, name) => dialog.getByRole("group", { name: group, exact: true }).getByRole("radio", { name, exact: true });
  const previewCells = dialog.locator(".demo-preview").getByRole("table").getByRole("cell");
  const label = `${width}px`;

  // 머리에는 칩만 — 모드 탭 · 백엔드 · 렌더러 드롭다운은 없고 모드도 창에서 고른다
  await expect(chip).toHaveAccessibleName(/^데모 설정 서버 · Python · MUI/);
  await expect(chip).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("tab", { name: /모드$/ })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: /^(백엔드|렌더러)$/ })).toHaveCount(0);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label} · 머리가 가로로 넘칩니다`);

  // 검색어 · 선택 행은 링크에 실리면 안 되는 상태로 걸어 둔다
  await example.getByText("행 선택", { exact: true }).click();
  await row.getByRole("checkbox").check();
  const expand = example.getByRole("button", { name: "필터 펼치기" });
  if (await expand.isVisible()) await expand.click();
  const filter = example.getByRole("textbox").first();
  await filter.fill(order);
  await filter.press("Enter");
  await expect(example.getByRole("cell", { name: /^ORD-/ })).toHaveCount(1);

  // 키보드로 열고 렌더러를 바꾸면 미리보기의 표 부품이 바뀐다. 여는 동안 데모 서버를 부르지 않는다.
  const calls = [];
  const onRequest = (request) => { if (new URL(request.url()).origin === api) calls.push(request.url()); };
  page.on("request", onRequest);
  await chip.focus();
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("button", { name: "데모 설정 닫기" })).toBeFocused();
  // 미리보기는 예시 주문 다섯 줄 × 세 열
  await expect(previewCells).toHaveCount(15);
  // 창의 단추 모양(테두리 · 36px)이 미리보기 표의 열 메뉴 단추에 번지지 않는다
  const menuButton = dialog.locator(".demo-preview .koko-column-menu-button").first();
  assert.deepEqual(await menuButton.evaluate((el) => [getComputedStyle(el).borderTopWidth, getComputedStyle(el).minHeight]), ["0px", "auto"]);
  await expect(dialog.locator(".demo-preview")).toHaveAttribute("data-renderer", "mui");
  assert.deepEqual(calls, [], `${label} · 설정 창을 열며 서버를 불렀습니다`);
  page.off("request", onRequest);
  // 데이터 모드 · 화면 모드 · 팔레트 다음이 백엔드 · 렌더러 — 묶음마다 고른 칸 하나에만 Tab 이 선다
  await page.keyboard.press("Tab");
  await expect(choice("데이터 모드", "서버")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(choice("화면 모드", "기기 설정")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("group", { name: "팔레트", exact: true }).getByRole("radio", { checked: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(radio("Python")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(radio("MUI")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(radio("shadcn")).toBeChecked();
  await expect(previewCells.first()).toHaveAttribute("data-slot", "table-cell");
  await expect(chip).toHaveAccessibleName(/^데모 설정 서버 · Python · shadcn/);

  // 밀도 · 여백 · 줄무늬를 바꾸면 창을 닫지 않고 미리보기가 바뀐다
  const geometry = () => previewCells.first().evaluate((el) => [el.getBoundingClientRect().height, parseFloat(getComputedStyle(el).paddingLeft)]);
  const stripe = () => previewCells.first().evaluate((el) => getComputedStyle(el.parentElement).backgroundImage);
  const [height, inset] = await geometry();
  // '기본' 칸은 없다 — 고르지 않으면 키트 기본에 맞는 단계가 체크돼 있다(이 화면은 shadcn 이라 보통 · 보통)
  await expect(choice("행 밀도", "보통")).toBeChecked();
  await expect(choice("셀 좌우 여백", "보통")).toBeChecked();
  await expect(choice("행 밀도", "기본")).toHaveCount(0);
  await expect.poll(stripe).toBe("none");
  await dialog.getByRole("checkbox", { name: "행 줄무늬" }).check();
  await expect.poll(stripe).not.toBe("none");
  // 여백을 먼저 — 밀도를 먼저 바꾸면 그 밀도의 여백이 이미 체크돼 있어 값이 생기지 않는다
  await radio("좁게").check();
  await radio("촘촘").check();
  await dialog.getByRole("checkbox", { name: "행 줄무늬" }).uncheck();
  // 구분선 — 없음이면 본문 행 사이 선이 사라지고, 가로 · 세로면 칸 사이에도 선이 선다
  const rowLine = () => previewCells.first().evaluate((el) => [getComputedStyle(el).borderBottomWidth, getComputedStyle(el.parentElement).borderBottomWidth]);
  const colLine = () => previewCells.nth(1).evaluate((el) => getComputedStyle(el).borderInlineStartWidth);
  await expect(choice("구분선", "가로")).toBeChecked();
  await expect.poll(colLine).toBe("0px");
  await choice("구분선", "없음").check();
  await expect.poll(rowLine).toEqual(["0px", "0px"]);
  await choice("구분선", "가로 · 세로").check();
  await expect.poll(colLine).toBe("1px");
  await expect(dialog.locator(".demo-preview").getByRole("table")).toBeInViewport({ ratio: 0.995 });
  await expect.poll(geometry).toEqual([expect.any(Number), 8]);
  const [small] = await geometry();
  assert(small < height && inset > 8, `${label} · 미리보기 행 ${height}→${small}, 여백 ${inset}→8`);
  await expect.poll(stripe).toBe("none");
  if (width < 600) {
    // 창이 스크롤되는 좁은 화면: 키보드로 옮긴 초점이 창 밖에 숨지 않는다
    await dialog.evaluate((el) => { el.scrollTop = 0; });
    await choice("구분선", "가로 · 세로").focus();
    await page.keyboard.press("Tab");
    const stripes = dialog.getByRole("checkbox", { name: "행 줄무늬" });
    await expect(stripes).toBeFocused();
    await expect.poll(() => stripes.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el === document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    }), { message: "초점 받은 줄무늬 칸을 미리보기가 가립니다" }).toBe(true);
  }

  // 테마: 명시하면 기기 설정을 바꿔도 문서 · 표 · 미리보기가 따라가지 않고 주소에 남는다
  const doc = page.locator("h1").first();
  await radio("밝게").check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  for (const scheme of ["dark", "light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [name, locator] of Object.entries({ 문서: doc, 표: example.getByRole("cell", { name: order }), 미리보기: previewCells.first(), 창: dialog.getByRole("heading", { name: "데모 설정" }) })) {
      await expect.poll(() => locator.evaluate(contrast), { message: `${label} · 밝게 · 기기 ${scheme} · ${name}` }).toBe("light");
    }
  }
  await radio("어둡게").check();
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => doc.evaluate(contrast)).toBe("dark");
  await expect.poll(() => previewCells.first().evaluate(contrast)).toBe("dark");
  await expect.poll(() => new URL(page.url()).searchParams.get("demoTheme")).toBe("dark");

  // 링크 복사: 지금 문서와 공통 설정만 담는다
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(base).origin });
  const copy = dialog.getByRole("button", { name: "설정 링크 복사" });
  await copy.click();
  await expect(dialog.getByRole("status").filter({ hasText: "설정 링크를 복사했습니다." })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const link = new URL(copied);
  assert.equal(link.origin + link.pathname, new URL(base).href);
  assert.deepEqual([...link.searchParams].sort(), [
    ["demoDensity", "compact"], ["demoLines", "grid"], ["demoSpacing", "tight"], ["demoStriped", "0"], ["demoTheme", "dark"], ["renderer", "shadcn"],
  ]);
  assert.equal(link.hash, "#/docs/examples/basic#example-quick-basic");
  assert(!copied.includes(order) && !copied.includes("keep") && !copied.includes("orders_tp"), `${label} · 링크에 다른 상태가 실렸습니다: ${copied}`);
  assert.equal(new URL(page.url()).searchParams.get("keep"), "1", "주소창의 다른 쿼리는 그대로여야 합니다");

  // 복사가 막히면 주소를 직접 고를 수 있게 보여 준다
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new DOMException("막힘", "NotAllowedError")); });
  await copy.click();
  await expect(dialog.getByRole("status").filter({ hasText: "복사하지 못했습니다" })).toBeVisible();
  const field = dialog.getByRole("textbox", { name: "설정 링크" });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(copied);
  assert.deepEqual(await field.evaluate((el) => [el.selectionStart, el.selectionEnd]), [0, copied.length]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(chip).toBeFocused();

  // 열린 창 밖 포털(MUI · shadcn 선택지)도 명시한 테마를 따른다 — 필터가 접히지 않는 넓은 화면에서
  if (width >= 600) {
    const status = example.getByRole("button", { name: "상태", exact: true }).first();
    await status.click();
    await expect.poll(() => page.getByRole("option", { name: "완료", exact: true }).evaluate(contrast)).toBe("dark");
    await page.keyboard.press("Escape");
    await chooseDemo(page, "렌더러", "mui");
    const statusInput = example.getByRole("button", { name: "상태", exact: true }).first();
    await statusInput.click();
    await expect.poll(() => page.getByRole("option", { name: "완료", exact: true }).evaluate(contrast)).toBe("dark");
    await statusInput.press("Escape");
    await chooseDemo(page, "렌더러", "shadcn");
  }

  // 주소 복원: 복사한 링크로 열면 같은 설정이 된다
  await page.goto(copied);
  await expect(chip).toHaveAccessibleName(/^데모 설정 서버 · Python · shadcn/);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await chip.press("Enter");
  for (const name of ["Python", "shadcn", "어둡게", "촘촘", "좁게"]) await expect(radio(name)).toBeChecked();
  await expect(choice("구분선", "가로 · 세로")).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "행 줄무늬" })).not.toBeChecked();

  // 기본값 복원은 밀도 · 여백 · 구분선 · 줄무늬만 — 렌더러 · 테마 · 모드는 남는다
  await choice("데이터 모드", "클라이언트").check();
  const reset = dialog.getByRole("button", { name: "기본값 복원" });
  await reset.scrollIntoViewIfNeeded();
  await reset.click();
  for (const [group, name] of [["행 밀도", "보통"], ["셀 좌우 여백", "보통"], ["구분선", "가로"], ["렌더러", "shadcn"], ["화면 모드", "어둡게"]]) await expect(choice(group, name)).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "행 줄무늬" })).not.toBeChecked();
  await expect.poll(() => [...new URL(page.url()).searchParams].sort()).toEqual([["demoTheme", "dark"], ["mode", "client"], ["renderer", "shadcn"]]);
  await expect(choice("데이터 모드", "클라이언트")).toBeChecked();

  // 기기 설정으로 돌리면 주소에서 빠지고 기기의 바뀜을 다시 따른다
  await radio("기기 설정").check();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /./);
  await expect.poll(() => new URL(page.url()).searchParams.has("demoTheme")).toBe(false);
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    await expect.poll(() => doc.evaluate(contrast)).toBe(scheme);
    await expect.poll(() => previewCells.first().evaluate(contrast)).toBe(scheme);
  }
  await page.keyboard.press("Escape");
  await expect(chip).toBeFocused();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label} · 가로 넘침`);

  // 고른 설정은 이 브라우저에 남는다 — 설정 없는 주소로 다시 열어도 그대로다
  await page.goto(`${base}#/docs/api`);
  await expect(chip).toHaveAccessibleName(/ · shadcn$/);
  // 주소에 설정이 하나라도 있으면(공유 링크) 남은 설정 없이 그 주소대로 연다.
  // 요청이 없는 API 목록에서 서버 선택과 링크 복원만 확인한다.
  await page.goto(`${base}?backend=python#/docs/api`);
  await expect(chip).toHaveAccessibleName(/^데모 설정 서버 · Python · MUI$/);
  await chip.press("Enter");
  await radio("Java").check();
  await page.keyboard.press("Escape");
  await expect.poll(() => new URL(page.url()).searchParams.get("backend")).toBe("java");
  await page.reload();
  await expect(chip).toHaveAccessibleName(/^데모 설정 서버 · Java · MUI$/);
  await chip.press("Enter");
  await expect(radio("Java")).toBeChecked();
  await page.keyboard.press("Escape");

  // 주소가 없는 서버의 예전 링크는 사용 가능한 서버로 열고 창에서는 비활성화한다
  await page.goto(`${base}?backend=rust#/docs/examples/basic`);
  await expect(chip).toHaveAccessibleName(/^데모 설정 서버 · Python · MUI$/);
  assert(!new URL(page.url()).searchParams.has("backend"));
  await chip.press("Enter");
  await expect(radio("Rust")).toBeDisabled();
  await expect(dialog.getByText("Rust API 주소가 설정되지 않았습니다.")).toBeVisible();
  await radio("Python").check();
  await page.keyboard.press("Escape");
  await expect(chip).toHaveAccessibleName(/^데모 설정 서버 · Python · MUI$/);
  if (width < 600) {
    await page.setViewportSize({ width: 320, height: 700 });
    await chooseDemo(page, "렌더러", "shadcn");
    await expect(chip).toBeInViewport({ ratio: 1 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "320px · 머리가 가로로 넘칩니다");
  }
  console.log(`통과: 데모 설정 ${label}`);
}

const demoSettingsWide = (page, base) => demoSettingsAt(page, base, 1440);
const demoSettingsNarrow = (page, base) => demoSettingsAt(page, base, 390);

export async function checkTheme(browser, base) {
  const api = new URL(`${process.env.VITE_DEMO_API}/`, base).href;
  const failed = [];
  for (const run of [homeLayout, examplePanels, landingCode, demoSettingsWide, demoSettingsNarrow, purchaseItems, cascadeProducts, dateFilters, purchaseSchedule, purchaseDraft, purchaseDraftReturn, docsLayout, sharedOrders, mobileExample, basic, headless, landing, mobilePinning, editingPayment, dateRanges, fullscreen, explicitTheme, clearedFilter, ungroup]) {
    if (process.env.KOKO_SITE_ONLY && !process.env.KOKO_SITE_ONLY.split(",").includes(run.name)) continue;
    const page = await browser.newPage({ colorScheme: "dark", locale: "ko-KR", viewport: { width: 1440, height: 1000 } });
    try {
      await page.route("**/*", (route) => {
        const url = route.request().url();
        return url.startsWith(base) || url.startsWith(api) ? route.continue() : route.abort();
      });
      await run(page, base);
      console.log(`통과: ${run.name}`);
    } catch (error) {
      failed.push(run.name);
      console.error("실패", run.name, page.url(), error);    } finally {
      await page.close();
    }
  }
  assert.deepEqual(failed, []);
}

/**
 * 사이트 빌드는 2GB 남짓을 쓴다. 따로 띄워 끝나면 메모리를 돌려주고, 함께 도는 두 묶음(site-theme-vm.sh)은
 * KOKO_SITE_LOCK 폴더로 차례를 지켜 빌드가 겹치지 않게 한다.
 */
async function buildApart() {
  const lock = process.env.KOKO_SITE_LOCK;
  for (;;) {
    try {
      if (lock) mkdirSync(lock);
      break;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      await sleep(500);
    }
  }
  try {
    execFileSync(process.execPath, [fileURLToPath(import.meta.url), process.argv[2], "--build"], { stdio: "inherit" });
  } finally {
    if (lock) rmdirSync(lock);
  }
}

if (import.meta.main && process.argv.includes("--build")) {
  await build(config);
} else if (import.meta.main) {
  // 주소가 없는 백엔드를 칩과 창이 어떻게 막는지 보려고, 런타임 시험이 아니면 Rust 주소를 비워 짓는다
  if (!process.argv.includes("--runtimes")) {
    process.env.VITE_DEMO_RUST_API = "";
    process.env.VITE_DEMO_JAVA_API ||= "http://127.0.0.1:8768";
  }
  await buildApart();
  const site = await preview({ ...config, preview: { host: "127.0.0.1", port: 0, open: false } });
  try {
    const browser = await chromium.launch();
    try {
      const base = `http://127.0.0.1:${site.httpServer.address().port}/`;
      console.log("사이트 검사", base, process.env.VITE_DEMO_API);
      if (process.argv.includes("--runtimes")) {
        const { checkRuntimes } = await import("./site-runtimes.e2e.mjs");
        const { checkCustom } = await import("./custom-demo.mjs");
        const results = await Promise.allSettled([checkRuntimes(browser, base), checkCustom(browser, base)]);
        const errors = results.filter((r) => r.status === "rejected").map((r) => r.reason);
        if (errors.length) throw new AggregateError(errors, "사이트 런타임 검사 실패");
      } else {
        const failures = await checkReading(browser, base, contrast);
        await checkTheme(browser, base);
        assert.deepEqual(failures, []);
      }
    } finally {
      await browser.close();
    }
  } finally {
    await site.close();
  }
}
