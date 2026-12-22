/**
 * 스토리 하나를 띄우고, 눌러 보고, **화면을 찍거나 DOM 을 재는** 개발용 도구. 의존성 0 — CDP 를 직접 쓴다.
 *
 * 왜 있나: 다단 머리·고정·달력처럼 **"보이는 모양" 자체가 계약**인 것들은 jsdom 테스트가 통과해도 화면에서
 * 틀릴 수 있다. 실제로 0.98.7~0.98.9 의 결함 셋(placeholder 화살표 · 고정 colgroup 폭 · 손잡이 드래그)은
 * 이 도구로 눈과 숫자를 맞춰 보고 잡았다. 테스트를 대신하지 않는다 — **테스트를 어디에 쓸지 알려 준다.**
 *
 * 쓰기 (먼저 `npm run storybook` — 이 저장소는 6007):
 *   node scripts/story-probe.mjs <스토리 id> <out.png> [--click "<이름>"]... [--eval "<식>"] [--w 1100] [--h 800]
 *
 * - `<스토리 id>` 는 스토리북 사이드바 주소의 `?path=/story/<여기>` 다. 한글이어도 그대로 주면 된다.
 * - `--click` 은 aria-label 또는 글자가 맞는 단추·메뉴 항목을 누른다. 여러 번 줄 수 있다(순서대로).
 * - `--eval` 은 페이지에서 식을 돌려 결과를 JSON 으로 찍는다. 폭·순서·computed 값을 재는 자리다.
 *
 * 보기:
 *   node scripts/story-probe.mjs "묶음-머리--묶음머리" /tmp/a.png \
 *     --click "item_code 컬럼 메뉴" --click "왼쪽 고정" \
 *     --eval '(() => { const t = [...document.querySelectorAll("table")].find((x) => x.querySelector("colgroup")); ... })()'
 *
 * 찍은 png 는 `sips -c <높이> <폭> --cropOffset <y> <x> in.png --out out.png` 로 잘라 보면 읽기 쉽다.
 */
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const argv = process.argv.slice(2);
const storyId = argv[0];
const out = argv[1];
const clicks = [];
let W = 1100, H = 800, EVAL = null;
for (let i = 2; i < argv.length; i++) {
  if (argv[i] === "--click") clicks.push(argv[++i]);
  else if (argv[i] === "--w") W = Number(argv[++i]);
  else if (argv[i] === "--h") H = Number(argv[++i]);
  else if (argv[i] === "--eval") EVAL = argv[++i];
}

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const profile = mkdtempSync(join(tmpdir(), "cdp-"));
const port = 9222 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2",
  `--window-size=${W},${H}`, `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function targets() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === "page");
      if (page) return page;
    } catch { /* 아직 안 떴다 */ }
    await sleep(250);
  }
  throw new Error("Chrome 디버깅 포트가 안 열렸다");
}

const page = await targets();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });

let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((resolve) => {
  const n = ++id;
  pending.set(n, resolve);
  ws.send(JSON.stringify({ id: n, method, params }));
});

await send("Page.enable");
await send("Runtime.enable");
const BASE = process.env.STORYBOOK_URL ?? "http://localhost:6007";
const url = `${BASE}/iframe.html?id=${encodeURIComponent(storyId)}&viewMode=story`;
await send("Page.navigate", { url });
await sleep(3500);

for (const label of clicks) {
  const expr = `
    (() => {
      const want = ${JSON.stringify(label)};
      const all = [...document.querySelectorAll('button,[role="button"],[role="menuitem"],li,[role="option"]')];
      const hit = all.find((el) => {
        const a = el.getAttribute('aria-label') || el.textContent.trim();
        return a === want || a.includes(want);
      });
      if (!hit) return 'NOT FOUND: ' + want;
      hit.click();
      return 'ok';
    })()`;
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true });
  const v = r.result?.result?.value;
  if (v !== "ok") console.error(v);
  await sleep(600);
}

if (EVAL) {
  const r = await send("Runtime.evaluate", { expression: EVAL, returnByValue: true, awaitPromise: true });
  console.log(JSON.stringify(r.result?.result?.value ?? r.result, null, 1));
}

const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
writeFileSync(out, Buffer.from(shot.result.data, "base64"));
console.log("saved", out);
ws.close();
chrome.kill();
process.exit(0);
