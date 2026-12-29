// 시작하기 글대로 만든 새 앱을 **배포용으로 빌드해** 브라우저에서 눌러 본다. 개발 서버와 문서 사이트에서는 보이지 않는 것을 잡는다 —
// 빌드 도구가 바꿔 적은 색(투명한 메뉴), 키트의 스타일에 지는 class(돋보기가 글자를 덮음), 앱이 정하지 않은 글꼴과 테두리 색.
//   npm run build && node tests/consumer/fresh-app.mjs [kokotable 설치 대상]     (playwright 는 NODE_PATH 에서 찾는다. ONLY=mui 로 일부만, ENGINE=webkit 으로 다른 브라우저에서 돌린다)
import assert from "node:assert/strict";
import { execFileSync, execFile } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { promisify } from "node:util";

const { [process.env.ENGINE ?? "chromium"]: engine } = createRequire(import.meta.url)("playwright");
const root = resolve(import.meta.dirname, "../..");
const work = mkdtempSync(join(tmpdir(), "koko-fresh-"));
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
process.on("exit", () => rmSync(work, { recursive: true, force: true }));

const target = process.argv[2] ?? join(work, JSON.parse(execFileSync("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", work], { cwd: root, encoding: "utf8" }))[0].filename);
writeFileSync(join(work, "package.json"), '{"private":true,"type":"module"}');
// 판을 못 박는다 — 다른 패키지의 새 판 때문에 이 검사가 갑자기 깨지지 않게
execFileSync("npm", ["i", "--no-audit", "--no-fund", "--silent", target, "react@19.3.1", "react-dom@19.3.1", "@tanstack/react-table@8.21.3", "@mui/material@7.3.11", "@emotion/react@11.14.0", "@emotion/styled@11.14.1",
  "@mantine/core@9.9.2", "@mantine/hooks@9.9.2", "tailwindcss@4.3.5", "class-variance-authority@0.7.1", "vite@8.4.6", "@vitejs/plugin-react@6.4.0", "@tailwindcss/vite@4.3.5"], { cwd: work, stdio: "inherit" });

// 설치만 한 코딩 도구도 이 버전의 사용 가이드를 읽을 수 있어야 한다.
assert.equal(readFileSync(join(work, "node_modules/kokotable/llms.txt"), "utf8"), readFileSync(join(root, "llms.txt"), "utf8"));

// 앱 코드는 시작하기 글에서 그대로 가져온다. MUI 가 아닌 키트는 설치 글이 바꾸라는 것(렌더러 · CSS)만 바꾼다
const guide = readFileSync(join(root, "demo-site/docs/getting-started.md"), "utf8");
const blockOf = (text, name) => text.match(new RegExp("^```tsx[^\\n]*\\n(// src/" + name + "\\.tsx\\n[^]*?)^```", "m"))[1];
const block = name => blockOf(guide, name);
// 표 밖에 따로 놓는 부품(피벗 설정)도 키트의 테마를 받는지 본다
const analysis = blockOf(readFileSync(join(root, "demo-site/docs/guides/pivot-panel.md"), "utf8"), "OrdersAnalysis");
const STYLES = 'import "kokotable/styles.css";';
const kits = {
  mui: main => main,
  mantine: main => main.replace(STYLES, STYLES + '\nimport "@mantine/core/styles.layer.css";'),
  shadcn: main => main.replace(STYLES, 'import "./index.css";'),
  tailwind: main => main.replace(STYLES, 'import "./index.css";'),
};
// 앱이 색 체계를 정하는 방법 — 아무것도 적지 않은 앱, CSS 로 적은 앱, 키트의 다크 테마
const wrap = (main, imports, open, close) => main.replace(STYLES, STYLES + "\n" + imports).replace("<KokoProvider", open + "<KokoProvider").replace("</KokoProvider>", "</KokoProvider>" + close);
const MANTINE = 'import { MantineProvider } from "@mantine/core";';
const flipped = `@theme { --color-background: #fff; --color-foreground: #111; --color-muted: #eee; }
@layer base { .dark { color-scheme: dark; --color-background: #101828; --color-foreground: #f0f0f0; --color-muted: #1e293b; } }`;
// 부품을 따로 놓은 앱 — MUI 는 Stack, 나머지는 Tailwind 의 space-y-6 과 같은 CSS 로 24px 씩 띄운다
const placed = (page, kit) => (kit === "mui" ? 'import { Stack } from "@mui/material";\n' : "") + page
  .replace("KokoTable, useKokoTable", "ExportButtons, FilterArea, Pagination, SearchBar, SearchField, TableContent, TableRoot, useKokoTable")
  .replace('<KokoTable table={table} title="주문" />', `<TableRoot table={table}>${kit === "mui" ? '<Stack id="host" spacing={3}>' : '<div id="host">'}<SearchField /><FilterArea /><SearchBar /><ExportButtons /><TableContent /><Pagination />${kit === "mui" ? "</Stack>" : "</div>"}</TableRoot>`);
const apps = [
  ...Object.keys(kits).map(kit => ({ name: kit, kit, popup: "light" })),
  // Mantine 은 뺀다 — 밝기를 MantineProvider 가 정하므로 CSS 로 따로 적지 않는다
  // MUI 는 CSS 가 OS 를 따라도 메뉴까지 MUI 테마의 밝기다
  ...["mui", "shadcn", "tailwind"].map(kit => ({ name: kit + "-lightdark", kit, css: ":root { color-scheme: light dark; }", os: "dark", popup: kit === "mui" ? "light" : "dark" })),
  // CSS 밖에서 정한 밝기, `--color-*` 를 직접 바꾸는 앱, 층 밖의 초기화
  { name: "shadcn-meta-dark", kit: "shadcn", head: '<meta name="color-scheme" content="dark">', popup: "dark" },
  { name: "shadcn-meta-lightdark", kit: "shadcn", head: '<meta name="color-scheme" content="light dark">', os: "dark", popup: "dark" },
  { name: "shadcn-style-lightdark", kit: "shadcn", html: 'style="color-scheme: light dark"', os: "dark", popup: "dark" },
  ...["shadcn", "tailwind"].map(kit => ({ name: kit + "-theme-dark", kit, html: 'class="dark"', theme: flipped, popup: "dark" })),
  { name: "mui-reset", kit: "mui", css: "* { margin: 0; padding: 0; box-sizing: border-box; }", popup: "light" },
  { name: "mui-dark", kit: "mui", popup: "dark", pivot: true, page: page => page.replace("rows: ORDERS, columns }", 'rows: ORDERS, columns, cellErrors: { "1": { amount: "1 이상" } } }'), edit: main => wrap(main, 'import { createTheme, ThemeProvider } from "@mui/material";\nconst dark = createTheme({ palette: { mode: "dark" } });', "<ThemeProvider theme={dark}>", "</ThemeProvider>")
    .replace('import { OrdersPage }', 'import { OrdersAnalysis } from "./OrdersAnalysis";\nimport { OrdersPage }').replace("<OrdersPage />", "<OrdersPage /><OrdersAnalysis rows={[]} />") },
  // 켠 채로 테마를 여러 번 바꾸고 표를 치웠다 다시 놓아도 페이지가 살아 있어야 한다
  ...["light", "dark"].map(start => ({ name: "mui-toggle-" + start, kit: "mui", popup: start, toggle: true, edit: main => wrap(main, `import { useState } from "react";
import { createTheme, ThemeProvider } from "@mui/material";
const themes = { light: createTheme(), dark: createTheme({ palette: { mode: "dark" } }) };
function Switch({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<"light" | "dark">("${start}");
  const [shown, setShown] = useState(true);
  return <ThemeProvider theme={themes[mode]}><button id="theme" data-mode={mode} onClick={() => setMode(mode === "light" ? "dark" : "light")}>테마</button><button id="shown" onClick={() => setShown(!shown)}>표</button>{shown && children}</ThemeProvider>;
}`, "<Switch>", "</Switch>") })),
  // 앱의 `--color-*` 는 MUI 테마가 덮지 않는다
  { name: "mui-tailwind", kit: "mui", popup: "light", edit: main => main.replace(STYLES, 'import "./index.css";'), theme: '@source "../src";\n@theme { --color-secondary: #ff5500; }',
    page: page => page.replace('header: "주문번호"', 'header: "주문번호", cell: ({ value }) => <span id="app-cell" className="bg-secondary">{value}</span>') },
  // 부품을 앱의 배치에 따로 놓는다 — 사이 간격이 그대로여야 한다
  ...["mui", "mantine", "shadcn", "tailwind"].map(kit => ({ name: kit + "-placed", kit, popup: "light", placed: true, css: kit === "mui" ? "" : "#host > :not(:last-child) { margin-block-end: 24px; }", page: page => placed(page, kit) })),
  // MantineProvider 가 있는 페이지의 다른 키트 — Mantine 은 <html> 에 제 밝기(밝음)를 적지만, 표는 제 키트와 앱의 밝기를 따라야 한다
  { name: "shadcn-dark-in-mantine", kit: "shadcn", html: 'class="dark"', theme: flipped, popup: "dark", edit: main => wrap(main, MANTINE, "<MantineProvider>", "</MantineProvider>") },
  { name: "mui-dark-in-mantine", kit: "mui", popup: "dark", edit: main => wrap(main, MANTINE + '\nimport { createTheme, ThemeProvider } from "@mui/material";\nconst dark = createTheme({ palette: { mode: "dark" } });', "<MantineProvider><ThemeProvider theme={dark}>", "</ThemeProvider></MantineProvider>") },
  // 단추가 둘 놓이는 필터 칸 — 글이 단추 밑으로 들어가지 않아야 한다
  ...Object.keys(kits).map(kit => ({ name: kit + "-compact", kit, popup: "light", compact: true, page: page => page.replace('header: "고객"', 'header: "고객", filter: { type: "text", layout: "compact" }') })),
  // 밝기가 같으면 앱이 @theme 에 정한 색을 표가 그대로 쓴다
  { name: "mantine-tailwind", kit: "mantine", popup: "light", edit: main => main.replace(STYLES, 'import "@mantine/core/styles.layer.css";\nimport "./index.css";'), theme: "@theme { --color-background: #ffeedd; }" },
  // Mantine 의 밝기는 밝은데 앱 CSS 는 OS 를 따른다
  { name: "mantine-lightdark", kit: "mantine", css: ":root { color-scheme: light dark; }", os: "dark", popup: "light" },
  // MantineProvider 는 밝은 채로 두고 페이지만 CSS 로 어둡게 칠한 앱 — 밝은 칸 위의 글이 페이지의 흰 글자색을 물려받지 않아야 한다
  { name: "mantine-cssdark", kit: "mantine", css: ":root { color-scheme: dark; } body { background: #111; color: #eee; }", popup: "light" },
  // 앱이 직접 만든 감싸개는 전처럼 표에만 두른다 — 메뉴에도 두르면 빈 상자가 하나 더 보인다
  { name: "custom-boundary", kit: "tailwind", popup: "light", boundary: true, edit: main => main.replace(STYLES, STYLES + '\nimport { defineRenderer } from "kokotable/renderers/core";\nconst framed = defineRenderer(tailwindRenderer, { Boundary: ({ children }) => <div className="app-frame" style={{ border: "1px solid red", padding: 8 }}>{children}</div> });').replace("renderer={tailwindRenderer}", "renderer={framed}") },
  // 앱의 창 안에 둔 표 — 메뉴와 편집 창이 창 위에 열리고, Esc 는 맨 위 것만 닫고, 창보다 위에 두는 알림은 가리지 않아야 한다
  ...Object.entries({
    mui: ['import { Dialog, Snackbar } from "@mui/material";', '<Dialog open={open} onClose={close} fullWidth maxWidth="lg"><div id="dialog">', "</div></Dialog>", '<Snackbar open><b id="toast">알림</b></Snackbar>'],
    mantine: ['import { Affix, MantineProvider, Modal } from "@mantine/core";', '<Modal opened={open} onClose={close} size="70rem"><div id="dialog">', "</div></Modal>", '<Affix zIndex={400} position={{ bottom: 0, left: 0 }}><b id="toast">알림</b></Affix>'],
    ...Object.fromEntries(["shadcn", "tailwind"].map(kit => [kit, ['import { Dialog } from "radix-ui";', '<Dialog.Root open={open} onOpenChange={close}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content aria-describedby={undefined} className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-full max-w-[calc(100%-2rem)] -translate-1/2 overflow-auto bg-white p-6"><Dialog.Title>창</Dialog.Title><div id="dialog">', "</div></Dialog.Content></Dialog.Portal></Dialog.Root>", '<b id="toast" className="fixed bottom-0 left-0 z-[999]">알림</b>']])),
  }).map(([kit, [imports, open, close, toast]]) => ({ name: kit + "-dialog", kit, dialog: true,
    edit: main => wrap(main, `import { useState } from "react";\n${imports}\nfunction InDialog({ children }: { children: React.ReactNode }) {\n  const [open, setOpen] = useState(false), close = () => setOpen(false);\n  return <><button id="open" onClick={() => setOpen(true)}>열기</button>${open}{children}${close}${toast}</>;\n}`, kit === "mantine" ? "<MantineProvider><InDialog>" : "<InDialog>", kit === "mantine" ? "</InDialog></MantineProvider>" : "</InDialog>"),
    page: page => page.replace("rows: ORDERS, columns }", 'rows: ORDERS, columns, edit: { mode: "modal", onSave: async () => {} } }').replace('filter: "multiSelect" }', 'filter: "multiSelect", edit: true }') })),
  // 칸 편집 — 저장이 거부된 칸의 오류 표시, 편집을 끝낸 뒤의 초점
  ...Object.keys(kits).map(kit => ({ name: kit + "-edit", kit, cellEdit: true, page: page => page
    .replaceAll(/(key: "(?:order_no|customer.name|status|amount|ordered_at)", header: "[^"]+")/g, "$1, edit: true")
    .replace(/^\]\);/m, `  { type: "text", key: "customer.grade", header: "등급", options: ["VIP", "GOLD"], edit: { variant: "chip" } },
  { type: "text", key: "customer.idx", header: "번호", options: ["1", "2"], edit: { variant: "button" } },\n]);`)
    .replace("rows: ORDERS, columns }", `rows: ORDERS, columns, rowId: row => String(row.idx), edit: { mode: "cell", activate: "doubleClick", onCommit: (value) => {
      if (value === "바로 거부") return Promise.reject(new Error("거부됨"));
      return new Promise<void>((done, fail) => setTimeout(value === "늦게 거부" ? () => fail(new Error("거부됨")) : done, 300));
    } } }`) })),
  // 앱이 만든 편집기 — 항목이 초점을 받지 못한다. 고객은 칸 안에, 나머지는 포털로 그린다
  { name: "custom-editor", kit: "tailwind", customEditor: true, edit: main => main.replace(STYLES, STYLES + `
import { createPortal } from "react-dom";
import { defineRenderer } from "kokotable/renderers/core";
function Picker({ value, onCommit }: { value: unknown; onCommit: (value: unknown) => void }) {
  const list = <div className="picker" style={{ position: "fixed", bottom: 0 }}>{["가", "나"].map(item => <div key={item} onClick={() => onCommit(item)}>{item}</div>)}</div>;
  return <><input autoFocus readOnly value={String(value)} />{value === "김하늘" ? list : createPortal(list, document.body)}</>;
}
const custom = defineRenderer(tailwindRenderer, { parts: { EditInput: Picker } });`).replace("renderer={tailwindRenderer}", "renderer={custom}"),
    page: page => page.replaceAll(/(key: "(?:order_no|customer.name)", header: "[^"]+")/g, "$1, edit: true").replace("rows: ORDERS, columns }", 'rows: ORDERS, columns, rowId: row => String(row.idx), edit: { mode: "cell", activate: "doubleClick", onCommit: () => {} } }') },
  // 밝은 표와 어두운 표를 한 페이지에 둔다
  { name: "mui-both", kit: "mui", popup: "light", both: true, edit: main => main.replace(STYLES, STYLES + '\nimport { createTheme, ThemeProvider } from "@mui/material";\nconst dark = createTheme({ palette: { mode: "dark" } });')
    .replace("<OrdersPage />", '<div id="first"><OrdersPage /></div><ThemeProvider theme={dark}><OrdersPage /></ThemeProvider>') },
  { name: "mantine-dark", kit: "mantine", popup: "dark", edit: main => wrap(main, 'import { MantineProvider } from "@mantine/core";', '<MantineProvider defaultColorScheme="dark">', "</MantineProvider>") },
].filter(app => new RegExp(process.env.ONLY ?? "").test(app.name));
const write = (dir, file, text) => writeFileSync(join(work, dir, file), text);
for (const { name, kit, css, edit, page = text => text, theme = "", html = "", head = "" } of apps) {
  mkdirSync(join(work, name, "src"), { recursive: true });
  const tailwind = kit === "shadcn" || kit === "tailwind" || theme;
  let main = block("main");
  if (kit !== "mui") main = main.replace(/^.*CssBaseline.*\n/gm, "").replaceAll("mui", kit);
  main = kits[kit](edit ? edit(main) : main);
  if (css) { write(name, "src/app.css", css); main = main.replace('import { OrdersPage }', 'import "./app.css";\nimport { OrdersPage }'); }
  write(name, "src/main.tsx", main);
  write(name, "src/OrdersPage.tsx", page(block("OrdersPage")));
  write(name, "src/OrdersAnalysis.tsx", analysis);
  write(name, "src/index.css", '@import "tailwindcss";\n@import "kokotable/theme.css";\n' + theme);
  write(name, "index.html", `<!doctype html><html lang="ko" ${html}><head>${head}<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><link rel="icon" href="data:,"></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>`);
  write(name, "vite.config.mjs", `import react from "@vitejs/plugin-react";\nimport tailwindcss from "@tailwindcss/vite";\nexport default { base: "./", logLevel: "error", plugins: [react()${tailwind ? ", tailwindcss()" : ""}] };`);
}
// 네 개씩 나눠 빌드한다 — 한꺼번에 돌리면 느린 기계가 버겁다
const queue = [...apps];
await Promise.all([1, 2, 3, 4].map(async () => { for (let app; (app = queue.shift());) await promisify(execFile)(join(work, "node_modules/.bin/vite"), ["build"], { cwd: join(work, app.name) }); }));

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer((req, res) => {
  const file = join(work, new URL(req.url, "http://x").pathname.replace(/\/$/, "/index.html"));
  if (!existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
});
await new Promise(done => server.listen(0, "127.0.0.1", done));
const browser = await engine.launch();

async function check({ name, os = "light", popup, pivot, placed, toggle, compact, both, boundary }, width) {
  const page = await browser.newPage({ viewport: { width, height: 800 }, colorScheme: os });
  page.setDefaultTimeout(8000);
  const problems = [];
  const expect = (ok, text) => { if (!ok) problems.push(text); };
  const shot = async part => { if (shots) await page.screenshot({ path: join(shots, `${name}-${width}-${part}.png`) }); };
  page.on("pageerror", error => problems.push(error.message));
  page.on("console", message => { if (message.type() === "error") problems.push(message.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/${name}/dist/`, { waitUntil: "networkidle" });
  await shot("first");
  // 색은 화면에 칠해 읽는다 — oklab 이나 color-mix 도 같은 숫자로 견준다
  const look = await page.evaluate(() => {
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    window.paint = (...colors) => { context.clearRect(0, 0, 1, 1); for (const color of colors) { context.fillStyle = color; context.fillRect(0, 0, 1, 1); } return [...context.getImageData(0, 0, 1, 1).data]; };
    const input = document.querySelector('input[type="search"]'), style = getComputedStyle(input);
    const icon = [...document.querySelectorAll(":is(.koko-root, #host) svg")].find(svg => { const a = svg.getBoundingClientRect(), b = input.getBoundingClientRect(); return a.left >= b.left - 1 && a.right < b.left + 40 && a.top >= b.top && a.bottom <= b.bottom; });
    const frame = getComputedStyle(document.querySelector(".koko-table"));
    const box = selector => { const node = document.querySelector(selector); return node && paint(getComputedStyle(node).backgroundColor); };
    const host = [...document.querySelector("#host")?.children ?? []].map(node => node.getBoundingClientRect());
    const plus = [...document.querySelectorAll("[data-filter-field] input")][0];
    return {
      text: input.getBoundingClientRect().left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft), icon: icon?.getBoundingClientRect().right,
      app: box("#app-cell"), filter: box(".koko-filter"), error: box("td.koko-error"), gaps: host.slice(1).map((next, i) => Math.round(next.top - host[i].bottom)),
      plus: parseFloat(getComputedStyle(plus).paddingRight),
      two: parseFloat(getComputedStyle(document.querySelector("[data-compact-filter] input") ?? plus).paddingRight),
      frame: parseFloat(frame.borderTopWidth) ? [frame.borderTopColor, frame.borderLeftColor].map(color => paint(color)) : null, ink: paint(frame.color),
      // 필터 한 줄의 입력칸과 선택 칸이 같은 모양이어야 한다
      fields: [...document.querySelectorAll("[data-filter-field] :is(input, .koko-field)")].map(field => getComputedStyle(field).borderTopWidth),
      ...(() => {
        const cell = document.querySelector("tbody td"), layers = [];
        for (let node = cell; node; node = node.parentElement) layers.unshift(getComputedStyle(node).backgroundColor);
        // 페이지의 바탕색은 브라우저가 밝기(color-scheme)로 정한다
        const page = matchMedia("(prefers-color-scheme: dark)").matches && /light dark/.test(getComputedStyle(document.documentElement).colorScheme + (document.querySelector('meta[name="color-scheme"]')?.content ?? "")) || getComputedStyle(document.documentElement).colorScheme === "dark" || document.querySelector('meta[name="color-scheme"]')?.content === "dark" ? "#121212" : "white";
        const mean = color => (color[0] + color[1] + color[2]) / 3;
        const panel = document.querySelector(".koko-pivot-panel"), face = panel && getComputedStyle(panel);
        // 필터 칸(입력칸과 선택 칸)의 글과 바탕 — 가장 읽기 어려운 칸
        const field = Math.min(...[...document.querySelectorAll("[data-filter-field] :is(input, .koko-field)")].map(node => {
          const under = [];
          for (let up = node; up; up = up.parentElement) under.unshift(getComputedStyle(up).backgroundColor);
          return Math.abs(mean(paint(page, ...under)) - mean(paint(getComputedStyle(node).color)));
        }));
        // 단추의 글과 바탕 — 글이 있는 단추 가운데 가장 읽기 어려운 것
        const [button, label] = [...document.querySelectorAll(".koko-root button")].filter(node => node.innerText.trim() && !node.disabled && node.offsetWidth).map(node => {
          const under = [];
          for (let up = node; up; up = up.parentElement) under.unshift(getComputedStyle(up).backgroundColor);
          return [Math.abs(mean(paint(page, ...under)) - mean(paint(getComputedStyle(node).color))), node.innerText.trim()];
        }).sort((a, b) => a[0] - b[0])[0] ?? [255];
        return { field, button, label, back: mean(paint(page, ...layers)), cell: mean(paint(getComputedStyle(cell).color)), panel: face && [mean(paint(page, face.backgroundColor)), mean(paint(face.color))] };
      })(),
      font: getComputedStyle(document.querySelector("td")).fontFamily, overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  expect(look.icon !== undefined && look.text >= look.icon, `돋보기가 검색어를 덮는다: 글 ${look.text}px, 돋보기 끝 ${look.icon}px`);
  expect(look.plus >= 24, `필터 입력칸의 글이 + 단추 밑으로 들어간다: 오른쪽 여백 ${look.plus}px`);
  if (compact) expect(look.two >= 56, `필터 입력칸의 글이 단추 둘 밑으로 들어간다: 오른쪽 여백 ${look.two}px`);
  expect(look.field > 90, `필터 칸의 글이 안 보인다: 바탕과의 차이 ${look.field}`);
  expect(look.button > 60, `단추 "${look.label}" 의 글이 안 보인다: 바탕과의 차이 ${look.button}`);
  expect(!look.frame || (String(look.frame[0]) === String(look.frame[1]) && String(look.frame[0]) !== String(look.ink)), `표 테두리에 색이 없다: ${look.frame}`);
  // Mantine 의 선택 칸은 투명한 테두리를 둔다. Tailwind 앱에서는 그 두께가 남는다
  if (name !== "mantine-tailwind") expect(new Set(look.fields).size === 1, `필터 칸의 테두리가 섞였다: ${look.fields}`);
  expect(!/^(Times|serif)/i.test(look.font), `글꼴이 정해지지 않았다: ${look.font}`);
  expect(Math.abs(look.cell - look.back) > 90, `칸의 글이 안 보인다: 글 ${look.cell}, 바탕 ${look.back}`);
  // 표 밖에 놓은 피벗 설정도 화면과 같은 밝기여야 한다
  if (pivot) expect(look.panel && Math.abs(look.panel[0] - look.back) < 40 && Math.abs(look.panel[0] - look.panel[1]) > 120, `피벗 설정이 화면과 어울리지 않는다: 바탕과 글 ${look.panel}, 화면 ${look.back}`);
  if (name === "mui-tailwind") expect(String(look.app) === "255,85,0,255", `셀의 bg-secondary 가 앱의 색이 아니다: ${look.app}`);
  if (name === "mantine-tailwind") expect(String(look.filter) === "255,238,221,255", `필터 구역이 앱의 색이 아니다: ${look.filter}`);
  if (name === "mui-dark") expect(look.error?.[0] > look.error?.[1] && look.error[3] > 0, `오류 칸에 표시가 없다: ${look.error}`);
  if (placed) expect(look.gaps.length === 5 && look.gaps.every(gap => gap >= 24), `따로 놓은 부품 사이의 간격이 없다: ${look.gaps}`);
  expect(look.overflow <= 0, `가로로 ${look.overflow}px 넘친다`);

  const orders = async want => {
    const text = () => page.locator("tbody tr").allInnerTexts().then(rows => rows.map(row => row.match(/ORD-000(\d)/)?.[1]).join(""));
    for (let i = 0; i < 40 && await text() !== want; i++) await page.waitForTimeout(50);
    assert.equal(await text(), want);
  };
  const button = label => page.getByRole("button", { name: label, exact: true }).first();
  const status = page.locator(both ? "#first [data-filter-field]" : "[data-filter-field]", { hasText: "상태" }).locator("button").last();
  const steps = {
    "메뉴": async () => {
      await status.click();
      const menu = page.locator('[data-slot="popover-content"]');
      await page.keyboard.press("ArrowDown");
      const colors = await menu.evaluate(async node => {
        await Promise.all(node.getAnimations().map(animation => animation.finished));
        const style = getComputedStyle(node), option = getComputedStyle(node.querySelector('[role="option"]:last-child'));
        // 고른 줄의 바탕은 반투명일 수 있어 메뉴 바탕 위에 칠해 견준다
        const active = node.ownerDocument.getElementById(node.querySelector('[role="combobox"]').getAttribute("aria-activedescendant"));
        return { active: paint(style.backgroundColor, getComputedStyle(active).backgroundColor), back: paint(style.backgroundColor), ink: paint(option.color), sides: [style.borderTopColor, style.borderLeftColor].map(color => String(paint(color))) };
      });
      await shot("menu");
      const light = color => (color[0] + color[1] + color[2]) / 3;
      if (boundary) expect(await page.locator(".app-frame").count() === 1, "앱이 만든 감싸개가 메뉴에도 둘렸다");
      expect(colors.back[3] === 255, `메뉴 뒤가 비친다: ${colors.back}`);
      expect(popup === "dark" ? light(colors.back) < 90 : light(colors.back) > 200, `메뉴가 ${popup} 이 아니다: ${colors.back}`);
      expect(Math.abs(light(colors.back) - light(colors.ink)) > 120, `메뉴의 글이 안 보인다: 바탕 ${colors.back}, 글 ${colors.ink}`);
      expect(Math.abs(light(colors.active) - light(colors.back)) >= 5, `고른 줄이 메뉴 바탕과 구별되지 않는다: ${colors.active} / ${colors.back}`);
      expect(colors.sides[0] === colors.sides[1], `메뉴 테두리에 두 색이 섞였다: ${colors.sides.join(" / ")}`);
    },
    "상태 필터": async () => { await page.getByRole("option", { name: "완료" }).click(); await page.keyboard.press("Escape"); await button("검색").click(); await orders("1"); },
    "초기화": async () => { await button("초기화").click(); await orders("123"); },
    "글자 필터": async () => { await page.locator("[data-filter-field] input").first().fill("0003"); await button("검색").click(); await orders("3"); await button("초기화").click(); },
    "전체 검색": async () => { const input = page.locator('input[type="search"]').first(); await input.fill("이바다"); await shot("search"); await input.press("Enter"); await orders("2"); await button("초기화").click(); await orders("123"); },
    "정렬": async () => { await page.locator("th", { hasText: "금액" }).locator(".koko-header-sort").click(); await orders("213"); },
  };
  for (const [step, run] of Object.entries(steps).slice(0, both ? 1 : undefined)) await run().catch(error => problems.push(`${step}: ${error.message.split("\n")[0]}`));
  // 메뉴의 밝기까지 본 다음에 바꾼다. 스타일 태그가 자리를 잃으면 페이지가 통째로 빈다
  if (toggle) for (const id of ["theme", "theme", "theme", "shown", "shown", "theme", "theme", "theme", "theme"]) {
    if (!await page.locator("#" + id).count()) { problems.push("테마를 바꾸다가 페이지가 비었다"); break; }
    await page.click("#" + id);
    await page.waitForTimeout(80);
    if (id === "shown") continue;
    if (!await page.locator("tbody tr").count()) { problems.push("테마를 바꾼 뒤 표가 없다"); break; }
    const [mode, dark] = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement("i"));
      probe.style.color = "var(--lightningcss-light, red) var(--lightningcss-dark, blue)";
      const color = getComputedStyle(probe).color;
      probe.remove();
      return [document.querySelector("#theme").dataset.mode, color === "rgb(0, 0, 255)"];
    });
    if ((mode === "dark") !== dark) { problems.push(`테마는 ${mode} 인데 표의 색이 따라오지 않는다`); break; }
  }
  await page.close();
  return problems.map(problem => `${name} ${width}px — ${problem}`);
}

/** 앱의 창 안에 둔 표 */
async function checkDialog({ name }, width) {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  page.setDefaultTimeout(8000);
  const problems = [];
  page.on("pageerror", error => problems.push(error.message));
  const dialog = page.locator("#dialog"), list = page.locator('[data-slot="popover-content"]'), form = page.locator('[data-slot="dialog-content"]');
  // 보이는지만 본다 — 열린 창은 뒤의 것을 누르지 못하게 하므로 pointer-events 를 풀고 견준다
  const seen = async (locator, what) => {
    await page.waitForTimeout(350);
    const top = await locator.last().evaluate(node => {
      const all = document.head.appendChild(document.createElement("style"));
      all.textContent = "* { pointer-events: auto !important }";
      const at = target => { const box = target.getBoundingClientRect(); return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2); };
      const toast = document.querySelector("#toast"), result = [node.contains(at(node)) || !!at(node)?.closest("#toast"), toast.contains(at(toast))];
      all.remove();
      return result;
    });
    if (!top[0]) problems.push(`${what} 창 뒤에 열린다`);
    if (!top[1]) problems.push(`${what} 알림을 가린다`);
    if (shots) await page.screenshot({ path: join(shots, `${name}-${width}-${what}.png`) });
  };
  const escape = async (closed, kept, what) => {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    if (await closed.filter({ visible: true }).count()) problems.push(`Esc 로 ${what} 닫히지 않는다`);
    if (!await kept.count()) problems.push(`Esc 가 ${what} 닫으면서 아래 창까지 닫는다`);
  };
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/${name}/dist/`, { waitUntil: "networkidle" });
    await page.click("#open");
    await dialog.locator("[data-filter-field]", { hasText: "상태" }).locator("button").last().click();
    await seen(list, "필터 목록이");
    await list.getByRole("option", { name: "완료" }).click();
    await escape(list, dialog, "필터 목록을");
    await dialog.locator('[data-row-edit="edit"]').first().click();
    await seen(form, "편집 창이");
    // 키트의 선택 목록 — 목록만 닫히고 편집 창은 남아야 한다
    const options = page.locator('[role="listbox"], [role="menu"]');
    await form.locator('[role="combobox"], button[aria-haspopup], input[aria-haspopup]').first().click();
    await seen(options.filter({ visible: true }), "선택 목록이");
    await escape(options, form, "선택 목록을");
    await escape(form, dialog, "편집 창을");
    await escape(dialog, page.locator("#open"), "앱의 창을");
  } catch (error) { problems.push(error.message.split("\n")[0]); }
  await page.close();
  return problems.map(problem => `${name} ${width}px — ${problem}`);
}

/** 고른 다음의 Esc, 저장이 거부된 칸 */
async function checkCellEdit({ name }, width) {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  page.setDefaultTimeout(8000);
  const problems = [];
  page.on("pageerror", error => problems.push(error.message));
  const shot = async part => { if (shots) await page.screenshot({ path: join(shots, `${name}-${width}-${part}.png`) }); };
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/${name}/dist/`, { waitUntil: "networkidle" });
    // 목록에서 마우스로 고르면 초점이 목록으로 간다 — 그래도 Esc 로 닫혀야 한다
    const list = page.locator('[data-slot="popover-content"]');
    await page.locator('[title="컬럼 표시/숨김"]').first().click();
    await list.getByRole("option", { name: "customer.name" }).click();
    await shot("columns");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    if (await list.count()) problems.push("컬럼 목록에서 고른 뒤 Esc 로 닫히지 않는다");
    const cell = page.locator('tbody td[data-column-id="order_no"]').first();
    await cell.dblclick();
    await cell.locator("input").fill("늦게 거부");
    await page.keyboard.press("Enter");
    await page.locator('td[aria-invalid="true"]').waitFor();
    await cell.hover();
    await page.waitForTimeout(300);
    await shot("rejected");
    const look = await cell.evaluate(node => {
      const { outlineColor, outlineStyle, outlineWidth, backgroundColor } = getComputedStyle(node);
      const probe = node.appendChild(document.createElement("i"));
      probe.className = "text-destructive";
      const red = getComputedStyle(probe).color;
      probe.className = "bg-destructive/10";
      const back = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { focused: document.activeElement === node, outline: `${outlineStyle} ${outlineWidth} ${outlineColor}`, wanted: `solid 2px ${red}`, backgroundColor, back };
    });
    if (!look.focused) problems.push("거부된 칸으로 초점이 돌아오지 않는다");
    if (look.outline !== look.wanted) problems.push(`초점 테두리가 오류 표시를 덮는다: ${look.outline} / ${look.wanted}`);
    if (look.backgroundColor !== look.back) problems.push(`마우스를 올리면 오류 바탕이 사라진다: ${look.backgroundColor} / ${look.back}`);
    if (width === 1440) await checkFocus(page, problems);
  } catch (error) { problems.push(error.message.split("\n")[0]); }
  await page.close();
  return problems.map(problem => `${name} ${width}px — ${problem}`);
}

/** 마우스로 고르면 칸으로 돌아오고, 이어서 Enter 로 다시 열린다 */
async function checkPicked(page, id, item, problems) {
  await page.reload({ waitUntil: "load" });
  const cell = page.locator(`tbody tr[data-row-id="1"] td[data-column-id="${id}"]`);
  await cell.dblclick();
  await item(cell).click();
  await page.waitForTimeout(400);
  const back = await cell.evaluate(node => document.activeElement === node ? "" : document.activeElement.tagName);
  if (back) return problems.push(`초점 — ${id} 에서 고른 뒤: ${back}`);
  await page.keyboard.press("Enter");
  if (!await item(cell).isVisible()) problems.push(`${id} 에서 고른 뒤 Enter 로 다시 열리지 않는다`);
}

async function checkCustomEditor({ name }, width) {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  page.setDefaultTimeout(8000);
  const problems = [];
  page.on("pageerror", error => problems.push(error.message));
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/${name}/dist/`, { waitUntil: "networkidle" });
    for (const id of ["customer.name", "order_no"]) await checkPicked(page, id, () => page.locator(".picker").getByText("나"), problems);
  } catch (error) { problems.push(error.message.split("\n")[0]); }
  await page.close();
  return problems.map(problem => `${name} ${width}px — ${problem}`);
}

/** 편집을 끝낸 뒤의 초점 — 떠난 곳의 것을 뺏지 않고, 키로 끝냈을 때만 칸으로 돌아온다 */
async function checkFocus(page, problems) {
  const cell = (id, row = 1) => page.locator(`tbody tr[data-row-id="${row}"] td[data-column-id="${id}"]`);
  const search = page.locator('input[type="search"]').first(), filter = page.locator("[data-filter-field] input").first();
  const at = () => page.evaluate(() => {
    const node = document.activeElement, td = node.closest("td");
    return (td ? td.parentElement.dataset.rowId + ":" + td.dataset.columnId + (node === td ? "" : " 입력") : node.matches("input") ? "입력칸 " + node.value : node.tagName);
  });
  const typed = target => async () => { await target.click(); await page.keyboard.type("abc"); };
  const key = name => () => page.keyboard.press(name);
  const name = "1:customer.name";
  const ends = {
    "검색칸 누르기": [typed(search), "입력칸 abc"],
    "필터 누르기": [typed(filter), "입력칸 abc"],
    "다른 칸 누르기": [() => cell("amount", 2).click(), "2:amount"],
    "다른 칸 열기": [() => cell("amount", 2).dblclick(), "2:amount 입력"],
    "단추 누르기": [() => page.locator('[title="컬럼 표시/숨김"]').first().click(), "입력칸 "],
    "Tab": [key("Tab"), "1:status"],
    "Shift+Tab": [key("Shift+Tab"), "1:order_no"],
    "Enter": [key("Enter"), name],
    "Escape": [key("Escape"), name],
  };
  const run = async (what, id, value, end, wanted, invalid) => {
    await page.reload({ waitUntil: "load" });
    await cell(id).dblclick();
    if (value) await cell(id).locator("input").first().fill(value);
    await end();
    const soon = await at();
    // 저장이 늦게 끝나거나 거부된 뒤에도 그대로여야 한다
    await page.waitForTimeout(450);
    const late = await at();
    if (soon !== wanted || late !== wanted) problems.push(`초점 — ${what}: ${soon} → ${late}, 바란 곳 ${wanted}`);
    if (invalid !== undefined && invalid !== !!await cell(id).getAttribute("aria-invalid")) problems.push(`${what}: 오류 표시가 ${invalid ? "없다" : "있다"}`);
  };
  for (const [what, [end, wanted]] of Object.entries(ends)) {
    await run(what + " · 그대로", "customer.name", "", end, wanted, false);
    for (const value of ["바꿈", "바로 거부", "늦게 거부"]) await run(`${what} · ${value}`, "customer.name", value, end, wanted, value !== "바꿈" && what !== "Escape");
  }
  for (const [id, value] of [["amount", "7"], ["ordered_at", "2026-01-02"]]) {
    for (const what of ["검색칸 누르기", "Tab", "Enter", "Escape"]) {
      const wanted = { "Tab": id === "amount" ? "1:ordered_at" : undefined, "Enter": "1:" + id, "Escape": "1:" + id }[what] ?? ends[what][1];
      if (id === "ordered_at" && what === "Tab") continue; // 날짜 입력 안의 년 · 월 · 일로 간다
      await run(`${what} · ${id}`, id, value, ends[what][0], wanted, false);
    }
  }
  // 고르기 — 목록을 열었다가 고르면 칸으로 돌아온다
  await run("고르기", "status", "", async () => {
    if (!await page.locator('[role="option"], [role="menuitemradio"]').first().isVisible()) await cell("status").locator('button, input, [role="combobox"]').first().click();
    await page.locator('[role="option"], [role="menuitemradio"]').filter({ hasText: "취소" }).click();
    await page.waitForTimeout(400);
  }, "1:status", false);
  await checkPicked(page, "customer.grade", cell => cell.getByRole("button", { name: "GOLD" }), problems);
  await checkPicked(page, "customer.idx", cell => cell.getByRole("button", { name: "2" }), problems);
}

const results = await Promise.all(apps.map(async app => { const run = app.dialog ? checkDialog : app.cellEdit ? checkCellEdit : app.customEditor ? checkCustomEditor : check; return [...await run(app, 1440), ...await run(app, 390)]; }));
await browser.close();
server.close();
if (results.flat().length) { console.error(results.flat().join("\n")); process.exit(1); }
console.log(`새 앱 ${apps.length}개를 배포용으로 빌드해 1440px · 390px 에서 확인`);
