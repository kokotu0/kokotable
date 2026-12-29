#!/usr/bin/env node
/**
 * 처음 읽는 글(저장소와 문서 사이트의 README.md · 시작하기)의 ```tsx · ```ts 코드 블록을 실제로 컴파일한다 —
 * 독자가 그대로 복사해 붙이는 코드가 지금의 공개 이름 · 타입과 어긋나면 여기서 막힌다.
 *
 * - 블록 첫 줄이 `// src/OrdersPage.tsx` 처럼 파일 이름이면 그 경로에 둔다. 같은 글의 앞 블록 파일도 함께 두어
 *   `import { OrdersPage } from "./OrdersPage"` 가 풀린다(같은 경로가 다시 나오면 뒤 블록이 이긴다).
 * - 파일 이름이 없는 블록은 혼자 `snippet.tsx` 로. 글에서 쓰고 정의하지 않는 `App` 은 아래 선언으로 채운다.
 * - 일부러 조각만 보이는 블록은 정보 줄에 `no-check` 를 단다: ```tsx no-check
 * - 다른 글(`OPT_IN`)은 조각이 많아 정보 줄에 `check` 를 단 블록만 컴파일한다: ```ts check
 * - 시작하기 뒤의 글은 블록 옆에 시작하기의 `src/OrdersPage.tsx` 를 `OrdersPage.tsx` · `src/OrdersPage.tsx` 로 두어 `import { columns, type Order } from "./OrdersPage"` 가 풀린다.
 * - 정보 줄에 `file=servers/python/examples/app.py` 를 단 블록은 언어와 상관없이 그 파일의 글자 그대로여야 한다(파일의 한 부분도 된다).
 *
 * 경로 별칭 `kokotable/*` 는 문서 사이트 tsconfig 대로 dist 가 아니라 소스를 본다.
 */
import { appFiles, singleApp } from "../demo-site/src/examples/landing/appFiles.mjs";
import { availableKits, demoKits, rendererAliases } from "./renderers.mjs";
import { staleFileFences } from "./doc-headings.mjs";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const referenceKit = demoKits[0] ?? availableKits[0];
const authoring = "packages/renderers/core/README.md";
const DOCS = [authoring, "llms.txt", "demo-site/llmsStart.md", "README.md", "demo-site/docs/README.md", "demo-site/docs/getting-started.md", "demo-site/docs/guides/server-quickstart.md"];
/** 블록마다 `check` 를 달아 고른 것만 컴파일하는 글 — 그런 블록이 있는 글을 모두 찾는다(목록에 적기를 잊으면 `check` 가 말없이 무시된다) */
const OPT_IN = readdirSync(path.join(root, "demo-site/docs"), { recursive: true })
  .map(file => "demo-site/docs/" + file.replaceAll(path.sep, "/"))
  .filter(file => file.endsWith(".md") && !DOCS.includes(file) && /^```tsx? check\b/m.test(readFileSync(path.join(root, file), "utf8")))
  .sort();
const out = path.join(root, "node_modules/.cache/doc-snippets");

const pages = readdirSync(path.join(root, "demo-site/docs"), { recursive: true }).map(file => "demo-site/docs/" + file.replaceAll(path.sep, "/"));
const readRepo = file => existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), "utf8") : undefined;
const stale = ["README.md", ...["node", "rust", "java"].map(server => `servers/${server}/README.md`), ...pages.filter(file => file.endsWith(".md"))]
  .flatMap(doc => staleFileFences(readRepo(doc) ?? "", readRepo).map(({ file, line }) => `${doc}:${line} ${file} 의 글자와 다르다`));
if (stale.length) {
  console.error(`file= 을 단 코드 블록이 그 파일과 다릅니다 — 파일의 지금 코드를 글에 옮기세요\n\n${stale.join("\n")}`);
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

/** 만든 파일 → 원래 글의 자리(오류를 글의 줄로 되돌려 말하려고) */
const origin = new Map();
let blocks = 0;
/** 시작하기의 `src/OrdersPage.tsx` — 다른 글의 블록이 `Order` · `columns` 를 다시 쓴다 */
let ordersPage;

for (const doc of [...DOCS, ...OPT_IN]) {
  const optIn = OPT_IN.includes(doc);
  let text = readFileSync(path.join(root, doc), "utf8");
  // 시작하기 · 서버에 연결하기의 페이지와 이를 불러오는 main.tsx는 같은 키트로 함께 검사한다.
  if ((doc === "demo-site/docs/getting-started.md" || doc === "demo-site/docs/guides/server-quickstart.md") && referenceKit) {
    text = text.replaceAll('from "kokotable/renderers/mui"', `from "kokotable/renderers/${referenceKit}"`).replaceAll("muiRenderer", `${referenceKit}Renderer`);
  }
  const fence = /^```(tsx|ts)([^\n]*)\n([\s\S]*?)^```/gm;
  /** 이 글의 앞 블록이 만든 이름 있는 파일 */
  const named = new Map();
  let k = 0;
  for (const m of text.matchAll(fence)) {
    const [, lang, info, body] = m;
    if (/\bno-check\b/.test(info)) continue;
    if (optIn && !/(^|\s)check\b/.test(info)) continue;
    if (["mui", "mantine", "shadcn", "tailwind"].some(kit =>
      !demoKits.includes(kit) && (body.includes("kokotable/renderers/" + kit) ||
        body.includes("kokotable/" + kit) || body.includes("@" + kit + "/") ||
        (kit === "shadcn" && body.includes("@/components/kokotable"))))) continue;
    k += 1;
    blocks += 1;
    const startLine = text.slice(0, m.index).split("\n").length + 1; // 펜스 다음 줄이 블록의 1행
    const first = /^\/\/\s*((?:src\/)?[\w./-]+\.(?:tsx?|ts))\b/.exec(body);
    const rel = first ? first[1] : `snippet.${lang}`;
    // 새 키트 디렉터리를 만들지 않고도 예제의 ../../core 상대 경로까지 그대로 해석한다.
    const dir = doc === authoring ? path.join(out, "kit-" + k, "src")
      : path.join(out, doc.replace(/[/.]/g, "_"), String(k));
    for (const [p, b] of named) if (p !== rel) write(dir, p, b.body, b.doc, b.line);
    if (ordersPage && doc !== ordersPage.doc) {
      for (const shared of ["OrdersPage.tsx", "src/OrdersPage.tsx"]) {
        if (shared !== rel && !named.has(shared)) write(dir, shared, ordersPage.body, ordersPage.doc, ordersPage.line);
      }
    }
    write(dir, rel, body, doc, startLine);
    if (first) named.set(rel, { body, doc, line: startLine });
    if (doc === "demo-site/docs/getting-started.md" && rel === "src/OrdersPage.tsx") ordersPage = { body, doc, line: startLine };
  }
}

const landing = "demo-site/src/examples/landing/app";
for (const kit of demoKits) {
  for (const mode of ["server", "client"]) {
    const read = file => readFileSync(path.join(root, landing, file), "utf8");
    write(path.join(out, "landing-single", kit, mode), "App.tsx", singleApp(read, mode, kit, "http://127.0.0.1:8765"), landing + "/App.tsx", 1);
    blocks++;
    for (const [, file, body] of appFiles(read, mode, kit, "http://127.0.0.1:8765")) {
      write(path.join(out, "landing", kit, mode), file, body, landing + "/" + file, 1);
      blocks++;
    }
    // 첫 예시의 코드 보기 — 컨트롤을 끈 값으로 고친 파일도 컴파일한다
    const off = { selection: false, rowNumbers: false, grouping: false, presets: false, columnSet: "advanced" };
    for (const [, file, body] of appFiles(read, mode, kit, "http://127.0.0.1:8765", off)) {
      write(path.join(out, "landing-off", kit, mode), file, body, landing + "/" + file, 1);
      blocks++;
    }
  }
}

function write(dir, rel, body, doc, line) {
  const file = path.join(dir, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, body);
  origin.set(path.relative(root, file), { doc, line });
}

writeFileSync(
  path.join(out, "globals.d.ts"),
  [
    "// 글이 쓰고 정의하지 않는 앱 쪽 이름",
    'declare function App(): import("react").JSX.Element;',
    "",
  ].join("\n"),
);
writeFileSync(
  path.join(out, "tsconfig.json"),
  JSON.stringify(
    {
      extends: "../../../demo-site/tsconfig.json",
      compilerOptions: {
        noEmit: true, noUnusedLocals: false, types: [],
        paths: {
          ...JSON.parse(readFileSync(path.join(root, "demo-site/tsconfig.json"), "utf8")).compilerOptions.paths,
          ...Object.fromEntries(rendererAliases.map(({ find, replacement }) => [find, [replacement]])),
        },
        rootDirs: [".", "../../../packages/renderers"],
      },
      include: ["**/*.ts", "**/*.tsx"],
    },
    null,
    2,
  ),
);

const tsc = path.join(root, "node_modules/.bin/tsc");
const res = spawnSync(tsc, ["-p", path.join(out, "tsconfig.json"), "--pretty", "false"], { cwd: root, encoding: "utf8" });
const output = `${res.stdout ?? ""}${res.stderr ?? ""}`.trim();
if (res.status === 0) {
  console.log(`문서 코드 블록 ${blocks}개 컴파일 통과 (${[...DOCS, ...OPT_IN].join(" · ")})`);
  process.exit(0);
}
// tsc 의 `파일(줄,칸)` 을 글의 `글:줄` 로
const mapped = output
  .split("\n")
  .map((l) => {
    const m = /^(.+?)\((\d+),(\d+)\): (.*)$/.exec(l);
    const o = m && origin.get(path.relative(root, path.resolve(root, m[1])));
    return o ? `${o.doc}:${o.line + Number(m[2]) - 1}:${m[3]} ${m[4]}` : l;
  })
  // 앞 블록 파일을 뒤 블록 폴더에도 두므로 같은 오류가 여러 번 나온다 — 한 번만
  .filter((l, i, all) => all.indexOf(l) === i)
  .join("\n");
console.error(`문서 코드 블록이 컴파일되지 않습니다 — 글의 코드를 지금 API 에 맞춰 고치거나, 일부러 조각이면 \`\`\`tsx no-check\n\n${mapped}`);
process.exit(1);
