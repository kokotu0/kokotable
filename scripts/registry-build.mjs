#!/usr/bin/env node
/**
 * shadcn 레지스트리 묶기 — `packages/registry/shadcn/registry.json` 을 검사하고 `shadcn build` 로 `/r/<항목>.json` 을 만든다.
 *
 *   npm run registry:build                                   # 주소 = 자리표시(공개 문서 사이트, 아직 내지 않음)
 *   npm run registry:build -- --base http://127.0.0.1:4100/r # 시험 앱이 받을 주소
 *   npm run registry:build -- --out /tmp/r
 *
 * 같은 레지스트리 항목끼리는 shadcn 이 이름이 아니라 주소로만 잇는다 — 그래서 registry.json 에는 이름("koko-kit")으로
 * 적고 여기서 `${base}/koko-kit.json` 으로 바꿔 넣는다. 주소가 묶을 때 정해지므로 내는 곳마다 다시 묶는다.
 */
import { importsOf, OVERRIDES, registry, sourceOf, stageRegistry } from "./registry-stage.mjs";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REGISTRY_DIR = path.join(ROOT, "packages/renderers/core/src");
// 공개 문서 사이트(GitHub Pages)가 `/r/*.json` 을 낼 자리 — npm 내보내기와 함께 연다(계획 multi-runtime 차례 3)
const DEFAULT_BASE = "https://kokotu0.github.io/kokotable/r";
// 묶는 도구의 판을 못박는다 — 판마다 산출 JSON 모양이 바뀌면 시험 앱이 받는 것이 달라진다
const SHADCN = "shadcn@4.24.1";
const SHADCN_UI_PREFIX = "@/components/ui/";

function parseArgs(argv) {
  const args = { base: process.env.KOKO_REGISTRY_BASE ?? DEFAULT_BASE, out: path.join(ROOT, "packages/registry/shadcn/dist/r"), checkOnly: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--base") args.base = argv[++i];
    else if (a.startsWith("--base=")) args.base = a.slice(7);
    else if (a === "--out") args.out = path.resolve(argv[++i]);
    else if (a.startsWith("--out=")) args.out = path.resolve(a.slice(6));
    else if (a === "--check") args.checkOnly = true;
    else throw new Error(`모르는 인자: ${a}`);
  }
  args.base = args.base.replace(/\/+$/, "");
  return args;
}

function npmName(spec) {
  const parts = spec.split("/");
  return spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

const sameSet = (a, b) => a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i]);

/**
 * registry.json 이 코드와 맞는지 — 어긋나면 `shadcn add` 가 빠진 부품 · 패키지를 받지 않아 앱에서야 깨진다.
 * 항목의 파일이 상대 경로로 부르는 파일은 그 항목이나 (거슬러 올라간) 의존 항목에 있어야 하고,
 * shadcn ui 부품 · npm 패키지 목록은 import 와 같아야 한다.
 */
function validate(registry) {
  const errors = [];
  const byName = new Map(registry.items.map((item) => [item.name, item]));
  const ownerOf = new Map();
  const targets = new Set();
  for (const item of registry.items) {
    for (const f of item.files) {
      if (ownerOf.has(f.path)) errors.push(`${f.path}: ${ownerOf.get(f.path)} · ${item.name} 두 항목에 있다`);
      if (!/^components\/kokotable\/[\w-]+\.tsx$/.test(f.target) || targets.has(f.target)) errors.push(`${f.path}: 설치 경로 오류 ${f.target}`);
      targets.add(f.target);
      ownerOf.set(f.path, item.name);
      if (!fs.existsSync(sourceOf(f.path))) errors.push(`${item.name}: 파일이 없다 ${f.path}`);
    }
  }
  const onDisk = fs.readdirSync(path.join(REGISTRY_DIR, "view"), { recursive: true, withFileTypes: true })
    .filter(f => f.isFile() && f.name.endsWith(".tsx"))
    .map(f => path.relative(REGISTRY_DIR, path.join(f.parentPath, f.name)).split(path.sep).join("/"));
  for (const f of [...onDisk, ...Object.keys(OVERRIDES)]) if (!ownerOf.has(f)) errors.push(`${f}: 어느 항목에도 없다`);
  // 레지스트리판 ui.tsx 는 패키지판과 같은 이름을 내보내야 화면 파일이 그대로 쓴다
  const names = file => [...fs.readFileSync(file, "utf8").matchAll(/^export (?:const|function) (\w+)/gm)].map(m => m[1]).sort();
  const pkgUi = names(path.join(REGISTRY_DIR, "view/ui.tsx"));
  const regUi = names(sourceOf("view/ui.tsx"));
  if (!sameSet(pkgUi, regUi)) errors.push(`ui.tsx 내보내는 이름이 다르다: 패키지판 [${pkgUi}] ≠ 레지스트리판 [${regUi}]`);
  if (errors.length) return errors;

  const closure = (name, seen = new Set()) => {
    if (seen.has(name)) return seen;
    seen.add(name);
    for (const dep of byName.get(name)?.registryDependencies ?? []) if (byName.has(dep)) closure(dep, seen);
    return seen;
  };
  for (const item of registry.items) {
    const reachable = closure(item.name);
    const ui = new Set();
    const npm = new Set();
    for (const f of item.files) {
      if (!f.path.endsWith(".tsx")) continue;
      for (const spec of importsOf(f.path)) {
        if (spec.startsWith(".")) {
          const target = path.posix.normalize(path.posix.join(path.posix.dirname(f.path), spec)) + ".tsx";
          const owner = ownerOf.get(target);
          if (!owner) errors.push(`${f.path}: "${spec}" 를 찾지 못했다`);
          else if (!reachable.has(owner)) errors.push(`${item.name}: ${f.path} 가 ${owner} 의 "${spec}" 를 부르는데 registryDependencies 에 없다`);
        } else if (spec.startsWith(SHADCN_UI_PREFIX)) {
          ui.add(spec.slice(SHADCN_UI_PREFIX.length));
        } else if (spec.startsWith("@/")) {
          if (spec !== "@/lib/utils") errors.push(`${f.path}: shadcn 이 바꿔 쓰지 못하는 별칭 "${spec}"`);
        } else if (spec !== "react" && spec !== "react-dom") {
          npm.add(npmName(spec));
        }
      }
    }
    const declaredUi = item.registryDependencies.filter((d) => !byName.has(d));
    if (!sameSet(declaredUi, [...ui])) {
      errors.push(`${item.name}: shadcn 부품 [${declaredUi}] ≠ import [${[...ui].sort()}]`);
    }
    if (!sameSet(item.dependencies ?? [], [...npm])) {
      errors.push(`${item.name}: dependencies [${item.dependencies}] ≠ import [${[...npm].sort()}]`);
    }
  }
  return errors;
}

/** 같은 레지스트리 항목 이름 → 주소. 묶는 자리에 앱과 같은 폴더를 만든다 */
function resolveRegistry(registry, base) {
  const names = new Set(registry.items.map((item) => item.name));
  return {
    ...registry,
    items: registry.items.map((item) => ({
      ...item,
      files: item.files.map(file => ({ ...file, path: file.target })),
      registryDependencies: item.registryDependencies.map((dep) => (names.has(dep) ? `${base}/${dep}.json` : dep)),
    })),
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const errors = validate(registry);
  if (errors.length) {
    console.error(`registry.json 이 코드와 어긋난다 (${errors.length}):\n  ${errors.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`registry.json 검사 통과 — 항목 ${registry.items.length}개`);
  if (args.checkOnly) return;

  const work = fs.mkdtempSync(path.join(os.tmpdir(), "koko-registry-"));
  try {
    stageRegistry(work);
    const resolvedPath = path.join(work, "registry.json");
    fs.writeFileSync(resolvedPath, JSON.stringify(resolveRegistry(registry, args.base), null, 2));
    fs.rmSync(args.out, { recursive: true, force: true });
    fs.mkdirSync(args.out, { recursive: true });
    // 파일 경로(components/kokotable/…)는 cwd 기준으로 읽힌다
    execFileSync("npx", ["-y", SHADCN, "build", resolvedPath, "-o", args.out], { cwd: work, stdio: "inherit" });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }

  const built = fs.readdirSync(args.out).filter((f) => f.endsWith(".json") && f !== "registry.json");
  const missing = registry.items.map((item) => `${item.name}.json`).filter((f) => !built.includes(f));
  const empty = built.filter((f) => {
    const item = JSON.parse(fs.readFileSync(path.join(args.out, f), "utf8"));
    return !item.files?.length || item.files.some((file) => !file.content);
  });
  if (missing.length || empty.length) {
    console.error(`shadcn build 산출이 모자란다 — 없음 [${missing}] · 내용 빠짐 [${empty}]`);
    process.exit(1);
  }
  console.log(`${path.relative(ROOT, args.out) || args.out}/ 에 ${built.length}개 (주소 ${args.base})`);
}

main();
