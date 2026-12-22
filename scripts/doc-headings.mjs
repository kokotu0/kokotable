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
