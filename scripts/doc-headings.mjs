/** 문서 사이트와 같은 marked 인라인 해석으로 머리말의 보이는 글자와 앵커를 구한다. */
import { Marked } from "marked";
import { exampleMarker } from "../demo-site/src/exampleMarker.ts";

const marked = new Marked({ gfm: true });

export function headingText(markdown) {
  return marked.parseInline(markdown).replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

export function createSlugger() {
  const seen = new Map();
  return (text) => {
    const base = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "").replace(/ /g, "-");
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n === 0 ? base : `${base}-${n}`;
  };
}

export function collectHeadings(markdown) {
  return collectDocTargets(markdown).headings;
}

export function collectDocTargets(markdown) {
  const slugify = createSlugger();
  const headings = [];
  const examples = [];
  marked.walkTokens(marked.lexer(markdown), (token) => {
    if (token.type === "html") {
      const example = exampleMarker(token.text);
      if (example) examples.push(example.anchor);
    }
    if (token.type !== "heading") return;
    const text = headingText(token.text);
    headings.push({ depth: token.depth, text, anchor: slugify(text) });
  });
  return { headings, examples };
}

/**
 * 정보 줄에 `file=저장소의 경로` 를 단 코드 블록 가운데 그 파일의 글자와 다른 것 — 글에 보이는 코드가 실제로 도는 코드이게.
 * 파일의 한 부분을 떼어 보여도 된다. `read` 는 경로의 글을 돌려주고, 없는 파일이면 undefined 다.
 */
export function staleFileFences(markdown, read) {
  return [...markdown.matchAll(/^```[^\n]*\sfile=(\S+)[^\n]*\n([\s\S]*?)^```/gm)]
    .filter(([, file, body]) => !body.trim() || !`\n${read(file)}`.includes(`\n${body}`))
    .map((fence) => ({ file: fence[1], line: markdown.slice(0, fence.index).split("\n").length }));
}
