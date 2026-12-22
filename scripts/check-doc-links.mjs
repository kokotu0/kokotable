#!/usr/bin/env node
// 문서 안의 링크와 #앵커가 실제 파일·머리말에 닿는지 본다.
// 앵커는 GitHub(github-slugger) 규칙으로 만든다 — 사이트(demo-site/src/Docs.tsx)도 같은 규칙이다.
// 쓰는 법: node scripts/check-doc-links.mjs [파일·폴더 …]  (없으면 README.md 와 demo-site/docs · docs/structure 아래 전부)
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { collectDocTargets } from "./doc-headings.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const structure = path.join(root, "docs/structure");
const macProject = /^\/Users\/[^/]+\/projects\/koko-table\//;

function linkTarget(file, p) {
  if (!p) return file;
  const dest = decodeURI(p);
  // 구조 글에 적힌 화면 주소와 Mac 경로는 검사를 실행한 작업 트리에서 찾는다.
  if (file.startsWith(structure + path.sep)) {
    const screen = dest.match(/^\/p\/koko-table\/screens\/doc-([^/]+)$/);
    const plan = dest.match(/^\/p\/koko-table\/plans\/plan-([\w-]+)$/);
    if (plan) return path.join(root, "docs/plans", plan[1], plan[1] + ".md");
    if (screen) return path.join(structure, screen[1] + ".md");
    if (macProject.test(dest)) {
      return path.join(root, dest.replace(macProject, "").replace(/:[1-9]\d*$/, ""));
    }
  }
  return path.resolve(path.dirname(file), dest);
}

function walk(p, out) {
  const st = statSync(p);
  if (st.isDirectory()) {
    if (path.basename(p) === "plans") return;
    for (const name of readdirSync(p)) walk(path.join(p, name), out);
  } else if (p.endsWith(".md")) out.push(p);
}

/** 코드 블록·인라인 코드를 지운다 — 그 안의 `[a](b)` 는 링크가 아니다 */
function stripCode(text) {
  return text.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, "").replace(/`[^`\n]*`/g, "");
}

/** 머리말 → 앵커 집합. 인라인 코드의 글자는 앵커에 남는다(backtick 만 빠진다) */
function headingAnchors(file) {
  const text = readFileSync(file, "utf8");
  const { headings, examples } = collectDocTargets(text);
  return new Set([
    ...headings.map((h) => h.anchor),
    ...examples,
    // 생성된 참조가 옛 절 주소를 쓸 때 문서에 남긴 명시적 앵커도 실제 도착점이다.
    ...Array.from(stripCode(text).matchAll(/<a\s+(?:id|name)="([^"]+)"/g), (m) => m[1]),
  ]);
}

const args = process.argv.slice(2);
const files = [];
for (const a of args.length ? args : ["README.md", "demo-site/README.md", "demo-site/docs", ...(existsSync(structure) ? ["docs/structure"] : [])]) walk(path.resolve(root, a), files);

const cache = new Map();
const anchorSet = (f) => {
  if (!cache.has(f)) cache.set(f, headingAnchors(f));
  return cache.get(f);
};

let bad = 0;
let count = 0;
for (const file of files) {
  const lines = stripCode(readFileSync(file, "utf8")).split("\n");
  lines.forEach((line, i) => {
    // noscript의 예제 소스도 원문을 저장소에서 읽을 때 쓰는 링크다.
    for (const m of line.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\b(?:href|src)="(\.\.?\/[^"]+)"/g)) {
      const href = m[1] ?? m[2];
      if (/^[a-z][a-z\d+.-]*:/i.test(href)) continue; // http:, mailto: …
      count++;
      const [p, anchor] = href.split("#");
      const target = linkTarget(file, p);
      const where = `${path.relative(root, file)}:${i + 1}`;
      if (!existsSync(target)) {
        console.log(`${where}  없는 파일  ${href}`);
        bad++;
        continue;
      }
      if (anchor && target.endsWith(".md") && !anchorSet(target).has(decodeURIComponent(anchor))) {
        console.log(`${where}  없는 앵커  ${href}`);
        bad++;
      }
    }
  });
}
console.log(`${files.length}개 파일, 내부 링크 ${count}개, 끊긴 것 ${bad}개`);
process.exit(bad ? 1 : 0);
