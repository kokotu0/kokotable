import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { build, loadConfigFromFile, preview } from "vite";
const { chromium } = createRequire(import.meta.url)("playwright");

const rows = Number(process.env.PERF_ROWS ?? 30000);
const rounds = Number(process.env.PERF_ROUNDS ?? 7);
const outDir = await mkdtemp(resolve(tmpdir(), "koko-browser-"));
const root = resolve("tests/perf");
const samples = xs => xs.toSorted((a, b) => a - b);
const round = n => Math.round(n * 10) / 10;
const median = xs => {
  const s = samples(xs);
  return round((s[Math.floor(s.length / 2)] + s[Math.floor((s.length - 1) / 2)]) / 2);
};
const spread = xs => [median(xs), round(Math.min(...xs)), round(Math.max(...xs))];

// 배포 코드에 계측을 남기지 않고 두 키트가 함께 쓰는 칸 계산과 검색 타이머에만 표시한다.
const counters = {
  name: "koko-timings",
  enforce: "pre",
  transform(code, id) {
    const marker = id.endsWith("/body/useCell.ts") ? "return cellState(cell, options);"
      : id.endsWith("/state/useTableSearch.ts") ? "timerRef.current = setTimeout(() => {" : null;
    if (!marker) return;
    assert.equal(code.split(marker).length, 2);
    return marker.startsWith("return")
      ? code.replace(marker, "window.cellCalls++; " + marker)
      : code.replace(marker, marker + " window.applied = performance.now();");
  },
};

function instrument() {
  window.cellCalls = 0;
  window.commits = 0;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, inject: () => 1, onCommitFiberUnmount() {},
    onCommitFiberRoot() { window.commits++; },
  };
  const body = () => document.querySelector("tbody")?.textContent;
  window.arm = (event, action) => {
    const old = body();
    window.result = new Promise(resolve => {
      document.addEventListener(event, () => {
        const start = performance.now(), cells = window.cellCalls, commits = window.commits;
        window.applied = 0;
        const observer = new MutationObserver(() => {
          const visible = action === "open" ? document.querySelector("tbody input")
            : action === "commit" || action === "cancel" ? !document.querySelector("tbody input")
            : body() && body() !== old;
          if (!visible) return;
          observer.disconnect();
          clearTimeout(timeout);
          // DOM 반영 뒤 한 번의 그리기 기회를 지나 다음 프레임에서 읽는다.
          requestAnimationFrame(() => requestAnimationFrame(() => {
            const end = performance.now();
            resolve({
              ms: end - start, work: end - (window.applied || start),
              cells: window.cellCalls - cells, commits: window.commits - commits,
            });
          }));
        });
        observer.observe(document.body, { subtree: true, childList: true, characterData: true });
        const timeout = setTimeout(() => { observer.disconnect(); resolve(null); }, 8000);
      }, { once: true, capture: true });
    });
  };
}

async function measure(browser, url, kit, pivot) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1080 } });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", e => { errors.push(e); console.error(e); });
  await page.addInitScript(instrument);
  const session = await page.context().newCDPSession(page);
  async function heap() {
    await session.send("HeapProfiler.collectGarbage");
    return round((await session.send("Runtime.getHeapUsage")).usedSize / 1048576);
  }
  const $ = selector => page.locator(selector).first();
  const memory = [], groupHeap = [], series = {}, frames = [];
  const ready = pivot ? "tbody td" : 'td.koko-cell[data-column-id="quantity"]';
  await page.goto(`${url}?kit=${kit}&rows=${rows}${pivot ? "&pivot" : ""}`);
  await $(ready).waitFor();
  // 가상화의 여분 행 수는 그려진 행 높이를 재는 동안 바뀐다.
  const snapshot = () => page.locator("tbody tr:not([aria-hidden])").evaluateAll((list, all) =>
    list.slice(0, all ? list.length : 5).map(row => row.textContent), pivot);
  const initial = await snapshot();
  const done = async (name, action, event = "click") => {
    await page.evaluate(([event, name]) => window.arm(event, name), [event, name]);
    await action();
    const result = await page.evaluate(() => Promise.race([window.result, new Promise(r => setTimeout(() => r(null), 9000))]));
    assert.ok(result, `${kit} ${name} 화면 변화 없음`);
    // 준비 주기에 같은 편집기를 여러 번 열어도 통계에는 다음 주기부터만 넣는다.
    if (!warming || !series[name]) (series[name] ??= []).push(result);
    return result;
  };
  const click = (name, selector) => done(name, () => $(selector).click());
  const undo = async () => {
    await click("undo", "#undo");
    assert.deepEqual(await snapshot(), initial);
  };
  memory.push(await heap());
  let warming = true;
  for (let i = 0; i <= rounds; i++) {
    warming = i === 0;
    if (pivot) {
      await click("axis", "#axis");
      await click("axisRestore", "#axis");
      await click("value", "#value");
      await click("valueRestore", "#value");
      assert.deepEqual(await snapshot(), initial);
    } else {
      for (const column of ["amount", "customer.name", "customerLabel"]) {
        await click(column, `th[data-column-id="${column}"] .koko-header-sort`);
        assert.ok(await $(`th[data-column-id="${column}"]`).getAttribute("aria-sort"));
        await undo();
      }
      for (const text of ["ACME", "볼트"]) {
        const field = $(".koko-global-search input");
        const result = await done(text, () => field.fill(text), "input");
        assert.ok(result.ms - result.work > 290, "검색 대기 시간");
        const total = Number(await $("[data-total]").getAttribute("data-total"));
        assert.ok(total > 0 && total < rows);
        await undo();
        assert.equal(await field.inputValue(), "");
      }
      const editor = $("tbody input"), quantity = $(ready);
      const original = await quantity.textContent();
      const edit = async (value, key) => {
        await click("open", ready);
        await editor.fill(value);
        await done(key === "Escape" ? "cancel" : "commit", () => editor.press(key), "keydown");
        const expected = key === "Escape" ? original : value;
        assert.equal(await quantity.textContent(), expected);
        assert.ok((await $('td[data-column-id="customerLabel"]').textContent()).endsWith(`(${expected})`));
      };
      await edit("77", "Escape");
      await edit("77", "Enter");
      await edit(original, "Enter");
      await click("group", "#group");
      if (warming) groupHeap.push(await heap());
      await click("expand", "tr[data-group-depth] td[data-group-cell=value]");
      const second = 'tr[data-group-depth="1"]';
      await click("leaves", second + " td[data-group-cell=value]");
      await quantity.waitFor();
      if (warming) groupHeap.push(await heap());
      await done("foldLeaves", () => $(second).press("Enter"), "keydown");
      await quantity.waitFor({ state: "detached" });
      await done("collapse", () => $("tr[data-group-depth]").press("Enter"), "keydown");
      await undo();
      const scroll = await page.evaluate(async () => {
        const el = document.querySelector(".koko-table");
        const frame = () => new Promise(requestAnimationFrame);
        const times = [await frame()], cells = window.cellCalls, commits = window.commits;
        for (let j = 1; j <= 48; j++) {
          el.scrollTop = 140 * Math.min(j, 48 - j);
          times.push(await frame());
          if (j === 24 && el.scrollTop < 3000) throw Error("스크롤 범위 부족");
        }
        await frame();
        return {
          ms: times.at(-1) - times[0], cells: window.cellCalls - cells, commits: window.commits - commits,
          gaps: times.slice(1).map((t, j) => t - times[j]),
        };
      });
      if (i) frames.push(...scroll.gaps);
      (series.scroll ??= []).push(scroll);
      assert.equal(await quantity.textContent(), original);
    }
    if (i === 0 || i === rounds) memory.push(await heap());
  }
  assert.ok(await page.evaluate(() => window.commits > 0 && (window.cellCalls > 0 || location.search.includes("pivot"))));
  const summary = {};
  for (const [name, [first, ...rest]] of Object.entries(series)) {
    if (name.endsWith("Restore") || name === "undo") continue;
    summary[name] = [round(first.ms), ...spread(rest.map(r => r.ms)), median(rest.map(r => r.commits)), median(rest.map(r => r.cells))];
    if (first.work && first.work !== first.ms) summary[name].push(...spread(rest.map(r => r.work)));
  }
  if (frames.length) summary.frames = [median(frames), round(samples(frames)[Math.ceil(frames.length * .95) - 1]), frames.filter(ms => ms > 32).length, frames.length];
  if (!pivot) {
    await $("#column").click();
    await $('td[data-column-id="amount"]').waitFor({ state: "detached" });
    await $("#column").click();
    await $('td[data-column-id="amount"]').waitFor();
    if (kit === "shadcn") {
      await $("#mark").click();
      await $("tr.marked-row td.marked-cell").waitFor();
      await $("#mark").click();
      await $(".marked-row, .marked-cell").waitFor({ state: "detached" });
    }
    const field = $(".koko-global-search input");
    await field.fill("없는 주문 (".repeat(512));
    await $(".koko-empty-state").waitFor();
    await field.fill("");
    await $(ready).waitFor();
    await page.reload();
    await $(ready).waitFor();
    await page.goto(page.url() + "&pivot");
    await $("#axis").waitFor();
    await page.goBack();
    await $(ready).waitFor();
    assert.deepEqual(await snapshot(), initial);
  }
  assert.deepEqual(errors, []);
  console.log("WEB", JSON.stringify({ kit, pivot, memory, groupHeap, ...summary }));
  await page.close();
}

let browser, server;
try {
  const { config } = await loadConfigFromFile({ command: "build", mode: "production" }, resolve("demo-site/vite.config.ts"));
  const options = { configFile: false, root, publicDir: false, logLevel: "error", build: { outDir, rollupOptions: { input: resolve(root, "browser.html") } } };
  await build({ ...options, resolve: config.resolve, plugins: [...config.plugins.slice(0, 2), counters] });
  server = await preview({ ...options, preview: { host: "127.0.0.1", port: 0 } });
  browser = await chromium.launch();
  console.log("WEB", JSON.stringify({ chromium: browser.version(), rows, rounds }));
  for (const kit of ["mui", "shadcn"]) {
    for (const pivot of [false, true]) {
      await measure(browser, `http://127.0.0.1:${server.httpServer.address().port}/browser.html`, kit, pivot);
    }
  }
} finally {
  await browser?.close();
  await server?.close();
  await rm(outDir, { recursive: true, force: true });
}
