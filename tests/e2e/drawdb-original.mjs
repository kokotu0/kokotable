// 사이트의 drawDB 관계도가 원본 drawDB 앱과 같은 배치 · 표 · 관계선으로 그려지는지 본다.
// 원본 앱(인자로 받은 폴더의 upstream-app)에 같은 스키마를 넣고 원본 ‘자동 정렬 → 왼쪽에서 오른쪽’을 누른 결과와
// 사이트 관계도의 표 위치 · 열 · 키 표시 · 열 설명(원본 ‘주석 표시’) · 관계선 경로를 그대로 비교한다.
// 툴바가 없는지, 스키마를 못 바꾸는지, 표 제목 끌기(확대한 채 · 손가락) · 화면 이동 · 확대 · Home 복원, 좁은 화면, 외부 요청 없음도 본다.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import { build, preview } from "vite";

const { chromium, expect } = createRequire(import.meta.url)("playwright/test");
const work = process.argv[2];
const shots = process.env.KOKO_SHOTS || "/tmp/drawdb-shots";
await mkdir(shots, { recursive: true });

const shop = JSON.parse(await readFile("scripts/real-data/shop.json"));
const real = JSON.parse(await readFile("scripts/real-data/schema.json"));
// 원본 자료에서 기대하는 표 · 열 · 기본 키 · 빈 값 · 관계
const expected = {
  home: {
    tables: shop.tables.map(t => ({
      name: t.name, fields: t.fields.map(f => [f.name, f.type, f.primary, !f.primary && f.missing]),
    })),
    links: shop.links.map(l => [shop.tables[l.a].name, shop.tables[l.a].fields[l.i].name, shop.tables[l.b].name]),
    pairs: shop.links.map(l => [l.a, l.i, l.b, l.j]),
  },
};
for (const [name, key] of [["seoul", "sales"], ["music", "music"]]) {
  expected[name] = {
    tables: real[key].map(t => ({
      name: t.name,
      fields: Object.entries(t.fields).map(([f, type]) => [f, type, t.primary.includes(f), !t.primary.includes(f) && t.missing.includes(f)]),
    })),
    links: real[key].flatMap(t => Object.entries(t.references).map(([f, parent]) => [t.name, f, parent])),
    pairs: real[key].flatMap((t, a) => Object.entries(t.references).map(([f, parent]) => {
      const b = real[key].findIndex(p => p.name === parent);
      return [a, Object.keys(t.fields).indexOf(f), b, Object.keys(real[key][b].fields).indexOf(f)];
    })),
  };
}

const config = { configFile: "demo-site/vite.config.ts", base: "/koko-table/", logLevel: "error", build: { outDir: join(work, "site") } };
await build(config);
const site = await preview({ ...config, preview: { host: "127.0.0.1", port: 0, open: false } });
const base = site.resolvedUrls.local[0];
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
const upstream = createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  const file = join(work, "upstream-app", path);
  const body = await readFile(file).catch(() => null);
  res.setHeader("Content-Type", (body ? types[extname(file)] : "text/html") ?? "application/octet-stream");
  res.end(body ?? await readFile(join(work, "upstream-app", "index.html")));
});
await new Promise(ok => upstream.listen(0, "127.0.0.1", ok));
const original = `http://127.0.0.1:${upstream.address().port}`;

const browser = await chromium.launch();
const failures = [];

// 원본 캔버스(#diagram)에서 표 위치 · 열 · 키 표시와 관계선을 읽는다(원본 앱과 사이트 모두 같은 부품이다).
const read = root => root.locator("#diagram").evaluate(svg => ({
  tables: [...svg.querySelectorAll(":scope > foreignObject")].map(el => ({
    name: el.querySelector(".font-bold .px-3").textContent,
    comment: el.querySelector(".line-clamp-5")?.textContent ?? "",
    comments: [...el.querySelectorAll(".h-\\[36px\\]")].map(row => row.parentElement.querySelector(".line-clamp-2")?.textContent ?? ""),
    x: Number(el.getAttribute("x")), y: Number(el.getAttribute("y")),
    color: getComputedStyle(el.querySelector(".h-\\[10px\\]")).backgroundColor,
    fields: [...el.querySelectorAll(".h-\\[36px\\]")].map(row => [
      row.querySelector("span[title]").textContent,
      [...row.querySelectorAll(".font-mono")].at(-1)?.textContent,
      !!row.querySelector('[aria-label="key_stroked"]'),
      [...row.querySelectorAll(".font-mono")].some(s => s.textContent === "?"),
    ]),
  })),
  paths: [...svg.querySelectorAll("path.relationship-path")].map(p => p.getAttribute("d")).sort(),
  cardinality: [...svg.querySelectorAll("text")].map(t => t.textContent).filter(t => t === "n" || t === "1").length,
  viewBox: svg.getAttribute("viewBox"),
}));

// 같은 원본 자료를 원본 drawDB 의 저장 모양(표 · 열 · 관계)으로 만들어 원본 앱의 IndexedDB 에 넣는다.
// 열 설명은 사이트가 그린 것과 같은 글을 원본 주석 칸에 넣는다.
function drawdbRecord(id, want, notes) {
  const tables = want.tables.map((t, a) => ({
    id: "t" + a, name: t.name, comment: notes[a].comment, x: 0, y: 0, color: "#175e7a", locked: false,
    indices: [], uniqueConstraints: [],
    fields: t.fields.map(([name, type, primary, nullable], i) => ({
      id: "t" + a + "f" + i, name, type: type.toUpperCase(), primary,
      unique: primary && t.fields.filter(o => o[2]).length === 1, notNull: !nullable,
      increment: false, unsigned: false, default: "", check: "", size: "", comment: notes[a].comments[i],
    })),
  }));
  const references = want.pairs.map(([a, i, b, j], k) => ({
    id: "r" + k, name: `fk_${tables[a].name}_${tables[a].fields[i].name}_${tables[b].name}`,
    startTableId: "t" + a, startFieldId: "t" + a + "f" + i, endTableId: "t" + b, endFieldId: "t" + b + "f" + j,
    fields: [{ startFieldId: "t" + a + "f" + i, endFieldId: "t" + b + "f" + j }],
    cardinality: "many_to_one", updateConstraint: "No action", deleteConstraint: "No action", color: "#808080",
  }));
  return {
    diagramId: id, name: id, lastModified: new Date(), database: "sqlite", gistId: "", loadedFromGistId: "",
    tables, references, areas: [], notes: [], types: [], enums: [], views: [], sqlHeader: "", pan: { x: 0, y: 0 }, zoom: 1,
  };
}

async function openOriginal(name, init, notes) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  // 원본 설정 ‘주석 표시’를 켠다(사이트 관계도와 같은 설정).
  await page.addInitScript(() => localStorage.setItem("settings", JSON.stringify({ showComments: true })));
  await page.route("**/*", route => route.request().url().startsWith(original) ? route.continue() : route.abort());
  await page.goto(original + "/editor");
  await expect.poll(() => page.evaluate(async () => (await indexedDB.databases()).some(d => d.name === "drawDB"))).toBe(true);
  await page.evaluate(record => new Promise((ok, fail) => {
    const open = indexedDB.open("drawDB");
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("diagrams", "readwrite");
      tx.objectStore("diagrams").add({ ...record, lastModified: new Date() });
      tx.oncomplete = () => { open.result.close(); ok(); };
      tx.onerror = () => fail(tx.error);
    };
  }), drawdbRecord("koko-" + name, init, notes));
  await page.goto(original + "/editor/diagrams/koko-" + name);
  await expect(page.locator("#diagram > foreignObject")).toHaveCount(init.tables.length, { timeout: 15000 });
  const seeded = JSON.stringify((await read(page)).tables.map(t => [t.x, t.y]));
  await page.getByTitle("Auto arrange").click();
  await page.getByText("Layered, left to right", { exact: true }).click();
  await expect.poll(async () => JSON.stringify((await read(page)).tables.map(t => [t.x, t.y]))).not.toBe(seeded);
  await page.keyboard.press("Control+Alt+w");
  await page.mouse.move(1435, 895);
  await page.waitForTimeout(300);
  await page.locator("#canvas").screenshot({ path: join(shots, `original-${name}.png`) });
  const result = await read(page);
  await page.close();
  return result;
}

const cases = [
  { name: "home", url: "#demo", open: page => page.locator("#demo").getByRole("tab", { name: "데이터 모델", exact: true }).click() },
  { name: "seoul", url: "?mode=client#/docs/examples/seoul" },
  { name: "music", url: "?mode=client#/docs/examples/music" },
];

async function expectAllTables(frame) {
  await expect.poll(() => frame.locator(".drawdb-view").evaluate(view => {
    const area = view.getBoundingClientRect();
    const tables = [...view.querySelectorAll("#diagram > foreignObject > div > div")];
    return tables.length > 0 && tables.every(table => {
      const r = table.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.left >= area.left - 1 && r.right <= area.right + 1 &&
        r.top >= area.top - 1 && r.bottom <= area.bottom + 1;
    });
  })).toBe(true);
}

async function openSite(c, viewport) {
  const page = await browser.newPage({ viewport, hasTouch: viewport.width < 500 });
  page.setDefaultTimeout(10000);
  const outside = [];
  page.on("pageerror", e => outside.push("pageerror " + e.message));
  page.on("request", r => {
    if (r.frame().url().includes("/drawdb/") && !r.url().startsWith(base)) outside.push("request " + r.url());
  });
  await page.goto(base + c.url);
  if (c.open) await c.open(page);
  const iframe = page.locator('iframe[title="drawDB 원본 스키마"]');
  await expect(iframe).toBeVisible({ timeout: 20000 });
  const frame = page.frameLocator('iframe[title="drawDB 원본 스키마"]');
  await expect(frame.locator("#diagram > foreignObject")).toHaveCount(expected[c.name].tables.length, { timeout: 20000 });
  await expect.poll(async () => (await read(frame)).tables.every(t => Number.isFinite(t.x))).toBe(true);
  await expectAllTables(frame);
  await iframe.scrollIntoViewIfNeeded();
  return { page, iframe, frame, outside };
}

try {
  for (const c of cases) {
    const { page, iframe, frame, outside } = await openSite(c, { width: 1440, height: 930 });
    const want = expected[c.name];
    const ours = await read(frame);
    // 표 · 열 · 자료형 · 기본 키(열쇠) · 빈 값(?) · 관계선 수가 원본 자료와 같다
    assert.deepEqual(ours.tables.map(t => ({ name: t.name, fields: t.fields })), want.tables, c.name);
    assert.equal(ours.paths.length, want.links.length, c.name + " 관계선 수");
    assert.equal(ours.cardinality, want.links.length * 2, c.name + " 관계 양끝 n · 1");
    assert.equal(ours.tables.filter(t => t.color === "rgb(217, 119, 6)").length, 1, c.name + " 기준 표 하나");
    // 열마다 한국어 설명이 보이고, 기본 키와 외래 키는 역할과 가리키는 곳을 적는다
    ours.tables.forEach((t, a) => {
      assert(t.comment, c.name + " 표 설명 " + t.name);
      t.fields.forEach(([f, , primary], i) => {
        assert(t.comments[i], `${c.name} 열 설명 ${t.name}.${f}`);
        if (primary) assert.match(t.comments[i], /기본 키/, `${t.name}.${f}`);
      });
      assert.equal(new Set(t.comments).size, t.comments.length, c.name + " 열 설명 중복 " + t.name);
    });
    for (const [a, i, b, j] of want.pairs) {
      const t = ours.tables[a];
      assert(t.comments[i].includes(`${ours.tables[b].name}.${ours.tables[b].fields[j][0]} 참조`), `${t.name}.${t.fields[i][0]} 외래 키 설명`);
    }
    if (c.name === "home") {
      const note = (table, field) => { const t = ours.tables.find(x => x.name === table); return t.comments[t.fields.findIndex(f => f[0] === field)]; };
      assert.equal(note("order_items", "order_idx"), "주문 ID · orders.idx 참조");
      assert.equal(note("orders", "idx"), "주문 ID · 기본 키");
      assert.match(note("orders", "order_no"), /키 아님/);
      assert.equal(note("customers", "city"), "도시");
    }
    // 툴바가 없고, 라이선스와 소스는 관계도 아래에서 내려받는다
    await expect(frame.locator("nav, select, output")).toHaveCount(0);
    const viewBoxEl = await frame.locator(".drawdb-view").boundingBox();
    const license = frame.getByRole("link", { name: "AGPL-3.0" });
    assert((await license.boundingBox()).y >= viewBoxEl.y + viewBoxEl.height - 1, c.name + " 라이선스 위치");
    await expect(frame.getByRole("link", { name: "원본과 수정 소스" })).toHaveAttribute("href", "./source.tar.gz");
    // 표끼리 겹치지 않는다
    const boxes = await frame.locator("#diagram > foreignObject > div > div").evaluateAll(els => els.map(e => e.getBoundingClientRect().toJSON()));
    boxes.forEach((p, k) => boxes.slice(k + 1).forEach(q => assert(
      p.right <= q.left || q.right <= p.left || p.bottom <= q.top || q.bottom <= p.top, c.name + " 표가 겹침")));
    await iframe.screenshot({ path: join(shots, `koko-${c.name}.png`) });

    // 외래 키 열에 원본 요약 창이 외래 키와 참조 표를 보여 준다
    const [child, field, parent] = want.links[0];
    const childTable = frame.locator("#diagram > foreignObject").filter({ has: frame.locator(".font-bold", { hasText: new RegExp("^" + child + "$") }) });
    const fkRow = childTable.locator(".h-\\[36px\\]").filter({ has: frame.locator(`span[title="${field}"]`) });
    await fkRow.hover();
    await expect(frame.getByText("외래 키", { exact: true })).toBeVisible();
    await expect(frame.locator("p").filter({ hasText: `참조: ${parent}(` })).toBeVisible();
    await page.mouse.move(0, 0);

    // 원본 앱에서 같은 스키마를 원본 자동 정렬로 배치한 결과와 위치 · 열 · 관계선 경로가 같다
    const theirs = await openOriginal(c.name, want, ours.tables);
    const at = list => Object.fromEntries(list.map(t => [t.name, [Math.round(t.x * 100), Math.round(t.y * 100), t.fields, t.comment, t.comments]]));
    assert.deepEqual(at(ours.tables), at(theirs.tables), c.name + " 원본 배치");
    assert.deepEqual(ours.paths, theirs.paths, c.name + " 원본 관계선");

    // 읽기 전용: 입력 칸이 없고, 열 지우기 단추는 꺼져 있고, 열 잇기 · 표 끌기 · 두 번 누르기로 바뀌지 않는다
    await expect(frame.locator("input, textarea, [contenteditable=true]")).toHaveCount(0);
    await fkRow.hover();
    await expect(fkRow.locator("button:has([aria-label=minus])")).toBeDisabled();
    const grip = await fkRow.locator("button.rounded-full").boundingBox();
    const parentRow = frame.locator("#diagram > foreignObject").filter({ has: frame.locator(".font-bold", { hasText: new RegExp("^" + parent + "$") }) })
      .locator(".h-\\[36px\\]").last();
    const target = await parentRow.boundingBox();
    await page.mouse.move(grip.x + 5, grip.y + 5);
    await page.mouse.down();
    await page.mouse.move(target.x + 40, target.y + 18, { steps: 8 });
    await page.mouse.up();
    const header = childTable.locator(".font-bold .px-3");
    const childIndex = ours.tables.findIndex(t => t.name === child);
    const view = frame.locator(".drawdb-view");
    const zoomOf = async () => Number(await view.getAttribute("data-zoom"));
    const first = await zoomOf();
    // 열 줄을 끌면 표는 그대로다(화면만 움직인다). 제목 두 번 누르기로 편집 창이 열리지 않는다
    const before = await read(frame);
    const rowBox = await fkRow.boundingBox();
    await page.mouse.move(rowBox.x + 60, rowBox.y + 18);
    await page.mouse.down();
    await page.mouse.move(rowBox.x + 160, rowBox.y + 80, { steps: 8 });
    await page.mouse.up();
    await header.dblclick();
    const after = await read(frame);
    assert.deepEqual(after.paths.length, want.links.length);
    // 포인터가 올라간 열은 자료형 대신 (꺼진) 지우기 단추를 보이므로 열 이름과 순서로 비교한다
    const names = t => [t.x, t.y, t.fields.map(f => f[0])];
    assert.deepEqual(after.tables.map(names), before.tables.map(names), c.name + " 열을 끌어 표가 옮겨짐");
    assert.notEqual(after.viewBox, before.viewBox, c.name + " 빈 곳 끌기로 화면이 움직이지 않음");
    await expect(frame.locator(".semi-sidesheet-inner:visible")).toHaveCount(0);

    // 확대한 채 표 제목을 끌면 그 표만 마우스를 따라 옮겨지고 관계선이 따라오며 화면은 그대로다
    await view.press("Home");
    await expectAllTables(frame);
    await iframe.scrollIntoViewIfNeeded();
    const center = await view.boundingBox();
    // 표 위 팝오버를 벗어나 캔버스의 빈 여백에서 확대한다.
    await page.mouse.move(center.x + 5, center.y + center.height / 2);
    await expect.poll(() => view.evaluate(v => v.contains(document.elementFromPoint(5, v.clientHeight / 2)))).toBe(true);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await expect.poll(zoomOf).toBeGreaterThan(first);
    await page.keyboard.up("Control");
    const zoomed = await zoomOf();
    const pre = await read(frame);
    const hb = await header.boundingBox();
    await page.mouse.move(hb.x + 10, hb.y + hb.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb.x + 90, hb.y + hb.height / 2 + 60, { steps: 4 });
    const mid = await read(frame);
    assert.notDeepEqual(mid.paths, pre.paths, c.name + " 끄는 동안 관계선이 따라오지 않음");
    await page.mouse.move(hb.x + 130, hb.y + hb.height / 2 + 60, { steps: 4 });
    await page.mouse.up();
    const post = await read(frame);
    assert.equal(post.viewBox, pre.viewBox, c.name + " 표를 끌었는데 화면이 움직임");
    post.tables.forEach((t, k) => {
      const p = pre.tables[k];
      if (k === childIndex) {
        assert(Math.abs((t.x - p.x) * zoomed - 120) <= 1 && Math.abs((t.y - p.y) * zoomed - 60) <= 1, `${c.name} 표 이동량 ${t.x - p.x},${t.y - p.y}`);
      } else assert.deepEqual([t.x, t.y], [p.x, p.y], c.name + " 다른 표가 옮겨짐");
      assert.deepEqual(t.fields.map(f => f[0]), p.fields.map(f => f[0]));
    });
    assert.notDeepEqual(post.paths, pre.paths, c.name + " 관계선이 그대로");
    await page.waitForTimeout(300);
    assert.deepEqual((await read(frame)).tables.map(t => [t.x, t.y]), post.tables.map(t => [t.x, t.y]), c.name + " 표가 되돌아감");
    await iframe.screenshot({ path: join(shots, `koko-${c.name}-moved.png`) });

    // 방향키 · F(전체 맞춤) · Home(처음 배치와 배율)
    await view.focus();
    const moved = (await read(frame)).viewBox;
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => (await read(frame)).viewBox).not.toBe(moved);
    await page.keyboard.press("f");
    await page.keyboard.press("Home");
    await expect.poll(zoomOf).toBe(first);
    await expectAllTables(frame);
    const home = await read(frame);
    assert.deepEqual(home.tables.map(t => [t.x, t.y]), ours.tables.map(t => [t.x, t.y]), c.name + " Home 으로 처음 배치");
    assert.deepEqual(home.paths, ours.paths, c.name + " Home 관계선");
    assert.equal(home.viewBox, ours.viewBox, c.name + " Home 처음 보기");
    await expect(frame.locator("input, textarea, [contenteditable=true]")).toHaveCount(0);
    assert.deepEqual(outside, [], c.name + " 외부 요청 · 오류");
    await page.close();

    // 좁은 화면도 처음에는 모든 표가 보이고 손가락으로 표를 옮길 수 있다.
    const narrow = await openSite(c, { width: 390, height: 844 });
    const small = await read(narrow.frame);
    assert.deepEqual(small.paths, ours.paths, c.name + " 좁은 화면 관계선");
    assert.deepEqual(small.tables.map(t => [t.x, t.y]), ours.tables.map(t => [t.x, t.y]), c.name + " 좁은 화면 배치");
    const scale = Number(await narrow.frame.locator(".drawdb-view").getAttribute("data-zoom"));
    assert(scale > 0 && scale < 1);
    assert(await narrow.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), c.name + " 가로 넘침");
    const frameBox = await narrow.iframe.boundingBox();
    assert(frameBox.x >= 0 && frameBox.x + frameBox.width <= 390, c.name + " 관계도 폭");
    const baseIndex = small.tables.findIndex(t => t.color === "rgb(217, 119, 6)");
    const baseTable = narrow.frame.locator("#diagram > foreignObject").nth(baseIndex);
    const baseBox = await baseTable.boundingBox();
    const viewBox = await narrow.frame.locator(".drawdb-view").boundingBox();
    assert(baseBox.x < viewBox.x + viewBox.width && baseBox.x + baseBox.width > viewBox.x &&
      baseBox.y >= viewBox.y - 1 && baseBox.y + 60 <= viewBox.y + viewBox.height, c.name + " 기준 표가 첫 화면에 없음");
    await narrow.iframe.screenshot({ path: join(shots, `koko-${c.name}-390.png`) });
    const cdp = await narrow.page.context().newCDPSession(narrow.page);
    const touch = async (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const tb = await baseTable.locator(".font-bold .px-3").boundingBox();
    const sx = tb.x + tb.width / 2, sy = tb.y + tb.height / 2;
    await touch("touchStart", sx, sy);
    for (let k = 1; k <= 5; k++) await touch("touchMove", sx + 8 * k, sy + 6 * k);
    await touch("touchEnd");
    const touched = await read(narrow.frame);
    assert.equal(touched.viewBox, small.viewBox, c.name + " 손가락으로 표를 끌었는데 화면이 움직임");
    touched.tables.forEach((t, k) => k === baseIndex
      ? assert(Math.abs((t.x - small.tables[k].x) * scale - 40) <= 1 && Math.abs((t.y - small.tables[k].y) * scale - 30) <= 1, c.name + " 손가락 표 이동")
      : assert.deepEqual([t.x, t.y], [small.tables[k].x, small.tables[k].y]));
    const v1 = touched.viewBox;
    // 화면 안에 보이는 빈 곳(표 밖)에서 손가락으로 끈다
    const spot = await narrow.frame.locator(".drawdb-view").evaluate((v, maxY) => {
      const r = v.getBoundingClientRect();
      for (let y = r.top + 20; y < Math.min(r.bottom, maxY); y += 20) {
        for (let x = r.right - 20; x > r.left + 150; x -= 20) {
          if (!document.elementFromPoint(x, y)?.closest("foreignObject")) return { x, y };
        }
      }
    }, 844 - frameBox.y - 10);
    assert(spot, c.name + " 좁은 화면 빈 곳");
    const [px, py] = [frameBox.x + spot.x, frameBox.y + spot.y];
    await touch("touchStart", px, py);
    for (let k = 1; k <= 5; k++) await touch("touchMove", px - 25 * k, py);
    await touch("touchEnd");
    assert.notEqual((await read(narrow.frame)).viewBox, v1, c.name + " 좁은 화면 손가락 끌기");
    assert.deepEqual(narrow.outside, [], c.name + " 좁은 화면 외부 요청 · 오류");
    await narrow.page.close();
    console.log(c.name, "원본과 같음 · 표", ours.tables.length, "관계", ours.paths.length);
  }
} catch (error) {
  failures.push(error);
} finally {
  await browser.close();
  await site.close();
  upstream.close();
}
if (failures.length) throw failures[0];
