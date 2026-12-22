import { minimalConsumer } from "./minimal.mjs";
// 원본 트리에는 설치도 삭제도 하지 않는다. 각 사례는 소스와 소비 앱을 형제 폴더에 둔다.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { cp, lstat, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { checkSite, checkConsumer } from "./ui.mjs";

const kits = ["mui", "shadcn", "tailwind", "mantine"];
// minimal · replacement: 키트 렌더러 대신 앱이 기본 부품으로 만든 렌더러로 그린다(저장소에는 Tailwind 만 남긴다)
const cases = { full: kits, disabled: ["tailwind"], minimal: ["tailwind"], replacement: ["tailwind"] };
const custom = name => name === "minimal" || name === "replacement";
for (const kit of kits) {
  cases["only-" + kit] = [kit];
  cases["without-" + kit] = kits.filter(k => k !== kit);
}
const packageOnly = process.env.KOKO_PACK_ONLY === "1";
if (packageOnly) cases["without-registry"] = ["shadcn"];
const queue = process.env.KOKO_MATRIX?.split(",") ?? Object.keys(cases);
for (const name of queue) assert(Object.hasOwn(cases, name), name);

const work = await mkdtemp(join(tmpdir(), "koko-renderers-"));
const shots = process.env.KOKO_SHOTS ? resolve(process.env.KOKO_SHOTS) : await mkdtemp(join(tmpdir(), "koko-shots-"));
console.log("PNG", shots);
const host = "127.0.0.1";
const env = {
  ...process.env, NODE_PATH: "", NODE_OPTIONS: "", SITE_BASE: "/", DEMO_DATA_DIR: join(work, "data"),
  UV_CACHE_DIR: join(work, "uv"), npm_config_cache: join(work, "npm-cache"),
  PLAYWRIGHT_BROWSERS_PATH: join(work, "browsers"), STORYBOOK_DISABLE_TELEMETRY: "1",
};
delete env.KOKO_KITS;
const tools = join(work, "tools");
const py = packageOnly ? "python3" : join(work, "venv/bin/python");
const json = async path => JSON.parse(await readFile(path, "utf8"));
const save = (file, data) => writeFile(file, JSON.stringify(data, null, 2));
const npmOptions = ["--no-fund", "--no-audit", "--prefer-offline"];

async function run(cwd, cmd, args, vars = env) {
  const child = spawn(cmd, args, { cwd, env: vars, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  for (const pipe of [child.stdout, child.stderr]) pipe.on("data", x => { log = (log + x).slice(-8000); });
  const [code] = await once(child, "close");
  if (code !== 0) throw Error(`${cmd} ${args.join(" ")} (${code})\n${log}`);
  return log.trim();
}

// 포트 0으로 서버 자체가 포트를 선점해야 다른 작업의 데모 서버로 잘못 붙지 않는다.
async function serve(cwd, script, use) {
  const child = spawn(py, ["-u", "-c", script], { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  let out = "", log = "";
  child.stdout.on("data", x => { out += x; });
  child.stderr.on("data", x => { log = (log + x).slice(-3000); });
  const closed = once(child, "close");
  try {
    for (let i = 0; i < 600 && child.exitCode === null; i++) {
      const port = out.match(/PORT=(\d+)\n/)?.[1];
      if (port) return await use(`http://${host}:${port}`);
      await sleep(250);
    }
    throw Error(log);
  } finally {
    child.kill();
    await closed;
  }
}
const apiServer = `
import socket, uvicorn
from examples.demo_shop.app import app
sock = socket.socket()
sock.bind(("${host}", 0))
print("PORT=", sock.getsockname()[1], sep="")
uvicorn.Server(uvicorn.Config(app, access_log=False)).run(sockets=[sock])
`;
const staticServer = `
import http.server as h
s = h.ThreadingHTTPServer(("${host}", 0), h.SimpleHTTPRequestHandler)
print("PORT=", s.server_port, sep="")
s.serve_forever()
`;

const optional = {
  mui: ["@mui/material", "@emotion/react", "@emotion/styled"],
  shadcn: ["class-variance-authority"],
  mantine: ["@mantine/core", "@mantine/hooks"],
};
const unused = keep => Object.entries(optional).flatMap(([kit, deps]) => keep.includes(kit) ? [] : deps);
function checkAbsent(dir, keep) {
  for (const dep of unused(keep)) assert(!existsSync(join(dir, "node_modules", dep)), dep + " 설치됨");
}

async function consumer(src, keep, browser, vars, expect, mode) {
  const dir = join(src, "../consumer");
  await mkdir(dir);
  const packed = await run(src, "npm", ["pack", "--ignore-scripts", "--silent", "--pack-destination", dir], vars);
  const { devDependencies: dev } = await json(join(src, "package.json"));
  if (keep.length === 1 && keep[0] === "tailwind") {
    // 배포 묶음의 기본 HTML 진입점은 UI 패키지를 하나도 설치하지 않은 앱에서 먼저 읽는다.
    await save(join(dir, "package.json"), {
      private: true, type: "module",
      dependencies: { kokotable: "file:" + packed, react: dev.react ?? "^19.2.0", "react-dom": dev["react-dom"],
        "@tanstack/react-table": dev["@tanstack/react-table"] },
    });
    await run(dir, "npm", ["install", ...npmOptions], vars);
    checkAbsent(dir, []);
    // radix-ui · cmdk · clsx · tailwind-merge 는 표 화면의 의존성이라 함께 깔리지만 기본 HTML 진입점은 읽지 않는다
    for (const dep of ["tailwindcss", "@tanstack/react-query", "@tanstack/react-virtual"]) {
      assert(!existsSync(join(dir, "node_modules", dep)), dep);
    }
    await run(dir, "node", ["--input-type=module", "-e", `
      import { htmlComponents, htmlRenderer, defineRenderer, HtmlTable } from "kokotable/renderers/core";
      import { strict as assert } from "node:assert";
      assert.equal(typeof HtmlTable, "function");
      assert.equal(Object.keys(defineRenderer(htmlRenderer).parts).length, 12);
      assert.equal(Object.keys(htmlComponents).length, 8);
    `], vars);
    console.log("기본 HTML 단독 설치 OK");
  }
  const deps = [
    "react", "react-dom", "@tanstack/react-table", "@tanstack/react-virtual",
    "tailwindcss", "@tailwindcss/vite",
    ...keep.flatMap(k => optional[k] ?? []), "vite", "typescript", "@types/react", "@types/react-dom",
  ];
  await save(join(dir, "package.json"), {
    private: true, type: "module",
    dependencies: { kokotable: "file:" + packed, ...Object.fromEntries(deps.map(d => [d, dev[d] ?? "^19.2.0"])) },
  });
  await run(dir, "npm", ["install", ...npmOptions], vars);
  checkAbsent(dir, keep);
  assert(!existsSync(join(dir, "node_modules/@mui/icons-material")), "표 화면은 MUI 아이콘 패키지 없이 돈다");
  const product = join(dir, "node_modules/kokotable");
  const entries = (await json(join(product, "package.json"))).exports;
  for (const value of Object.values(entries)) {
    for (const path of typeof value === "string" ? [value] : Object.values(value)) {
      assert(existsSync(join(product, path)), path);
    }
  }
  for (const key of ["./table", "./table/virtual"]) assert(Object.hasOwn(entries, key), key);
  for (const kit of kits) {
    const present = vars.KOKO_KITS ? true : keep.includes(kit);
    assert.equal(Object.hasOwn(entries, "./renderers/" + kit), present, kit);
    for (const old of ["./" + kit, "./" + kit + "/virtual", "./renderers/" + kit + "/virtual"]) assert(!Object.hasOwn(entries, old), old);
    assert.equal(existsSync(join(product, "dist/renderers", kit)), present, kit);
  }
  await writeFile(join(dir, "index.html"), '<div id="app"></div><script type="module" src="/app.tsx"></script>');
  await save(join(dir, "tsconfig.json"), { compilerOptions: { jsx: "react-jsx" } });
  await writeFile(join(dir, "app.css"), '@import "tailwindcss";\n@import "kokotable/theme.css";');
  await writeFile(join(dir, "vite.config.mjs"), 'import tailwind from "@tailwindcss/vite";export default {plugins:[tailwind()]};');
  if (mode) return minimalConsumer({
    src, dir, vars, run, browser, expect, replace: mode === "replacement", serve: (cwd, use) => serve(cwd, staticServer, use),
  });
  for (const kit of keep) {
    const guide = await readFile(join(src, "demo-site/docs/guides", kit + ".md"), "utf8");
    const snippet = guide.split("// src/Orders.tsx\n")[1].split("```")[0];
    assert(snippet.includes('"kokotable/renderers/' + kit + '"'));
    await writeFile(join(dir, kit + ".tsx"), snippet);
  }
  const app = `
import "./app.css";
${keep.includes("mantine") ? 'import "@mantine/core/styles.layer.css";' : ""}
import React from "react";
import { defineColumns, useKokoTable } from "kokotable";
${keep.map(k => `import { Orders as Orders_${k} } from "./${k}";`).join("\n")}
type Row = { status: string; number: string };
const groupedColumns = defineColumns<Row>([{ type: "text", key: "status", header: "상태" }, { type: "text", key: "number", header: "주문" }]);
const groupedRows: Row[] = [{ status: "대기", number: "ORD-001" }, { status: "완료", number: "ORD-002" }];
function Grouped() {
  const table = useKokoTable({
    key: "grouped-consumer", columns: groupedColumns, rows: groupedRows,
    rowId: row => row.number, initial: { groupBy: ["status"] },
  });
  return <KokoTable table={table} />;
}
import {createRoot} from "react-dom/client";
import { htmlRenderer, defineRenderer, type RendererPrimitives } from "kokotable/renderers/core";
const defaults = defineRenderer(htmlRenderer);
const input: RendererPrimitives["Input"] = props => <input {...props} />;
void defaults; void input;
${keep.includes("mantine") ? 'import { MantineProvider } from "@mantine/core";' : ""}
import { KokoProvider, KokoTable } from "kokotable/table";
import { VirtualKokoTable } from "kokotable/table/virtual";
${keep.map(k => `import { ${k}Renderer } from "kokotable/renderers/${k}";`).join("\n")}
const options = { select: true, columns: [{ type: "text" as const, key: "number", header: "주문번호" }], rows: [{ number: "ORD-001" }] };
const styles = { row: { className: "custom-row", style: { fontSize: 17 } } };
const tables = <>
${keep.map(k => `<section id="${k}"><KokoProvider renderer={${k}Renderer}><KokoTable options={{ key: "${k}-normal", ...options }} styles={styles} /><VirtualKokoTable options={{ key: "${k}-virtual", ...options }} styles={styles} /><div className="guide"><Orders_${k} /></div><Grouped /></KokoProvider></section>`).join("\n")}
</>;
createRoot(document.getElementById("app")!).render(${keep.includes("mantine") ? "<MantineProvider>{tables}</MantineProvider>" : "tables"});
`;
  await writeFile(join(dir, "app.tsx"), app);
  await run(dir, "./node_modules/.bin/tsc", ["--noEmit", "--strict", "--skipLibCheck", "--module", "esnext", "--moduleResolution", "bundler", "--target", "es2022", "--jsx", "react-jsx", "app.tsx"], vars);
  await run(dir, "./node_modules/.bin/vite", ["build"], vars);
  await serve(join(dir, "dist"), staticServer, base => checkConsumer(browser, base, keep));
}

async function scenario(name, browser, expect) {
  const active = cases[name];
  const keep = name === "disabled" ? kits : active;
  const dir = join(work, name);
  const src = join(dir, "src");
  const vars = { ...env, ...(name === "disabled" && { KOKO_KITS: active.join(",") }) };
  const omitted = kits.filter(k => !keep.includes(k)).map(k => "packages/renderers/" + k);
  for (const kit of kits) if (!keep.includes(kit)) omitted.push("demo-site/src/kits/" + kit + ".tsx");
  if (name === "only-mantine") omitted.push("servers/python", "servers/node", "servers/java");
  if (!keep.includes("mui")) omitted.push("demo-site/src/themes.ts");
  if (!keep.includes("shadcn")) omitted.push("demo-site/src/shadcn");
  if (name === "without-registry" || !keep.includes("shadcn")) omitted.push("packages/registry/shadcn");
  const ignore = new Set([".git", ".env", "node_modules", "dist", "storybook-static", "site-dist", ".venv", ".vite", "coverage", "target", "__pycache__", ".types", ".cache"]);
  try {
    await cp(process.cwd(), src, {
      recursive: true,
      filter: async p => {
        const rel = relative(process.cwd(), p);
        if (!rel) return true;
        if (rel === "tsconfig.renderers.json") return false;
        if (ignore.has(basename(p)) || basename(p).startsWith(".env.") || omitted.includes(rel)) return false;
        return !(await lstat(p)).isSymbolicLink();
      },
    });
    const pkg = await json(join(src, "package.json"));
    for (const dep of unused(keep)) delete pkg.devDependencies[dep];
    // 아이콘은 이 저장소의 문서 사이트와 Storybook 만 쓴다
    if (!keep.includes("mui")) delete pkg.devDependencies["@mui/icons-material"];
    await save(join(src, "package.json"), pkg);
    const lock = await json(join(src, "package-lock.json"));
    lock.packages[""].devDependencies = pkg.devDependencies;
    await save(join(src, "package-lock.json"), lock);
    const npm = (...args) => run(src, "npm", args, vars);
    if (keep.length !== kits.length) await npm("install", "--package-lock-only", "--ignore-scripts", ...npmOptions);
    await npm("ci", ...npmOptions);
    checkAbsent(src, keep);
    for (const path of omitted) assert(!existsSync(join(src, path)), path);
    console.log(name, "installed", keep.join(","));
    const before = await readFile(join(src, "package.json"), "utf8");
    await npm("run", "build");
    if (keep.length === kits.length) assert.equal(await readFile(join(src, "package.json"), "utf8"), before);
    if (custom(name)) {
      // 키트 없이 앱이 만든 렌더러 — 배포 묶음만으로 그려지는지 본다
      if (name === "minimal") await npm("test", "--", "tests/unit/renderer-", "--maxWorkers=2", "--minWorkers=1");
      return await consumer(src, active, browser, vars, expect, name);
    }
    if (packageOnly) {
      await consumer(src, active, browser, vars);
      console.log(name, "tarball OK");
      Object.assign(vars, {
        VITE_DEMO_API: "", VITE_DEMO_NODE_API: "", VITE_DEMO_JAVA_API: "",
      });
      await run(src, "./node_modules/.bin/vite", ["build", "--config", "demo-site/vite.config.ts"], vars);
      await serve(join(src, "site-dist"), staticServer, async base => {
        const archive = "kokotable-" + pkg.version + ".tgz";
        console.log(name, await run(src, "node", ["tests/optional-renderers/copy.mjs", base, name], {
          ...vars, VITE_DEMO_API: vars.VITE_DEMO_RUST_API, KOKO_SHOTS: "", NODE_PATH: join(tools, "node_modules"), KOKO_COPY_PACKAGE: join(dir, "consumer", archive),
        }));
      });
      return;
    }
    const failures = [];
    const check = async (label, fn) => {
      try { await fn(); console.log(name, label, "OK"); }
      catch (e) { console.error(name, label, e.message); failures.push(label); }
    };
    const suites = name === "only-tailwind" ? [] : ["tests/unit/renderer-"];
    await check(suites.length ? "controls" : "all tests", () => npm("test", "--", ...suites, "--maxWorkers=2", "--minWorkers=1"));
    await check("test types", () => npm("run", "typecheck:tests"));
    await check("story types", () => npm("run", "typecheck:stories"));
    await check("site:typecheck", () => npm("run", "site:typecheck"));
    await check("typecheck", () => npm("run", "typecheck"));
    await check("tarball", () => consumer(src, active, browser, vars));
    await check("site", async () => {
      await npm("run", "site:build");
      await serve(join(src, "site-dist"), staticServer, base =>
        checkSite({ name, base, active, browser, expect, shots, api: env.VITE_DEMO_API }));
    });
    assert(!failures.length, failures.join(", "));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

try {
  await mkdir(shots, { recursive: true });
  await mkdir(tools);
  await save(join(tools, "package.json"), { private: true });
  await run(tools, "npm", ["install", ...npmOptions, "playwright@1.66.0"]);
  await run(tools, "./node_modules/.bin/playwright", ["install", "chromium"]);
  if (!packageOnly) {
    await run(work, "uv", ["venv", "--python", "3.13", "venv"]);
    await run(process.cwd(), "uv", ["pip", "install", "--python", py, "./servers/python[fastapi]", "uvicorn"]);
  }
  process.env.PLAYWRIGHT_BROWSERS_PATH = env.PLAYWRIGHT_BROWSERS_PATH;
  const { chromium, expect } = createRequire(join(tools, "package.json"))("playwright/test");
  const browser = await chromium.launch({ env });
  try {
    const runQueue = async () => {
      const slots = Number(process.env.KOKO_CONCURRENCY ?? 2);
      assert(Number.isInteger(slots) && slots > 0);
      await Promise.all(Array.from({ length: slots }, async () => {
        while (queue.length) {
          const name = queue.shift();
          try { await scenario(name, browser, expect); console.log(name, "PASS"); }
          catch (error) { console.error(name, "FAIL", error); process.exitCode = 1; }
        }
      }));
    };
    if (packageOnly) {
      await run(process.cwd(), "cargo", ["build", "--manifest-path", "servers/rust/Cargo.toml", "--features", "axum", "--example", "demo_shop"]);
      const db = await run(process.cwd(), "node", ["scripts/demo-db.mjs", join(work, "orders.db")]);
      const exe = join(env.CARGO_TARGET_DIR || "servers/rust/target", "debug/examples/demo_shop");
      const server = spawn(exe, ["--db", db, "--port", "0"], { env, stdio: ["ignore", "pipe", "inherit"] });
      const closed = once(server, "close");
      try {
        let out = "";
        server.stdout.on("data", data => { out += data; });
        for (let i = 0; i < 150 && server.exitCode === null && !out.includes("\n"); i++) await sleep(100);
        env.VITE_DEMO_RUST_API = out.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
        assert(env.VITE_DEMO_RUST_API, out);
        await runQueue();
      } finally {
        server.kill();
        await closed;
      }
    } else await serve("servers/python", apiServer, async api => {
      for (let i = 0; i < 120 && !(await fetch(api + "/health").then(r => r.ok, () => false)); i++) await sleep(500);
      assert((await fetch(api + "/health")).ok);
      env.VITE_DEMO_API = api;
      await runQueue();
    });
  } finally {
    await browser.close();
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
