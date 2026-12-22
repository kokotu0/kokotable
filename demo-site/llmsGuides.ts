import { lstatSync, readFileSync, readdirSync } from "node:fs";
import path, { posix } from "node:path";
import { marked } from "marked";
import { DOCS_DIR, docSlugOf, repoFileOf } from "./src/docPaths";
import { exampleMarker } from "./src/exampleMarker";

// 공개 안내서와 예제, API 참조는 새 글도 자동으로 싣는다.
function publicSlugs(repo: string) {
  const slugs = new Set([
    "install", "getting-started", "troubleshooting", "source-map", "concepts", "features", "column-definition", "cell-definition",
    "client-server-parity", "theming", "customization", "extension-design", "backend-contract", "graphql",
    "server/examples/minimal/README", "server/README", "server/docs/preset-api",
  ]);
  for (const dir of ["", "guides", "examples"]) {
    const entries = readdirSync(path.join(repo, DOCS_DIR, dir), { withFileTypes: true });
    for (const file of entries.sort((a, b) => a.name.localeCompare(b.name, "en"))) {
      const pattern = dir ? /^[a-z0-9-]+\.md$/ : /^api(?:-[a-z0-9-]+)?\.md$/;
      if (!file.isFile() || !pattern.test(file.name)) continue;
      slugs.add(posix.join(dir, file.name.slice(0, -3)));
    }
  }
  return slugs;
}

// 내보내기 글의 그룹핑 · 피벗 항목을 AI용 본문에서는 절로 나눈다.
function separateTopics(text: string) {
  return text
    .replace(/^### 그룹핑 · 집계 · 피벗$/gm, "### 그룹 행과 집계 내보내기")
    .replace(/^- \*\*피벗\*\*: 피벗 교차표를 내보내는/gm, "\n### 피벗 내보내기\n\n피벗 교차표를 내보내는");
}

function guideText(raw: string, source: string, slug: string, slugs: Set<string>) {
  // 파일 링크만 남기고 화면 전용 앵커는 풀어 쓴다.
  function link(_match: string, label: string, href: string) {
    if (href.startsWith("https://") && !href.includes("#/docs/")) return `[${label}](${href})`;
    const file = href.split("#")[0]!;
    if (!file.endsWith(".md")) return label;
    const dest = docSlugOf(posix.join(posix.dirname(source), file));
    return dest && slugs.has(dest) ? `[${label}](${posix.relative(posix.dirname(slug), dest + ".md")})` : label;
  }

  let skipDepth = Infinity;
  const text = separateTopics(raw.replace(/\r\n/g, "\n")
    .replace(/<noscript>[\s\S]*?<\/noscript>/g, "")
    .replace('각 통로의 예는 끝의 "스토리 지도" 에 있다. ', "")
    .replace(/\[서버 모드 '가짜 서버'\]\(server-mode\.md#[^)]+\) 는/g, "가짜 서버는"));
  return marked.lexer(text).map((token) => {
    if (token.type === "heading" && token.depth <= skipDepth) {
      const title = token.text.replace(/^\d+\. /, "");
      const internal = /^(스토리( 지도)?|회귀 테스트|가짜 서버 — Storybook 과 시험|데모 백엔드|레지스트리를 고치는 사람|Development|Release)$/.test(title);
      skipDepth = internal ? token.depth : Infinity;
    }
    if (skipDepth !== Infinity) return "";
    if (token.type === "code") return token.raw;
    if (token.type === "html") {
      const marker = exampleMarker(token.raw);
      if (marker) return `<!-- example: ${marker.name} -->\n\n`;
      if (/^\s*(?:<!--|<a id=)/.test(token.raw)) return "";
    }
    return token.raw.replace(/!?\[([^\]\n]+)\]\(([^)\n]+)\)/g, link);
  }).join("").trim();
}

export function guidePages(root: string, docs: typeof import("./src/availableDocs")): Map<string, string> {
  const repo = path.resolve(root, "..");
  const slugs = new Set<string>();
  for (const slug of publicSlugs(repo)) {
    const target = docs.availableSlug(slug);
    if (docs.sourceSlug(target) === slug) slugs.add(target);
  }
  const pages = new Map<string, string>();
  for (const slug of slugs) {
    const source = repoFileOf(docs.sourceSlug(slug));
    const file = path.join(repo, source);
    if (!lstatSync(file).isFile()) throw new Error(`일반 파일이 아닌 안내서: ${source}`);
    pages.set(slug, guideText(docs.availableMarkdown(docs.sourceSlug(slug), readFileSync(file, "utf8")), source, slug, slugs));
  }
  return pages;
}
