// tsc 는 상대 import 에 확장자를 붙여 주지 않는다 — Node ESM 은 `./x` 를 못 찾는다(번들러만 된다).
// dist 의 .js/.d.ts 에서 상대 specifier 를 실제 파일로 해석해 `.js` / `/index.js` 를 붙인다.
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// `declare module "../x"` 도 specifier 다 — 빼먹으면 moduleResolution nodenext 인 앱에서
// 모듈 보강(augmentation)이 대상 모듈을 못 찾아 조용히 사라진다(내장 kind id 타입이 빠짐).
// 경로가 `..` · `.` 로 끝나는 것(tsc 가 .d.ts 에 쓰는 `import("..").X`)도 폴더의 index 다.
const SPEC = /((?:import|export)\s[^'"]*?from\s*|import\s*\(\s*|import\s+|declare\s+module\s+)(["'])(\.{1,2}(?:\/[^"']*)?)\2/g;

/** 상대 specifier 하나를 실제 파일에 맞춰 고친다. 못 찾으면 그대로 */
export function resolveSpec(fromFile, spec) {
  if (/\.(js|json|mjs|cjs)$/.test(spec)) return spec;
  const base = path.resolve(path.dirname(fromFile), spec);
  // `.` · `..` · `…/` 는 폴더만 뜻한다 — 옆에 같은 이름의 .js 가 있어도 `...js` · `../.js` 가 되면 안 된다
  const dirOnly = /(^|\/)\.{1,2}$|\/$/.test(spec);
  if (!dirOnly && existsSync(base + ".js")) return spec + ".js";
  if (existsSync(path.join(base, "index.js"))) return spec.replace(/\/$/, "") + "/index.js";
  return spec;
}

/** 글 하나의 상대 specifier 를 `resolve` 로 고친다 — 파일을 건드리지 않아 시험이 글만 넣어 본다 */
export function rewriteSpecifiers(src, resolve) {
  let count = 0;
  const text = src.replace(SPEC, (m, pre, q, spec) => {
    const next = resolve(spec);
    if (next !== spec) count++;
    return `${pre}${q}${next}${q}`;
  });
  return { text, count };
}

export function fixDir(root) {
  let files = 0, edits = 0;
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (!/\.(js|d\.ts)$/.test(name)) continue;
      const { text, count } = rewriteSpecifiers(readFileSync(p, "utf8"), (spec) => resolveSpec(p, spec));
      files++;
      if (count) { writeFileSync(p, text); edits += count; }
    }
  };
  walk(root);
  return { files, edits };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { files, edits } = fixDir(path.resolve(process.argv[2] ?? "dist"));
  console.log(`fix-esm-extensions: ${files} files, ${edits} specifiers`);
}
