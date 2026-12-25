import assert from "node:assert/strict";
import { mkdir, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { demoKits, hasRegistry } from "../../scripts/renderers.mjs";
import pkg from "../../package.json" with { type: "json" };
import { copyBoth, runCopied } from "./site-copy.e2e.mjs";
import { chooseDemo, chooseMode, demoChip, demoDialog, inspectCode } from "./site-runtimes.e2e.mjs";

// 문서의 설치 명령은 지금 판을 적는다 — 판을 올리고 글을 빠뜨리면 여기서 걸린다
const packageSpec = `kokotable@${pkg.version}`;
// 기다리는 한도(ms) — 뜻은 site-theme.e2e.mjs 와 같다
const expect = createRequire(import.meta.url)("playwright/test").expect.configure({ timeout: Number(process.env.KOKO_SITE_WAIT) || 5000 });
// 누르기와 느린 답은 12초까지 기다리되, 맥이 바쁘면 KOKO_SITE_WAIT 를 따른다
const PATIENT = Math.max(12000, Number(process.env.KOKO_SITE_WAIT) || 0);
const role = (root, type, name) => root.getByRole(type, { name, exact: true });
const button = (root, name) => role(root, "button", name);
const orders = (root) => root.getByRole("cell", { name: /^ORD-/ });
const dimensions = (width) => ({ width, height: width === 390 ? 844 : 1080 });
const api = process.env.VITE_DEMO_API;
const clipboard = (page) => page.evaluate(() => navigator.clipboard.readText());
const isQuery = (r) => r.method() === "POST" && r.url().startsWith(`${api}/orders/query`);
const long = "  <tag>& ' \" " + "가나다".repeat(1500) + "\n\n    끝";
const fixture = `# 코드 복사\n\n~~~unknown\n${long}\n~~~\n\n~~~\n~~~\n\n~~~bash\n# 실행\nFOO=1 npm i --dry-run && echo "$HOME"\n~~~`;

// 시험용 주소에서만 빈 펜스와 긴 특수 문자를 실제 문서 렌더러에 통과시킨다.
export const codeFixtures = {
  name: "docs-copy-fixture",
  enforce: "pre",
  transform(code, id) {
    if (id.endsWith("/demo-site/src/docsData.ts")) {
      return `${code}\nloaders.set("copy-fixture", async () => ${JSON.stringify(fixture)});`;
    }
  },
};

const publicPages = 94;
// 목록에는 글 94편과 맨 위 '개요'(첫 화면)가 있다
const navEntries = publicPages + 1;

async function shot(page, name, focus) {
  if (!process.env.KOKO_SHOTS) return;
  const dir = process.env.KOKO_SHOTS;
  await mkdir(dir, { recursive: true });
  if (focus) await focus.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const path = join(dir, `${name}-${page.viewportSize().width}.png`);
  await page.screenshot({ path, animations: "disabled" });
  console.log("SHOT", path);
}

async function fits(page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert(width <= page.viewportSize().width, `${page.url()} · 문서 폭 ${width}px`);
}

async function allDocs(page, base) {
  const files = (await readdir("demo-site/docs", { recursive: true })).filter((file) => file.endsWith(".md"));
  let count = 0;
  const broken = [];
  const visited = new Set();
  for (const md of files) {
    const slug = md.slice(0, -3);
    await page.goto(`${base}#/docs/${slug}`);
    await page.locator(`.docs-source a[href$="/demo-site/docs/${md}"]`).waitFor();
    if (slug === "guides/shadcn") {
      const pictures = page.locator(".doc-body img.doc-img");
      await expect(pictures).toHaveCount(2);
      await pictures.evaluateAll((images) => Promise.all(images.map((image) => {
        image.loading = "eager";
        return image.decode();
      })));
    }
    await page.setViewportSize(dimensions(1920));
    const sidebar = page.locator(".docs-side .docs-page");
    await expect(sidebar).toHaveCount(navEntries);
    const current = page.locator('.docs-side .docs-page[aria-current="page"]');
    await expect(current).toHaveCount(1);
    visited.add(await page.locator(".docs-crumb:visible").innerText());
    await expect(page.locator(".ex-pagetabs")).toHaveCount(0);
    for (const width of [1920, 390]) {
      if (page.viewportSize().width !== width) await page.setViewportSize(dimensions(width));
      for (const colorScheme of ["dark", "light"]) {
        await page.emulateMedia({ colorScheme });
        const report = await page.evaluate(async () => {
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const article = document.querySelector("article.prose");
          const blocks = [...article.querySelectorAll(".code-block:not(.ex *)")];
          const problems = [];
          if (document.documentElement.scrollWidth > innerWidth) {
            const overflow = [...document.querySelectorAll("body *")].find((el) => {
              if (el.getBoundingClientRect().right <= innerWidth) return false;
              for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
                if (getComputedStyle(parent).overflowX !== "visible") return false;
              }
              return true;
            });
            problems.push(`가로 넘침 ${document.documentElement.scrollWidth}px · ${overflow?.outerHTML.slice(0, 90)}`);
          }
          if (article.clientWidth < innerWidth - (innerWidth > 1600 ? 350 : 50)) problems.push(`본문 폭 ${article.clientWidth}px`);
          if (!article.querySelector("h1, h2")) problems.push("제목 없음");
          for (const block of blocks) {
            const copy = block.querySelector("button.ex-copy");
            const pre = block.querySelector("pre");
            if (!copy || !copy.offsetWidth || copy.tabIndex < 0 || !pre || !block.querySelector(".code-label")) {
              problems.push("코드 머리 또는 복사 버튼 누락");
              break;
            }
            if (innerWidth < 500 && pre.scrollWidth > pre.clientWidth + 1) {
              problems.push(`코드 줄 넘침 ${pre.scrollWidth} / ${pre.clientWidth} · ${pre.textContent.slice(0, 30)}`);
              break;
            }
          }
          return { blocks: blocks.length, problems };
        });
        if (colorScheme === "light" && width === 1920) count += report.blocks;
        if (report.problems.length) broken.push({ slug, width, colorScheme, problems: report.problems });
      }
    }
  }
  console.log(`문서 ${files.length}쪽 · 본문 코드 ${count}개 · 1920/390px × 밝게/어둡게`);
  assert.equal(visited.size, publicPages);
  assert.equal(visited.size, files.length, "같은 제목으로 표시되거나 목록에 없는 글이 있습니다.");
  if (broken.length) console.error("LAYOUT", JSON.stringify(broken.slice(0, 5)), broken.length);
  assert.deepEqual(broken, []);
}

async function copyBlock(page, block) {
  const copy = button(block, "코드 복사");
  await copy.focus();
  await page.keyboard.press("Enter");
  await expect(block.getByRole("status")).toHaveText("코드를 복사했습니다.");
  return clipboard(page);
}

async function refused(page, block) {
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new DOMException("거부", "NotAllowedError")); });
  await button(block, "코드 복사").press("Space");
  await expect(block.getByRole("status")).toContainText("복사하지 못했습니다");
  assert(await block.evaluate((el) => el.querySelector("pre").contains(window.getSelection().anchorNode)));
  await page.evaluate(() => { delete navigator.clipboard.writeText; });
}

async function codeAndSearch(page, base, contrast) {
  await page.goto(base);
  const terminal = page.locator(".hero-install .code-block").first();
  const command = `npm i ${packageSpec} @tanstack/react-table@8`;
  assert.equal(await copyBlock(page, terminal), command);
  await shot(page, "home", terminal);
  await refused(page, terminal);
  const app = page.locator(".app-code");
  await expect(app.getByRole("tab")).toHaveCount(0);
  const deps = await copyBlock(page, page.locator(".app-install .code-block").first());
  assert(deps.startsWith(command + " "));
  const code = await copyBlock(page, app.locator(".code-block"));
  for (const part of ["function getRows", "defineColumns<OrderRow>", "useKokoTable({", "<KokoProvider", "export default function App()", JSON.stringify(api)]) {
    assert(code.includes(part), part);
  }
  assert.doesNotMatch(code, /OrdersPage|_shared|ExampleProps|from ["']\./);
  if (code.includes("kokotable/renderers/mui")) {
    assert(deps.includes("@mui/material@7") && deps.includes("@emotion/styled@11"));
    assert(code.includes('import "kokotable/styles.css"'));
  }
  if (process.env.KOKO_COPY_PACKAGE && page.viewportSize().width === 1920) {
    await runCopied(page.context().browser(), { Landing: [code] }, undefined, {}, deps);
  }
  await role(page, "navigation", "바로 가기").locator('a[href$="#/docs/getting-started"]').press("Enter");
  const install = page.locator('article .code-block[data-language="bash"]').first();
  assert.equal(await copyBlock(page, install), command);
  await expect(page.locator(".docs-notice")).toHaveCount(0);
  await expect(install.locator(".code-label")).toBeHidden();
  await expect(install.locator(".token.function").first()).toHaveText("npm");
  await shot(page, "install", install);
  await refused(page, install);
  const tsx = page.locator('article .code-block[data-language="tsx"]').first();
  await expect(tsx.locator(".ex-ln").first()).toHaveText("1");
  await expect(tsx.locator(".token.keyword").first()).toBeVisible();
  for (const target of [button(install, "코드 복사"), tsx.locator(".ex-ln").first(), tsx.locator(".token.keyword").first()]) {
    assert.equal(await target.evaluate(contrast), "dark");
  }
  await page.goto(`${base}#/docs/getting-started`);
  const first = page.locator('article .code-block[data-language="tsx"]').filter({ hasText: "OrdersPage" }).first();
  assert.match(await copyBlock(page, first), /defineColumns<Order>[\s\S]*useKokoTable\(\{ rows: ORDERS, columns \}\)[\s\S]*<KokoTable table=\{table\}/);
  await page.goto(`${base}#/docs/copy-fixture`);
  const blocks = page.locator("article .code-block");
  await expect(blocks).toHaveCount(3);
  await expect(blocks.first()).toHaveAttribute("data-language", "plain");
  await expect(blocks.first().locator("tag")).toHaveCount(0);
  assert.equal(await copyBlock(page, blocks.first()), long);
  assert.equal(await copyBlock(page, blocks.nth(1)), "");
  for (const kind of ["comment", "operator", "variable"]) {
    await expect(blocks.last().locator(`.token.${kind}`).first()).toBeVisible();
  }
  await fits(page);
  await page.keyboard.press("/");
  const dialog = role(page, "dialog", "문서 찾기");
  const search = role(dialog, "combobox", "찾을 말");
  const results = dialog.getByRole("option");
  const selected = dialog.getByRole("option", { selected: true });
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(results.first()).toBeVisible();
  await search.fill("그룹핑");
  await expect(dialog.locator(".search-results mark").first()).toHaveText("그룹핑");
  await search.dispatchEvent("compositionstart");
  await search.press("Enter");
  await expect(dialog).toBeVisible();
  await search.dispatchEvent("compositionend");
  await search.press("ArrowDown");
  await expect(results.nth(1)).toHaveAttribute("aria-selected", "true");
  await search.press("ArrowUp");
  await expect(search).toHaveAttribute("aria-activedescendant", await results.first().getAttribute("id"));
  await search.fill("없는검색어".repeat(200));
  await expect(dialog.getByRole("status")).toContainText("검색 결과가 없습니다.");
  await expect(results).toHaveCount(0);
  await search.press("Enter");
  await expect(dialog).toBeVisible();
  await button(dialog, "초기화").press("Space");
  await expect(search).toHaveValue("");
  await search.press("Escape");
  await expect(dialog).toBeHidden();

  const opener = button(page, "문서 찾기");
  await opener.focus();
  await page.keyboard.press("Control+k");
  await expect(search).toBeFocused();
  const category = role(dialog, "group", "분류").getByRole("button", { name: /^API\s+\d+$/ });
  const scope = role(dialog, "group", "글").getByRole("button", { name: /^kokotable\s+\d+$/ });
  await search.fill("useKokoTable");
  await category.press("Enter");
  await scope.press("Space");
  await expect(selected.locator(".search-title")).toHaveText("useKokoTable");
  await search.press("Enter");
  await expect(page).toHaveURL(/#\/docs\/api-kokotable#usekokotable$/);
  const heading = page.locator("#usekokotable");
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  const back = button(page, "검색 결과로 돌아가기");
  await back.press("Enter");
  await expect(search).toHaveValue("useKokoTable");
  for (const filter of [scope, category]) await expect(filter).toHaveAttribute("aria-pressed", "true");
  await search.press("Escape");
  await expect(back).toBeFocused();
  await page.reload();
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await page.goBack();
  await expect(blocks).toHaveCount(3);
  await page.goForward();
  await expect(heading).toBeFocused();
  await opener.press("Enter");
  await search.fill("defineColumns");
  await category.press("Space");
  await scope.press("Enter");
  await results.filter({ has: page.locator(".search-title", { hasText: /^defineColumns$/ }) }).click();
  await expect(page).toHaveURL(/#\/docs\/api-kokotable#definecolumns$/);
  await expect(page.locator("#definecolumns")).toBeFocused();
  await expect(page.locator("#definecolumns")).toBeInViewport();
  const apiDemo = role(page, "region", "defineColumns");
  const open = button(apiDemo, "defineColumns 예제 열기");
  await expect(apiDemo.locator(".ld-example")).toHaveCount(0);
  await open.press("Enter");
  const rows = role(apiDemo, "textbox", "행 JSON");
  await rows.fill("[]");
  await button(apiDemo, "표에 적용").press("Enter");
  await expect(apiDemo).toContainText("행이 없습니다");
  await button(apiDemo, "API로 돌아가기").press("Enter");
  await expect(open).toBeFocused();
  await expect(rows).toBeHidden();
  await open.press("Space");
  await expect(rows).toHaveValue("[]");
  await button(apiDemo, "defineColumns 예제 접기").press("Space");
  await expect(open).toBeFocused();
}

async function navigate(page, base) {
  await page.goto(base);
  await expect(page.locator(".library-docs .nav")).toHaveCount(1);
  await expect(button(page, "문서 찾기")).toHaveCount(1);
  const menu = button(page, "문서 목록");
  const nav = role(page, "navigation", "문서 목록");
  if (page.viewportSize().width === 390) await menu.press("Enter");
  await button(nav, "시작하기").press("Enter");
  await expect(page).toHaveURL(/#\/docs\/getting-started$/);
  const pager = role(page, "navigation", "이전 · 다음 문서");
  await expect(pager).toHaveCount(1);
  await pager.getByRole("button", { name: /다음.*내 데이터로 표 만들기/ }).press("Enter");
  await expect(page).toHaveURL(/#\/docs\/examples\/own-data$/);
  await pager.getByRole("button", { name: /이전.*시작하기/ }).press("Space");
  await expect(page).toHaveURL(/#\/docs\/getting-started$/);
  await page.locator(".nav .brand").press("Enter");
  await expect(page.locator(".hero-install")).toBeVisible();
  await expect(page.locator(".hero-install-note")).toContainText("설치와 의존성");
  // 비공개 저장소의 CI 배지는 공개 사이트에서 늘 깨진다
  await expect(page.locator('.badges img[alt="ci"]')).toHaveCount(0);
  await expect(page.locator(".hero-install-note").getByRole("link")).toHaveAttribute("href", /#\/docs\/install$/);
  await expect(page.locator("#copy-demo .app-install")).toContainText("src/App.tsx");
  await expect(page.locator('.docs-page[aria-current="page"]').first()).toHaveText("개요");
  // '개요'는 찾기 창의 '모든 글'과 다른 글이다 — id 를 ""로 두면 두 단추가 겹쳐 '개요'를 눌러도 전체가 골랐다
  await page.keyboard.press("/");
  const finder = role(page, "dialog", "문서 찾기");
  const scopes = role(finder, "group", "글");
  await scopes.getByRole("button", { name: /^개요\s+\d+$/ }).press("Enter");
  await expect(scopes.getByRole("button", { pressed: true })).toHaveText([/^개요\s+1$/]);
  await expect(finder.getByRole("option")).toHaveCount(1);
  await role(finder, "combobox", "찾을 말").press("Enter");
  await expect(finder).toBeHidden();
  await expect(page.locator(".hero-install")).toBeVisible();
  await page.goBack();
  await expect(pager).toHaveCount(1);
  await page.goto(`${base}#/docs/api#kokotable`);
  await expect(page.locator("#kokotable")).toBeFocused();
  await page.goto(`${base}#/docs/guides/grouping-pivot#example-aggregation-sum-avg`);
  await expect(page.locator("#example-aggregation-sum-avg")).toBeFocused();
  await role(page, "link", "채널별 집계 예제").press("Enter");
  await expect(page).toHaveURL(/#\/docs\/guides\/aggregation#example-aggregation-sum-avg$/);
  await expect(page.locator("#example-aggregation-sum-avg")).toBeFocused();
  await page.goBack();
  await expect(role(page, "link", "채널별 집계 예제")).toBeFocused();
  await page.goto(`${base}#/docs/guides/grouping-pivot#example-pivot-channel-quarter`);
  await expect(page.locator("#example-pivot-channel-quarter")).toBeFocused();
  await role(page, "link", "채널 × 분기 피벗 예제").press("Enter");
  await expect(page).toHaveURL(/#\/docs\/guides\/pivot#example-pivot-channel-quarter$/);
  await expect(page.locator("#example-pivot-channel-quarter")).toBeFocused();
  await page.goto(`${base}#/docs/README`);
  await page.reload();
  const overview = page.locator(".doc-body");
  await expect(overview).toContainText(/TableRequest.*fuzzy.*betweenInclusive.*시작하기/s);
  await expect(overview.locator("nav.learning-steps")).toHaveCount(0);
  const demo = overview.locator("#example-filters-structured-relation-items");
  await expect(demo).toHaveCount(1);
  await demo.scrollIntoViewIfNeeded();
  const condition = demo.locator('[data-option="headphones"] input');
  await expect(orders(demo).first()).toBeVisible();
  await condition.press("Space");
  await expect(condition).toBeChecked();
  await role(demo, "tab", "요청").click();
  await expect(demo.getByRole("tabpanel")).toContainText("이어폰");
  await expect(overview).not.toContainText(/\bERP\b|kokotable\/erp|개발판|배포판/);
  await page.goto(`${base}#/docs/README#${encodeURIComponent("묶고-요약하기")}`);
  await expect(page).toHaveURL(/#\/docs\/guides\/grouping-pivot$/);
  await expect(page.locator(".doc-body h1").first()).toBeFocused();
  await page.keyboard.press("/");
  const dialog = role(page, "dialog", "문서 찾기");
  const search = role(dialog, "combobox", "찾을 말");
  for (const term of ["ERP", "CommonCodeLookup", "scheduleContains", "scheduleOverlaps"]) {
    await search.fill(term);
    await expect(dialog.getByRole("status")).toContainText("검색 결과가 없습니다.");
    await expect(dialog.getByRole("option")).toHaveCount(0);
  }
  // 비슷한 이름의 일반 열 헬퍼는 오타 검색에 걸릴 수 있다.
  await search.fill("createErpColumnHelper");
  await expect(dialog.getByRole("option").filter({ hasText: /createErpColumnHelper|kokotable\/erp/i })).toHaveCount(0);
  await search.fill("내 데이터로 표 만들기");
  await role(dialog, "group", "분류").getByRole("button", { name: /^예제\s+\d+$/ }).press("Enter");
  await role(dialog, "group", "글").getByRole("button", { name: /^내 데이터로 표 만들기\s+\d+$/ }).press("Space");
  await expect(dialog.getByRole("option", { selected: true })).toContainText("내 데이터로 표 만들기");
  await search.press("Enter");
  await expect(page).toHaveURL(/#\/docs\/examples\/own-data(?:#.*)?$/);
  await expect(page.locator(".docs-crumb:visible")).toContainText("처음 읽는 글");
  await page.goto(`${base}#/docs/__proto__`);
  await expect(page.locator("article")).toContainText("문서를 찾을 수 없습니다");
}

async function learning(page, base) {
  const starts = [
    ["guides/data-modes", "개념"], ["guides/filters", "찾기 · 필터 · 정렬"], ["guides/grouping-pivot", "그룹 · 집계"],
    ["column-definition", "개념"], ["guides/editing", "편집 · 내보내기 · 상태"],
  ];
  const steps = page.locator("nav.learning-steps");
  const pager = role(page, "navigation", "이전 · 다음 문서");
  const position = page.locator(".docs-crumb:visible");
  const next = () => pager.getByRole("button", { name: /다음/ }).press("Enter");
  const check = async (slug, group) => {
    await expect.poll(() => new URL(page.url()).hash).toBe("#/docs/" + slug);
    await expect(position).toContainText(group);
    // 길 안내는 바로 바뀌고 글은 받은 뒤에 온다. 그 사이에는 앞 글의 제목에 초점이 남아 있다
    await expect(page.locator("[aria-busy]")).toHaveCount(0);
    await expect(page.locator(".doc-body h1").first()).toBeFocused();
    await fits(page);
  };
  const enter = async (slug, group) => {
    await page.goto(base + "#/docs/getting-started#첫-표-만들기");
    await steps.locator('a[href="#/docs/' + slug + '"]').first().press("Enter");
    await check(slug, group);
  };
  const open = async (slug, group) => {
    await page.goto(base + "#/docs/" + slug);
    await check(slug, group);
  };
  const example = async (name) => {
    const root = page.locator("#example-" + name);
    await root.scrollIntoViewIfNeeded();
    return root;
  };

  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    for (const [slug, group] of starts) await enter(slug, group);
    for (const [slug, group, previous] of [
      ["concepts", "개념", "troubleshooting"],
      ["column-definition", "개념", "concepts"],
      ["guides/data-modes", "개념", "column-definition"],
      ["guides/client-mode", "조회 방식", "client-server-parity"],
      ["examples/basic", "조회 방식", "guides/client-mode"],
      ["guides/server-quickstart", "조회 방식", "examples/basic"],
      ["guides/filters", "찾기 · 필터 · 정렬", "examples/virtualized"],
      ["guides/grouping-pivot", "그룹 · 집계", "guides/sorting"],
      ["guides/pivot", "피벗", "guides/aggregation"],
      ["cell-definition", "열 · 셀 · 행", "examples/pivot"],
      ["guides/rows", "열 · 셀 · 행", "guides/formula-columns"],
      ["guides/editing", "편집 · 내보내기 · 상태", "guides/rows"],
      ["guides/screens", "화면 · 키트 · 테마", "guides/addons"],
      ["guides/headless", "화면 · 키트 · 테마", "customization"],
      ["examples/minimal", "예제", "guides/headless"],
      ["backend-contract", "백엔드", "examples/sll"],
      ["guides/backend-modules", "백엔드", "backend-contract"],
      ["server/examples/minimal/README", "백엔드", "guides/backend-modules"],
      ["server/README", "백엔드", "server/examples/minimal/README"],
      ["guides/backend-python-api", "백엔드", "server/README"],
      ["guides/backend-node", "백엔드", "guides/backend-python-api"],
      ["guides/backend-rust", "백엔드", "guides/backend-node-api"],
      ["guides/backend-java", "백엔드", "guides/backend-rust-api"],
      ["graphql", "백엔드", "guides/backend-java-api"],
      ["server/docs/preset-api", "백엔드", "graphql"],
      ["guides/conformance", "백엔드", "server/docs/preset-api"],
      ["api", "API 참조", "guides/conformance"],
    ]) {
      await page.goto(base + "#/docs/" + slug);
      await check(slug, group);
      await pager.getByRole("button", { name: /이전/ }).press("Space");
      await expect.poll(() => new URL(page.url()).hash).toBe("#/docs/" + previous);
      // 글은 여는 대로 받는다 — 앞 글이 뜬 뒤에 넘겨야 돌아온 글의 제목으로 초점이 간다
      await expect(page.locator("[aria-busy]")).toHaveCount(0);
      await expect(page.locator(".doc-body h1").first()).toBeFocused();
      await next();
      await check(slug, group);
    }

    const menu = button(page, "문서 목록");
    const drawer = page.viewportSize().width === 390;
    const list = role(page, "navigation", "문서 목록");
    if (!drawer) {
      await page.goto(base + "#/docs/README");
      await expect(list.locator('[aria-current="page"]')).toHaveText("개발 이유");
      await menu.press("Space");
      await expect(list).toBeHidden();
    }
    await page.goto(base + "#/docs/examples/advanced");
    await check("examples/advanced", "예제");
    await menu.press("Enter");
    if (drawer) {
      // 서랍은 왼쪽에서 밀려 들어온다 — 열자마자는 화면 밖에서 시작해 제자리로 온다
      const left = () => page.locator("dialog.docs-drawer").evaluate((el) => Math.round(el.getBoundingClientRect().left));
      assert((await left()) < 0, "서랍이 밀려 들어오지 않고 바로 나타났다");
      await expect.poll(left).toBe(0);
    }
    await expect(list.locator(".docs-page")).toHaveCount(navEntries);
    const pages = await list.locator(".docs-page").allTextContents();
    const contract = pages.indexOf("백엔드 고르기와 계약");
    assert.deepEqual(pages.slice(contract, contract + 14), [
      "백엔드 고르기와 계약", "백엔드 모듈이 하는 일", "가장 작은 백엔드", "Python 백엔드", "Python 백엔드 API", "Node 백엔드", "Node 백엔드 API",
      "Rust 백엔드", "Rust 백엔드 API", "Java 백엔드", "Java 백엔드 API",
      "GraphQL로 붙이기", "서버에 프리셋 저장하기", "공통 시험 묶음",
    ]);
    const active = list.locator('.docs-page[aria-current="page"]');
    await expect(active).toHaveText("고급 예제");
    await expect(active).toBeInViewport();
    if (drawer) {
      await page.keyboard.press("Escape");
      await expect(menu).toBeFocused();
      await page.setViewportSize(dimensions(1920));
      await expect(active).toBeInViewport();
      await page.setViewportSize(dimensions(390));
    }
    await next();
    await check("examples/seoul", "예제");

    await open("examples/own-data", "처음 읽는 글");
    const own = await example("quick-own-data");
    await role(own, "textbox", "행 JSON").fill('[{"order_no":"ORD-1234","amount":2300}]');
    await button(own, "표에 적용").press("Enter");
    await expect(orders(own)).toHaveText(["ORD-1234"]);
    const columns = page.locator('.doc-body a[href="#/docs/column-definition"]').first();
    await columns.press("Enter");
    await check("column-definition", "개념");
    await page.goBack();
    await expect(page).toHaveURL(/#\/docs\/examples\/own-data$/);
    await expect(columns).toBeFocused();
    await expect(columns).toBeInViewport();
    await expect(position).toContainText("처음 읽는 글");
    await page.goForward();
    await check("column-definition", "개념");
    await page.reload();
    await check("column-definition", "개념");

    await open("guides/server-mode", "조회 방식");
    const server = await example("server-mode-request");
    await expect(orders(server).first()).toBeVisible();
    await role(server, "tab", "요청").click();
    await expect(server.getByRole("tabpanel")).toContainText("pageSize");
    await role(server, "tab", "SQL").click();
    await expect(server.getByRole("tabpanel")).toContainText(/SELECT/i);

    await open("guides/filters-number", "찾기 · 필터 · 정렬");
    const range = await example("filters-number-between-inclusive");
    await expect(orders(range).first()).toBeVisible();
    await role(range, "tab", "요청").click();
    await expect(range.getByRole("tabpanel")).toContainText(/100000[\s\S]*500000/);
    await expect(range.getByRole("tabpanel")).toContainText("betweenInclusive");

    await open("examples/grouping", "그룹 · 집계");
    const group = await example("quick-grouping");
    await button(group.locator('[data-option="groupBy"]'), "채널").click();
    const store = group.getByRole("row").filter({ hasText: "매장" }).first();
    await button(store, "이 그룹 펼치기").press("Enter");
    await expect(orders(group).first()).toBeVisible();
    await next();
    await check("guides/aggregation", "그룹 · 집계");

    await open("guides/pivot", "피벗");
    const pivot = await example("pivot-channel-quarter");
    await chooseMode(page, "client");
    await orders(pivot).first().waitFor({ timeout: 30000 });
    const table = pivot.getByRole("table").filter({ hasText: "채널 \\ 분기" });
    await expect(table).toContainText("매장");
    await button(pivot.locator('[data-option="period"]'), "월").click();
    await expect(pivot.locator(".ex-live")).toContainText("채널 \\ 월");
    await chooseMode(page, "server");
    console.log("다음 읽을 글 다섯과 실습 통과", page.viewportSize().width, colorScheme);
  }
}

async function showFilters(root) {
  const toggle = button(root, "필터 펼치기").first();
  if (await toggle.isVisible()) await toggle.click();
}

export async function rendererGuides(page, base) {
  const topics = ["소개 및 설치", "기본 사용법", "컴포넌트", "스타일과 테마", "커스터마이징", "API Reference", "실습 예제"];
  const list = role(page, "navigation", "문서 목록");
  const guides = {};
  let firstOrder, sharedStyle;
  for (const [index, kit] of demoKits.entries()) {
    await page.goto(`${base}?mode=client&renderer=${kit}#/docs/guides/${kit}`);
    const headings = page.locator(".doc-body h2[id]");
    await expect(headings).toHaveCount(topics.length);
    assert.deepEqual(await headings.evaluateAll((items) => items.map((h) => h.textContent.replace(/^#/, "").trim())), topics);
    const install = page.locator('.doc-body .code-block[data-language="bash"]').filter({ hasText: "npm i kokotable@" }).first();
    const copied = await copyBlock(page, install);
    assert(copied.includes(`npm i ${packageSpec} @tanstack/react-table@8`), copied);
    if (kit === "shadcn") {
      const cli = page.locator('.doc-body .code-block[data-language="bash"]').filter({ hasText: "npx shadcn@4.24.1 add" }).first();
      const commands = await copyBlock(page, cli);
      assert(commands.includes("https://kokotu0.github.io/kokotable/r/koko-renderer.json"));
      assert(commands.includes(`npm i ${packageSpec} @tanstack/react-table@8`));
    }
    guides[kit] = {};
    for (const component of ["Orders", "HighlightedOrders", "CustomOrders"]) {
      const block = page.locator(".doc-body .code-block").filter({ hasText: "src/" + component + ".tsx" }).first();
      guides[kit][component] = await copyBlock(page, block);
      assert.equal(guides[kit][component],
        guides[demoKits[0]][component].replaceAll("kokotable/renderers/" + demoKits[0], "kokotable/renderers/" + kit)
          .replaceAll(demoKits[0] + "Renderer", kit + "Renderer"),
        kit + " " + component + " 예제는 모듈 · 렌더러 이름만 다릅니다.");
    }
    await expect(list.locator('.docs-page[aria-current="page"]')).toHaveText(new RegExp(" 화면$"));
    await page.goto(`${base}?mode=client&renderer=${kit}#/docs/guides/${kit}#스타일과-테마`);
    await expect(page.locator("h2#스타일과-테마")).toBeInViewport();
    const style = page.locator(".doc-body .code-block").filter({ hasText: "const styles: RendererStyles" }).first();
    const snippet = await copyBlock(page, style);
    assert.match(snippet, /row:/);
    sharedStyle ??= snippet;
    assert.equal(snippet, sharedStyle);
    await shot(page, kit, style);
    await page.goto(`${base}?mode=client&renderer=${kit}#/docs/guides/${kit}#실습-예제`);
    const root = page.locator("#example-quick-basic");
    const cells = orders(root);
    // 데모 서버가 전체 주문을 처음 만들 때는 오래 걸린다(그 뒤로는 기억해 둔 것을 낸다)
    await cells.nth(1).waitFor({ timeout: Math.max(30000, 3 * (Number(process.env.KOKO_SITE_WAIT) || 0)) });
    firstOrder ??= await cells.first().textContent();
    await expect(cells.first()).toHaveText(firstOrder);
    await showFilters(root);
    const input = root.locator(".ex-live").getByRole("textbox").first();
    await input.fill("없는번호".repeat(200));
    await expect(cells).toHaveCount(0);
    await input.press("ControlOrMeta+z");
    await expect(cells.first()).toHaveText(firstOrder);
    await input.fill(firstOrder);
    await expect(cells).toHaveText([firstOrder]);
    await input.fill("");
    await expect(cells.nth(1)).toBeVisible();
    const [source] = await copyBoth(page, root);
    assert(source.includes("<KokoTable"));
    assert(source.includes("kokotable/renderers/" + kit));
    if (kit === "shadcn" && hasRegistry) {
      // 안내서의 레지스트리 경로 표대로 바꾼다
      guides.cli = Object.fromEntries(Object.entries(guides.shadcn).map(([name, code]) => [name, code
        .replaceAll("kokotable/renderers/shadcn", "@/components/kokotable/shadcn-renderer")
        .replaceAll('"kokotable/table"', '"@/components/kokotable"')]));
    }
    await page.reload();
    await expect(cells.first()).toHaveText(firstOrder, { timeout: 30000 });
    await page.goBack();
    await expect(page.locator("h2#스타일과-테마")).toBeInViewport();
  }
  if (process.env.KOKO_COPY_PACKAGE) await runCopied(page.context().browser(), {}, undefined, guides);
}

async function searchMode(page, base) {
  const calls = [];
  page.on("request", (r) => { if (isQuery(r)) calls.push(r.postDataJSON()); });
  for (const mode of ["server", "client"]) {
    for (const renderer of ["mui", "shadcn"]) {
      await page.goto(`${base}?mode=${mode}&renderer=${renderer}#/docs/examples/basic`);
      const root = page.locator("#example-quick-basic");
      const cells = orders(root);
      await cells.nth(1).waitFor();
      // 이미 조회한 조건은 캐시에서 읽을 수 있어 세 번 모두 다른 주문으로 요청 수를 본다.
      const [first, second, third] = await cells.allTextContents();
      const start = calls.length;
      await demoChip(page).press("Enter");
      const auto = role(demoDialog(page), "radio", "자동");
      await expect(auto).toBeChecked();
      await auto.press("ArrowRight");
      await expect(role(demoDialog(page), "radio", "검색 버튼")).toBeChecked();
      await page.keyboard.press("Escape");
      await showFilters(root);
      const input = root.locator(".ex-live").getByRole("textbox").first();
      const submit = button(root, "검색");
      await input.fill(first);
      // 자동 적용의 기본 대기 시간보다 길게 기다린 후에도 검색 전이면 요청과 결과가 같다.
      await page.waitForTimeout(650);
      assert.equal(calls.length, start);
      await expect(cells.nth(1)).toHaveText(second);
      // 검색 단추 방식에서도 입력칸의 Enter 는 검색 단추와 같이 초안을 조회한다
      await (mode === "server" ? input : submit).press("Enter");
      await expect(cells).toHaveText([first]);
      await role(root, "tab", "요청").click();
      await expect(root.getByRole("tabpanel")).toContainText(first);
      await button(root, "예제 실행").click();
      await input.fill(second);
      await chooseDemo(page, "필터 적용", "자동");
      await expect(cells).toHaveText([second]);
      await input.fill(third);
      await expect(cells).toHaveText([third]);
      await page.waitForTimeout(500);
      const expected = mode === "server" ? [first, second, third] : [];
      assert.deepEqual(calls.slice(start).map((r) => r.columnFilters.find((f) => f.id === "order_no")?.value), expected);
      await role(root, "tab", "요청").click();
      await expect(root.getByRole("tabpanel")).toContainText(third);
      await role(root, "tab", "SQL").click();
      await expect(root.getByRole("tabpanel")).toContainText(mode === "server" ? /SELECT/i : /SQL 을 쓰지 않습니다/);
      await role(root, "tab", "응답").click();
      await expect(root.getByRole("tabpanel")).toContainText(mode === "server" ? third : "/orders/all");
      await role(root, "tab", "데이터 모델").click();
      await expect(root.getByRole("tabpanel")).toContainText("orders 앞 5행 (DB)");
      await role(root, "tab", "서버 코드").click();
      await expect(root.getByRole("tabpanel")).toContainText("orders = TableQuery(");
      await role(root, "tab", "예제 파일 원본").click();
      await expect(root.getByRole("tabpanel")).toContainText("ExampleMeta");
      await inspectCode(root, async (code) => {
        await expect(code).toContainText(/apply:\s*"instant"/);
        await root.locator('[data-option="pageSize"]').getByText("20", { exact: true }).click();
        await expect(code.locator(".ex-line-changed").filter({ hasText: "20" }).first()).toBeAttached();
      });
      await role(root, "tab", "예제 파일 원본").click();
      await expect(root.getByRole("tabpanel")).toContainText("ExampleMeta");
      await button(root, "예제 실행").click();
      await expect(cells).toHaveText([third]);
      await fits(page);
      console.log(`필터 적용 · ${renderer} · ${mode} · ${page.viewportSize().width}px`);
    }
  }
}

async function immediate(page, base) {
  const calls = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().startsWith(api)) calls.push(r.postDataJSON());
  });
  await page.goto(`${base}?demoSearch=button#/docs/guides/filters#example-filters-apply-timing`);
  const timing = page.locator("#example-filters-apply-timing");
  await orders(timing).first().waitFor();
  await showFilters(timing);
  await expect(timing.locator('[data-option="channelImmediate"] input')).toBeDisabled();
  const customer = role(timing, "textbox", "고객");
  await customer.fill("김");
  const sent = (value) => calls.filter((r) => r.columnFilters?.some((f) => f.value === value));
  await page.waitForTimeout(750);
  assert.equal(sent("김").length, 0);
  await button(timing, "검색").click();
  await expect.poll(() => sent("김").length).toBe(1);
  await chooseDemo(page, "필터 적용", "자동");
  await customer.fill("이");
  await expect.poll(() => sent("이").length).toBe(1);
  assert.equal(sent("김").length, 1);

  await page.goto(`${base}?demoSearch=button#/docs/guides/filters-cascade#example-filters-cascade-category-product`);
  const cascade = page.locator("#example-filters-cascade-category-product");
  await cascade.getByRole("cell").first().waitFor();
  await showFilters(cascade);
  await expect(cascade.locator('[data-option="categoryImmediate"] input')).toBeDisabled();
  const queries = () => calls.filter((r) => r.columnFilters?.some((f) => f.id === "category"));
  const before = queries().length;
  await button(cascade, "분류").first().click();
  await page.getByRole("listbox", { name: "분류" }).getByRole("option").first().click();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(550);
  assert.equal(queries().length, before);
  await button(cascade, "검색").click();
  await expect.poll(() => queries().length).toBe(before + 1);
}

export async function ownData(page, base) {
  const leaked = [];
  const marker = "ONLY_HERE_7822";
  const copies = {};
  page.on("request", (r) => {
    if (r.url().startsWith(api) || r.url().includes(marker) || r.postData()?.includes(marker)) leaked.push(r.url());
  });
  for (const [mode, kit] of [["server", demoKits[0]], ["client", demoKits[1] ?? demoKits[0]]]) {
    const settings = "mode=" + mode + "&renderer=" + kit;
    await page.goto(`${base}?${settings}#/docs/examples/own-data`);
    const root = page.locator(".own-data");
    const fields = role(root, "textbox", "열 JSON");
    const rows = role(root, "textbox", "행 JSON");
    const apply = () => button(root, "표에 적용").press("Enter");
    const restore = async () => {
      await expect(demoDialog(page)).toBeHidden();
      await button(root, "예시 복원").press("Space");
    };
    const sample = orders(root);
    await expect(sample).toHaveCount(2, { timeout: PATIENT });
    const json = JSON.stringify([{ key: "label", header: "거래처", type: "text" }, { key: "price", header: "결제액", type: "number" }]);
    const initial = await rows.inputValue();
    await rows.press("ControlOrMeta+a");
    await page.keyboard.insertText("잘못된 자료");
    await rows.press("ControlOrMeta+z");
    await expect(rows).toHaveValue(initial);
    await fields.fill(json);
    const applied = JSON.stringify([{ label: marker, price: 2300 }]);
    await rows.fill(applied);
    await apply();
    const cell = role(root, "cell", marker);
    await expect(cell).toBeVisible();
    await expect(root.getByRole("columnheader").filter({ hasText: "결제액" })).toBeVisible();
    await chooseDemo(page, "필터 적용", "검색 버튼");
    if (mode === "server") await chooseDemo(page, "그룹 더 보기", "20행");
    const renderer = kit + "_" + mode;
    copies[renderer] = await copyBoth(page, root);
    const [source] = copies[renderer];
    await expect(rows).toHaveValue(applied);
    await expect(cell).toBeVisible();
    // 검색 단추는 기본이라 apply 를 적지 않는다
    assert.doesNotMatch(source, /apply:/);
    assert.match(source, /<KokoTable/);
    assert(source.includes("kokotable/renderers/" + kit));
    assert(source.includes(marker) && source.includes("2300") && source.includes("useKokoTable("));
    assert(!source.includes("queryFn"));
    await shot(page, `own-${settings.split("&")[0].slice(5)}`, root.locator(".ex-live"));
    await rows.fill('[{"label":"x","price":"2300"}]');
    await apply();
    await expect(root.getByRole("alert")).toContainText(/1행.*price/);
    await fields.fill(json.replace("label", "__proto__"));
    await apply();
    await expect(root.getByRole("alert")).toContainText("열");
    await expect(cell).toBeVisible();
    assert.equal((await copyBoth(page, root))[0], source);
    await fields.fill(json);
    await rows.fill("[]");
    await apply();
    await expect(root.getByRole("alert")).toHaveCount(0);
    await expect(cell).toHaveCount(0);
    await expect(root).toContainText("행이 없습니다");
    await rows.fill(JSON.stringify([{ label: marker + "가".repeat(500) + "</script>", price: -1 }]));
    await apply();
    await expect(root.getByRole("cell").filter({ hasText: marker })).toHaveCount(1);
    await fits(page);
    await demoChip(page).click();
    await button(demoDialog(page), "설정 링크 복사").click();
    await expect(demoDialog(page)).toContainText("설정 링크를 복사했습니다");
    assert(!(await clipboard(page)).includes(marker));
    await page.keyboard.press("Escape");
    assert(!page.url().includes(marker));
    assert(!await page.evaluate((m) => JSON.stringify([localStorage, sessionStorage]).includes(m), marker));
    await button(root.locator(".ld-example-head"), "초기화").press("Enter");
    await expect(rows).toHaveValue(initial);
    await expect(sample).toHaveCount(2, { timeout: PATIENT });
    for (const key of ["demoSearch", "demoBatch"]) assert(!new URL(page.url()).searchParams.has(key));
    await inspectCode(root, async (code) => {
      await expect(code).toContainText('apply: "instant"');
      await expect(code).not.toContainText(marker);
      await expect(code).toContainText("<KokoTable");
    });
    await rows.fill("");
    await apply();
    await expect(root.getByRole("alert")).toContainText("행 JSON");
    await restore();
    await expect(sample).toHaveCount(2, { timeout: PATIENT });
    await rows.fill("[]");
    await apply();
    await expect(sample).toHaveCount(0);
    await page.reload();
    await expect(sample).toHaveCount(2, { timeout: PATIENT });
    await rows.fill("[]");
    await apply();
    // 예제가 없는 글로 갔다 돌아온다 — 다른 글의 라이브 예제 요청이 이 검사에 섞이지 않게
    await page.goto(`${base}?${settings}#/docs/api`);
    await page.locator('.docs-source a[href$="/demo-site/docs/api.md"]').waitFor();
    await page.goBack();
    await expect(sample).toHaveCount(2, { timeout: PATIENT });
  }
  assert.deepEqual(leaked, []);
  if (page.viewportSize().width === 1920) {
    // 클라이언트 모드의 OrdersPage 는 앱이 rows 를 넘겨야 한다 — 혼자 도는 서버 모드 파일을 가져간다
    await page.goto(`${base}?mode=server#/docs/examples/basic`);
    const example = page.locator("#example-quick-basic");
    await expect(orders(example)).toHaveCount(10);
    await button(example.locator('[data-option="pageSize"]'), "20").press("Space");
    await expect(orders(example)).toHaveCount(20);
    copies.Orders = await copyBoth(page, example);
    assert.match(copies.Orders[0], /pageSize: 20/);
    await button(example.locator(".exf-actions"), "초기화").press("Enter");
    await expect(orders(example)).toHaveCount(10);
    await inspectCode(example, (code) => expect(code).toContainText("pageSize: 10"));
    if (process.env.KOKO_COPY_PACKAGE) await runCopied(page.context().browser(), copies, marker);
    else console.log("복사 파일의 새 앱 실행 생략 · KOKO_COPY_PACKAGE 미지정");
  }
}

async function grouped(page, base) {
  for (const renderer of ["mui", "shadcn"]) {
    // 그룹 열 배치는 데모 설정이 정한다 — 그룹 줄에만 남기면(본문에서 빼기) 잎 행에 그룹 값이 되풀이되지 않는다
    await page.goto(`${base}?renderer=${renderer}&demoGrouped=remove#/docs/guides/aggregation#example-aggregation-sum-avg`);
    const root = page.locator("#example-aggregation-sum-avg");
    const store = root.getByRole("row").filter({ hasText: "매장" }).first();
    await expect(store).toContainText(/314/);
    const total = await store.textContent();
    const details = orders(root);
    const expand = button(store, "이 그룹 펼치기");
    const batch = async (act, offset, limit) => {
      const [response] = await Promise.all([
        page.waitForResponse((r) => isQuery(r.request()) && r.request().postDataJSON().groupExpansion?.path[0]?.value === "매장"),
        act(),
      ]);
      const { groupExpansion, pagination } = response.request().postDataJSON();
      assert.equal(pagination.pageSize, 10);
      assert.equal(groupExpansion.limit, limit);
      assert.equal(groupExpansion.offset, offset);
      assert.equal((await response.json()).data.length, limit);
      await expect(details).toHaveCount(offset + limit);
      await expect(store).toHaveText(total);
    };
    await chooseDemo(page, "그룹 더 보기", "10행");
    await batch(() => expand.press("Enter"), 0, 10);
    await batch(() => root.getByRole("button", { name: /^더 보기 \(/ }).press("Enter"), 10, 10);
    const layout = await details.evaluateAll((cells) => cells.map((cell) => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      return {
        height: cell.closest("tr").offsetHeight,
        lines: new Set([...range.getClientRects()].map((r) => r.top)).size,
        repeated: cell.closest("tr").textContent.includes("매장"),
      };
    }));
    assert.equal(new Set(layout.map((d) => d.height)).size, 1, JSON.stringify(layout));
    assert(layout.every((d) => d.lines === 1 && !d.repeated), JSON.stringify(layout));
    await shot(page, `group-${renderer}`, details.nth(4));
    await batch(() => chooseDemo(page, "그룹 더 보기", "20행"), 0, 20);
    await inspectCode(root, (code) => expect(code).toContainText(/groupBatchSize:\s*20/));
    await button(store, "이 그룹 접기").press("Space");
    await expect(details).toHaveCount(0);
    await expand.press("Enter");
    await expect(details).toHaveCount(20);
    await expect(store).toHaveText(total);
    await fits(page);
    await demoChip(page).click();
    const dialog = demoDialog(page);
    await role(dialog, "radio", "검색 버튼").check();
    await button(dialog, "기본값 복원").click();
    await expect(role(dialog, "radio", "20행")).toBeChecked();
    await button(dialog, "설정 링크 복사").click();
    await expect(dialog).toContainText("설정 링크를 복사했습니다.");
    const copied = new URL(await clipboard(page));
    assert.equal(copied.searchParams.get("demoBatch"), "20");
    assert.equal(copied.searchParams.get("demoSearch"), "button");
    assert(!copied.searchParams.has("groupExpansion"));
    await page.keyboard.press("Escape");
    await page.reload();
    await demoChip(page).click();
    await expect(role(dialog, "radio", "20행")).toBeChecked();
    await expect(role(dialog, "radio", "검색 버튼")).toBeChecked();
    await page.keyboard.press("Escape");
    await page.goto(`${base}?${copied.searchParams}#/docs/examples/basic`);
    await page.locator("#example-quick-basic").waitFor();
    await page.goBack();
    await inspectCode(root, (code) => expect(code).toContainText(/groupBatchSize:\s*20/));
    await expect(store).toHaveText(total);
    await chooseMode(page, "client");
    await demoChip(page).click();
    // 클라이언트 모드에서도 펼친 그룹은 배치만큼씩 보인다 — 같은 설정이 보이고 값도 이어진다
    await expect(role(dialog, "radio", "20행")).toBeChecked();
    await page.keyboard.press("Escape");
  }
}

async function pivot(page, base) {
  await page.goto(`${base}#/docs/examples/grouping`);
  const group = page.locator("#example-quick-grouping");
  await button(group, "이 그룹 펼치기").first().click();
  await expect(orders(group).first()).toBeVisible();
  await button(group, "이 그룹 접기").first().click();
  await expect(orders(group)).toHaveCount(0);
  const calls = [];
  page.on("request", (r) => {
    if (r.url().startsWith(`${api}/orders/`)) calls.push(new URL(r.url()).pathname);
  });
  await page.goto(`${base}#/docs/examples/pivot`);
  const root = page.locator("#example-quick-pivot");
  await orders(root).first().waitFor();
  const table = root.getByRole("table").filter({ hasText: "합계" });
  await expect(table).toContainText("매장");
  await expect(table).toContainText("완료");
  const opts = role(root, "group", "예제 컨트롤");
  await button(opts, "고객 등급").click();
  await button(opts, "입금").click();
  await button(opts, "주문 수").click();
  await expect(table).toContainText("VIP");
  await expect(table).not.toContainText("완료");
  await expect(table).toContainText("30,000");
  assert(calls.includes("/orders/pivot"));
  assert(!calls.includes("/orders/all"));
  const serverCells = await table.locator("th,td").allTextContents();
  await inspectCode(root, (code) => expect(code).toContainText("customer.grade"));
  await chooseMode(page, "client");
  await expect(table.locator("th,td")).toHaveText(serverCells, { timeout: 30000 });
  await expect(button(root, "이 그룹 펼치기")).toHaveCount(0);
  await shot(page, "pivot", table);
  await fits(page);
  await page.goBack();
  await expect.poll(() => new URL(page.url()).hash).toBe("#/docs/examples/grouping");
}

async function styling(page, base) {
  const toggle = (root, key) => root.locator(`[data-option="${key}"] input`).press("Space");
  const desktop = page.viewportSize().width > 1000;
  for (const [mode, renderer, theme] of [
    ["server", "mui", "light"], ["client", "mui", "dark"],
    ["server", "shadcn", "dark"], ["client", "shadcn", "light"],
    ["server", "html", "light"], ["client", "html", "dark"],
  ]) {
    const config = new URLSearchParams({ mode, demoTheme: theme, renderer: renderer === "html" ? "mui" : renderer });
    await page.goto(`${base}?${config}#/docs/examples/styling#example-styling-rows`);
    const open = async (name) => {
      const root = page.locator(`#example-styling-${name}`);
      await root.scrollIntoViewIfNeeded();
      await orders(root).first().waitFor({ timeout: 30000 });
      if (renderer === "html") {
        await toggle(root, "htmlTable");
        await expect(root.locator('.ex-live nav[aria-label="페이지로 이동"]')).toBeVisible();
        await orders(root).first().waitFor();
      }
      return root;
    };
    const copied = async (root) => {
      const [source] = await copyBoth(page, root);
      const table = { mui: "KokoTable", shadcn: "KokoTable", html: "HtmlTable" }[renderer];
      // 스타일은 표 부품의 styles 로 — 기본 HTML 표(HtmlTable)도 같은 props
      assert(source.includes(`<${table} table={table} styles={styles}`));
      assert.doesNotMatch(source, /shadcnClasses|classNames=|slotProps:|ExampleWrapper|env\.opts/);
      return source;
    };
    const root = await open("rows");
    const options = role(root, "group", "예제 컨트롤");
    const rows = root.locator(".ex-live tbody tr.order-row");
    await expect(rows.first()).toBeVisible();
    const cues = await rows.evaluateAll((list) => list.map((row) => ({
      canceled: row.querySelector('[data-column-id="status"]').textContent.trim() === "취소",
      vip: row.querySelector('[data-column-id="customer.grade"]').textContent.trim() === "VIP",
      struck: getComputedStyle(row.querySelector('[data-column-id="order_no"]')).textDecorationLine === "line-through",
      band: row.classList.contains("vip"),
    })));
    for (const cue of cues) {
      assert.equal(cue.struck, cue.canceled);
      assert.equal(cue.band, cue.vip);
    }
    let sample;
    await inspectCode(root, async (code) => { sample = await code.textContent(); });
    assert.match(sample, /row: \(\{ original, selected \}\) =>/);
    await button(options, "금액").click();
    const slider = role(options, "slider", "강조 기준");
    await slider.press("Home");
    await expect(slider).toHaveValue("0");
    await page.mouse.move(0, 0);
    const row = rows.first();
    const color = () => row.evaluate((el) => getComputedStyle(el).backgroundColor);
    const band = () => row.locator("td").first().evaluate((cell) => getComputedStyle(cell).boxShadow);
    await expect(row).toHaveClass(/amount error/);
    const initial = await color();
    await button(options, "보라").click();
    await page.mouse.move(0, 0);
    await expect.poll(color).not.toBe(initial);
    await inspectCode(root, async (code) => {
      await expect(code.locator(".ex-line-changed").first()).toBeAttached();
      assert.notEqual(await code.textContent(), sample);
    });
    await expect.poll(band).toContain("168, 85, 247");
    await orders(root).first().hover();
    await expect.poll(band).toContain("59, 130, 246");
    await orders(root).first().click();
    await expect.poll(band).toContain("245, 158, 11");
    await toggle(root, "selected");
    await toggle(root, "hover");
    await expect.poll(band).toContain("168, 85, 247");
    if (desktop) {
      const code = await copied(root);
      assert(code.includes('toneOf(original as OrderRow, "amount", 0, "secondary")'));
      assert(code.includes(".order-row > td:first-child"));
    }
    await fits(page);
    await shot(page, `style-${mode}-${renderer}`, options);
    await button(options, "예제 설정 초기화").click();
    if (renderer === "html") await toggle(root, "htmlTable");
    await inspectCode(root, (code) => expect.poll(() => code.textContent()).toBe(sample));

    if (!desktop) continue;
    const cells = await open("cells");
    const amount = cells.locator('.ex-live td[data-column-id="amount"]').first();
    await expect(amount).toHaveCSS("background-image", /linear-gradient/);
    await button(cells, "열지도").click();
    await expect(amount).toHaveCSS("background-image", "none");
    await expect(amount).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    assert((await copied(cells)).includes("hsla("));
    await button(cells, "글자만").click();
    await expect.poll(() => amount.evaluate((cell) => cell.style.backgroundColor)).toBe("");
    const columns = await open("columns");
    const heading = columns.locator('.ex-live th[data-column-id="amount"]').first();
    await expect(heading).toHaveCSS("border-bottom-width", "2px");
    await expect(columns.locator('.ex-live td[data-column-id="amount"]').first()).toHaveCSS("position", "sticky");
    assert((await copied(columns)).includes("headerCell:"));
    const dark = await open("dark");
    const area = dark.locator(".ex-live .order-theme");
    await expect(area).toHaveCSS("color-scheme", "dark");
    await toggle(dark, "dark");
    await expect(area).toHaveCSS("color-scheme", "light");
    assert((await copied(dark)).includes('colorScheme: "light"'));
    await fits(page);
  }
}

async function htmlOrders(page, base) {
  const mode = page.viewportSize().width === 390 ? "client" : "server";
  const settings = `?mode=${mode}&renderer=mui&demoSearch=${mode === "server" ? "button" : "auto"}`;
  await page.goto(`${base}${settings}#/docs/guides/headless#example-headless-html`);
  const root = page.locator("#example-headless-html");
  const table = root.locator(".ex-live");
  const rows = orders(table);
  const text = role(table, "textbox", "상태");
  const select = role(table, "combobox", "상태");
  const toggle = (key) => root.locator(`[data-option="${key}"] input`).press("Space");
  const apply = async () => {
    if (mode === "server") await button(table, "검색").press("Enter");
  };
  await rows.nth(7).waitFor({ timeout: 30000 });
  const initial = await rows.allTextContents();
  await text.focus();
  await page.keyboard.type("oops");
  await text.press("ControlOrMeta+z");
  await expect(text).toHaveValue("");
  await text.fill("없는상태".repeat(250));
  await toggle("selectStatus");
  await expect(select).toHaveValue("없는상태".repeat(250));
  await toggle("selectStatus");
  await expect(text).toHaveValue("없는상태".repeat(250));
  await text.fill("없는상태");
  await apply();
  await expect(table.locator("tbody [role=status]")).toBeVisible({ timeout: PATIENT });
  await expect(rows).toHaveCount(0);
  await text.fill("");
  await apply();
  await expect(rows).toHaveText(initial, { timeout: PATIENT });

  await text.dispatchEvent("compositionstart");
  await text.fill("진행");
  await text.press("Enter");
  await text.dispatchEvent("compositionend");
  if (mode === "server") await expect(rows).toHaveText(initial);
  await apply();
  await expect(role(table, "cell", "진행")).toHaveCount(8, { timeout: PATIENT });
  const filtered = await rows.allTextContents();
  await toggle("styled");
  await expect(table.locator("th").first()).toHaveCSS("background-color", "rgb(23, 75, 71)");
  await expect(table.locator("th").first()).toHaveCSS("padding-top", "12px");
  await expect(table.locator("tbody tr").first()).toHaveCSS("background-color", "rgb(221, 245, 236)");
  await toggle("selectStatus");
  await expect(select).toHaveValue("진행");
  await expect(select).toHaveCSS("border-radius", "10px");
  await expect(rows).toHaveText(filtered);
  const opener = button(table, "상태 메뉴");
  await opener.press("Enter");
  const menu = role(page, "menu", "상태");
  const items = menu.locator("button:enabled");
  await expect(items.first()).toBeFocused();
  await page.keyboard.press("End");
  await expect(items.last()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(opener).toBeFocused();
  await inspectCode(root, async (code) => {
    await expect(code).toContainText("const styled = true");
    await expect(code).toContainText("renderer={orderRenderer}");
    await expect(code).toContainText("useKokoTable(");
    await expect(code).not.toContainText(/kokotable\/mui|@mui\/|env\.opts/);
  });
  await select.selectOption("취소");
  await apply();
  await expect(role(table, "cell", "취소")).toHaveCount(8, { timeout: PATIENT });
  await button(root, "예제 설정 초기화").press("Enter");
  await expect(text).toHaveValue("취소");
  await button(table, "초기화").press("Enter");
  await expect(text).toHaveValue("");
  await expect(rows).toHaveText(initial, { timeout: PATIENT });
  await fits(page);
  await page.reload();
  await rows.nth(7).waitFor({ timeout: 30000 });
  await page.goto(`${base}${settings}#/docs/README`);
  await page.locator('.docs-source a[href$="/demo-site/docs/README.md"]').waitFor();
  await page.goBack();
  await expect(text).toHaveValue("");
  await expect(rows).toHaveText(initial, { timeout: 30000 });
}

async function otherViews(page, base) {
  await page.goto(`${base}?demoSearch=button#demo`);
  const demo = page.locator("#demo");
  await orders(demo).nth(1).waitFor();
  await showFilters(demo);
  const submitted = [];
  page.on("request", (r) => {
    if (isQuery(r) && r.postDataJSON().columnFilters?.some((f) => f.value === "김")) submitted.push(r);
  });
  await role(demo, "textbox", "고객").fill("김");
  await page.waitForTimeout(650);
  assert.equal(submitted.length, 0);
  await button(demo, "검색").click();
  await expect.poll(() => submitted.length).toBe(1);
  await page.goto(`${base}?demoSearch=button#/docs/guides/headless#example-headless-plain`);
  const plain = page.locator("#example-headless-plain");
  await orders(plain).nth(1).waitFor();
  await plain.getByRole("textbox").fill(await orders(plain).first().textContent());
  await page.waitForTimeout(650);
  await expect(orders(plain).nth(1)).toBeVisible();
  await button(plain, "검색").click();
  await expect(orders(plain)).toHaveCount(1);
  await page.goto(`${base}?mode=server&demoSearch=button#/docs/guides/data-modes#example-compare-orders-30k`);
  const compare = page.locator("#example-compare-orders-30k");
  await button(compare, "전체 행을 받아 띄우기").click();
  for (const mode of ["클라이언트", "서버"]) {
    const side = role(compare, "group", `${mode} 모드 결과`);
    await orders(side).nth(1).waitFor({ timeout: 30000 });
    await showFilters(side);
    await side.getByRole("textbox").first().fill(await orders(side).first().textContent());
    await page.waitForTimeout(650);
    await expect(orders(side).nth(1)).toBeVisible();
    await button(side, "검색").click();
    await expect(orders(side)).toHaveCount(1);
  }
}

// KOKO_SITE_ONLY=이름,이름 — 고칠 때 그 시험만 돌린다(비우면 전부)
const ONLY = process.env.KOKO_SITE_ONLY?.split(",").filter(Boolean);
const picked = (name) => !ONLY?.length || ONLY.includes(name);
export async function checkReading(browser, base, contrast) {
  const failures = [];
  async function run(test, width) {
    if (!picked(test.name)) return;
    const page = await browser.newPage({ colorScheme: width === 390 ? "dark" : "light", locale: "ko-KR", viewport: dimensions(width) });
    page.setDefaultTimeout(PATIENT);
    const label = `${test.name} · ${width}px`;
    try {
      await page.route("**/*", (route) => {
        const url = route.request().url();
        return url.startsWith(base) || url.startsWith(api + "/") ? route.continue() : route.abort();
      });
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(base).origin });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await test(page, base, contrast);
      assert.deepEqual(errors, []);
      console.log(`통과: ${label}`);
    } catch (error) {
      await shot(page, `failed-${test.name}`);
      console.error(`실패: ${label} · ${page.url()}`, error);      failures.push(label);
    } finally {
      await page.close();
    }
  }

  // 실제 클립보드를 읽으므로 한 브라우저에서는 복사 시험이 서로 겹치지 않게 한다.
  await Promise.all([
    run(allDocs, 1920),
    (async () => { for (const width of [1920, 390]) await run(htmlOrders, width); })(),
    (async () => {
      for (const width of [1920, 390]) {
        await run(learning, width);
      }
    })(),
    (async () => {
      for (const width of [1920, 390]) {
        if (width === 1920) await run(rendererGuides, width);
        for (const test of [codeAndSearch, ownData, grouped, styling]) await run(test, width);
      }
    })(),
    (async () => {
      for (const test of [immediate, otherViews]) await run(test, 1920);
      for (const width of [1920, 390]) {
        for (const test of [navigate, searchMode, pivot]) await run(test, width);
      }
    })(),
  ]);
  return failures;
}
