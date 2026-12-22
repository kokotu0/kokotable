import { Prism, normalizeTokens } from "prism-react-renderer";
import { codeLabel, grammarOf } from "./languages";

// 코드 블록의 모양은 이 파일 하나가 정한다. React 부품(CodeBlock)과 문서의 HTML 문자열(renderCodeHtml)이
// 같은 줄 · 낱말 조각과 같은 class 를 쓰므로, 글 속 코드와 예제 패널의 코드가 같은 CSS(code.css)로 보인다.

export type CodeToken = { types: string[]; content: string; empty?: boolean };

// 감싸기만 하는 갈래 — 안쪽에 낱말 갈래가 있으면 색을 정하지 않는다
const WRAPPERS = new Set([
  "script", "script-punctuation", "generic-function", "generic", "spread", "imports", "exports",
  "arrow", "dom", "known-class-name", "function-variable", "method-variable",
]);
// 타입 자리(`Promise<string>`)의 안쪽 낱말 중 제 색을 지키는 것
const TYPE_INNER = new Set(["keyword", "builtin", "operator", "punctuation", "string", "number"]);

/**
 * Prism 이 바깥 → 안쪽 순으로 겹쳐 준 갈래에서 색을 정할 가장 안쪽 갈래만 남긴다.
 * 그대로 두면 바깥 갈래(태그 · 템플릿 · 타입 인자)의 색이 CSS 순서로 이겨 `<span style={{ gap: 5 }}>` 안이 한 색이 된다.
 */
export function innerTypes(types: string[]): string[] {
  if (types.length < 2) return types;
  if (types.includes("comment")) return ["comment"];
  if (types[0] === "regex") return ["regex"];
  if (types.includes("code-snippet")) return ["code-snippet"];
  let rest = types;
  // 끼워 넣은 문법(JSX 의 `{…}`, 정규식, CSS) — 그 문법의 갈래만. 없으면 식 안의 이름
  const embedded = rest.map((type) => type.startsWith("language-")).lastIndexOf(true);
  if (embedded >= 0) rest = rest.slice(embedded + 1);
  if (rest[0] === "tag" && rest.length > 1) {
    const kind = rest[1]!;
    if (kind === "attr-value") return rest.includes("attr-equals") ? ["punctuation"] : ["attr-value"];
    if (kind === "punctuation" || kind === "class-name") return ["tag", kind];
    rest = rest.slice(kind === "spread" ? 2 : 1);
  }
  if (rest.includes("interpolation-punctuation")) return ["interpolation-punctuation"];
  // 템플릿 글자의 `${…}` 안은 식, 밖은 글자
  const interpolation = rest.lastIndexOf("interpolation");
  if (interpolation >= 0) rest = rest.slice(interpolation + 1);
  if (rest[0] === "template-string" || rest[0] === "string-interpolation") return ["string"];
  rest = rest.filter((type) => !WRAPPERS.has(type));
  if (rest[0] === "class-name" && rest.length > 1) return TYPE_INNER.has(rest.at(-1)!) ? [rest.at(-1)!] : ["class-name"];
  return rest.length ? rest : ["plain"];
}

/** 줄마다 강조 조각 — 모르는 언어는 줄마다 평문 조각 하나 */
export function tokenLines(code: string, lang: string | undefined): CodeToken[][] {
  const text = code;
  const grammar = grammarOf(lang);
  if (!grammar) {
    return text.split("\n").map((line) => [line ? { types: ["plain"], content: line } : { types: ["plain"], content: "\n", empty: true }]);
  }
  return normalizeTokens(Prism.tokenize(text, Prism.languages[grammar]!))
    .map((line) => line.map((token) => ({ ...token, types: innerTypes(token.types) })));
}

export const COPY_LABEL = "복사";
export const COPY_NAME = "코드 복사";
export const COPY_DONE = "복사함";
export const COPY_FAIL = "복사 못 함";
export const STATUS_DONE = "코드를 복사했습니다.";
export const STATUS_FAIL = "복사하지 못했습니다. 코드를 선택해 두었으니 Ctrl+C(Mac은 Cmd+C)를 누르세요.";
/** 줄이 둘 이상이면 줄 번호를 붙인다 — 한 줄 명령에는 번호가 군더더기다 */
export const wantsLineNumbers = (lines: number) => lines >= 2;

export const tokenClass = (token: CodeToken) => `token ${token.types.join(" ")}`;

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * 문서 글(마크다운 펜스)용 — CodeBlock 과 같은 DOM 을 문자열로. 글 하나에 펜스가 수백 개라
 * React 부품을 수백 개 띄우는 대신 글을 그릴 때 함께 만들고, 복사는 글 전체의 클릭 하나로 받는다(handleCodeCopyClick).
 */
export function renderCodeHtml(code: string, lang: string | undefined): string {
  const lines = tokenLines(code, lang);
  const label = codeLabel(code, lang);
  const numbered = wantsLineNumbers(lines.length);
  const grammar = grammarOf(lang) ?? "plain";
  const body = lines
    .map((line, i) => {
      const tokens = line
        .map((t) => `<span class="${escapeHtml(tokenClass(t))}"${t.empty ? ' style="display:inline-block"' : ""}>${escapeHtml(t.content)}</span>`)
        .join("");
      return `<div class="token-line">${numbered ? `<span class="ex-ln" aria-hidden="true">${i + 1}</span>` : ""}${tokens}</div>`;
    })
    .join("");
  return (
    `<div class="code-block${numbered ? " numbered" : ""}" data-language="${grammar}">` +
    `<div class="code-head"><span class="code-label">${escapeHtml(label)}</span>` +
    `<button type="button" class="ex-copy" aria-label="${COPY_NAME}">${COPY_LABEL}</button></div>` +
    `<div class="ex-code-wrap${numbered ? " numbered" : ""}">` +
    `<pre class="ex-code prism-code language-${grammar}" tabindex="0" role="region" aria-label="${escapeHtml(`${label} 코드`)}">${body}</pre>` +
    `</div><div class="code-status" role="status" aria-live="polite"></div></div>\n`
  );
}

/** 그려진 블록에서 원문을 다시 읽는다 — 줄 번호는 빼고, 빈 줄을 채운 줄바꿈 조각도 뺀다 */
export function codeTextOf(pre: Element): string {
  const lines = Array.from(pre.children).filter((el) => el.classList.contains("token-line"));
  if (lines.length === 0) return pre.textContent ?? "";
  return lines
    .map((line) =>
      Array.from(line.childNodes)
        .filter((n) => !(n instanceof Element && n.classList.contains("ex-ln")))
        .map((n) => n.textContent ?? "")
        .join("")
        .replace(/\n$/, ""),
    )
    .join("\n");
}

/** 클립보드에 쓴다 — 클립보드가 없거나(HTTP · 오래된 브라우저) 권한을 거절하면 `false` */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** 복사하지 못했을 때 코드를 골라 두어 Ctrl/Cmd+C 한 번으로 가져가게 한다 */
export function selectCode(pre: Element | null | undefined) {
  const selection = pre ? window.getSelection() : null;
  if (!pre || !selection) return;
  const range = document.createRange();
  range.selectNodeContents(pre);
  selection.removeAllRanges();
  selection.addRange(range);
}

const timers = new WeakMap<Element, number>();

/**
 * 문서 글 안의 '복사' 단추 — 글(article)에 단 클릭 처리기 하나가 모든 블록을 맡는다.
 * 코드 블록의 단추를 누른 클릭이면 `true`. React 부품의 단추는 제 처리기가 이미 처리했으므로(defaultPrevented) 건너뛴다.
 */
export function handleCodeCopyClick(event: Event): boolean {
  const button = event.target instanceof Element ? event.target.closest(".code-block .ex-copy") : null;
  if (!button || event.defaultPrevented) return false;
  event.preventDefault();
  const block = button.closest(".code-block")!;
  const pre = block.querySelector(".ex-code");
  const status = block.querySelector(".code-status");
  void writeClipboard(pre ? codeTextOf(pre) : "").then((ok) => {
    button.textContent = ok ? COPY_DONE : COPY_FAIL;
    if (status) {
      status.textContent = ok ? STATUS_DONE : STATUS_FAIL;
      if (ok) status.removeAttribute("data-state");
      else status.setAttribute("data-state", "fail");
    }
    if (!ok) selectCode(pre);
    window.clearTimeout(timers.get(button));
    timers.set(button, window.setTimeout(() => {
      button.textContent = COPY_LABEL;
      if (ok && status) status.textContent = "";
    }, 2000));
  });
  return true;
}
