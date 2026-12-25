/**
 * API 참조 — 진입점마다 `demo-site/docs/api-<진입점>.md` 에 공개 이름 하나당 절 하나를 쓴다.
 *
 * 절마다: 종류 · 정의된 파일 · 그 이름을 다루는 안내서 절, JSDoc 전문, 시그니처, 인자(타입 · 기본값 · 설명),
 * 반환, 객체 타입이면 속성 표. 타입 글은 코드에 적힌 그대로(선언의 타입 노드) 옮긴다 — 컴파일러가 펼친 타입보다 읽기 쉽다.
 * `scripts/api-surface.mjs` 가 공개 이름 목록과 같은 컴파일 결과로 부른다(생성기는 하나).
 */
import ts from "typescript";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { collectHeadings, createSlugger, headingText } from "./doc-headings.mjs";
export { createSlugger } from "./doc-headings.mjs";

/** 진입점 → 참조 글 파일 이름(`demo-site/docs/` 아래) */
export function referenceFile(entry) {
  const rest = entry === "kokotable" ? "kokotable" : entry.replace(/^kokotable\//, "").replace(/\//g, "-");
  return `api-${rest}.md`;
}

/** MUI 참조는 화면 부품·입력 계약·도우미로 나눠 한 글의 렌더 비용을 줄인다. */
export const MUI_REFERENCE_PAGES = [
  { file: "api-table-components.md", title: "kokotable/table — 컴포넌트" },
  { file: "api-table-props.md", title: "kokotable/table — props와 타입" },
  { file: "api-table-helpers.md", title: "kokotable/table — 훅과 도우미" },
];

function symbolFile(entry, item) {
  if (entry !== "kokotable/table") return referenceFile(entry);
  const page = item.kind.startsWith("컴포넌트") ? 0 : item.kind === "타입" ? 1 : 2;
  return MUI_REFERENCE_PAGES[page].file;
}

/** 공개 계약과 무관한 작업 번호·이주 내력은 JSDoc의 본문·표·예제 어디에도 싣지 않는다. */
export function publicDocText(text) {
  return text
    .replace(/\s*\([^()\n]*kalendar\s+K\d+[^()\n]*\)/gi, "")
    .replace(/kalendar\s+K\d+[\w·-]*(?:\s+\d+)?\s*[:：]?\s*/gi, "")
    .replace(/\s*\(기존[^()\n]*(?:대응|동일|인자|설정|renderEmptyRowsFallback)[^()\n]*\)/g, "")
    .replace(/(?:^|(?<=[.!?]\s))[^\n.!?]*기존[^\n.!?]*(?:에서 바뀜|와 필드 동일|규칙 그대로|받고 있었다)[^\n.!?]*[.!?]?/gm, "")
    .replace(/\s*[—–-]\s*기존[^\n]*(?:대응|renderDetailPanel|muiDetailPanelProps)[^\n]*/g, "")
    .replace(/[ \t]+$/gm, "")
    .trim();
}

// ── 안내서 절 찾기 ──────────────────────────────────────────

/** 이름을 다루는 안내서 절을 찾을 글 — 참조 · 목록 · 평가는 빼고, 앞의 것일수록 먼저 고른다 */
const GUIDE_ORDER = [
  /^guides\/(?!shadcn$|headless$)/,
  /^(column|cell|row)-definition$/,
  /^(customization|theming|concepts|getting-started)$/,
  /^(client-server-parity|extension-design|backend-contract|graphql)$/,
  // 화면 키트 글은 맨 뒤 — 거기만 다루는 headless 이름은 이 글로 가고, MUI · 코어 이름은 원래 안내서를 지킨다
  /^guides\/(shadcn|headless)$/,
];
// 다른 패키지(Node · Rust · Java 백엔드)의 이름을 다루는 글도 뺀다 — 서버의 `defineTable` · `Pagination` 이 kokotable 의 같은 이름을 가로채지 않게
const GUIDE_SKIP = /^(api|api-.*|README|guides\/backend-(node|rust|java)(-api)?|guides\/conformance)$/;

function stripFences(text) {
  return text.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, (block) => block.replace(/^#/gm, " #"));
}

/** 안내서마다 머리말 절(머리말 글 · 앵커 · 본문) */
function readGuideSections(docsDir) {
  const slugs = [];
  for (const name of readdirSync(docsDir)) if (name.endsWith(".md")) slugs.push(name.slice(0, -3));
  const guidesDir = path.join(docsDir, "guides");
  if (existsSync(guidesDir)) for (const name of readdirSync(guidesDir)) if (name.endsWith(".md")) slugs.push(`guides/${name.slice(0, -3)}`);
  const sections = [];
  for (const slug of slugs) {
    if (GUIDE_SKIP.test(slug)) continue;
    const rank = GUIDE_ORDER.findIndex((re) => re.test(slug));
    const raw = stripFences(readFileSync(path.join(docsDir, `${slug}.md`), "utf8"));
    // 코드 블록 안의 이름도 쓰임이라 본문 셈에는 원문을 쓴다
    const full = readFileSync(path.join(docsDir, `${slug}.md`), "utf8").split("\n");
    const slugify = createSlugger();
    let current = null;
    const lines = raw.split("\n");
    lines.forEach((line, i) => {
      const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      if (m) {
        const text = headingText(m[2]);
        current = { slug, rank: rank < 0 ? GUIDE_ORDER.length : rank, depth: m[1].length, title: text.replace(/`/g, ""), heading: m[2], anchor: slugify(text), body: "" };
        sections.push(current);
      } else if (current) current.body += `${full[i]}\n`;
    });
  }
  return sections;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 이름 하나에 가장 맞는 안내서 절 — 머리말에 `이름` 이 있으면 그 절, 아니면 본문에서 가장 많이 쓰는 절 */
function makeGuideFinder(docsDir) {
  const sections = readGuideSections(docsDir);
  const find = (name) => {
    if (name.length < 3) return undefined;
    const code = new RegExp("`" + escapeRe(name) + "(?:[<(.`]|`)");
    const word = new RegExp(`(?<![\\w$])${escapeRe(name)}(?![\\w$])`, "g");
    let best;
    for (const s of sections) {
      const titleHit = code.test(s.heading) || new RegExp(`(?<![\\w$])${escapeRe(name)}(?![\\w$])`).test(s.title);
      const hits = (s.body.match(word) ?? []).length;
      if (!titleHit && hits === 0) continue;
      // 머리말에 이름이 있으면 크게(짧은 머리말일수록, 글 전체의 제목이면 더), 본문은 쓴 만큼, 안내서일수록 앞
      const score =
        (titleHit ? 1000 - Math.min(s.title.length, 80) * 2 + (s.depth === 1 ? 300 : 0) : 0) +
        Math.min(hits, 30) * 10 -
        s.rank * 40 -
        (s.depth >= 4 ? 5 : 0);
      if (!best || score > best.score) best = { score, s };
    }
    if (!best) return undefined;
    const doc = guideTitle(docsDir, best.s.slug);
    if (best.s.depth === 1) return { href: `${best.s.slug}.md`, label: doc };
    return { href: `${best.s.slug}.md#${best.s.anchor}`, label: `${doc} › ${best.s.title}` };
  };
  /**
   * JSDoc `@see demo-site/docs/guides/server-mode.md#앵커` — 점수로 고른 절이 틀릴 때 손으로 정한다.
   * 글이나 앵커가 없으면 이름을 그대로 두지 않고 생성을 멈춰, 링크가 조용히 깨지지 않게 한다.
   */
  const fromSee = (name, see) => {
    const m = /(?:^|\s)(?:(?:demo-site\/)?docs\/)?((?:guides\/)?[\w.-]+)\.md(?:#(\S+))?/.exec(see);
    if (!m) return undefined;
    const [, slug, anchor] = m;
    if (!existsSync(path.join(docsDir, `${slug}.md`))) throw new Error(`${name}: @see 의 글 ${slug}.md 가 없습니다`);
    const doc = guideTitle(docsDir, slug);
    if (!anchor) return { href: `${slug}.md`, label: doc };
    const sec = sections.find((x) => x.slug === slug && x.anchor === decodeURIComponent(anchor));
    if (!sec) throw new Error(`${name}: @see 의 앵커 ${slug}.md#${anchor} 가 없습니다`);
    return { href: `${slug}.md#${sec.anchor}`, label: `${doc} › ${sec.title}` };
  };
  return (name, see) => (see ? fromSee(name, see) : undefined) ?? find(name);
}

const titleCache = new Map();
function guideTitle(docsDir, slug) {
  if (!titleCache.has(slug)) {
    const first = readFileSync(path.join(docsDir, `${slug}.md`), "utf8").match(/^#\s+(.*)$/m);
    titleCache.set(slug, (first?.[1] ?? slug).replace(/`/g, "").replace(/\s+—.*$/, "").trim());
  }
  return titleCache.get(slug);
}

// ── 선언에서 글 뽑기 ─────────────────────────────────────────

const cell = (s) => s.replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();
const codeCell = (s, max = Infinity) => {
  const one = s.replace(/\s+/g, " ").trim();
  const short = one.length > max ? `${one.slice(0, max - 1)}…` : one;
  const ticks = "`".repeat(Math.max(0, ...(short.match(/`+/g) ?? []).map((run) => run.length)) + 1);
  const pad = short.startsWith("`") || short.endsWith("`") ? " " : "";
  return short ? `${ticks}${pad}${short.replace(/\|/g, "\\|")}${pad}${ticks}` : "";
};

/** JSDoc 본문 전문(태그 빼고) */
function docText(symbol, checker) {
  return publicDocText(ts.displayPartsToString(symbol.getDocumentationComment(checker)));
}

/** JSDoc 태그 값 — `@default` · `@defaultValue` 등 */
function tagValue(symbol, checker, names) {
  for (const tag of symbol.getJsDocTags(checker)) {
    if (names.includes(tag.name)) return publicDocText(ts.displayPartsToString(tag.text ?? []));
  }
  return undefined;
}

function paramDocs(symbol, checker) {
  const map = new Map();
  for (const tag of symbol.getJsDocTags(checker)) {
    if (tag.name !== "param") continue;
    const parts = tag.text ?? [];
    const pname = parts.find((p) => p.kind === "parameterName")?.text;
    const text = parts.filter((p) => p.kind !== "parameterName").map((p) => p.text).join("").replace(/^\s*-\s*/, "").trim();
    if (pname) map.set(pname, publicDocText(text));
  }
  return map;
}

function returnsDoc(symbol, checker) {
  return tagValue(symbol, checker, ["returns", "return"]);
}

function examples(symbol, checker) {
  return symbol.getJsDocTags(checker).filter((t) => t.name === "example").map((t) => publicDocText(ts.displayPartsToString(t.text ?? [])));
}

/** 안쪽 JSDoc(유니온 멤버 · enum 멤버의 뜻)을 `//` 줄로 — 선언 글에서 뜻이 사라지지 않게 */
function jsDocToLineComments(text) {
  return text.replace(/^([ \t]*)\/\*\*([\s\S]*?)\*\/[ \t]*\n?/gm, (_, indent, body) => {
    const lines = publicDocText(body.split("\n").map((l) => l.replace(/^\s*\*?\s?/, "").trimEnd()).join("\n")).split("\n").filter((l) => l.trim());
    return lines.map((l) => `${indent}// ${l}\n`).join("");
  });
}

/** 선언의 글(소스의 `//` 주석은 빼고 안쪽 JSDoc 은 `//` 로), 줄 수 상한 */
function declText(node, maxLines = 40) {
  const sf = node.getSourceFile();
  let text = sf.text.slice(node.getStart(sf, false), node.getEnd());
  text = jsDocToLineComments(text.replace(/^\s*\/\/.*\n/gm, "")).replace(/^export\s+(default\s+)?/, "").replace(/^declare\s+/, "");
  const lines = text.split("\n");
  // 들여쓰기를 첫 줄 아래로 맞춘다
  const indent = Math.min(...lines.slice(1).filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length), 99);
  const out = [lines[0], ...lines.slice(1).map((l) => l.slice(Math.min(indent, 2) > 0 ? Math.max(indent - 2, 0) : 0))];
  return out.length > maxLines ? [...out.slice(0, maxLines), "  // … (줄임)"].join("\n") : out.join("\n");
}

function typeText(node, checker) {
  return node.type ? node.type.getText().replace(/\s*\/\*\*[\s\S]*?\*\/\s*/g, " ") : checker.typeToString(checker.getTypeAtLocation(node));
}

/** 컴파일러는 JSX 결과를 `Element` 로 적는다 — 쓰는 사람이 아는 이름으로 */
const jsx = (t) => (t === "Element" ? "JSX.Element" : t === "Element | null" ? "JSX.Element | null" : t);

function typeParamsText(params) {
  if (!params?.length) return "";
  return `<${params.map((p) => p.getText()).join(", ")}>`;
}

/** 함수 모양 선언(함수 · 화살표 · 메서드)의 시그니처 한 줄 */
function signatureLine(name, decl, checker) {
  const params = decl.parameters.map((p) => {
    const rest = p.dotDotDotToken ? "..." : "";
    const optional = p.questionToken || p.initializer ? "?" : "";
    const pname = ts.isIdentifier(p.name) ? p.name.text : "props";
    return `${rest}${pname}${optional}: ${typeText(p, checker)}`;
  });
  const sig = checker.getSignatureFromDeclaration(decl);
  const ret = jsx(decl.type ? decl.type.getText() : sig ? checker.typeToString(sig.getReturnType()) : "void");
  return `function ${name}${typeParamsText(decl.typeParameters)}(${params.join(", ")}): ${ret}`;
}

/** 변수에 담긴 함수(`const f = (…) => …`, `const C = memo(…)`)의 함수 노드 */
function functionNodeOf(decl, checker) {
  if (ts.isFunctionDeclaration(decl) || ts.isMethodDeclaration(decl) || ts.isMethodSignature(decl)) return decl;
  if (ts.isVariableDeclaration(decl) && decl.initializer) {
    // 부품을 기본 함수와 같은 타입으로 교체하는 경우에도 매개변수와 기본값을 보여 준다.
    if (decl.type && ts.isTypeQueryNode(decl.type)) {
      const fn = checker.getSymbolAtLocation(decl.type.exprName)?.valueDeclaration;
      if (fn && ts.isFunctionDeclaration(fn)) return fn;
    }
    let init = decl.initializer;
    while (ts.isAsExpression(init) || ts.isSatisfiesExpression?.(init) || ts.isParenthesizedExpression(init)) init = init.expression;
    if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) return init;
    // memo(function X(…)) · forwardRef(…) 같은 감싼 것
    if (ts.isCallExpression(init)) {
      const arg = init.arguments.find((a) => ts.isArrowFunction(a) || ts.isFunctionExpression(a));
      if (arg) return arg;
    }
  }
  return undefined;
}

/** 인자 표: 이름 · 타입 · 기본값 · 설명. 구조 분해한 첫 인자는 그 속성마다 한 줄(기본값은 분해의 초깃값) */
function paramRows(fn, symbol, checker, index) {
  const docs = paramDocs(symbol, checker);
  const seeType = (text) => {
    const base = text.match(/^[A-Za-z_$][\w$]*/)?.[0];
    return base && index?.has(base) ? `속성은 [\`${base}\`](${index.get(base)})` : "";
  };
  const rows = [];
  for (const p of fn.parameters) {
    if (ts.isIdentifier(p.name)) {
      rows.push([`\`${p.dotDotDotToken ? "..." : ""}${p.name.text}${p.questionToken || p.initializer ? "?" : ""}\``, codeCell(typeText(p, checker)), defaultCell(p.initializer?.getText(), !!p.questionToken), cell(docs.get(p.name.text) || seeType(typeText(p, checker)) || "설명 미기재")]);
    } else if (ts.isObjectBindingPattern(p.name)) {
      const t = checker.getTypeAtLocation(p);
      rows.push([`\`props\``, codeCell(typeText(p, checker)), "해당 없음 (필수)", cell(docs.get("props") || seeType(typeText(p, checker)) || "설명 미기재")]);
      for (const el of p.name.elements) {
        if (el.dotDotDotToken) continue;
        const key = el.propertyName ? el.propertyName.getText() : el.name.getText();
        const prop = t.getProperty(key);
        const ptype = prop ? checker.typeToString(checker.getTypeOfSymbolAtLocation(prop, p), p, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope) : "";
        const optional = prop && prop.getFlags() & ts.SymbolFlags.Optional ? "?" : "";
        const def = el.initializer ? el.initializer.getText() : prop ? tagValue(prop, checker, ["default", "defaultValue"]) : undefined;
        const desc = prop ? deprecationText(prop, checker) + docText(prop, checker) : "";
        rows.push([`\`props.${key}${optional}\``, codeCell(ptype), defaultCell(def, !!optional), cell(desc || "설명 미기재")]);
      }
    }
  }
  return rows;
}

/** 타입 인자를 잃은 속성이 참조서에 실리지 않게, 실제 출력 타입 노드의 제네릭 범위를 확인한다. */
export function assertTypeParameterScope(node, allowed, label) {
  const visit = (part, scope) => {
    const local = new Set(scope);
    for (const param of part.typeParameters ?? []) local.add(param.name.text ?? param.name.escapedText);
    if (ts.isMappedTypeNode(part)) local.add(part.typeParameter.name.text ?? part.typeParameter.name.escapedText);
    if (ts.isConditionalTypeNode(part)) {
      const inferred = new Set(local);
      const infer = (child) => {
        if (ts.isInferTypeNode(child)) inferred.add(child.typeParameter.name.text ?? child.typeParameter.name.escapedText);
        ts.forEachChild(child, infer);
      };
      infer(part.extendsType);
      visit(part.checkType, local);
      visit(part.extendsType, inferred);
      visit(part.trueType, inferred);
      visit(part.falseType, local);
      return;
    }
    if (ts.isTypeReferenceNode(part) && part.typeName.symbol?.flags & ts.SymbolFlags.TypeParameter) {
      const name = part.typeName.symbol.getName();
      if (!local.has(name)) throw new Error(`${label}: 선언되지 않은 타입 변수 ${name}`);
    }
    ts.forEachChild(part, (child) => visit(child, local));
  };
  visit(node, allowed);
}

/**
 * 속성 선언 자신에 적힌 `@default` — 심볼의 태그는 덮어쓴 선언에 태그가 없으면 바탕 타입의 것을 물려받아,
 * 필수로 덮어쓴 속성(`maxHeight` 등)에 바탕의 기본값이 실린다.
 */
function ownDefault(prop) {
  for (const d of prop.declarations ?? []) {
    for (const tag of ts.getJSDocTags(d)) {
      if (tag.tagName.text !== "default" && tag.tagName.text !== "defaultValue") continue;
      const c = tag.comment;
      return (typeof c === "string" ? c : ts.getTextOfJSDocComment(c) ?? "").trim();
    }
  }
  return undefined;
}

function defaultCell(value, optional) {
  return value !== undefined ? codeCell(value) : optional ? "미기재" : "해당 없음 (필수)";
}

function deprecationText(symbol, checker) {
  const deprecated = tagValue(symbol, checker, ["deprecated"]);
  return deprecated === undefined ? "" : `**사용 비권장.** ${deprecated || "대체 API 설명 미기재."} `;
}

/** 객체 타입의 속성 표. 상속한 속성은 원 선언의 V 대신 이 객체에 적용된 타입 인자를 쓴다. */
function propertyRows(type, checker, at) {
  const rows = [];
  const allowed = new Set(at.typeParameters?.map((p) => p.name.text) ?? []);
  for (const prop of checker.getPropertiesOfType(type)) {
    const decl = prop.valueDeclaration ?? prop.declarations?.[0];
    if (!decl || decl.getSourceFile().fileName.includes("node_modules")) continue;
    if (prop.getName().startsWith("__@") || prop.getJsDocTags(checker).some((t) => t.name === "internal")) continue;
    const resolved = checker.getTypeOfSymbolAtLocation(prop, at);
    const node = checker.typeToTypeNode(resolved, at, ts.NodeBuilderFlags.NoTruncation);
    if (node) assertTypeParameterScope(node, allowed, `${at.name?.getText()}.${prop.getName()}`);
    const own = prop.declarations?.filter((d) => d.parent === at) ?? [];
    // 직접 선언한 메서드는 this 반환까지 보존하고, overload 하나마다 표의 한 행을 쓴다.
    const methods = own.filter((d) => ts.isMethodSignature(d) || ts.isMethodDeclaration(d));
    const types = methods.length
      ? (methods.some((d) => !d.body) ? methods.filter((d) => !d.body) : methods).map((d) => `${typeParamsText(d.typeParameters)}(${d.parameters.map((p) => p.getText()).join(", ")}) => ${typeText(d, checker)}`)
      : [own.length && decl.type ? decl.type.getText() : checker.typeToString(resolved, at, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope)];
    const optional = !!(prop.getFlags() & ts.SymbolFlags.Optional);
    const def = ownDefault(prop);
    const description = deprecationText(prop, checker) + (docText(prop, checker) || (tagValue(prop, checker, ["deprecated"]) === undefined ? "설명 미기재" : ""));
    for (const ptype of types) rows.push([`\`${prop.getName()}${optional ? "?" : ""}\``, codeCell(ptype), defaultCell(def, optional), cell(description)]);
  }
  return rows;
}

function table(head, rows) {
  if (!rows.length) return [];
  return [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`), ""];
}

/** 시그니처 · 선언 글에 나오는 다른 공개 이름 — '관련 이름' 링크 */
function relatedNames(text, self, index) {
  const out = [];
  for (const m of text.matchAll(/\b[A-Z][A-Za-z0-9]+\b/g)) {
    const n = m[0];
    if (n !== self && index.has(n) && !out.includes(n)) out.push(n);
  }
  return out.slice(0, 12);
}

/**
 * `@example` 블록의 언어 — 사이트 코드 블록이 이 이름표를 머리에 보이므로 JSX 가 있을 때만 tsx.
 * 이름 바로 뒤의 `<`(`defineColumns<Row>()`)는 제네릭이라 JSX 로 치지 않는다.
 */
export function exampleLanguage(code) {
  return /(?<![\w$.\])])<\/?[A-Za-z][\w.]*(?:\s[^<>]*)?\/?>|(?<![\w$.\])])<>/.test(code) ? "tsx" : "ts";
}

function nestDocHeadings(doc) {
  let fence;
  return doc.split("\n").map((line) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark) { fence = fence ? undefined : mark[0]; return line; }
    return fence ? line : line.replace(/^(#{1,6}) /, (_, hashes) => `${"#".repeat(Math.min(hashes.length + 3, 6))} `);
  }).join("\n");
}

/** 이름 하나의 절 */
function renderSymbol(item, ctx) {
  const { checker, index, findGuide, guides } = ctx;
  const { name, kind, target, file } = item;
  const decls = target.getDeclarations() ?? [];
  const decl = decls[0];
  const out = [`### \`${name}\``, ""];
  const see = target
    .getJsDocTags(checker)
    .filter((t) => t.name === "see")
    // TS 는 `@see demo-site/docs/guides/x.md` 를 'docs' · ' ' · '/guides/x.md' 조각으로 쪼갠다 — 빈칸을 지우고 읽는다
    .map((t) => ts.displayPartsToString(t.text ?? []).replace(/\s+/g, ""))
    .find((t) => /\.md\b/.test(t));
  const guide = findGuide(name, see);
  if (guide) guides.set(name, guide);
  const meta = [kind, file ? `\`${file}\`` : ""].filter(Boolean).join(" · ");
  out.push(guide ? `${meta} · 안내: [${guide.label}](${guide.href})` : meta, "");
  const deprecated = deprecationText(target, checker);
  if (deprecated) out.push(`> ${deprecated.trim()}`, "");
  const doc = docText(target, checker);
  if (doc) out.push(nestDocHeadings(doc), "");
  if (!decl) return out;

  const code = [];
  const fnDecls = decls.map(decl => functionNodeOf(decl, checker)).filter(Boolean);
  if (fnDecls.length) {
    // 오버로드가 있으면 구현 시그니처(몸통이 있는 것)는 빼고 적는다
    const shown = fnDecls.length > 1 ? fnDecls.filter((f) => !(ts.isFunctionDeclaration(f) && f.body)) : fnDecls;
    for (const f of shown) code.push(signatureLine(name, f, checker));
    out.push("```ts", ...code, "```", "");
    const f = shown[0];
    const rows = paramRows(f, target, checker, index);
    out.push(...table(["인자", "타입", "기본값", "설명"], rows));
    const sig = checker.getSignatureFromDeclaration(f);
    const ret = jsx(f.type ? f.type.getText() : sig ? checker.typeToString(sig.getReturnType()) : "");
    const retDoc = returnsDoc(target, checker);
    if (ret && ret !== "void") out.push(`반환: ${codeCell(ret)}${retDoc ? ` — ${cell(retDoc)}` : ""}`, "");
  } else if (ts.isInterfaceDeclaration(decl) || ts.isTypeAliasDeclaration(decl) || ts.isClassDeclaration(decl)) {
    const type = checker.getDeclaredTypeOfSymbol(target);
    const isObject = ts.isInterfaceDeclaration(decl) || ts.isClassDeclaration(decl) || (ts.isTypeAliasDeclaration(decl) && ts.isTypeLiteralNode(decl.type));
    if (isObject) {
      const head = ts.isInterfaceDeclaration(decl)
        ? `interface ${name}${typeParamsText(decl.typeParameters)}${decl.heritageClauses ? ` ${decl.heritageClauses.map((h) => h.getText()).join(" ")}` : ""}`
        : ts.isClassDeclaration(decl)
          ? `class ${name}${typeParamsText(decl.typeParameters)}`
          : `type ${name}${typeParamsText(decl.typeParameters)} = { … }`;
      out.push("```ts", head, "```", "");
      code.push(head);
      const rows = propertyRows(type, checker, decl);
      out.push(...table(["속성", "타입", "기본값", "설명"], rows));
      code.push(...rows.map((r) => r[1]));
    } else {
      const text = declText(decl);
      out.push("```ts", text, "```", "");
      code.push(text);
    }
  } else if (ts.isEnumDeclaration(decl)) {
    const text = declText(decl);
    out.push("```ts", text, "```", "");
  } else if (ts.isVariableDeclaration(decl)) {
    const t = decl.type ? decl.type.getText() : checker.typeToString(checker.getTypeAtLocation(decl));
    const line = `const ${name}: ${t}`;
    out.push("```ts", line.length > 400 ? `${line.slice(0, 399)}…` : line, "```", "");
    code.push(line);
  }

  for (const ex of examples(target, checker)) out.push(ex.startsWith("```") ? ex : [`\`\`\`${exampleLanguage(ex)}`, ex, "```"].join("\n"), "");
  const related = relatedNames(code.join("\n"), name, index);
  if (related.length) out.push(`관련: ${related.map((n) => `[\`${n}\`](${index.get(n)})`).join(" · ")}`, "");
  return out;
}

/**
 * 진입점마다 참조 글. `details.entries[entry]` 의 항목에 `target`(심볼)이 있어야 한다.
 * 같은 선언을 앞 진입점이 이미 내보내면 그 절로 보내는 한 줄만 쓴다.
 */
export function renderApiReference(details, { entries, notes, docsDir }) {
  const { checker } = details;
  const findGuide = makeGuideFinder(docsDir);
  // 이름마다 고른 안내 절 — API 목록(api.md)의 '안내' 칸도 같은 것을 쓰게(@see 로 정한 것 포함)
  const guides = new Map();
  // 이름 → 그 이름이 처음 나오는(정본) 참조 글의 링크
  const index = new Map();
  const canonical = new Map(); // `${file}:${name}` → entry
  const anchors = new Map();
  const legacyAnchors = new Map();
  const links = new Map();
  for (const { entry } of entries) {
    const legacySlugify = createSlugger();
    const sluggers = new Map();
    for (const item of details.entries[entry]) {
      const file = symbolFile(entry, item);
      if (!sluggers.has(file)) sluggers.set(file, createSlugger());
      const anchor = sluggers.get(file)(item.name);
      legacyAnchors.set(`${entry}:${item.name}`, legacySlugify(item.name));
      anchors.set(`${entry}:${item.name}`, anchor);
      links.set(`${entry}:${item.name}`, `${symbolFile(entry, item)}#${anchor}`);
      const key = `${item.file}:${item.name}`;
      if (!canonical.has(key)) canonical.set(key, entry);
      if (!index.has(item.name)) index.set(item.name, `${symbolFile(entry, item)}#${anchor}`);
    }
  }
  const files = {};
  for (const { entry } of entries) {
    const groups = entry === "kokotable/table"
      ? MUI_REFERENCE_PAGES.map((page) => ({ ...page, items: details.entries[entry].filter((item) => symbolFile(entry, item) === page.file) }))
      : [{ file: referenceFile(entry), title: `API 참조 — \`${entry}\``, items: details.entries[entry] }];
    for (const page of groups) {
      const items = page.items;
      const lines = [
        `# ${page.title}`,
        "",
        `\`${entry}\`에서 가져오는 이름 ${items.length}개를 이름마다 한 절씩 적었습니다. 절마다 시그니처, 인자, 반환값, 속성이 있습니다. 이름과 한 줄 설명만 훑으려면 [API 목록](api.md#${entry.replace(/\//g, "")})을 보세요.`,
        "",
        notes[entry] ?? "",
        "",
        "**읽는 법.** 타입은 소스에 적힌 그대로 옮겨 제네릭과 overload가 남아 있고, 상속한 속성은 이 타입에 적용된 타입 인자로 보입니다. 기본값 칸에 값이 있으면 JSDoc `@default`나 인자 초깃값입니다. `없음`은 기본값이 없다고 적힌 것, `미기재`는 기본 동작이 문서에 없는 것, `해당 없음 (필수)`는 꼭 넘겨야 하는 속성·인자입니다. Provider나 앱 기본값을 주면 여기 적힌 내장값보다 그 값이 먼저입니다.",
        "",
        "하려는 일에서 출발하려면 [작업별 핵심 API](api.md#작업별-핵심-api)를 보세요. 다른 진입점에서 먼저 내보낸 이름은 그 진입점의 절로 연결합니다. 이 글은 `npm run api:surface`가 코드의 타입과 JSDoc에서 만들므로, 고칠 내용은 소스의 JSDoc에 적습니다.",
        "",
        "## 전체 참조",
        "",
      ];
      for (const item of items) {
        const owner = canonical.get(`${item.file}:${item.name}`);
        if (owner !== entry) {
          lines.push(`### \`${item.name}\``, "", `\`${owner}\`에서 내보내는 것과 같은 선언입니다. 설명은 [\`${item.name}\`](${links.get(`${owner}:${item.name}`)}) 절에 있습니다.`, "");
          continue;
        }
        lines.push(...renderSymbol(item, { checker, index, findGuide, guides }));
      }
      files[page.file] = `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
    }
  }
  const pageAnchors = new Map(Object.entries(files).map(([file, text]) => [file, new Set(collectHeadings(text).map((h) => h.anchor))]));
  for (const { entry } of entries) {
    for (const item of details.entries[entry]) {
      const actual = pageAnchors.get(symbolFile(entry, item));
      if (!actual.has(anchors.get(`${entry}:${item.name}`))) throw new Error(`${entry}:${item.name}: 참조 머리말 앵커 불일치`);
    }
  }
  if (details.entries["kokotable/table"]) {
    const lines = ["# API 참조 — `kokotable/table`", "", "`kokotable/table` 참조는 양이 많아 컴포넌트, props와 타입, 훅과 도우미의 세 글로 나눴습니다. 이 글의 `#이름` 앵커로 들어온 링크는 아래 색인에서 해당 글로 이어집니다.", "", ...MUI_REFERENCE_PAGES.map((page) => `- [${page.title}](${page.file})`), "", "## 이름 색인", "", "| 이름 | 참조 |", "|---|---|"];
    for (const item of details.entries["kokotable/table"]) {
      const key = `kokotable/table:${item.name}`;
      lines.push(`| <a id="${legacyAnchors.get(key)}"></a>\`${item.name}\` | [참조](${links.get(key)}) |`);
    }
    files[referenceFile("kokotable/table")] = `${lines.join("\n")}\n`;
  }
  return { files, anchors, links, findGuide, guides };
}
