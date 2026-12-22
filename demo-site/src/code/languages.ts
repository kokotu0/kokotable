import { Prism } from "prism-react-renderer";
import { restorePrism } from "./prism";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-java";
import "prismjs/components/prism-toml";
import "prismjs/components/prism-diff";

restorePrism();

/** 펜스 이름 → 묶인 Prism 문법 이름. 없는 이름은 평문으로 그린다 */
const ALIAS: Record<string, string> = {
  ts: "typescript", typescript: "typescript", tsx: "tsx", js: "javascript", javascript: "javascript", mjs: "javascript", cjs: "javascript",
  jsx: "jsx", json: "json", jsonc: "json", json5: "json", python: "python", py: "python", java: "java", rust: "rust", rs: "rust", sql: "sql",
  toml: "toml", yaml: "yaml", yml: "yaml", diff: "diff", css: "css", graphql: "graphql", html: "markup", xml: "markup",
  bash: "bash", sh: "bash", shell: "bash", zsh: "bash", console: "bash",
  md: "markdown", markdown: "markdown",
};

const NAME: Record<string, string> = {
  typescript: "TypeScript", tsx: "TSX", javascript: "JavaScript", jsx: "JSX", json: "JSON", python: "Python", java: "Java", rust: "Rust",
  sql: "SQL", toml: "TOML", yaml: "YAML", diff: "diff", css: "CSS", graphql: "GraphQL", markup: "HTML", markdown: "Markdown",
};

export const TERMINAL_LABEL = "터미널";
export const PLAIN_LABEL = "텍스트";

/** 펜스 정보 문자열(`ts title=…` 같은)의 첫 낱말에서 문법을 고른다. 모르는 이름이면 `undefined` — 평문 */
export function grammarOf(lang: string | undefined): string | undefined {
  const key = lang?.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  const name = Object.hasOwn(ALIAS, key) ? ALIAS[key] : undefined;
  return name && Prism.languages[name] ? name : undefined;
}

// 첫 줄이 경로 하나만 적은 주석이면 그 파일의 코드다 — `// src/OrdersPage.tsx`, `# app.py`, `-- schema.sql`
const PATH_COMMENT = /^[ \t]*(?:\/\/|#|--)[ \t]*((?:[\w@.-]+\/)*(?:[\w@-][\w@.-]*\.[A-Za-z][\w]*|\.env(?:\.[\w-]+)?))[ \t]*$/;

/** 머리에 보일 이름 — 셸이면 '터미널', 첫 줄이 경로 주석이면 그 경로, 아니면 언어 이름 */
export function codeLabel(code: string, lang: string | undefined): string {
  const grammar = grammarOf(lang);
  if (grammar === "bash") return TERMINAL_LABEL;
  const first = code.split("\n", 1)[0] ?? "";
  const path = PATH_COMMENT.exec(first)?.[1];
  if (path) return path;
  return (grammar && NAME[grammar]) ?? PLAIN_LABEL;
}
