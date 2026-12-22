/**
 * 문서 사이트의 라이브 예제를 사람처럼 전부 눌러 본다 — 셀 편집 · 열 헤더 · 필터 · 메뉴 · 창 · 페이지 · 선택 · 컨트롤 줄.
 * 누를 때마다 오류뿐 아니라 '눌린 입력칸 · 잘린 글자 · 창 밖으로 나간 메뉴 · 반응 없는 버튼 · 잃어버린 초점'을 재서 적는다.
 * 실행은 tests/e2e/click-all-vm.sh. 피벗 예제는 뺀다.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { build, preview } from "vite";
import { installProbe } from "./click-all-probe.mjs";

const { chromium } = createRequire(import.meta.url)("playwright/test");
const { values: args, positionals: [outDir] } = parseArgs({
  allowPositionals: true,
  options: {
    kits: { type: "string", default: "mui" },
    modes: { type: "string", default: "server,client" },
    widths: { type: "string", default: "1280,390" },
    only: { type: "string", default: "." },
    parts: { type: "string", default: "rest,frame,controls,cells,headers,filters,toolbar,rows,paging" },
    workers: { type: "string", default: "3" },
    // `2/4` — 예제를 넷으로 나눈 둘째 몫만. 나눠서 동시에 돌릴 때
    shard: { type: "string", default: "1/1" },
    out: { type: "string", default: "click-all-out" },
    // 피벗 예제만 — 기본은 피벗을 뺀 나머지
    pivot: { type: "boolean", default: false },
    // 화면마다 사진을 남긴다 — 눈으로 볼 때만
    shots: { type: "boolean", default: false },
  },
});
const list = (text) => text.split(",").filter(Boolean);
const PARTS = new Set(list(args.parts));
const [shardIndex, shardCount] = args.shard.split("/").map(Number);

// ── 예제 목록 — 글의 `<!-- example: 폴더/이름 -->` 와 첫 화면 주문 표 ──

function examples() {
  const docs = "demo-site/docs";
  const found = new Map([["landing/orders", { hash: "#/" }]]);
  for (const file of readdirSync(docs, { recursive: true }).filter((f) => f.endsWith(".md")).sort()) {
    for (const [, name] of readFileSync(join(docs, file), "utf8").matchAll(/^\s*<!--\s*example:\s*([\w-]+\/[\w.-]+)\s*-->/gm)) {
      if (!found.has(name)) found.set(name, { hash: `#/docs/${file.replace(/\.md$/, "")}#example-${name.replace("/", "-")}` });
    }
  }
  return [...found].flatMap(([name, { hash }]) => {
    let source = "";
    try { source = readFileSync(`demo-site/src/examples/${name}.example.tsx`, "utf8"); } catch { /* 실습(real/*)은 한 파일이 아니다 */ }
    if ((name.startsWith("pivot/") || name === "quick/pivot" || /pivot: true/.test(source)) !== args.pivot) return [];
    const modes = /modes: \[([^\]]*)\]/.exec(source)?.[1] ?? '"server"';
    return [{ name, hash, modes: ["server", "client"].filter((m) => modes.includes(m)), local: /local: true/.test(source) || name === "quick/own-data" }];
  }).filter(({ name }) => new RegExp(args.only).test(name)).filter((_, i) => i % shardCount === shardIndex - 1);
}

// ── 조작 하나 ──

const LAYER = "[data-sweep-layer]";
const shotName = (text) => text.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 120);

class Run {
  constructor(page, job, base) {
    Object.assign(this, { page, job, base, problems: [], steps: [], spent: {}, seen: new Set(), shots: 0 });
    this.id = `${job.kit}-${job.mode}-${job.width}-${job.name.replace("/", "-")}`;
    page.on("pageerror", (error) => this.report("page-error", error.message.split("\n")[0]));
    page.on("console", (message) => {
      if (message.type() === "error") this.report("console-error", message.text().slice(0, 300));
    });
    page.on("response", (response) => {
      if (response.status() >= 400) this.report("http", `${response.status()} ${new URL(response.url()).pathname}`);
    });
    page.on("dialog", (dialog) => { this.effects = (this.effects ?? 0) + 1; void dialog.accept(); });
    page.on("download", () => { this.effects = (this.effects ?? 0) + 1; });
  }

  /** 같은 예제에서 같은 문제는 한 번만 적는다 */
  report(kind, detail) {
    const key = `${kind}|${detail}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.problems.push({ ...this.job, hash: undefined, kind, detail, step: this.step ?? "" });
    return this.shot(`problem-${this.problems.length}-${kind}`);
  }

  async shot(label, always = false) {
    if (!always && this.shots++ > 25) return;
    const clip = await this.page.evaluate(() => window.__sweep.shotArea()).catch(() => null);
    if (clip) await this.page.screenshot({ path: join(args.out, "shots", `${this.id}--${shotName(label)}.jpg`), type: "jpeg", quality: 70, clip, animations: "disabled" }).catch(() => {});
  }

  /** 어디에 시간이 드는지 */
  async timed(name, work) {
    const from = performance.now();
    try { return await work(); } finally { this.spent[name] = Math.round((this.spent[name] ?? 0) + performance.now() - from); }
  }

  settle = () => this.timed("settle", () => this.page.evaluate(() => window.__sweep.quiet()));

  async open() {
    const { kit, mode, hash } = this.job;
    await this.page.goto("about:blank");
    await this.page.goto(`${this.base}?renderer=${kit}&mode=${mode}${hash}`);
    await this.page.waitForFunction(() => window.__sweep?.ready(), null, { timeout: 30_000 });
    await this.settle();
    await this.page.evaluate(() => window.__sweep.root().scrollIntoView({ block: "start", behavior: "instant" }));
    await this.settle();
  }

  /** 예제의 '초기화' 로 되돌린다. 없거나 안 되면 다시 연다 */
  reset = () => this.timed("reset", async () => {
    await this.page.keyboard.press("Escape");
    await this.page.evaluate(() => window.__sweep.forget());
    const button = this.page.locator(".exf-reset-all:visible").first();
    if (await button.count() && await button.click({ timeout: 2000 }).then(() => true, () => false)) await this.settle();
    else await this.open();
  });

  /** 한 동작 — 하고, 가라앉기를 기다리고, 화면을 잰다 */
  async act(step, action, { dead = false, audit = true } = {}) {
    this.step = step;
    this.steps.push(step);
    this.effects = 0;
    const sign = () => this.timed("signature", () => this.page.evaluate(() => window.__sweep.signature()));
    const before = dead ? await sign() : null;
    try {
      await this.timed("action", action);
    } catch (error) {
      const text = String(error.message);
      const blocker = /<[^>]*>[^\n]* intercepts pointer events/.exec(text)?.[0];
      this.report(blocker ? "covered" : "action-failed", `${step}: ${blocker ?? text.split("\n")[0]}`.slice(0, 260));
      return false;
    }
    await this.settle();
    if (dead && !this.effects && before === await sign()) this.report("dead", step);
    if (audit) await this.audit();
    return true;
  }

  async audit() {
    for (const { kind, detail } of await this.timed("audit", () => this.page.evaluate(() => window.__sweep.audit()))) await this.report(kind, detail);
  }

  layers = () => this.page.evaluate(() => window.__sweep.layers().length);

  /** 열린 것을 Esc 로 닫는다 — 닫히는지, 초점이 돌아오는지 */
  async escape(step, depth = 0) {
    this.step = `${step} → Esc`;
    await this.page.keyboard.press("Escape");
    await this.settle();
    if (await this.layers() > depth) {
      this.report("esc-stuck", step);
      await this.page.mouse.click(2, 2);
      await this.settle();
      return;
    }
    if (await this.page.evaluate(() => document.activeElement === document.body)) this.report("focus-lost", `${step} → Esc`);
  }

  // ── 아무 컨트롤이나 ──

  /**
   * `where` 안의 컨트롤을 하나씩 조작한다. 열린 창 · 메뉴 안으로도 들어간다.
   * 메뉴 항목처럼 누르면 닫히는 것은 `reopen` 으로 다시 연다.
   */
  async crawl(where, path, { depth = 0, reopen, skip, resetEach = false } = {}) {
    const done = new Set();
    // 날짜 · 페이지 번호 · 선택지처럼 숫자만 다른 것은 몇 개만 눌러 본다
    const alike = new Map();
    for (let guard = 0; guard < (args.pivot ? 200 : 80); guard++) {
      const controls = await this.page.evaluate(([w, d]) => window.__sweep.controls(w, d), [where, depth]);
      const next = controls.find((c) => !done.has(c.key) && (alike.get(c.like) ?? 0) < 3 && !skip?.(c));
      if (!next) return;
      done.add(next.key);
      alike.set(next.like, (alike.get(next.like) ?? 0) + 1);
      if (next.disabled) continue;
      const step = `${path} > ${next.label}`;
      const handle = await this.page.evaluateHandle(([w, d, key]) => window.__sweep.find(w, d, key), [where, depth, next.key]);
      const element = handle.asElement();
      if (!element) continue;
      await this.operate(element, next, step, depth);
      if (depth > 0 && await this.layers() < depth) {
        if (!reopen || !(await reopen())) return;
      } else if (resetEach && await this.layers() === 0) await this.reset();
    }
  }

  async operate(element, control, step, depth) {
    const { page } = this;
    if (control.kind === "text") {
      const sample = control.sample;
      const old = await element.inputValue().catch(() => "");
      await this.act(`${step} 입력 ${sample}`, () => element.fill(sample, { timeout: 2500 }), { dead: old !== sample });
      await this.act(`${step} Enter`, () => page.keyboard.press("Enter"));
      if (await element.isVisible().catch(() => false)) await this.act(`${step} 되돌림`, () => element.fill(old, { timeout: 2500 }));
      return;
    }
    if (control.kind === "native-select") {
      for (const index of control.options) {
        if (!(await element.isVisible().catch(() => false))) return;
        await this.act(`${step} = ${index}번째`, () => element.selectOption({ index }, { timeout: 2500 }));
      }
      return;
    }
    if (control.kind === "range") {
      for (const key of ["End", "Home"]) await this.act(`${step} ${key}`, () => element.press(key, { timeout: 2500 }), { dead: key === "End" });
      return;
    }
    if (control.kind === "toggle") {
      await this.act(step, () => element.click({ timeout: 2500 }), { dead: !control.radio });
      if (!control.radio && await element.isVisible().catch(() => false)) await this.act(`${step} 다시`, () => element.click({ timeout: 2500 }));
      return;
    }
    const before = await this.layers();
    const press = () => element.click({ timeout: 2500 });
    if (!(await this.act(step, press, { dead: !control.idle }))) return;
    if (await this.layers() <= before) return;
    // 창이 열렸다 — 사진을 남기고 안을 돌고 Esc 로 닫는다
    if (args.shots) await this.shot(`open-${step}`, true);
    if (depth < 3) {
      await this.crawl(null, step, {
        depth: before + 1,
        reopen: async () => {
          await this.settle();
          if (!(await element.isVisible().catch(() => false))) return false;
          await element.click({ timeout: 2500 }).catch(() => {});
          await this.settle();
          return await this.layers() > before;
        },
      });
    }
    if (await this.layers() > before) await this.escape(step, before);
  }

  // ── 구역 ──

  async rest() {
    this.step = "처음 화면";
    await this.audit();
    if (args.shots) await this.shot("rest", true);
    this.step = "Tab 으로 옮겨 감";
    for (const where of await this.page.evaluate(() => window.__sweep.focusMarks())) await this.report("focus-invisible", where);
  }

  /** 예제 틀 — 전체화면 · 탭 */
  async frame() {
    await this.crawl("frame", "틀", { skip: (c) => /표로 건너뛰기|^button:초기화/.test(c.label) });
    // 표가 가려진 채로 남지 않게 실행 화면으로 돌아온다
    const live = this.page.getByRole("button", { name: "예제 실행", exact: true }).first();
    if (await live.count()) await this.act("틀 > 예제 실행으로 돌아옴", () => live.click({ timeout: 2500 }));
    await this.reset();
  }

  async controls() {
    await this.crawl("options", "컨트롤");
    await this.reset();
  }

  /** 첫 행의 셀마다 더블클릭 · Enter 로 열고, 취소 · 확정한다 */
  async cells() {
    const count = await this.page.evaluate(() => window.__sweep.cells().length);
    for (let index = 0; index < count; index++) {
      const at = () => this.page.evaluateHandle((i) => window.__sweep.cells()[i], index).then((h) => h.asElement());
      const info = await this.page.evaluate((i) => window.__sweep.cellInfo(i), index);
      if (!info || info.display) continue;
      const step = `셀 ${info.column}`;
      let cell = await at();
      if (!cell) continue;
      const opened = async () => (await this.page.evaluate((i) => window.__sweep.cellInfo(i), index))?.editor;
      await this.act(`${step} 더블클릭`, () => cell.dblclick({ timeout: 2500 }));
      let editor = await opened();
      if (!editor) {
        if (info.editable) this.report("editor-missing", `${step}: 더블클릭해도 편집기가 열리지 않음`);
        if (await this.layers()) await this.escape(`${step} 더블클릭`);
        continue;
      }
      if (args.shots) await this.shot(`edit-${info.column}`, true);
      // 편집기가 열리며 줄과 열이 밀리면 눈이 누르던 곳을 놓친다
      const wide = await this.page.evaluate((i) => window.__sweep.cellInfo(i), index);
      if (!info.editor && wide && (Math.abs(wide.height - info.height) > 6 || Math.abs(wide.width - info.width) > 6)) {
        this.report("editor-shift", `${step}: ${Math.round(info.width)}×${Math.round(info.height)} → ${Math.round(wide.width)}×${Math.round(wide.height)}px`);
      }
      // 취소
      await this.act(`${step} Esc`, () => this.page.keyboard.press("Escape"));
      if (await this.layers()) await this.act(`${step} Esc 둘째`, () => this.page.keyboard.press("Escape"));
      let now = await this.page.evaluate((i) => window.__sweep.cellInfo(i), index);
      if (now?.editor && !info.editor) this.report("esc-stuck", `${step}: Esc 로 편집이 닫히지 않음`);
      if (now && !now.editor && now.text !== info.text) this.report("cancel-changed", `${step}: Esc 뒤 값이 ${info.text} → ${now.text}`);
      if (await this.page.evaluate(() => document.activeElement === document.body)) this.report("focus-lost", `${step}: Esc 뒤`);
      // 확정 — 키보드로 연다
      cell = await at();
      if (!info.editor && cell) {
        await this.act(`${step} 키보드 Enter`, async () => { await cell.focus(); await this.page.keyboard.press("Enter"); });
        editor = await opened();
        if (!editor) {
          this.report("keyboard", `${step}: Enter 로 편집기가 열리지 않음`);
          await this.act(`${step} 다시 더블클릭`, async () => (await at())?.dblclick({ timeout: 2500 }));
          editor = await opened();
        }
      }
      if (editor) await this.commit(index, step, editor, info);
      await this.reset();
    }
  }

  async commit(index, step, editor, info) {
    const { page } = this;
    if (editor.kind === "text") {
      const input = (await page.evaluateHandle((i) => window.__sweep.editor(i), index)).asElement();
      if (!input) return;
      const value = editor.type === "number" ? String(Number(editor.value || 0) + 1) : editor.sample;
      await this.act(`${step} 값 ${value}`, () => input.fill(value, { timeout: 2500 }));
      await this.act(`${step} 확정 Enter`, () => page.keyboard.press("Enter"));
    } else if (editor.kind === "choice") {
      await this.act(`${step} 다른 값 고르기`, () => page.evaluate((i) => window.__sweep.pickOther(i), index));
      if (await this.layers()) {
        if (args.shots) await this.shot(`edit-list-${info.column}`, true);
        await page.keyboard.press("ArrowDown");
        await this.act(`${step} 목록에서 Enter`, () => page.keyboard.press("Enter"));
      }
    } else if (editor.kind === "switch") {
      await this.act(`${step} 스위치`, () => page.evaluate((i) => window.__sweep.editor(i).click(), index));
    }
    const after = await page.evaluate((i) => window.__sweep.cellInfo(i), index);
    if (after?.editor && !info.editor && editor.kind !== "switch") this.report("commit-stuck", `${step}: 확정했는데 편집기가 남음`);
    else if (after && !after.editor && after.text === info.text && !(after.invalid)) this.report("commit-lost", `${step}: 확정했는데 값이 ${info.text} 그대로`);
    if (after && await page.evaluate(() => document.activeElement === document.body)) this.report("focus-lost", `${step}: 확정 뒤`);
  }

  /** 열 헤더 — 정렬 · 메뉴 항목 전부 · 오른쪽 클릭 · 끌어 옮기기 · 폭 */
  async headers() {
    const heads = await this.page.evaluate(() => window.__sweep.heads());
    const full = this.job.width > 600 && this.job.mode === "server";
    const seenMenus = new Set();
    for (const [n, head] of heads.entries()) {
      const at = (selector = "") => this.page.locator(`[data-sweep-root] th[data-column-id="${head.id}"]${selector ? ` ${selector}` : ""}`).last();
      const step = `헤더 ${head.id}`;
      const sort = () => at().getAttribute("aria-sort", { timeout: 2500 }).catch(() => null);
      if (head.sortable) {
        const first = await sort();
        await this.act(`${step} 정렬 클릭`, () => at(".koko-header-sort").click({ timeout: 2500 }));
        const second = await sort();
        if (first === second) this.report("dead", `${step}: 눌러도 정렬이 바뀌지 않음`);
        await this.act(`${step} 정렬 Enter`, () => at(".koko-header-sort").press("Enter", { timeout: 2500 }));
        if (await sort() === second) this.report("keyboard", `${step}: Enter 로 정렬이 바뀌지 않음`);
      }
      if (head.menu) {
        const open = async () => {
          await at(".koko-column-menu-button").click({ timeout: 2500 });
          await this.settle();
        };
        if (await this.act(`${step} ⋯`, open) && await this.layers()) {
          const items = await this.page.evaluate(() => window.__sweep.controls(null, 1).map((c) => ({ label: c.label, disabled: c.disabled })));
          if (args.shots && n < 2) await this.shot(`menu-${head.id}`, true);
          await this.escape(`${step} ⋯`);
          const kind = items.map((i) => i.label).join("|");
          if (full || !seenMenus.has(kind)) {
            for (const [i, item] of items.entries()) {
              if (item.disabled) continue;
              if (!(await this.layers()) && !(await this.act(`${step} ⋯ 다시`, open, { audit: false }))) break;
              const target = (await this.page.evaluateHandle((k) => { const c = window.__sweep.controls(null, 1)[k]; return c && window.__sweep.find(null, 1, c.key); }, i)).asElement();
              if (!target) continue;
              await this.act(`${step} ⋯ ${item.label}`, () => target.click({ timeout: 2500 }), { dead: true });
              if (args.shots && !seenMenus.has(item.label)) await this.shot(`menu-${head.id}-${item.label}`, true);
              seenMenus.add(item.label);
              if (await this.layers()) {
                await this.crawl(null, `${step} ⋯ ${item.label}`, { depth: 1 });
                if (await this.layers()) await this.escape(`${step} ⋯ ${item.label}`);
              }
              await this.reset();
            }
          }
          seenMenus.add(kind);
        } else if (!(await this.layers())) this.report("dead", `${step}: ⋯ 를 눌러도 메뉴가 열리지 않음`);
      }
      if (n < 2) {
        await this.act(`${step} 오른쪽 클릭`, () => at().click({ button: "right", timeout: 2500 }));
        if (await this.layers()) await this.escape(`${step} 오른쪽 클릭`);
      }
      if (head.resizable) await this.resize(at, step);
    }
    // 고정한 열은 고정한 열끼리만 자리를 바꾼다 — 같은 구역에서 이웃한 둘을 고른다
    const movable = heads.filter((h) => h.draggable);
    const at0 = movable.findIndex((h, i) => movable[i + 1]?.pinned === h.pinned);
    const [a, b] = at0 < 0 ? [] : movable.slice(at0, at0 + 2);
    if (b) {
      const order = () => this.page.evaluate(() => window.__sweep.heads().map((h) => h.id).join());
      const before = await order();
      const th = (id) => this.page.locator(`[data-sweep-root] th[data-column-id="${id}"]`).last();
      await this.act(`헤더 ${a.id} 끌어 ${b.id} 뒤로`, async () => {
        const box = await th(b.id).boundingBox();
        await th(a.id).dragTo(th(b.id), { targetPosition: { x: box.width - 8, y: box.height / 2 }, timeout: 4000 });
      });
      if (await order() === before) this.report("dead", `헤더 ${a.id}: 끌어도 순서가 그대로`);
    }
    await this.reset();
  }

  async resize(at, step) {
    const handle = at(".koko-resize-handle");
    const width = async () => (await at().boundingBox({ timeout: 2500 }).catch(() => null))?.width ?? 0;
    const before = await width();
    let began = "";
    await this.act(`${step} 폭 끌기`, async () => {
      await handle.scrollIntoViewIfNeeded({ timeout: 2500 });
      // 고정한 열 밑에 깔린 손잡이도 '보인다'로 치므로 표를 더 민다
      await handle.evaluate((el) => el.scrollIntoView({ block: "nearest", inline: "center" }));
      const box = await handle.boundingBox();
      await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await this.page.mouse.down();
      // 끌기가 시작됐는지 · 무엇을 눌렀는지 — 실패했을 때 까닭을 적으려고
      began = await this.page.evaluate(([x, y]) => `${document.body.style.cursor || "끌기 시작 안 됨"} · ${document.elementFromPoint(x, y)?.className}`.slice(0, 120), [box.x + box.width / 2, box.y + box.height / 2]);
      await this.page.mouse.move(box.x + 24, box.y + box.height / 2, { steps: 4 });
      await this.page.mouse.move(box.x + 48, box.y + box.height / 2, { steps: 4 });
      await this.page.mouse.up();
    });
    if (Math.abs(await width() - before) < 10) this.report("dead", `${step}: 폭 손잡이를 48px 끌어도 ${Math.round(before)}px 그대로 (${began})`);
  }

  async filters() {
    await this.crawl("filters", "필터");
    await this.reset();
  }

  async toolbar() {
    await this.crawl("toolbar", "도구", { resetEach: false });
    await this.reset();
  }

  /** 행 — 선택 · 펼침 · 작업 단추, 오른쪽 클릭 메뉴 */
  async rows() {
    await this.crawl("rows", "행", { resetEach: true });
    const cell = this.page.locator("[data-sweep-root] tbody tr td:not(:has(input,button))").first();
    if (await cell.count()) {
      const open = async () => { await cell.click({ button: "right", timeout: 2500 }); await this.settle(); return await this.layers() > 0; };
      await this.act("행 오른쪽 클릭", open);
      if (await this.layers()) {
        if (args.shots) await this.shot("row-menu", true);
        await this.crawl(null, "행 오른쪽 클릭", { depth: 1, reopen: async () => { await this.reset(); return open().catch(() => false); } });
        if (await this.layers()) await this.escape("행 오른쪽 클릭");
      }
    }
    await this.reset();
  }

  async paging() {
    await this.crawl("paging", "페이지");
    await this.reset();
  }

  async all() {
    for (const part of ["rest", "frame", "controls", "cells", "headers", "filters", "toolbar", "rows", "paging"]) {
      if (!PARTS.has(part)) continue;
      if (this.job.local && part === "frame") continue;
      try {
        await this[part]();
      } catch (error) {
        this.step = part;
        this.report("sweep-error", String(error.stack).split("\n").slice(0, 3).join(" "));
        await this.open();
      }
    }
  }
}

// ── 실행 ──

const jobs = examples().flatMap((example) => list(args.kits).flatMap((kit) => list(args.modes).filter((m) => example.modes.includes(m) && !(example.local && m === "server" && example.modes.includes("client")))
  .flatMap((mode) => list(args.widths).map((width) => ({ ...example, modes: undefined, kit, mode, width: Number(width) })))));
assert(jobs.length, "누를 예제가 없습니다");
mkdirSync(join(args.out, "shots"), { recursive: true });

const config = { configFile: "demo-site/vite.config.ts", base: "/", logLevel: "error", build: { outDir, emptyOutDir: false } };
const started = Date.now();
await build(config);
const site = await preview({ ...config, preview: { host: "127.0.0.1", port: 0, open: false } });
const base = `http://127.0.0.1:${site.httpServer.address().port}/`;
console.log(`빌드 ${Math.round((Date.now() - started) / 1000)}초 · 실행 ${jobs.length}번`);
const browser = await chromium.launch();
const results = [];
const queue = [...jobs];
await Promise.all(Array.from({ length: Number(args.workers) }, async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const context = await browser.newContext({ locale: "ko-KR", timezoneId: "Asia/Seoul", colorScheme: "light", viewport: { width: job.width, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await context.newPage();
    await page.addInitScript(installProbe, job.name);
    const run = new Run(page, job, base);
    const from = Date.now();
    try {
      await run.open();
      await run.all();
    } catch (error) {
      run.report("sweep-error", String(error.message).split("\n")[0]);
    }
    await context.close();
    results.push({ id: run.id, seconds: Math.round((Date.now() - from) / 1000), actions: run.steps.length, spent: run.spent, steps: run.steps, problems: run.problems });
    console.log(`${run.problems.length ? "문제" : "통과"} ${run.id} · 동작 ${run.steps.length} · 문제 ${run.problems.length} · ${results.at(-1).seconds}초`);
    writeFileSync(join(args.out, "results.json"), JSON.stringify(results, null, 1));
  }
}));
await browser.close();
await site.close();

const problems = results.flatMap((r) => r.problems);
const groups = Map.groupBy(problems, (p) => `${p.kind} | ${p.detail}`);
for (const [key, found] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
  console.log(`${String(found.length).padStart(4)} ${key}\n       예: ${[...new Set(found.map((p) => `${p.name}(${p.kit} ${p.mode} ${p.width})`))].slice(0, 3).join(", ")} · ${found[0].step}`);
}
console.log(`예제 ${new Set(jobs.map((j) => j.name)).size}개 · 실행 ${jobs.length}번 · 동작 ${results.reduce((n, r) => n + r.actions, 0)}번 · 문제 ${problems.length}건(${groups.size}가지)`);
process.exitCode = problems.length ? 1 : 0;
