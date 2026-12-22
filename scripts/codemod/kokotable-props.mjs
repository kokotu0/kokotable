#!/usr/bin/env node
/**
 * kokotable 1.0 codemod — 0.x 로 쓴 앱 코드를 1.0 의 공개 이름으로 고친다.
 *
 *   node scripts/codemod/kokotable-props.mjs [--dry] [--only=이름,이름] <파일·폴더…>
 *
 *   --dry    파일을 쓰지 않고 고칠 파일과 경고만 보인다
 *   --only   바꿈 몇 개만 돌린다(이름은 아래 TRANSFORMS 의 name)
 *
 * 폴더는 node_modules · dist · build · .git 을 빼고 .ts .tsx .mts .cts .js .jsx .mjs .cjs .md 를 훑는다(.md 는 코드 조각만).
 * 고칠 수 없는 곳(이름공간 import 로 쓴 옮긴 이름, `export *` 등)은 고치지 않고 `파일:줄:칸` 경고로 알린다.
 * JS 파일의 JSDoc 타입(`@type {typeof x}`, `@import`)은 보지 않는다 — 고치지도 알리지도 않으니 손으로 볼 것.
 *
 * 바꿈(transform)은 차례대로 하나씩 돈다. 바꿈마다 앞 바꿈이 고친 글을 새로 파싱해 받으므로 서로의 위치를 신경 쓰지 않는다.
 * 새 규칙(props 모양·프리셋 이름 등)은 `{ name, description, apply(ctx) }` 를 하나 만들어 TRANSFORMS 에 더한다 —
 * `apply` 는 `ctx.sourceFile` 을 읽고 `ctx.replace` · `ctx.insert` · `ctx.remove` 로 고칠 곳을, `ctx.warn` 으로 경고를 남긴다.
 * 글을 다시 찍지(print) 않고 고칠 곳만 바꾸므로 나머지 서식·주석은 그대로다.
 */
import ts from "typescript";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const CORE = "kokotable";
export const ENGINE = "kokotable/engine";
export const MUI = "kokotable/mui";

/**
 * 0.100 의 `kokotable` 에서 `kokotable/engine` 으로 옮긴 이름.
 * 지금의 `tests/api/kokotable-engine.txt` 가 아니라 옮긴 때의 목록을 따로 둔다 — 뒤에 engine 에 이름이 늘어도 옛 코드의 바꿈은 그대로여야 한다.
 */
export const MOVED_TO_ENGINE = new Set(
  readFileSync(path.join(HERE, "moved-to-engine.txt"), "utf8").split("\n").map((s) => s.trim()).filter(Boolean),
);

/** 진입점마다 이름이 바뀐 것(옛 → 새). 이름은 같고 뜻이 다르던 것을 갈랐다 */
export const RENAMES = {
  [CORE]: { FilterInput: "FilterProps" },
  [MUI]: { headerMetaOf: "headerDefOf", HeaderMeta: "HeaderDefMeta" },
};

/** 1.0 에서 없어진 이름 — 고칠 수 없어 경고만 */
export const REMOVED = {
  [MUI]: [
    "pinnedSx",
    "groupRowBgColor",
    "groupRowHoverColor",
    "GROUP_ROW_TINT_STEP",
    "GROUP_ROW_TINT_MAX_DEPTH",
    "COLUMN_DRAG_TYPE",
    "GROUP_DRAG_COLUMN_TYPE",
    "GROUP_DRAG_INDEX_TYPE",
  ],
  // 위아래로 이어진 선택지의 옛 세터 — 열의 `options: cascade({ levels | dependsOn, items })` 가 대신한다
  [ENGINE]: [
    "setDependentFilter",
    "setCascadeLevels",
    "setCustomCascade",
    "customCascadeOf",
    "CustomCascadeFilterMeta",
    // 배열 연산자 셋(`arrIncludes*`)을 없애며 그 판정 함수도 없앴다 — `matchList` 가 대신한다
    "matchArrayCell",
  ],
};

// ─── 파일 하나의 문맥 ────────────────────────────────────────────────

function scriptKindOf(fileName) {
  if (/\.tsx$/.test(fileName)) return ts.ScriptKind.TSX;
  if (/\.jsx$/.test(fileName)) return ts.ScriptKind.JSX;
  if (/\.[mc]?js$/.test(fileName)) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

/**
 * 바꿈 하나가 받는 것. 고칠 곳은 모았다가 바꿈이 끝난 뒤 한꺼번에 적용한다.
 * `checker()` 는 처음 부를 때 이 파일 하나만으로 프로그램을 만든다(다른 파일·lib 를 읽지 않음) —
 * import 한 이름이 어디서 쓰였는지 가려내는 데만 쓰므로 그것으로 넉넉하다.
 */
function createContext(fileName, text, markdown = false) {
  // 컴파일러는 받은 이름을 절대 경로·`/` 로 고쳐 다시 묻는다 — 같은 꼴로 맞추지 않으면 파일이 프로그램에 안 들어가
  // checker 가 아무것도 못 찾고, import 만 바뀌고 쓰는 곳은 그대로 남는다(`./a.ts` · 윈도 경로)
  const programName = path.resolve(fileName).replace(/\\/g, "/");
  const sourceFile = ts.createSourceFile(programName, text, ts.ScriptTarget.Latest, true, scriptKindOf(fileName));
  const edits = [];
  const warnings = [];
  let checker;
  return {
    ts,
    fileName,
    text,
    /** Markdown 의 코드 조각 — import · 선언이 빠져 있을 수 있다 */
    markdown,
    sourceFile,
    edits,
    warnings,
    checker() {
      if (checker) return checker;
      const options = { noResolve: true, noLib: true, allowJs: true, types: [], jsx: ts.JsxEmit.Preserve };
      const host = ts.createCompilerHost(options);
      const same = (name) => path.resolve(name).replace(/\\/g, "/") === programName;
      host.getSourceFile = (name) => (same(name) ? sourceFile : undefined);
      host.fileExists = same;
      host.readFile = (name) => (same(name) ? text : undefined);
      const program = ts.createProgram([programName], options, host);
      if (program.getSourceFile(programName) !== sourceFile) throw new Error(`codemod: ${fileName} 을 프로그램에 넣지 못함`);
      checker = program.getTypeChecker();
      return checker;
    },
    replace(node, newText) {
      edits.push({ start: node.getStart(sourceFile), end: node.getEnd(), text: newText });
    },
    replaceRange(start, end, newText) {
      edits.push({ start, end, text: newText });
    },
    insert(pos, newText) {
      edits.push({ start: pos, end: pos, text: newText });
    },
    /** 문장 하나를 지운다 — 그 줄에 다른 것이 없으면 줄바꿈까지 */
    removeStatement(node) {
      const start = node.getStart(sourceFile);
      let end = node.getEnd();
      const rest = text.slice(end).match(/^[ \t]*(\r?\n)?/);
      if (rest && rest[1] && /(^|\n)[ \t]*$/.test(text.slice(0, start))) end += rest[0].length;
      edits.push({ start, end, text: "" });
    },
    warn(node, message) {
      const { line, character } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      warnings.push({ file: fileName, line: line + 1, column: character + 1, message });
    },
  };
}

function applyEdits(text, edits) {
  const sorted = [...edits].sort((a, b) => b.start - a.start || b.end - a.end);
  let out = text;
  let limit = Infinity;
  for (const e of sorted) {
    // 같은 자리에 끼워 넣기만 겹칠 수 있다 — 범위가 겹치면 바꿈의 잘못이라 멈춘다
    if (e.end > limit) throw new Error(`codemod: 고칠 곳이 겹침 (${e.start}–${e.end})`);
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
    limit = e.start;
  }
  return out;
}

// ─── 바꿈들이 같이 쓰는 도우미 ───────────────────────────────────────

const moduleNameOf = (decl) =>
  decl.moduleSpecifier && ts.isStringLiteral(decl.moduleSpecifier) ? decl.moduleSpecifier.text : undefined;

/** 바꾼 모듈 이름을 원래 따옴표 그대로 쓴다 */
function quoted(ctx, literal, value) {
  const q = ctx.text[literal.getStart(ctx.sourceFile)] === "'" ? "'" : '"';
  return `${q}${value}${q}`;
}

/** 파일 맨 위의 import 문 가운데 `module` 에서 가져오는 것 */
export function importDeclarationsFrom(sourceFile, module) {
  return sourceFile.statements.filter((s) => ts.isImportDeclaration(s) && moduleNameOf(s) === module);
}

/** `export { … } from "module"` · `export * from "module"` */
export function exportDeclarationsFrom(sourceFile, module) {
  return sourceFile.statements.filter((s) => ts.isExportDeclaration(s) && moduleNameOf(s) === module);
}

/** 타입 자리의 `import("module").이름` — 맨 앞 이름(`qualifier` 의 맨 왼쪽)과 함께 */
export function importTypesFrom(sourceFile, module) {
  const out = [];
  const visit = (node) => {
    if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal) &&
      node.argument.literal.text === module &&
      node.qualifier
    ) {
      let head = node.qualifier;
      while (ts.isQualifiedName(head)) head = head.left;
      out.push({ node, literal: node.argument.literal, head });
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return out;
}

const namedImportsOf = (decl) => {
  const bindings = decl.importClause?.namedBindings;
  return bindings && ts.isNamedImports(bindings) ? bindings : undefined;
};
const namespaceImportOf = (decl) => {
  const bindings = decl.importClause?.namedBindings;
  return bindings && ts.isNamespaceImport(bindings) ? bindings : undefined;
};
const importedName = (spec) => (spec.propertyName ?? spec.name).text;

/** `import * as K from "module"` 의 `K.이름` · 타입 자리의 `K.이름` 을 모두 찾는다 */
function namespaceMemberUses(ctx, nsIdentifier) {
  const checker = ctx.checker();
  const nsSymbol = checker.getSymbolAtLocation(nsIdentifier);
  const uses = [];
  if (!nsSymbol) return uses;
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && ts.isIdentifier(node.name)) {
      if (checker.getSymbolAtLocation(node.expression) === nsSymbol) uses.push({ left: node.expression, member: node.name });
    } else if (ts.isQualifiedName(node) && ts.isIdentifier(node.left)) {
      if (checker.getSymbolAtLocation(node.left) === nsSymbol) uses.push({ left: node.left, member: node.right });
    }
    ts.forEachChild(node, visit);
  };
  visit(ctx.sourceFile);
  return uses;
}

/**
 * import 한 이름(`spec.name`)을 이 파일 안에서 가리키는 식별자. 같은 이름의 지역 변수·속성 이름은 빼고,
 * `{ 이름 }`(줄인 속성)과 `export { 이름 }` 은 따로 알려 준다 — 그 둘은 이름만 바꾸면 뜻이 바뀐다.
 */
function referencesOf(ctx, spec) {
  const checker = ctx.checker();
  const target = checker.getSymbolAtLocation(spec.name);
  const refs = [];
  if (!target) return refs;
  const visit = (node) => {
    if (ts.isIdentifier(node) && node !== spec.name) {
      const parent = node.parent;
      if (ts.isShorthandPropertyAssignment(parent) && parent.name === node) {
        if (checker.getShorthandAssignmentValueSymbol(parent) === target) refs.push({ node, kind: "shorthand" });
      } else if (ts.isExportSpecifier(parent) && !parent.parent.parent.moduleSpecifier) {
        if (parent.propertyName === node || (!parent.propertyName && parent.name === node)) {
          if (checker.getSymbolAtLocation(node) === target || checker.getExportSpecifierLocalTargetSymbol(parent) === target)
            refs.push({ node, kind: parent.propertyName ? "plain" : "export" });
        }
      } else if (checker.getSymbolAtLocation(node) === target) {
        refs.push({ node, kind: "plain" });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(ctx.sourceFile);
  return refs;
}

/** 속성 이름 자리의 식별자 — 같은 이름의 변수와 겹치지 않는다(`{ tableOptions: … }` · `x.tableOptions`) */
function isPropertyNameSlot(node) {
  const p = node.parent;
  if (!p) return false;
  if ((ts.isPropertyAssignment(p) || ts.isPropertySignature(p) || ts.isPropertyDeclaration(p) || ts.isMethodDeclaration(p) ||
    ts.isMethodSignature(p) || ts.isJsxAttribute(p)) && p.name === node) return true;
  if (ts.isPropertyAccessExpression(p) && p.name === node) return true;
  if (ts.isQualifiedName(p) && p.right === node) return true;
  return ts.isBindingElement(p) && p.propertyName === node;
}

function hasIdentifierNamed(sourceFile, name) {
  let found = false;
  const visit = (node) => {
    if (found) return;
    if (ts.isIdentifier(node) && node.text === name && !isPropertyNameSlot(node)) found = true;
    else ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

/**
 * 목록(`{ a, b, c }`)에서 `drop` 의 것만 지운다 — 다시 쓰지 않으므로 남는 것의 서식·주석은 그대로다.
 * 하나는 꼭 남아야 한다(다 옮길 때는 모듈 이름을 바꾼다).
 */
function removeListElements(ctx, elements, drop) {
  const sf = ctx.sourceFile;
  const text = ctx.text;
  const lastKept = elements.reduce((acc, e, i) => (drop.has(e) ? acc : i), -1);
  // 남는 것 앞에 있는 것은 다음 것의 시작까지 지운다(그 뒤의 쉼표·줄 끝 주석은 지운 것의 것)
  for (let i = 0; i < lastKept; i++) {
    if (drop.has(elements[i])) ctx.replaceRange(elements[i].getStart(sf), elements[i + 1].getStart(sf), "");
  }
  if (lastKept === elements.length - 1) return;
  // 맨 끝 몰음은 그 첫 것부터 끝까지 — 마지막 남는 것 뒤의 줄 끝 주석은 남는다
  let start = elements[lastKept + 1].getStart(sf);
  let end = elements[elements.length - 1].getEnd();
  if (elements.hasTrailingComma) {
    const comma = text.indexOf(",", end);
    if (comma >= 0) end = comma + 1;
  } else {
    // 끝 쉼표가 없던 목록이면 마지막 남는 것 뒤의 쉼표도 지워 꼴을 지킨다
    const comma = text.indexOf(",", elements[lastKept].getEnd());
    if (comma >= 0 && comma < start) ctx.replaceRange(comma, comma + 1, "");
  }
  while (start > 0 && (text[start - 1] === " " || text[start - 1] === "\t")) start--;
  if (text[start - 1] === "\n") start--;
  if (text[start - 1] === "\r") start--;
  ctx.replaceRange(start, end, "");
}

const endsWithSemicolon = (ctx, node) => node.getText(ctx.sourceFile).trimEnd().endsWith(";");

// ─── 바꿈: 이름이 두 뜻이던 셋을 가름 ────────────────────────────────

/** @type {Transform} */
export const renameSplitNames = {
  name: "rename-split-names",
  description:
    "kokotable 의 FilterInput(타입) → FilterProps, kokotable/mui 의 headerMetaOf · HeaderMeta → headerDefOf · HeaderDefMeta",
  apply(ctx) {
    renameImportedNames(ctx, RENAMES);
  },
};

/**
 * 진입점마다 옛 이름 → 새 이름으로 import · 쓰는 곳 · 다시 내보내기 · `import("…").이름` 을 고친다.
 * `onRenamedUse(ref, old, next)` 는 바꾼 쓰는 곳마다 불린다(타입 인자가 달라진 이름을 알리는 데).
 */
function renameImportedNames(ctx, table, onRenamedUse) {
  for (const [module, renames] of Object.entries(table)) {
    for (const decl of importDeclarationsFrom(ctx.sourceFile, module)) {
      const named = namedImportsOf(decl);
      for (const spec of named?.elements ?? []) {
        const next = renames[importedName(spec)];
        if (!next) continue;
        if (spec.propertyName) {
          // `old as local` — 파일 안의 이름은 local 이라 가져오는 이름만 바꾼다
          ctx.replace(spec.propertyName, next);
          continue;
        }
        const local = spec.name.text;
        if (hasIdentifierNamed(ctx.sourceFile, next)) {
          // 새 이름이 이미 파일에 있다 — 쓰는 곳은 두고 별칭으로 가져온다
          ctx.replace(spec.name, `${next} as ${local}`);
          continue;
        }
        for (const ref of referencesOf(ctx, spec)) {
          onRenamedUse?.(ref, importedName(spec), next);
          if (ref.kind === "shorthand") ctx.replace(ref.node, `${local}: ${next}`);
          else if (ref.kind === "export") ctx.replace(ref.node, `${next} as ${local}`);
          else ctx.replace(ref.node, next);
        }
        ctx.replace(spec.name, next);
      }
      const ns = namespaceImportOf(decl);
      if (ns) {
        for (const use of namespaceMemberUses(ctx, ns.name)) {
          const next = renames[use.member.text];
          if (next) ctx.replace(use.member, next);
        }
      }
    }
    for (const decl of exportDeclarationsFrom(ctx.sourceFile, module)) {
      const clause = decl.exportClause;
      if (!clause) {
        const names = Object.keys(renames).join(" · ");
        ctx.warn(decl, `export * from "${module}" — ${names} 는 1.0 에서 이름이 바뀌어 이 파일이 내보내는 이름도 바뀜`);
        continue;
      }
      if (!ts.isNamedExports(clause)) {
        ctx.warn(decl, `export * as ${clause.name.text} from "${module}" — ${Object.keys(renames).join(" · ")} 는 1.0 에서 이름이 바뀜`);
        continue;
      }
      for (const spec of clause.elements) {
        const next = renames[importedName(spec)];
        if (!next) continue;
        // 이 파일이 내보내는 이름은 그대로 두어 이 파일을 가져오는 곳이 깨지지 않게 한다
        if (spec.propertyName) ctx.replace(spec.propertyName, next);
        else ctx.replace(spec.name, `${next} as ${spec.name.text}`);
      }
    }
    for (const { head } of importTypesFrom(ctx.sourceFile, module)) {
      const next = renames[head.text];
      if (next) ctx.replace(head, next);
    }
  }
}

// ─── 바꿈: kokotable/engine 으로 옮긴 이름 ───────────────────────────

/** @type {Transform} */
export const moveToEngine = {
  name: "move-to-engine",
  description: "kokotable 에서 가져오던 엔진 함수·연산자 표·meta 접근자·팩 세터 237개를 kokotable/engine 에서 가져옴",
  apply(ctx) {
    const sf = ctx.sourceFile;
    const imports = importDeclarationsFrom(sf, CORE);
    const engineImports = importDeclarationsFrom(sf, ENGINE);

    // `import type { … }` 과 `import { … }` 은 따로 옮긴다 — 섞으면 값이 타입 전용 import 로 가거나 그 반대가 된다
    for (const typeOnly of [false, true]) {
      const decls = imports.filter(
        (d) => !!d.importClause?.isTypeOnly === typeOnly && namedImportsOf(d)?.elements.some((e) => MOVED_TO_ENGINE.has(importedName(e))),
      );
      if (!decls.length) continue;
      let target = engineImports.find((d) => !!d.importClause?.isTypeOnly === typeOnly && namedImportsOf(d)?.elements.length);
      const pending = [];
      for (const decl of decls) {
        const named = namedImportsOf(decl);
        const moved = named.elements.filter((e) => MOVED_TO_ENGINE.has(importedName(e)));
        const stay = named.elements.filter((e) => !MOVED_TO_ENGINE.has(importedName(e)));
        if (!stay.length && !decl.importClause.name) {
          if (!target) {
            ctx.replace(decl.moduleSpecifier, quoted(ctx, decl.moduleSpecifier, ENGINE));
            target = decl;
          } else {
            pending.push(...moved.map((e) => e.getText(sf)));
            ctx.removeStatement(decl);
          }
          continue;
        }
        removeListElements(ctx, named.elements, new Set(moved));
        pending.push(...moved.map((e) => e.getText(sf)));
      }
      if (!pending.length) continue;
      if (target) {
        const elements = namedImportsOf(target).elements;
        ctx.insert(elements[elements.length - 1].getEnd(), `, ${pending.join(", ")}`);
      } else {
        const first = decls[0];
        const semi = endsWithSemicolon(ctx, first) ? ";" : "";
        const kw = typeOnly ? "import type" : "import";
        ctx.insert(first.getEnd(), `\n${kw} { ${pending.join(", ")} } from ${quoted(ctx, first.moduleSpecifier, ENGINE)}${semi}`);
      }
    }

    for (const decl of exportDeclarationsFrom(sf, CORE)) {
      const clause = decl.exportClause;
      if (!clause) {
        ctx.warn(decl, `export * from "${CORE}" — 옮긴 이름은 이제 "${ENGINE}" 에 있다. 다시 내보내려면 export * from "${ENGINE}" 를 더할 것`);
        continue;
      }
      if (!ts.isNamedExports(clause)) {
        ctx.warn(decl, `export * as ${clause.name.text} from "${CORE}" — 옮긴 이름은 이 이름공간에서 빠진다. "${ENGINE}" 도 따로 내보낼 것`);
        continue;
      }
      const moved = clause.elements.filter((e) => MOVED_TO_ENGINE.has(importedName(e)));
      if (!moved.length) continue;
      const stay = clause.elements.filter((e) => !MOVED_TO_ENGINE.has(importedName(e)));
      if (!stay.length) {
        ctx.replace(decl.moduleSpecifier, quoted(ctx, decl.moduleSpecifier, ENGINE));
        continue;
      }
      removeListElements(ctx, clause.elements, new Set(moved));
      const semi = endsWithSemicolon(ctx, decl) ? ";" : "";
      const kw = decl.isTypeOnly ? "export type" : "export";
      const list = moved.map((e) => e.getText(sf)).join(", ");
      ctx.insert(decl.getEnd(), `\n${kw} { ${list} } from ${quoted(ctx, decl.moduleSpecifier, ENGINE)}${semi}`);
    }

    for (const { literal, head } of importTypesFrom(sf, CORE)) {
      if (MOVED_TO_ENGINE.has(head.text)) ctx.replace(literal, quoted(ctx, literal, ENGINE));
    }

    // 고치지 않고 알리기만 하는 것
    for (const decl of imports) {
      const ns = namespaceImportOf(decl);
      if (!ns) continue;
      for (const use of namespaceMemberUses(ctx, ns.name)) {
        if (MOVED_TO_ENGINE.has(use.member.text))
          ctx.warn(use.member, `${use.left.text}.${use.member.text} — "${ENGINE}" 로 옮긴 이름. import * as … from "${ENGINE}" 로 따로 가져올 것`);
      }
    }
    const visit = (node) => {
      if (ts.isModuleDeclaration(node) && ts.isStringLiteral(node.name) && node.name.text === CORE && node.body && ts.isModuleBlock(node.body)) {
        for (const st of node.body.statements) {
          if ((ts.isInterfaceDeclaration(st) || ts.isTypeAliasDeclaration(st)) && MOVED_TO_ENGINE.has(st.name.text))
            ctx.warn(st.name, `declare module "${CORE}" 의 ${st.name.text} — 이 타입은 "${ENGINE}" 로 옮겼다. 보강할 모듈을 "${ENGINE}" 로 바꿀 것`);
        }
      }
      if (
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === "require")) &&
        node.arguments.length === 1 &&
        ts.isStringLiteral(node.arguments[0]) &&
        node.arguments[0].text === CORE
      ) {
        ctx.warn(node, `동적으로 가져온 "${CORE}" — 옮긴 이름을 쓰면 "${ENGINE}" 에서 가져올 것(손으로 확인)`);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  },
};

// ─── 바꿈: 없어진 이름 알리기 ────────────────────────────────────────

/** @type {Transform} */
export const warnRemoved = {
  name: "warn-removed",
  description: "1.0 에서 없어진 이름(kokotable/mui 의 그리기 도우미, kokotable/engine 의 옛 단계 세터)을 쓰는 곳을 알림(고치지 않음)",
  apply(ctx) {
    const sf = ctx.sourceFile;
    for (const [module, names] of Object.entries(REMOVED)) {
      const removed = new Set(names);
      const message = (name) => `${name} — 1.0 의 "${module}" 는 이것을 내보내지 않는다(CHANGELOG 1.0). 앱 안에 옮겨 둘 것`;
      for (const decl of importDeclarationsFrom(sf, module)) {
        for (const spec of namedImportsOf(decl)?.elements ?? []) {
          if (removed.has(importedName(spec))) ctx.warn(spec, message(importedName(spec)));
        }
        const ns = namespaceImportOf(decl);
        for (const use of ns ? namespaceMemberUses(ctx, ns.name) : []) {
          if (removed.has(use.member.text)) ctx.warn(use.member, message(`${use.left.text}.${use.member.text}`));
        }
      }
      for (const decl of exportDeclarationsFrom(sf, module)) {
        const clause = decl.exportClause;
        if (clause && ts.isNamedExports(clause)) {
          for (const spec of clause.elements) if (removed.has(importedName(spec))) ctx.warn(spec, message(importedName(spec)));
        } else {
          ctx.warn(decl, `${decl.getText(sf).replace(/;$/, "")} — ${names.join(" · ")} 는 1.0 에서 빠져 이 파일도 내보내지 않게 됨`);
        }
      }
      for (const { head } of importTypesFrom(sf, module)) {
        if (removed.has(head.text)) ctx.warn(head, message(head.text));
      }
    }
  },
};

// ─── 바꿈: 행의 칸을 표 정의의 row 묶음으로 ────────────────────────────

const propName = (prop) => {
  const name = prop.name;
  return name && (ts.isIdentifier(name) || ts.isStringLiteral(name)) ? name.text : undefined;
};
const findProp = (object, name) => object.properties.find((p) => propName(p) === name);

/** 속성 하나를 새 이름으로 — `a: x` · `a` · `a() {}` 꼴을 모두 지킨다 */
function renamedPropText(ctx, prop, next, rewriteValue) {
  const sf = ctx.sourceFile;
  if (ts.isShorthandPropertyAssignment(prop)) return next === prop.name.text ? next : `${next}: ${prop.name.text}`;
  const start = prop.getStart(sf);
  const nameStart = prop.name.getStart(sf) - start;
  const nameEnd = prop.name.getEnd() - start;
  const text = prop.getText(sf);
  const value = ts.isPropertyAssignment(prop) && rewriteValue ? rewriteValue(prop.initializer) : undefined;
  if (value !== undefined) return `${next}: ${value}`;
  return text.slice(0, nameStart) + next + text.slice(nameEnd);
}

/** 객체 글자 안 키 이름만 바꾼 글 */
function objectWithRenamedKeys(ctx, object, renames) {
  const sf = ctx.sourceFile;
  const start = object.getStart(sf);
  let text = object.getText(sf);
  const props = [...object.properties].reverse();
  for (const prop of props) {
    const next = renames[propName(prop) ?? ""];
    if (!next) continue;
    const from = prop.getStart(sf) - start;
    const to = prop.getEnd() - start;
    text = text.slice(0, from) + renamedPropText(ctx, prop, next) + text.slice(to);
  }
  return text;
}

/** 옛 행 칸 → `row` 의 칸. `rename` 은 값이 객체일 때 그 안 키 이름 */
const ROW_MOVES = {
  getRowId: { to: "id" },
  rowNumbers: { to: "numbers" },
  selection: { to: "select", rename: { selectOnRowClick: "onRowClick", canSelect: "can" } },
  rowActions: { to: "actions" },
};

/** `defineTable` 을 부르는 곳 — kokotable 에서 가져온 이름(별칭 포함)이나 이름공간의 멤버 */
function defineTableCalls(ctx) {
  const sf = ctx.sourceFile;
  const locals = new Set();
  const namespaces = new Set();
  for (const decl of importDeclarationsFrom(sf, CORE)) {
    for (const spec of namedImportsOf(decl)?.elements ?? []) if (importedName(spec) === "defineTable") locals.add(spec.name.text);
    const ns = namespaceImportOf(decl);
    if (ns) namespaces.add(ns.name.text);
  }
  const calls = [];
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const hit = (ts.isIdentifier(callee) && locals.has(callee.text))
        || (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)
          && namespaces.has(callee.expression.text) && callee.name.text === "defineTable");
      const arg = node.arguments[0];
      if (hit && arg && ts.isObjectLiteralExpression(arg)) calls.push(arg);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return calls;
}

/** `row: { … }` 글 — 짧으면 한 줄, 길거나 여러 줄 값이 있으면 속성의 들여쓰기를 따라 여러 줄 */
function rowPropertyText(ctx, at, entries) {
  const oneLine = `row: { ${entries.join(", ")} }`;
  if (oneLine.length <= 100 && !entries.some((e) => e.includes("\n"))) return oneLine;
  const lineStart = ctx.text.lastIndexOf("\n", at.getStart(ctx.sourceFile)) + 1;
  const indent = ctx.text.slice(lineStart).match(/^[ \t]*/)[0];
  return `row: {\n${entries.map((e) => `${indent}  ${e},`).join("\n")}\n${indent}}`;
}

/** @type {Transform} */
export const moveRowBundle = {
  name: "move-row-bundle",
  description:
    "defineTable 의 getRowId · features.selection · rowNumbers · rowActions 를 row.id · select · numbers · actions 로(펼침·TableScreen 의 행 슬롯은 경고)",
  apply(ctx) {
    const sf = ctx.sourceFile;
    for (const def of defineTableCalls(ctx)) {
      const features = findProp(def, "features");
      const featureObject = features && ts.isPropertyAssignment(features) && ts.isObjectLiteralExpression(features.initializer)
        ? features.initializer
        : undefined;
      const getRowId = findProp(def, "getRowId");
      const moved = featureObject
        ? featureObject.properties.filter((p) => ["rowNumbers", "selection", "rowActions"].includes(propName(p) ?? ""))
        : [];
      const expand = featureObject && findProp(featureObject, "expand");
      if (expand) {
        ctx.warn(expand, "features.expand — 1.0 은 row.detail: { render, can, expandAll }. 상세 패널(TableScreen slots.detailPanel)을 render 로 옮기고 canExpand 는 can(행 자료 T 를 받음)으로. 고치지 않음");
      }
      if (!getRowId && !moved.length) continue;
      if (findProp(def, "row")) {
        ctx.warn(def, "이미 row 묶음이 있어 getRowId · features 의 행 칸을 옮기지 않음 — 손으로 합칠 것");
        continue;
      }

      const entries = [];
      if (getRowId) entries.push(renamedPropText(ctx, getRowId, ROW_MOVES.getRowId.to));
      for (const prop of moved) {
        const move = ROW_MOVES[propName(prop)];
        const rewrite = move.rename
          ? (value) => (ts.isObjectLiteralExpression(value) ? objectWithRenamedKeys(ctx, value, move.rename) : undefined)
          : undefined;
        entries.push(renamedPropText(ctx, prop, move.to, rewrite));
        if (propName(prop) === "rowActions") {
          ctx.warn(prop, "row.actions 의 render 는 (행 자료 T, { id, index, selected, expanded }) 를 받는다 — 옛 (TanStack Row, table) 이면 row.original 을 row 로");
        }
        const canSelect = ts.isPropertyAssignment(prop) && ts.isObjectLiteralExpression(prop.initializer)
          && findProp(prop.initializer, "canSelect");
        if (canSelect) ctx.warn(canSelect, "row.select.can 은 행 자료 T 를 받는다 — 옛 canSelect 가 TanStack Row 를 받았다면 row.original 을 row 로");
      }
      const rowText = rowPropertyText(ctx, getRowId ?? features, entries);

      const featuresEmptied = featureObject && moved.length === featureObject.properties.length;
      if (featureObject && moved.length && !featuresEmptied) removeListElements(ctx, featureObject.properties, new Set(moved));
      if (getRowId) {
        ctx.replace(getRowId, rowText);
        if (featuresEmptied) removeListElements(ctx, def.properties, new Set([features]));
      } else if (featuresEmptied) {
        ctx.replace(features, rowText);
      } else {
        const lineStart = ctx.text.lastIndexOf("\n", features.getStart(sf)) + 1;
        const before = ctx.text.slice(lineStart, features.getStart(sf));
        const separator = /^[ \t]*$/.test(before) ? `,\n${before}` : ", ";
        ctx.insert(features.getStart(sf), rowText + separator);
      }
    }

    // TableScreen 의 행 슬롯 — 정의의 row 로 옮겨야 하지만 콜백이 받는 것이 바뀌어 고치지 않는다
    const visit = (node) => {
      if (ts.isJsxAttribute(node) && node.name.getText(sf) === "slots" && node.initializer && ts.isJsxExpression(node.initializer)) {
        const value = node.initializer.expression;
        if (value && ts.isObjectLiteralExpression(value)) {
          for (const name of ["detailPanel", "rowActions"]) {
            const prop = findProp(value, name);
            if (prop) ctx.warn(prop, `slots.${name} — 1.0 은 정의의 row.${name === "detailPanel" ? "detail.render" : "actions"}(행 자료 T 와 문맥을 받음). 고치지 않음`);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  },
};

// ─── 열 정의 바꿈이 같이 쓰는 도우미 ──────────────────────────────────
// 형 정보 없이 글의 꼴만 본다 — 옛 꼴(옛 프리셋 이름, 두 인자 세터, 옛 칸)일 때만 고치므로 1.0 꼴은 그대로 지나가고 두 번 돌려도 같다.

const unwrap = (node) => {
  while (
    node &&
    (ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node) || ts.isAsExpression(node) ||
      (ts.isSatisfiesExpression && ts.isSatisfiesExpression(node)))
  ) node = node.expression;
  return node;
};
const textOf = (ctx, node) => node.getText(ctx.sourceFile);
const isFunctionNode = (node) => !!node && (ts.isArrowFunction(node) || ts.isFunctionExpression(node));
const isStringNode = (node) => !!node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node));
const isJsxNode = (node) => {
  const n = unwrap(node);
  return !!n && (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n));
};
const boolOf = (node) =>
  node?.kind === ts.SyntaxKind.TrueKeyword ? true : node?.kind === ts.SyntaxKind.FalseKeyword ? false : undefined;

/** `x.이름(…)` 의 이름 */
const calledMethod = (node) =>
  ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(node.expression.name)
    ? node.expression.name.text
    : undefined;

/** `이름(…)` · `ns.이름(…)` 의 이름과 그 식별자 — 자유 함수 */
const calledFunction = (node) => {
  if (!ts.isCallExpression(node)) return undefined;
  const callee = node.expression;
  if (ts.isIdentifier(callee)) return { name: callee.text, id: callee };
  if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && ts.isIdentifier(callee.name))
    return { name: callee.name.text, id: callee.name };
  return undefined;
};

/** 값을 글로 옮길 수 있는 속성(`a: x` · `a`) — 메서드 꼴·펼침은 아니다 */
const isValueProp = (prop) => ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop);
const valueTextOf = (ctx, prop) =>
  ts.isPropertyAssignment(prop) ? textOf(ctx, prop.initializer) : ts.isShorthandPropertyAssignment(prop) ? prop.name.text : undefined;
const valueOf = (prop) => (prop && ts.isPropertyAssignment(prop) ? unwrap(prop.initializer) : undefined);

/** 뒤에 `.메서드(…)` 를 붙여도 뜻이 같게 — 연산자가 낀 식은 괄호로 */
function asReceiver(ctx, node) {
  const plain = ts.isIdentifier(node) || ts.isPropertyAccessExpression(node) || ts.isCallExpression(node) ||
    ts.isElementAccessExpression(node) || ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node) ||
    node.kind === ts.SyntaxKind.ThisKeyword;
  return plain ? textOf(ctx, node) : `(${textOf(ctx, node)})`;
}

const objectList = (ctx, obj) => ({ elements: obj.properties, open: obj.getStart(ctx.sourceFile) + 1, close: obj.getEnd() - 1 });
const importList = (ctx, named) => ({ elements: named.elements, open: named.getStart(ctx.sourceFile) + 1, close: named.getEnd() - 1 });

/**
 * `{ … }` 목록 하나를 고친다 — 지울 것은 지우고, 더할 것은 남는 것의 앞뒤에 끼운다. 남는 것은 다시 쓰지 않아
 * 그 안을 다른 고칠 곳이 건드려도 겹치지 않는다. 여러 줄 목록이면 더한 것도 한 줄에 하나씩.
 */
function patchList(ctx, list, { remove = new Set(), prepend = [], append = [] } = {}) {
  if (!remove.size && !prepend.length && !append.length) return;
  const sf = ctx.sourceFile;
  const { elements, open, close } = list;
  const kept = elements.filter((e) => !remove.has(e));
  if (!kept.length) {
    const added = [...prepend, ...append];
    ctx.replaceRange(open, close, added.length ? ` ${added.join(", ")} ` : "");
    return;
  }
  const first = elements[0].getStart(sf);
  const multiline = ctx.text.slice(open, first).includes("\n");
  const before = ctx.text.slice(ctx.text.lastIndexOf("\n", first) + 1, first);
  const sep = multiline ? `,\n${/^[ \t]*$/.test(before) ? before : ""}` : ", ";
  if (remove.size) removeListElements(ctx, elements, remove);
  if (prepend.length) ctx.insert(kept[0].getStart(sf), prepend.map((t) => t + sep).join(""));
  if (append.length) ctx.insert(kept[kept.length - 1].getEnd(), append.map((t) => sep + t).join(""));
}

/** 객체 글자 하나에 할 일을 모았다가 한 번에 적용한다 — 같은 목록을 두 번 고치면 끝에 끼운 것의 차례가 뒤집힌다 */
function objectEditor(ctx, obj) {
  const remove = new Set();
  const prepend = [];
  const append = [];
  const live = (name) => {
    const p = findProp(obj, name);
    return p && !remove.has(p) ? p : undefined;
  };
  return {
    obj,
    live,
    take(name) {
      const p = live(name);
      if (p) remove.add(p);
      return p;
    },
    prepend: (t) => prepend.push(t),
    append: (t) => append.push(t),
    commit: () => patchList(ctx, objectList(ctx, obj), { remove, prepend, append }),
  };
}

/**
 * 칸 `name` 에 `entries` 를 합친다 — 없으면 새 칸, 객체 글자면 그 안에, 함수 같은 값이면 `{ [wrapKey]: 값, … }` 로 감싼다.
 * 감쌀 수 없으면 알리고 false.
 */
function mergeIntoProp(ctx, ed, name, entries, wrapKey) {
  if (!entries.length) return true;
  const prop = ed.live(name);
  if (!prop) {
    ed.append(`${name}: { ${entries.join(", ")} }`);
    return true;
  }
  const value = valueOf(prop);
  if (value && ts.isObjectLiteralExpression(value)) {
    patchList(ctx, objectList(ctx, value), { append: entries });
    return true;
  }
  const valueText = valueTextOf(ctx, prop);
  if (wrapKey && valueText !== undefined) {
    ctx.replace(prop, `${name}: { ${wrapKey}: ${valueText}, ${entries.join(", ")} }`);
    return true;
  }
  ctx.warn(prop, `${name} 가 객체 글자가 아니어서 ${entries.join(", ")} 를 합치지 못함 — 손으로 ${name} 에 넣을 것`);
  return false;
}

/** `module` 의 값 import 에 이름을 더한다 — 그런 import 가 있을 때만(없으면 false). 한 바꿈에서 한 번 */
function addNamedImport(ctx, module, name) {
  ctx.addedImports ??= new Set();
  const tag = `${module}:${name}`;
  if (ctx.addedImports.has(tag)) return true;
  const decls = importDeclarationsFrom(ctx.sourceFile, module).filter((d) => !d.importClause?.isTypeOnly && namedImportsOf(d));
  if (decls.some((d) => namedImportsOf(d).elements.some((e) => importedName(e) === name && !e.isTypeOnly))) return true;
  if (!decls.length) return false;
  ctx.addedImports.add(tag);
  patchList(ctx, importList(ctx, namedImportsOf(decls[0])), { append: [name] });
  return true;
}

/** 옛 프리셋 → 1.0 헬퍼 메서드 */
const PRESETS = {
  ColumnIsText: { to: "text" },
  ColumnIsNumber: { to: "number" },
  ColumnIsDate: { to: "date" },
  ColumnIsBoolean: { to: "boolean" },
  ColumnIsRelation: { to: "relation", operators: true },
  ColumnIsLinear: { to: "linear", operators: true },
  ColumnIsComposite: { to: "composite", array: true },
  ColumnIsEnum: { to: "text", needsProps: true },
  ColumnIsCascade: { to: "text", array: true, needsProps: true },
  ColumnIsLink: { to: "text", needsProps: true },
  ColumnIsCustom: { to: "display", needsProps: true },
};

/** 1.0 헬퍼의 열 메서드 */
const HELPER_METHODS = new Set([
  "text", "number", "date", "boolean", "relation", "linear", "composite", "display",
]);

const BUILDER_SETTERS = new Set([
  "setHeader", "setSizing", "setVisibility", "setFilter", "setSort", "setGroup", "setAgg", "setOptions",
  "setCustom", "setCell", "setEdit", "setAlign", "setProps",
]);

/** `{ key, header, … }` 를 받는 1.0 헬퍼 부름 — 다른 라이브러리의 `.text()` 와 가르려고 props 의 key · id 를 본다 */
function helperCallProps(node) {
  const n = unwrap(node);
  if (!n || !ts.isCallExpression(n)) return undefined;
  const m = calledMethod(n);
  const arg = n.arguments[0] && unwrap(n.arguments[0]);
  if (!m || !HELPER_METHODS.has(m) || !arg || !ts.isObjectLiteralExpression(arg)) return undefined;
  return findProp(arg, "key") || findProp(arg, "id") ? { method: m, props: arg } : undefined;
}

/** 열 빌더를 돌려주는 식인가 — 프리셋 · 헬퍼 부름, 세터 사슬, new ColumnBuilder, 그런 것으로 만든(또는 ColumnBuilder 타입을 단) 이름 */
function isBuilderExpr(ctx, node, depth = 0) {
  const n = unwrap(node);
  if (!n) return false;
  if (ts.isNewExpression(n)) return ts.isIdentifier(n.expression) && n.expression.text === "ColumnBuilder";
  if (ts.isCallExpression(n)) {
    const m = calledMethod(n);
    return !!m && (BUILDER_SETTERS.has(m) || !!PRESETS[m] || !!helperCallProps(n));
  }
  if (ts.isIdentifier(n) && depth < 3) {
    const symbol = ctx.checker().getSymbolAtLocation(n);
    for (const d of symbol?.declarations ?? []) {
      if (!ts.isVariableDeclaration(d) && !ts.isParameter(d)) continue;
      if (d.type && /\bColumnBuilder\b/.test(textOf(ctx, d.type))) return true;
      if (ts.isVariableDeclaration(d) && d.initializer && isBuilderExpr(ctx, d.initializer, depth + 1)) return true;
    }
  }
  return false;
}

/** 세터 사슬의 맨 앞(헬퍼 · 프리셋 부름) — 같은 파일에서 그것으로 만든 이름이면 그 초기값 */
function chainRoot(ctx, node) {
  let n = unwrap(node);
  while (n && ts.isCallExpression(n) && BUILDER_SETTERS.has(calledMethod(n) ?? "")) n = unwrap(n.expression.expression);
  if (n && ts.isIdentifier(n)) {
    const d = ctx.checker().getSymbolAtLocation(n)?.declarations?.[0];
    if (d && ts.isVariableDeclaration(d) && d.initializer) return chainRoot(ctx, d.initializer);
  }
  return n;
}

// ─── 바꿈: 옛 프리셋 이름 → 짧은 이름 ────────────────────────────────

/** 팩이 돌려주는 배열 `extend((self) => ({ pair: (p) => [self.ColumnIsText(p), …] }))` — 1.0 팩의 열은 빌더 하나 */
function isPackArray(array) {
  let p = array.parent;
  while (p && ts.isParenthesizedExpression(p)) p = p.parent;
  if (!p || !(ts.isReturnStatement(p) || (ts.isArrowFunction(p) && unwrap(p.body) === array))) return false;
  for (let n = p.parent; n; n = n.parent) if (ts.isCallExpression(n) && calledMethod(n) === "extend") return true;
  return false;
}

/** 옛 ColumnIsCustom 의 cell 이 셀 값을 읽는가 — display 에는 값이 없다. 모르면 읽는다고 본다 */
function cellReadsValue(ctx, prop) {
  const fn = valueOf(prop);
  if (!isFunctionNode(fn)) return true;
  const param = fn.parameters[0];
  if (!param) return false;
  const safe = ["row", "rowIndex", "columnId"];
  if (ts.isObjectBindingPattern(param.name)) {
    return param.name.elements.some((e) => e.dotDotDotToken || !safe.includes((e.propertyName ?? e.name).getText(ctx.sourceFile)));
  }
  if (!ts.isIdentifier(param.name)) return true;
  const name = param.name.text;
  let reads = false;
  const visit = (n) => {
    if (reads) return;
    if (ts.isIdentifier(n) && n.text === name) {
      const p = n.parent;
      const isMemberName = ts.isPropertyAccessExpression(p) && p.name === n;
      const safeUse = ts.isPropertyAccessExpression(p) && p.expression === n && safe.includes(p.name.text);
      if (!isMemberName && !safeUse) reads = true;
    }
    ts.forEachChild(n, visit);
  };
  visit(fn.body);
  return reads;
}

/** `extend(fn)` 의 팩이 정의하는 메서드 이름 — 객체 글자를 돌려주지 않아 모르면 `undefined` */
function packMethodNames(fn) {
  const f = fn && unwrap(fn);
  if (!isFunctionNode(f)) return undefined;
  let body = unwrap(f.body);
  if (body && ts.isBlock(body)) {
    const ret = body.statements.find(ts.isReturnStatement);
    body = ret?.expression && unwrap(ret.expression);
  }
  if (!body || !ts.isObjectLiteralExpression(body)) return undefined;
  if (body.properties.some((prop) => ts.isSpreadAssignment(prop))) return undefined;
  return new Set(body.properties.map(propName).filter(Boolean));
}

/**
 * `recv.ColumnIsX(…)` 의 recv 가 라이브러리 헬퍼인가 — 아니면 고치지 않을 까닭.
 * 앱 팩(`extend`)이 같은 이름을 덮어썼거나 앱 함수(`useErpColumnHelper()` 등)가 만든 헬퍼면,
 * 그 메서드에는 앱의 기본값(연산자 · 폭 · 코드 경로)이 들어 있어 옛 프리셋으로 알고 바꾸면 조용히 잃는다.
 */
function presetReceiverProblem(ctx, receiver, name, depth = 0) {
  const r = unwrap(receiver);
  if (!r || depth > 6) return "열 헬퍼를 어디서 만드는지 알 수 없음";
  if (ts.isCallExpression(r)) {
    if (calledFunction(r)?.name === "createColumnHelper") return undefined;
    if (calledMethod(r) === "extend") {
      const names = packMethodNames(r.arguments[0]);
      if (!names) return "팩(extend)이 무엇을 정의하는지 알 수 없음";
      if (names.has(name)) return `팩(extend)이 ${name} 을 덮어씀 — 앱의 기본값이 들어 있다`;
      return presetReceiverProblem(ctx, r.expression.expression, name, depth + 1);
    }
    return `열 헬퍼를 앱 함수 ${calledFunction(r)?.name ?? textOf(ctx, r.expression)}() 가 만든다 — 앱 팩일 수 있다`;
  }
  if (ts.isIdentifier(r)) {
    const decl = ctx.checker().getSymbolAtLocation(r)?.declarations?.[0];
    // 선언이 없는 조각(문서 · 시험의 h)은 라이브러리 헬퍼로 본다
    if (!decl) return undefined;
    if (ts.isVariableDeclaration(decl)) {
      return decl.initializer ? presetReceiverProblem(ctx, decl.initializer, name, depth + 1) : "열 헬퍼를 어디서 만드는지 알 수 없음";
    }
    if (ts.isParameter(decl) && decl.type && /^ColumnHelper\b/.test(textOf(ctx, decl.type))) return undefined;
    return `열 헬퍼 ${r.text} 를 어디서 만드는지 알 수 없음`;
  }
  return `열 헬퍼 ${textOf(ctx, r)} 를 어디서 만드는지 알 수 없음`;
}

/** 프리셋 부름 하나를 고친다 */
function rewritePreset(ctx, call, name, preset) {
  const sf = ctx.sourceFile;
  const access = call.expression;
  const arg = call.arguments[0] && unwrap(call.arguments[0]);
  const obj = arg && ts.isObjectLiteralExpression(arg) ? arg : undefined;
  let to = preset.to;

  if (!obj) {
    if (preset.needsProps) {
      ctx.warn(call, `${name}(…) — props 가 객체 글자가 아니어서 고치지 않음. 1.0 의 h.${preset.to} 꼴로 손으로`);
      return;
    }
    ctx.warn(call, `${name} → ${to}: props 가 객체 글자가 아니어서 이름만 바꿈 — 옛 칸(grow · ellipsis · decimals · editable · operators …)은 손으로`);
  } else {
    const ed = objectEditor(ctx, obj);
    if (obj.properties.some((p) => ts.isSpreadAssignment(p))) {
      ctx.warn(obj, `${name} — 펼친 props(…) 안의 옛 칸(grow · ellipsis · decimals · editable …)은 고치지 않음, 손으로`);
    }
    const cell = [];
    const filter = [];
    const tail = [];

    // 종류마다 먼저 볼 것 — 고칠 수 없으면 아무것도 바꾸지 않고 돌아간다
    if (name === "ColumnIsCascade") {
      if (!ed.live("levels")) {
        ctx.warn(call, `${name} — levels 가 없어 고치지 않음`);
        return;
      }
      const multiple = ed.take("multiple");
      if (multiple && boolOf(valueOf(multiple)) !== true) {
        ctx.warn(multiple, "multiple: false 는 1.0 에 대신할 것이 없다(단계 필드는 늘 inArray) — 지움");
      }
      const levels = ed.take("levels");
      const options = ed.take("options");
      if (!options) ctx.warn(call, `${name} — 선택지(options)가 없어 cascade 의 items 를 [] 로 둠. 채울 것`);
      tail.push(`options: cascade({ levels: ${valueTextOf(ctx, levels)}, items: ${options ? valueTextOf(ctx, options) : "[]"} })`);
      addNamedImport(ctx, CORE, "cascade");
    }
    if (name === "ColumnIsCustom") {
      const cellProp = ed.live("cell");
      if (cellProp && cellReadsValue(ctx, cellProp)) {
        // 셀 값을 읽으면 값이 있는 글자 열로 — 옛 Custom 이 끈 정렬 · 묶기 · 필터를 그대로 끈다
        to = "text";
        if (!ed.live("sort")) tail.push("sort: false");
        if (!ed.live("group")) tail.push("group: false");
        if (!ed.live("visibility")) tail.push(`visibility: { filter: "hidden" }`);
      } else {
        const key = ed.live("key");
        if (key && ts.isShorthandPropertyAssignment(key)) ctx.replace(key, "id: key");
        else if (key) ctx.replace(key.name, "id");
      }
    }

    ed.take("grow"); // 아무도 읽지 않던 칸

    const format = [];
    for (const k of ["decimals", "currency"]) {
      const p = ed.take(k);
      if (p) format.push(renamedPropText(ctx, p, k));
    }
    const adornment = ed.take("endAdornment");
    if (adornment) {
      const v = valueOf(adornment);
      if (v && isStringNode(v)) format.push(renamedPropText(ctx, adornment, "unit"));
      else ctx.warn(adornment, "endAdornment 가 글자가 아니어서 뺌 — 1.0 은 cell.format.unit(글자). 그리는 것이면 cell.render 로, 손으로");
    }
    if (format.length) cell.push(`format: { ${format.join(", ")} }`);

    if (name === "ColumnIsLink") {
      const toProp = ed.take("to");
      const external = ed.take("external");
      const placeholder = ed.take("placeholder");
      const link = toProp ? [renamedPropText(ctx, toProp, "to")] : [];
      if (external && boolOf(valueOf(external)) !== false) link.push(renamedPropText(ctx, external, "external"));
      if (link.length) cell.push(`link: { ${link.join(", ")} }`);
      if (placeholder) cell.push(renamedPropText(ctx, placeholder, "placeholder"));
    }
    const ellipsis = ed.take("ellipsis");
    if (ellipsis) cell.push(renamedPropText(ctx, ellipsis, "ellipsis"));

    const editable = ed.take("editable");
    const onCommit = ed.take("onCommit");
    let edit;
    if (editable) {
      const on = boolOf(valueOf(editable));
      const commit = onCommit ? `{ ${renamedPropText(ctx, onCommit, "onCommit")} }` : undefined;
      if (on === true) edit = commit ?? "true";
      else if (on === undefined) edit = commit ? `${valueTextOf(ctx, editable)} ? ${commit} : false` : valueTextOf(ctx, editable);
    } else if (onCommit) {
      ctx.warn(onCommit, "editable 없이 준 onCommit 은 옛 판에서도 불리지 않았다 — 지움");
    }

    if (preset.operators) {
      const operators = ed.take("operators");
      if (operators) filter.push(renamedPropText(ctx, operators, "operators"));
    }
    if (name === "ColumnIsEnum") {
      const multiple = ed.take("multiple");
      const on = multiple && boolOf(valueOf(multiple));
      if (on === true) filter.push(`variant: "multiSelect"`);
      else if (multiple && on === undefined) filter.push(`variant: ${valueTextOf(ctx, multiple)} ? "multiSelect" : "select"`);
      // 값이 모두 숫자 글자인 고정 목록 — 행의 값이 숫자라고 보고 숫자 열로
      const options = valueOf(ed.live("options"));
      const values = options && ts.isArrayLiteralExpression(options) && options.elements.length
        ? options.elements.map((e) => (ts.isObjectLiteralExpression(e) ? valueOf(findProp(e, "value")) : undefined))
        : [];
      if (values.length && values.every((v) => v && ts.isStringLiteral(v) && /^-?\d+(\.\d+)?$/.test(v.text))) {
        to = "number";
        for (const v of values) ctx.replace(v, v.text);
        ctx.warn(call, `${name} — 선택지 값이 모두 숫자라 h.number 와 숫자 값으로 바꿈. 행의 값이 숫자일 때만 맞다 — 글자면 h.text 로 두고 값을 글자로 되돌릴 것`);
      }
    }
    mergeIntoProp(ctx, ed, "cell", cell, "render");
    mergeIntoProp(ctx, ed, "filter", filter);
    if (edit !== undefined) {
      if (ed.live("edit")) ctx.warn(obj, `editable 과 edit 이 같이 있어 editable 을 지움 — edit: ${edit} 를 손으로 합칠 것`);
      else ed.append(`edit: ${edit}`);
    }
    for (const t of tail) ed.append(t);
    ed.commit();
  }

  ctx.replace(access.name, to);
  if (preset.array) {
    // 옛 프리셋은 배열을 돌려줬다 — 1.0 은 빌더 하나라 펼침(...)을 지운다
    let i = call.getStart(sf);
    while (i > 0 && /\s/.test(ctx.text[i - 1])) i--;
    if (ctx.text.slice(i - 3, i) === "...") ctx.replaceRange(i - 3, i, "");
    else ctx.warn(call, `${name} 은 배열을 돌려줬다 — 1.0 의 ${to} 는 빌더 하나. 배열로 받던 곳(구조 분해 · [0])을 손으로`);
  }
}

/** @type {Transform} */
export const renamePresets = {
  name: "rename-presets",
  description:
    "ColumnIs* 프리셋 → h.text · number · … 짧은 이름과 1.0 props(enum → options, cascade → options: cascade, 숫자 표기 → cell.format, editable → edit, operators → filter.operators, 링크 → cell.link)",
  apply(ctx) {
    const packArrays = new Set();
    /** 고치지 않은 까닭마다 첫 부름과 수 — 앱 팩 헬퍼는 파일마다 수십 곳이라 한 번만 알린다 */
    const skipped = new Map();
    const visit = (node) => {
      const name = ts.isCallExpression(node) ? calledMethod(node) : undefined;
      const preset = name && Object.hasOwn(PRESETS, name) ? PRESETS[name] : undefined;
      if (preset) {
        const array = ts.isArrayLiteralExpression(node.parent) ? node.parent : undefined;
        if (array && isPackArray(array)) {
          if (!packArrays.has(array)) {
            packArrays.add(array);
            ctx.warn(array, "팩이 열 배열을 돌려준다 — 1.0 팩의 열은 빌더 하나. 열마다 메서드를 나누거나 딸린 열을 그 빌더에 붙일 것(고치지 않음)");
          }
        } else {
          const problem = presetReceiverProblem(ctx, node.expression.expression, name);
          if (problem) {
            const hit = skipped.get(problem);
            if (hit) hit.count += 1;
            else skipped.set(problem, { node, name, count: 1 });
          } else rewritePreset(ctx, node, name, preset);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(ctx.sourceFile);
    for (const [problem, { node, name, count }] of skipped) {
      const more = count > 1 ? ` (이 파일에서 같은 까닭 ${count}곳)` : "";
      ctx.warn(node, `${name}(…) — ${problem}. 고치지 않음, 그 헬퍼의 정의를 보고 손으로${more}`);
    }
  },
};

// ─── 바꿈: 빌더 메서드의 옛 꼴 ───────────────────────────────────────

/** `recv.name(args)` 의 `.name(args)` 를 메서드 사슬로 — 비면 부름을 지운다 */
function replaceCall(ctx, call, segments) {
  const access = call.expression;
  if (segments.length) ctx.replaceRange(access.name.getStart(ctx.sourceFile), call.getEnd(), segments.join("."));
  else ctx.replaceRange(access.expression.getEnd(), call.getEnd(), "");
}

/** 세터가 1.0 헬퍼 부름 바로 뒤에 붙었으면 그 props — 세터를 props 의 칸으로 접는다 */
function foldTarget(call) {
  const hit = helperCallProps(call.expression.expression);
  return hit && hit.method !== "display" ? hit.props : undefined;
}

/** 단일 객체 글자 인자 — 모든 칸이 값 칸일 때만 */
function soleObjectArg(call) {
  if (call.arguments.length !== 1) return undefined;
  const obj = unwrap(call.arguments[0]);
  return obj && ts.isObjectLiteralExpression(obj) ? obj : undefined;
}

/** 사슬 앞에서 정한 표의 표시(column) — setVisibility 가 통째로 정하므로 같이 옮긴다 */
function columnVisibilityBefore(ctx, call) {
  let n = unwrap(call.expression.expression);
  while (n && ts.isCallExpression(n)) {
    const m = calledMethod(n);
    const obj = n.arguments[0] && unwrap(n.arguments[0]);
    if (m === "setVisibility" && obj && ts.isObjectLiteralExpression(obj)) {
      const column = findProp(obj, "column");
      return column && valueTextOf(ctx, column);
    }
    const hit = helperCallProps(n);
    if (hit) {
      const vis = valueOf(findProp(hit.props, "visibility"));
      const column = vis && ts.isObjectLiteralExpression(vis) ? findProp(vis, "column") : undefined;
      return column && valueTextOf(ctx, column);
    }
    if (!m || !BUILDER_SETTERS.has(m)) return undefined;
    n = unwrap(n.expression.expression);
  }
  return undefined;
}

const METHOD_REWRITES = {
  /** setFilter({ options · hidden · detail }) → setOptions · setVisibility · (지움) */
  setFilter(ctx, call) {
    const obj = soleObjectArg(call);
    if (!obj) return;
    const options = findProp(obj, "options");
    const hidden = findProp(obj, "hidden");
    const detail = findProp(obj, "detail");
    const moved = [options, hidden, detail].filter(Boolean);
    if (!moved.length) return;
    if (!moved.every(isValueProp)) {
      ctx.warn(call, "setFilter 의 options · hidden · detail 이 값 칸이 아니어서 고치지 않음 — 손으로");
      return;
    }
    const prefix = [];
    if (options) {
      const target = foldTarget(call);
      if (target && !findProp(target, "options")) {
        patchList(ctx, objectList(ctx, target), { append: [renamedPropText(ctx, options, "options")] });
      } else {
        prefix.push(`setOptions(${valueTextOf(ctx, options)})`);
      }
    }
    if (hidden) {
      const on = boolOf(valueOf(hidden));
      const filter = on === true ? `"hidden"` : on === false ? `"visible"` : `${valueTextOf(ctx, hidden)} ? "hidden" : "visible"`;
      const column = columnVisibilityBefore(ctx, call);
      prefix.push(`setVisibility({ ${column ? `column: ${column}, ` : ""}filter: ${filter} })`);
    }
    const remove = new Set(moved);
    if (obj.properties.every((p) => remove.has(p))) {
      replaceCall(ctx, call, prefix);
    } else {
      if (prefix.length) ctx.insert(call.expression.name.getStart(ctx.sourceFile), prefix.map((s) => `${s}.`).join(""));
      patchList(ctx, objectList(ctx, obj), { remove });
    }
  },

  /** setSizing({ grow · ellipsis }) — grow 는 지우고 ellipsis 는 셀로 */
  setSizing(ctx, call) {
    const obj = soleObjectArg(call);
    if (!obj) return;
    const grow = findProp(obj, "grow");
    const ellipsis = findProp(obj, "ellipsis");
    if (!grow && !ellipsis) return;
    const after = ellipsis ? [`setCell({ ${renamedPropText(ctx, ellipsis, "ellipsis")} })`] : [];
    const remove = new Set([grow, ellipsis].filter(Boolean));
    if (obj.properties.every((p) => remove.has(p))) {
      replaceCall(ctx, call, after);
    } else {
      patchList(ctx, objectList(ctx, obj), { remove });
      if (after.length) ctx.insert(call.getEnd(), `.${after.join(".")}`);
    }
  },

  /** setHeader(머리글, { tooltip, align, def }) → setHeader({ label, tooltip, def }).setAlign({ header }) */
  setHeader(ctx, call) {
    const [label, options] = call.arguments;
    if (label && isJsxNode(label)) {
      ctx.warn(call, "글자가 아닌 머리글 — 1.0 의 header 는 글자 | { label, tooltip, def }. 그리는 머리글은 헤더 정의(def)로, 손으로");
      return;
    }
    if (call.arguments.length !== 2) return;
    const obj = unwrap(options);
    // res.setHeader("Content-Type", "…") 같은 다른 setHeader 는 둘째 인자가 객체 글자가 아니다 — 알리지 않는다
    if (!ts.isObjectLiteralExpression(obj)) return;
    if (!obj.properties.every(isValueProp)) {
      ctx.warn(call, "setHeader 의 둘째 인자에 펼침 · 메서드 칸이 있어 고치지 않음 — 1.0 은 setHeader({ label, tooltip, def }) · setAlign({ header })");
      return;
    }
    const unknown = obj.properties.filter((p) => !["tooltip", "def", "align"].includes(propName(p) ?? ""));
    if (unknown.length) {
      const names = unknown.map((p) => propName(p) ?? textOf(ctx, p)).join(" · ");
      ctx.warn(call, `setHeader 의 ${names} 는 1.0 에 없다(filterLabel 은 머리글 글자가 대신) — 고치지 않음, 손으로`);
      return;
    }
    const align = findProp(obj, "align");
    const rest = obj.properties.filter((p) => p !== align);
    const header = rest.length ? `{ label: ${textOf(ctx, label)}, ${rest.map((p) => textOf(ctx, p)).join(", ")} }` : textOf(ctx, label);
    ctx.replaceRange(label.getStart(ctx.sourceFile), options.getEnd(), header);
    if (align) ctx.insert(call.getEnd(), `.setAlign({ header: ${valueTextOf(ctx, align)} })`);
  },

  /** setAlign(셀, 머리글) → setAlign({ cell, header }) */
  setAlign(ctx, call) {
    if (call.arguments.length !== 2) return;
    const [cell, header] = call.arguments;
    ctx.replaceRange(cell.getStart(ctx.sourceFile), header.getEnd(), `{ cell: ${textOf(ctx, cell)}, header: ${textOf(ctx, header)} }`);
  },

  /** setAgg(켬, 목록) → setAgg({ aggregations }) */
  setAgg(ctx, call) {
    if (call.arguments.length !== 2) return;
    const [enabled, list] = call.arguments;
    const on = boolOf(unwrap(enabled));
    const spec = `{ aggregations: ${textOf(ctx, list)} }`;
    const next = on === true ? spec : on === false ? "false" : `${textOf(ctx, enabled)} ? ${spec} : false`;
    ctx.replaceRange(enabled.getStart(ctx.sourceFile), list.getEnd(), next);
  },

  /** setEdit(켬, onCommit) → setEdit({ onCommit }), setEdit({ kind: "select", options: 목록 }) → 열의 선택지 + 편집 */
  setEdit(ctx, call) {
    const sf = ctx.sourceFile;
    if (call.arguments.length === 2) {
      const [enabled, commit] = call.arguments;
      const on = boolOf(unwrap(enabled));
      const spec = `{ onCommit: ${textOf(ctx, commit)} }`;
      const next = on === true ? spec : on === false ? "false" : `${textOf(ctx, enabled)} ? ${spec} : false`;
      ctx.replaceRange(enabled.getStart(sf), commit.getEnd(), next);
      return;
    }
    const obj = soleObjectArg(call);
    const options = obj && findProp(obj, "options");
    // 행마다 좁히는 함수는 1.0 에도 편집의 칸이다
    if (!options || !isValueProp(options) || isFunctionNode(valueOf(options))) return;
    const kind = findProp(obj, "kind");
    const remove = new Set([options]);
    if (kind && isStringNode(valueOf(kind)) && valueOf(kind).text === "select") remove.add(kind);
    const rest = obj.properties.filter((p) => !remove.has(p));
    const target = foldTarget(call);
    if (target && !findProp(target, "options") && !findProp(target, "edit")) {
      const edit = rest.length ? `{ ${rest.map((p) => textOf(ctx, p)).join(", ")} }` : "true";
      patchList(ctx, objectList(ctx, target), { append: [renamedPropText(ctx, options, "options"), `edit: ${edit}`] });
      replaceCall(ctx, call, []);
      return;
    }
    const setOptions = `setOptions(${valueTextOf(ctx, options)})`;
    if (!rest.length) {
      replaceCall(ctx, call, [setOptions, "setEdit(true)"]);
    } else {
      ctx.insert(call.expression.name.getStart(sf), `${setOptions}.`);
      patchList(ctx, objectList(ctx, obj), { remove });
    }
  },

  /** setProps 의 이름 붙은 칸 → 그 메서드 */
  setProps(ctx, call) {
    const obj = soleObjectArg(call);
    if (!obj) return;
    const segments = [];
    const remove = new Set();
    let sort;
    let sizing;
    for (const prop of obj.properties) {
      const name = propName(prop);
      if (!name || !isValueProp(prop)) continue;
      const value = valueTextOf(ctx, prop);
      if (name === "enableSorting" || name === "sortDescFirst") {
        if (!sort) segments.push((sort = { enabled: undefined, descFirst: undefined }));
        sort[name === "enableSorting" ? "enabled" : "descFirst"] = value;
      } else if (name === "size" || name === "minSize" || name === "maxSize") {
        if (!sizing) segments.push((sizing = { sizing: [] }));
        sizing.sizing.push(renamedPropText(ctx, prop, name));
      } else if (name === "enableGrouping") segments.push(`setGroup(${value})`);
      else if (name === "header") segments.push(`setHeader(${value})`);
      else if (name === "cell") segments.push(`setCell(${value})`);
      else if (name === "filter") segments.push(`setFilter(${value})`);
      else if (name === "meta") {
        const meta = valueOf(prop);
        const custom = meta && ts.isObjectLiteralExpression(meta) ? findProp(meta, "custom") : undefined;
        if (!custom || !isValueProp(custom)) {
          ctx.warn(prop, "setProps 의 meta — 1.0 은 meta 를 받지 않는다. 앱 칸은 setCustom, 그 밖은 이름 붙은 메서드로, 손으로");
          continue;
        }
        segments.push(`setCustom(${valueTextOf(ctx, custom)})`);
        if (meta.properties.length > 1) {
          ctx.warn(prop, "setProps 의 meta 에서 custom 만 setCustom 으로 옮김 — 남은 meta 키는 1.0 에 없다, 손으로");
          patchList(ctx, objectList(ctx, meta), { remove: new Set([custom]) });
          continue;
        }
      } else continue;
      remove.add(prop);
    }
    if (!segments.length) return;
    const text = segments.map((s) => {
      if (typeof s === "string") return s;
      if (s.sizing) return `setSizing({ ${s.sizing.join(", ")} })`;
      if (s.descFirst === undefined) return `setSort(${s.enabled})`;
      const parts = [s.enabled !== undefined ? `enabled: ${s.enabled}` : undefined, `descFirst: ${s.descFirst}`].filter(Boolean);
      return `setSort({ ${parts.join(", ")} })`;
    });
    if (obj.properties.every((p) => remove.has(p))) {
      replaceCall(ctx, call, text);
    } else {
      patchList(ctx, objectList(ctx, obj), { remove });
      ctx.insert(call.getEnd(), `.${text.join(".")}`);
    }
  },
};

/** new ColumnBuilder 의 셋째 인자(dataType) → 헬퍼 메서드와 더할 칸 */
const BUILDER_KINDS = {
  text: ["text"], enum: ["text"], number: ["number"], boolean: ["boolean"], date: ["date"], datetime: ["date", "withTime: true"],
};

/** @type {Transform} */
export const builderMethods = {
  name: "builder-methods",
  description:
    "빌더 메서드의 옛 꼴(두 인자 setHeader · setAlign · setAgg · setEdit, setFilter 의 options · hidden · detail, setSizing 의 grow · ellipsis, setProps 의 이름 붙은 칸)과 .column → .build(), createColumnHelper({ Builder }), new ColumnBuilder",
  apply(ctx) {
    const sf = ctx.sourceFile;
    const visit = (node) => {
      if (ts.isCallExpression(node)) {
        const fn = calledFunction(node);
        const method = calledMethod(node);
        if (fn?.name === "createColumnHelper") {
          const deps = node.arguments[0] && unwrap(node.arguments[0]);
          const builder = deps && ts.isObjectLiteralExpression(deps) ? findProp(deps, "Builder") : undefined;
          if (builder && deps.properties.length === 1) ctx.replace(node.arguments[0], "");
          else if (builder) patchList(ctx, objectList(ctx, deps), { remove: new Set([builder]) });
        } else if (method && Object.hasOwn(METHOD_REWRITES, method)) {
          METHOD_REWRITES[method](ctx, node);
        }
      } else if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "ColumnBuilder") {
        const args = node.arguments ?? [];
        const [key, header, type] = args;
        const kind = !type ? "text" : isStringNode(type) ? type.text : undefined;
        const target = kind && Object.hasOwn(BUILDER_KINDS, kind) ? BUILDER_KINDS[kind] : undefined;
        if (!key || !header || args.length > 3 || !target) {
          ctx.warn(node, "new ColumnBuilder — 1.0 은 빌더 클래스를 내보내지 않는다. createColumnHelper<Row>().text({ key, header }) 꼴로, 손으로");
        } else {
          const [method, ...extra] = target;
          const typeArgs = node.typeArguments?.length ? `<${textOf(ctx, node.typeArguments[0])}>` : "";
          const props = [`key: ${textOf(ctx, key)}`, `header: ${textOf(ctx, header)}`, ...extra];
          ctx.replace(node, `createColumnHelper${typeArgs}().${method}({ ${props.join(", ")} })`);
          addNamedImport(ctx, CORE, "createColumnHelper");
        }
      } else if (
        ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.name) && node.name.text === "column" &&
        !(ts.isCallExpression(node.parent) && node.parent.expression === node) &&
        isBuilderExpr(ctx, node.expression)
      ) {
        // TanStack 의 header.column · cell.column 과 가르려고 빌더임이 글에서 보일 때만
        ctx.replace(node.name, "build()");
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  },
};

// ─── 바꿈: 옛 자유 함수 세터 → 빌더 메서드 ───────────────────────────

/** 고치는 자유 함수 — 이 셋은 import 에서도 지운다 */
const FREE_SETTERS = new Set(["setNumberFormat", "setLink", "setDependentFilter"]);

/** @type {Transform} */
export const freeSetters = {
  name: "free-setters",
  description:
    "옛 자유 함수 setNumberFormat · setLink · setDependentFilter(b, …) → b.setCell({ format | link }) · b.setOptions(cascade({ dependsOn })), setCustomCascade · setCascadeLevels 는 알림",
  apply(ctx) {
    const sf = ctx.sourceFile;
    const rewritten = new Set();
    let needCascade = false;
    const visit = (node) => {
      const fn = calledFunction(node);
      if (fn && (fn.name === "setCustomCascade" || fn.name === "setCascadeLevels")) {
        ctx.warn(node, `${fn.name} — 1.0 은 열의 options: cascade({ levels | dependsOn, items }) (상위 값을 parent 로 단 전체 목록). 고치지 않음`);
      } else if (fn && FREE_SETTERS.has(fn.name)) {
        const [builder, spec] = node.arguments;
        const next = builder && spec && node.arguments.length === 2 ? freeSetterText(ctx, fn.name, builder, unwrap(spec)) : undefined;
        if (next) {
          ctx.replace(node, next.text);
          rewritten.add(fn.id);
          needCascade ||= next.cascade;
        } else if (fn.name === "setDependentFilter") {
          // setLink(x) 같은 한 인자 부름은 앱의 상태 세터일 수 있어 알리지 않는다
          ctx.warn(node, `${fn.name} — 꼴을 몰라 고치지 않음. 1.0 은 빌더 메서드(setCell · setOptions(cascade(…)))로, 손으로`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
    if (!rewritten.size) return;

    // 다 고친 세터는 import 에서 뺀다 — 1.0 에는 그 이름이 없다
    let cascadeAdded = !needCascade || importDeclarationsFrom(sf, CORE).some((d) =>
      !d.importClause?.isTypeOnly && namedImportsOf(d)?.elements.some((e) => importedName(e) === "cascade"));
    for (const module of [CORE, ENGINE]) {
      for (const decl of importDeclarationsFrom(sf, module)) {
        const named = namedImportsOf(decl);
        if (!named) continue;
        const drop = new Set(named.elements.filter((e) =>
          FREE_SETTERS.has(importedName(e)) && referencesOf(ctx, e).every((r) => rewritten.has(r.node))));
        const add = !cascadeAdded && module === CORE && !decl.importClause.isTypeOnly ? ["cascade"] : [];
        if (add.length) cascadeAdded = true;
        if (!drop.size && !add.length) continue;
        if (drop.size === named.elements.length && !add.length && !decl.importClause.name) {
          if (cascadeAdded) ctx.removeStatement(decl);
          else {
            // 남는 것이 없는 import 를 cascade 를 가져오는 import 로
            const semi = endsWithSemicolon(ctx, decl) ? ";" : "";
            ctx.replace(decl, `import { cascade } from ${quoted(ctx, decl.moduleSpecifier, CORE)}${semi}`);
            cascadeAdded = true;
          }
        } else {
          patchList(ctx, importList(ctx, named), { remove: drop, append: add });
        }
      }
    }
    if (!cascadeAdded) {
      const anchor = [...importDeclarationsFrom(sf, CORE), ...importDeclarationsFrom(sf, ENGINE)][0];
      if (anchor) {
        const semi = endsWithSemicolon(ctx, anchor) ? ";" : "";
        ctx.insert(anchor.getEnd(), `\nimport { cascade } from ${quoted(ctx, anchor.moduleSpecifier, CORE)}${semi}`);
      }
    }
  },
};

/** 자유 함수 세터 하나의 새 글 — 고칠 수 없으면 undefined */
function freeSetterText(ctx, name, builder, spec) {
  const recv = asReceiver(ctx, builder);
  if (name === "setNumberFormat") {
    const format = ts.isObjectLiteralExpression(spec) ? objectWithRenamedKeys(ctx, spec, { endAdornment: "unit" }) : textOf(ctx, spec);
    return { text: `${recv}.setCell({ format: ${format} })` };
  }
  if (name === "setLink") return { text: `${recv}.setCell({ link: ${textOf(ctx, spec)} })` };
  // setDependentFilter — 항목 칸 이름이 idx · name · parentIdx → value · label · parent
  if (!ts.isObjectLiteralExpression(spec) || !spec.properties.every(isValueProp)) return undefined;
  const dependsOn = findProp(spec, "dependsOn");
  const children = findProp(spec, "allChildOptions");
  const multi = findProp(spec, "isMultiSelect");
  const known = new Set([dependsOn, children, multi]);
  if (!dependsOn || !children || spec.properties.some((p) => !known.has(p))) return undefined;
  const childText = ts.isShorthandPropertyAssignment(children) ? children.name.text : asReceiver(ctx, children.initializer);
  const items = `${childText}.map((o) => ({ value: o.idx, label: o.name, parent: o.parentIdx }))`;
  let text = `${recv}.setOptions(cascade({ dependsOn: ${valueTextOf(ctx, dependsOn)}, items: ${items} }))`;
  const on = multi && boolOf(valueOf(multi));
  if (on === true) text += `.setFilter({ variant: "multiSelect" })`;
  else if (multi && on === undefined) text += `.setFilter({ variant: ${valueTextOf(ctx, multi)} ? "multiSelect" : "select" })`;
  return { text, cascade: true };
}

// ─── 바꿈: 옛 타입 이름 ──────────────────────────────────────────────

/** 0.x 의 props · 헬퍼 타입 → 1.0 이름 */
export const TYPE_RENAMES = {
  [CORE]: {
    ColumnParams: "ColumnProps",
    SizingSpec: "SizingProps",
    HeaderOptions: "HeaderProp",
    KindFilterInput: "KindFilterProps",
    BaseColumnHelper: "ColumnHelper",
  },
};

/** 1.0 에 대신할 것이 없는 타입 — import 에서 빼고 알린다 */
export const TYPE_REMOVED = { [CORE]: ["ColumnHelperDeps", "PresetContext", "CascadeParams"] };

/** @type {Transform} */
export const renameTypes = {
  name: "rename-types",
  description:
    "옛 타입 이름 ColumnParams · SizingSpec · HeaderOptions · KindFilterInput · BaseColumnHelper(kokotable) → 1.0 이름. 대신할 것이 없는 ColumnHelperDeps · PresetContext · CascadeParams 는 빼고 알림",
  apply(ctx) {
    const sf = ctx.sourceFile;
    for (const [module, names] of Object.entries(TYPE_REMOVED)) {
      const removed = new Set(names);
      const message = (name) => `${name} — 1.0 에 대신할 타입이 없다(빌더 클래스 인자 · 프리셋 문맥 · 옛 단계 props). 쓰는 곳을 손으로`;
      for (const decl of importDeclarationsFrom(sf, module)) {
        const named = namedImportsOf(decl);
        const drop = new Set((named?.elements ?? []).filter((e) => removed.has(importedName(e))));
        for (const e of drop) ctx.warn(e, message(importedName(e)));
        if (drop.size && drop.size === named.elements.length && !decl.importClause.name) ctx.removeStatement(decl);
        else if (drop.size) patchList(ctx, importList(ctx, named), { remove: drop });
        const ns = namespaceImportOf(decl);
        for (const use of ns ? namespaceMemberUses(ctx, ns.name) : []) {
          if (removed.has(use.member.text)) ctx.warn(use.member, message(`${use.left.text}.${use.member.text}`));
        }
      }
    }
    renameImportedNames(ctx, TYPE_RENAMES, (ref, old, next) => {
      const parent = ref.node.parent;
      if (ts.isTypeReferenceNode(parent) && parent.typeArguments?.length) {
        ctx.warn(ref.node, `${old}<…> → ${next}<…>: 1.0 의 타입 인자는 행 타입 T 가 맨 앞 — 손으로`);
      }
    });
  },
};

// ─── 바꿈: 고칠 수 없는 열 정의 알리기 ───────────────────────────────

/** 숫자 표기(format)를 받지 않는 열 */
const NON_NUMBER_METHODS = new Set([
  "ColumnIsText", "ColumnIsDate", "ColumnIsBoolean", "ColumnIsLink", "ColumnIsCustom",
  "ColumnIsCascade",
  "text", "date", "boolean", "display",
]);

/** @type {Transform} */
export const warnColumnProps = {
  name: "warn-column-props",
  description: "고치지 않고 알림: 숫자 열이 아닌 열의 cell.format, customOf<손 타입>(column)",
  apply(ctx) {
    const formatIn = (obj) => {
      const cell = obj && ts.isObjectLiteralExpression(obj) ? obj : undefined;
      return cell ? findProp(cell, "format") : undefined;
    };
    const visit = (node) => {
      if (ts.isCallExpression(node)) {
        const method = calledMethod(node);
        const arg = node.arguments[0] && unwrap(node.arguments[0]);
        if (method === "setCell" && formatIn(arg)) {
          const root = chainRoot(ctx, node.expression.expression);
          const rootMethod = root && ts.isCallExpression(root) ? calledMethod(root) : undefined;
          if (rootMethod && NON_NUMBER_METHODS.has(rootMethod)) {
            ctx.warn(node, "숫자 표기(cell.format)는 숫자 열만 받는다 — 1.0 에서 타입 오류. 값을 숫자 열로 바꾸거나 cell.render 로 그릴 것(고치지 않음)");
          }
        } else if (method && NON_NUMBER_METHODS.has(method) && arg && ts.isObjectLiteralExpression(arg)) {
          if (formatIn(valueOf(findProp(arg, "cell")))) {
            ctx.warn(node, "숫자 표기(cell.format)는 숫자 열만 받는다 — 1.0 에서 타입 오류(고치지 않음)");
          }
        }
        const fn = calledFunction(node);
        if (fn?.name === "customOf" && node.typeArguments?.length) {
          ctx.warn(node, `customOf<…> 의 손 타입 — 1.0 은 앱에 한 번 declare module "kokotable" { interface ColumnCustom { … } } 를 적고 customOf(column) 로 읽는다. 손 타입도 아직 받아 고치지 않음`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(ctx.sourceFile);
  },
};

/** 없앤 배열 연산자 중 같은 뜻이 1.0 에 있는 것 — 둘 다 '하나라도 맞으면' 이라 `inArray` 하나가 된다 */
const ARRAY_OPERATORS_TO_IN_ARRAY = new Set(["arrIncludes", "arrIncludesSome"]);

/**
 * 연산자 이름은 정의의 `operators`, `setOperator`, 프리셋·주소의 `columnFilterFns` 등 여러 자리에 글자로 실려
 * 자리를 가리지 않고 글자 값을 본다. 이 이름들은 다른 뜻으로 쓰일 일이 없다.
 */
export const arrayOperators = {
  name: "array-operators",
  description: "없앤 배열 연산자: arrIncludes · arrIncludesSome → inArray(한 배열 안에서 겹치면 하나로), arrIncludesAll 은 경고",
  apply(ctx) {
    const isText = (node) => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);
    const quoted = (node, value) => {
      const raw = node.getText(ctx.sourceFile);
      return `${raw[0]}${value}${raw[raw.length - 1]}`;
    };
    const handled = new Set();
    const visit = (node) => {
      if (ts.isArrayLiteralExpression(node)) {
        // 한 목록 안에서는 inArray 가 두 번 서지 않게 — 첫째만 바꾸고 뒤의 것은 앞 쉼표와 함께 지운다
        let hasInArray = node.elements.some((el) => isText(el) && el.text === "inArray");
        node.elements.forEach((el, i) => {
          if (!isText(el) || !ARRAY_OPERATORS_TO_IN_ARRAY.has(el.text)) return;
          handled.add(el);
          if (!hasInArray) {
            ctx.replace(el, quoted(el, "inArray"));
            hasInArray = true;
          } else {
            ctx.replaceRange(node.elements[i - 1].getEnd(), el.getEnd(), "");
          }
        });
      } else if (isText(node) && !handled.has(node)) {
        if (ARRAY_OPERATORS_TO_IN_ARRAY.has(node.text)) ctx.replace(node, quoted(node, "inArray"));
        else if (node.text === "arrIncludesAll") {
          ctx.warn(node, "arrIncludesAll('모두 포함')은 1.0 에 없다 — 같은 뜻이 없어 고치지 않음. 하나라도 맞으면 되면 inArray, 칸이 배열(하위 목록)이면 관계 열의 hasAny");
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(ctx.sourceFile);
  },
};

/**
 * 도는 차례. 앞 바꿈이 고친 글을 다음 바꿈이 받는다.
 * 이름을 가르는 것이 옮기는 것보다 먼저다 — `FilterInput` 은 `kokotable` 에 남는 `FilterProps` 이 된다.
 * 프리셋 이름이 빌더 메서드보다 먼저다 — 세터를 헬퍼 props 로 접는 것은 짧은 이름의 부름만 본다.
 * @typedef {{ name: string, description: string, apply(ctx: ReturnType<typeof createContext>): void }} Transform
 * @type {Transform[]}
 */
// ─── 여러 번 파싱해야 하는 바꿈 ──────────────────────────────────────

/**
 * 단계마다 앞 단계가 고친 글을 새로 파싱해 받는다 — 한 바꿈 안에서 이름을 접은 뒤 바꾸는 것처럼 차례가 있을 때.
 * 결과는 파일 전체를 바꾸는 고칠 곳 하나다.
 */
function multiPass(ctx, steps) {
  let text = ctx.text;
  for (const step of steps) {
    const sub = createContext(ctx.fileName, text, ctx.markdown);
    step(sub);
    ctx.warnings.push(...sub.warnings);
    if (sub.edits.length) text = applyEdits(text, sub.edits);
  }
  if (text !== ctx.text) ctx.replaceRange(0, ctx.text.length, text);
}

/** import 문 하나의 이름 목록을 한 번에 고친다 — 다 지우면 문장째 지운다 */
function editImport(ctx, decl, { remove = new Set(), append = [] }) {
  const named = namedImportsOf(decl);
  if (!named || (!remove.size && !append.length)) return;
  if (!append.length && named.elements.every((e) => remove.has(e)) && !decl.importClause.name) {
    ctx.removeStatement(decl);
    return;
  }
  patchList(ctx, importList(ctx, named), { remove, append });
}

// ─── 바꿈: 열 빌더 → defineColumns 객체 ──────────────────────────────

/** 열 정의를 공개 진입점에서 가져오는가 — 코어 안의 시험(빌더 자체를 시험)은 건드리지 않는다 */
const PUBLIC_COLUMN_MODULE = /^(kokotable|@koko-table\/core)$|(^|\/)(index(\.js)?|src)$/;

const SETTER_PROPS = {
  setHeader: "header", setVisibility: "visibility", setFilter: "filter", setSort: "sort", setGroup: "group", setAgg: "agg",
  setOptions: "options", setCustom: "custom", setCell: "cell", setEdit: "edit", setAlign: "align", setProps: "props",
};
/** 빌더 세터가 앞 값에 얕게 합치는 칸 — 나머지는 뒤에 부른 것이 이긴다 */
const MERGED_PROPS = new Set(["filter", "edit", "props", "visibility"]);
const SIZING_FIELDS = new Set(["size", "minSize", "maxSize"]);

/** 열 헬퍼 — `createColumnHelper<T>()` 부름 또는 그것으로 만든 이름. Markdown 조각은 선언 없는 `h` · `helper` 도 */
function columnHelperOf(ctx, receiver) {
  const r = unwrap(receiver);
  if (!r) return undefined;
  const fromCall = (call) => {
    if (!ts.isCallExpression(call) || calledFunction(call)?.name !== "createColumnHelper") return undefined;
    return { typeArg: call.typeArguments?.[0] ? textOf(ctx, call.typeArguments[0]) : undefined };
  };
  if (ts.isCallExpression(r)) return fromCall(r);
  if (!ts.isIdentifier(r)) return undefined;
  const decl = ctx.checker().getSymbolAtLocation(r)?.declarations?.[0];
  if (!decl) return ctx.markdown && (r.text === "h" || r.text === "helper") ? { typeArg: undefined } : undefined;
  if (!ts.isVariableDeclaration(decl) || !decl.initializer) return undefined;
  const hit = fromCall(unwrap(decl.initializer));
  return hit && { ...hit, decl };
}

/** createColumnHelper 를 가져온 곳이 공개 진입점인가(Markdown 조각은 import 가 없어도 된다) */
function helperImportIsPublic(ctx) {
  for (const s of ctx.sourceFile.statements) {
    if (!ts.isImportDeclaration(s)) continue;
    if (namedImportsOf(s)?.elements.some((e) => importedName(e) === "createColumnHelper")) return PUBLIC_COLUMN_MODULE.test(moduleNameOf(s) ?? "");
  }
  return ctx.markdown;
}

/** 값 하나 — 글과, 객체 글자면 칸 목록 */
function columnValue(ctx, node) {
  const n = unwrap(node);
  const entries = n && ts.isObjectLiteralExpression(n)
    ? n.properties.map((p) => ({ name: ts.isSpreadAssignment(p) ? undefined : propName(p), text: textOf(ctx, p), value: valueOf(p) }))
    : undefined;
  return { text: textOf(ctx, node), entries, fn: isFunctionNode(n) };
}
const objectText = (entries) => (entries.length ? `{ ${entries.map((e) => e.text).join(", ")} }` : "{}");
const spreadOf = (text) => (/^[\w$.]+$/.test(text) ? `...${text}` : `...(${text})`);

/** 칸 목록 둘을 합친다 — 뒤의 이름이 앞을 덮는다. `deep` 의 이름은 둘 다 객체 글자면 한 단 더 합친다 */
function mergeEntries(ctx, a, b, deep = new Set()) {
  const next = new Map(b.filter((e) => e.name).map((e) => [e.name, e]));
  const out = [];
  for (const e of a) {
    const over = e.name ? next.get(e.name) : undefined;
    if (!over) out.push(e);
    else if (deep.has(e.name) && e.value && over.value && ts.isObjectLiteralExpression(e.value) && ts.isObjectLiteralExpression(over.value)) {
      const merged = mergeEntries(ctx, columnValue(ctx, e.value).entries, columnValue(ctx, over.value).entries);
      out.push({ name: e.name, text: `${e.name}: ${objectText(merged)}` });
      next.delete(e.name);
    }
  }
  return [...out, ...b.filter((e) => !e.name || next.has(e.name))];
}

/** 세터 하나를 앞 값에 얹는다 — 못 하면 undefined */
function applySetter(ctx, prop, before, after) {
  if (!before || !MERGED_PROPS.has(prop) && prop !== "cell") return after;
  if (prop === "cell") {
    if (after.fn && before.entries) return { entries: [...before.entries.filter((e) => e.name !== "render"), { name: "render", text: `render: ${after.text}` }] };
    if (before.fn && after.entries) return after.entries.some((e) => e.name === "render") ? after : { entries: [{ name: "render", text: `render: ${before.text}` }, ...after.entries] };
    if (before.entries && after.entries) return { entries: mergeEntries(ctx, before.entries, after.entries, new Set(["format"])) };
    if (after.fn) return after;
    return undefined;
  }
  if (before.entries && after.entries) return { entries: mergeEntries(ctx, before.entries, after.entries) };
  return { text: `{ ${spreadOf(before.text)}, ${spreadOf(after.text)} }` };
}
const valueText = (v) => v.text ?? objectText(v.entries);

/** 배열이 defineColumns · buildColumns 의 인자(또는 그 안 묶음의 columns)인가 — 그러면 열 종류가 문맥으로 좁혀진다 */
function isColumnsArray(array) {
  let p = array.parent;
  while (p && ts.isParenthesizedExpression(p)) p = p.parent;
  if (p && ts.isCallExpression(p) && p.arguments.includes(array)) return ["buildColumns", "defineColumns"].includes(calledFunction(p)?.name ?? "");
  if (p && ts.isPropertyAssignment(p) && propName(p) === "columns" && ts.isObjectLiteralExpression(p.parent)) {
    const outer = p.parent.parent;
    return !!outer && ts.isArrayLiteralExpression(outer) && isColumnsArray(outer);
  }
  return false;
}

const containsHelperCall = (node) => {
  let found = false;
  const visit = (n) => {
    if (found) return;
    if (helperCallProps(n)) found = true;
    else ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
};

/** 사슬의 맨 위 `h.text({…}).setX(…)…` 하나를 객체 글로. 고친 것이면 true(그 안은 다시 보지 않는다) */
function convertColumnChain(ctx, top) {
  const segments = [];
  let n = top;
  while (ts.isCallExpression(n) && (Object.hasOwn(SETTER_PROPS, calledMethod(n) ?? "") || calledMethod(n) === "setSizing")) {
    segments.unshift(n);
    n = unwrap(n.expression.expression);
  }
  const hit = helperCallProps(n);
  if (!hit) return false;
  const helper = columnHelperOf(ctx, n.expression.expression);
  if (!helper) return false;
  const fail = (node, why) => {
    ctx.warn(node, `열 빌더를 defineColumns 객체로 바꾸지 못함(${why}) — 손으로 { type: "${hit.method}", … } 꼴로`);
    return false;
  };
  const props = hit.props;
  const values = new Map();
  for (const seg of segments) {
    const method = calledMethod(seg);
    const arg = seg.arguments[0];
    if (seg.arguments.length !== 1 || ts.isSpreadElement(arg)) return fail(seg, `${method} 의 인자가 하나가 아님`);
    if (method === "setSizing") {
      const obj = unwrap(arg);
      if (!ts.isObjectLiteralExpression(obj) || !obj.properties.every((p) => isValueProp(p) && SIZING_FIELDS.has(propName(p) ?? ""))) {
        return fail(seg, "setSizing 인자가 size · minSize · maxSize 만 든 객체 글자가 아님");
      }
      for (const p of obj.properties) values.set(propName(p), { text: valueTextOf(ctx, p) });
      continue;
    }
    const name = SETTER_PROPS[method];
    let before = values.get(name);
    if (!before) {
      const own = findProp(props, name);
      if (own && !isValueProp(own)) return fail(own, `${name} 가 값 칸이 아님`);
      if (own) before = columnValue(ctx, ts.isPropertyAssignment(own) ? own.initializer : own.name);
    }
    const merged = applySetter(ctx, name, before, columnValue(ctx, arg));
    if (!merged) return fail(seg, `${method} 를 앞의 ${name} 와 합칠 수 없음`);
    values.set(name, merged);
  }

  const ed = objectEditor(ctx, props);
  for (const [name, value] of values) {
    const own = ed.take(name);
    if (own && containsHelperCall(own)) return fail(own, `${name} 안에 열 빌더가 있음`);
    ed.append(`${name}: ${valueText(value)}`);
  }
  ed.prepend(`type: "${hit.method}"`);

  const parent = top.parent;
  const inArrowBody = ts.isArrowFunction(parent) && parent.body === top;
  const direct = ts.isArrayLiteralExpression(parent) && isColumnsArray(parent);
  const typed = !direct && helper.typeArg && /\.(tsx?|mts|cts)$/.test(ctx.fileName);
  const suffix = typed ? ` satisfies KokoColumn<${helper.typeArg}>` : "";
  const wrap = inArrowBody || (typed && !ts.isArrayLiteralExpression(parent) && !ts.isVariableDeclaration(parent) && !ts.isReturnStatement(parent));
  ctx.replaceRange(top.getStart(ctx.sourceFile), props.getStart(ctx.sourceFile), wrap ? "(" : "");
  ctx.replaceRange(props.getEnd(), top.getEnd(), `${suffix}${wrap ? ")" : ""}`);
  ed.commit();
  return true;
}

/** 세터 사슬을 내려간 맨 아래 식(변수 이름이면 그 이름) */
function unwrapChainBase(node) {
  let n = unwrap(node);
  while (n && ts.isCallExpression(n) && (Object.hasOwn(SETTER_PROPS, calledMethod(n) ?? "") || calledMethod(n) === "setSizing")) {
    n = unwrap(n.expression.expression);
  }
  return n;
}

/** 빌더 사슬 위에 붙은 것(`.build()` · 다른 메서드) — 객체로 바꾸면 깨진다 */
function builderUseAbove(top) {
  const p = top.parent;
  return ts.isPropertyAccessExpression(p) && p.expression === top ? p.name.text : undefined;
}

/** @type {Transform} */
export const objectColumns = {
  name: "object-columns",
  description:
    "열 헬퍼 h.text({…}).setX(…) → { type: \"text\", …, x } 객체, buildColumns → defineColumns, 쓰지 않게 된 createColumnHelper 선언 · import 를 지움. 팩(extend) · build() 는 알림",
  apply(ctx) {
    if (!helperImportIsPublic(ctx)) return;
    multiPass(ctx, [convertColumnsStep, dropUnusedHelpersStep, fixColumnImportsStep]);
  },
};

function convertColumnsStep(ctx) {
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const method = calledMethod(node);
      if (method && HELPER_METHODS.has(method) && !helperCallProps(node) && columnHelperOf(ctx, node.expression.expression)) {
        ctx.warn(node, `열 헬퍼 ${method}(…) 의 인자가 key · id 를 든 객체 글자가 아님 — 손으로 { type: "${method}", … } 꼴로`);
      }
      if (method === "extend" && columnHelperOf(ctx, node.expression.expression)) {
        ctx.warn(node, "열 헬퍼의 extend(팩) — defineColumns 에는 팩이 없다. 객체를 돌려주는 함수로 옮길 것(그 헬퍼로 만든 열은 고치지 않음)");
      }
      const p = node.parent;
      const isSetter = (name) => Object.hasOwn(SETTER_PROPS, name ?? "") || name === "setSizing";
      const chainedAbove = ts.isPropertyAccessExpression(p) && p.expression === node && ts.isCallExpression(p.parent) &&
        p.parent.expression === p && isSetter(p.name.text);
      if (!chainedAbove && (helperCallProps(node) || isSetter(calledMethod(node)))) {
        const root = chainRoot(ctx, node);
        const builder = helperCallProps(root) && columnHelperOf(ctx, root.expression.expression);
        const above = builderUseAbove(node);
        if (builder && above) {
          ctx.warn(node, `열 빌더에 .${above} 를 부름 — defineColumns 객체에는 메서드가 없다. 손으로`);
        } else if (convertColumnChain(ctx, node)) {
          ts.forEachChild(root.arguments[0], visit);
          return;
        } else if (builder && isSetter(calledMethod(node)) && !helperCallProps(unwrapChainBase(node))) {
          ctx.warn(node, "변수에 담은 열 빌더에 세터를 부름 — 객체로 바꾸면 고쳐지지 않는다. 그 변수의 객체에 칸으로 넣을 것");
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(ctx.sourceFile);
}

/** 쓰는 곳이 없어진 헬퍼 선언을 지운다 — import 는 다음 단계가 이것을 뺀 글에서 본다 */
function dropUnusedHelpersStep(ctx) {
  const sf = ctx.sourceFile;
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st) || st.declarationList.declarations.length !== 1) continue;
    if (st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    const d = st.declarationList.declarations[0];
    const init = d.initializer && unwrap(d.initializer);
    if (!ts.isIdentifier(d.name) || !init || !ts.isCallExpression(init) || calledFunction(init)?.name !== "createColumnHelper") continue;
    const symbol = ctx.checker().getSymbolAtLocation(d.name);
    let used = false;
    const visit = (n) => {
      if (used) return;
      if (ts.isIdentifier(n) && n !== d.name && ctx.checker().getSymbolAtLocation(n) === symbol) used = true;
      else ts.forEachChild(n, visit);
    };
    visit(sf);
    if (!used) ctx.removeStatement(st);
  }
}

function fixColumnImportsStep(ctx) {
  const sf = ctx.sourceFile;
  renameFreeNames(ctx, { buildColumns: "defineColumns" });
  const needsKokoColumn = /satisfies KokoColumn</.test(ctx.text);
  let kokoColumnImported = false;
  let defineImported;
  for (const decl of sf.statements.filter(ts.isImportDeclaration)) {
    for (const e of namedImportsOf(decl)?.elements ?? []) {
      if (importedName(e) === "KokoColumn") kokoColumnImported = true;
      if (importedName(e) === "defineColumns") defineImported = e.name.text;
    }
  }
  for (const decl of sf.statements.filter(ts.isImportDeclaration)) {
    if (!PUBLIC_COLUMN_MODULE.test(moduleNameOf(decl) ?? "")) continue;
    const named = namedImportsOf(decl);
    if (!named) continue;
    const remove = new Set();
    const append = [];
    for (const spec of named.elements) {
      const name = importedName(spec);
      const refs = name === "createColumnHelper" || name === "buildColumns" ? referencesOf(ctx, spec) : [];
      if (name === "createColumnHelper" && !refs.length) remove.add(spec);
      if (name === "buildColumns" && !spec.propertyName) {
        if (defineImported) {
          for (const ref of refs) ctx.replace(ref.node, ref.kind === "shorthand" ? `buildColumns: ${defineImported}` : defineImported);
          remove.add(spec);
        } else {
          for (const ref of refs) ctx.replace(ref.node, ref.kind === "shorthand" ? `buildColumns: defineColumns` : "defineColumns");
          ctx.replace(spec.name, "defineColumns");
          defineImported = "defineColumns";
        }
      }
    }
    if (needsKokoColumn && !kokoColumnImported && !decl.importClause?.isTypeOnly) {
      append.push("type KokoColumn");
      kokoColumnImported = true;
    }
    editImport(ctx, decl, { remove, append });
  }
}

// ─── 바꿈: 표 훅 · 화면 이름 ─────────────────────────────────────────

const CORE_MODULES = [CORE, "@koko-table/core"];
const QUERY_MODULES = ["kokotable/query", "@koko-table/query"];
const TABLE_MODULES = ["kokotable/table", "#kit", MUI];
const VIRTUAL_MODULES = ["kokotable/table/virtual", "#kit/virtual"];

/** 진입점마다 옛 → 새 이름. 새 이름 하나로 모이는 옛 이름이 여럿이다(useTable · useServerTable) */
export const HOOK_RENAMES = Object.fromEntries([
  ...CORE_MODULES.map((m) => [m, {
    useClientTable: "useKokoTable", TableDefinition: "KokoTableOptions", TableBundle: "KokoTableInstance",
    TableServerFn: "GetRows",
  }]),
  ...QUERY_MODULES.map((m) => [m, { useTable: "useKokoTable", useServerTable: "useKokoTable", UseTableResult: "KokoTableInstance", TableServerFn: "GetRows" }]),
  ...TABLE_MODULES.map((m) => [m, { TableScreen: "KokoTable", TableScreenProps: "KokoTableProps" }]),
  ...VIRTUAL_MODULES.map((m) => [m, { VirtualTableScreen: "VirtualKokoTable", VirtualTableScreenProps: "KokoTableProps" }]),
]);
const HOOK_CALLS = new Set(["useClientTable", "useTable", "useServerTable", "useKokoTable", "useTableFromDefinition"]);
const BUNDLE_TYPE = /\b(TableBundle|ServerTableBundle|UseTableResult|KokoTableInstance)\b/;
const SCREEN_TAGS = new Set(["KokoTable", "VirtualKokoTable", "TableScreen", "VirtualTableScreen"]);

/**
 * 같은 새 이름이 될 import 를 하나로 접는다 — `useTable` · `useServerTable` 둘 다, 또는 새 이름을 이미 가져온 파일.
 * 남길 것 하나의 이름으로 쓰는 곳을 고치고 나머지 이름은 import 에서 뺀다. 이름 바꾸기는 다음 단계가 한다.
 */
function collapseHookImports(ctx) {
  const groups = new Map();
  const targets = new Set(Object.values(HOOK_RENAMES).flatMap((r) => Object.values(r)));
  for (const decl of ctx.sourceFile.statements.filter(ts.isImportDeclaration)) {
    const renames = HOOK_RENAMES[moduleNameOf(decl) ?? ""];
    if (!renames) continue;
    for (const spec of namedImportsOf(decl)?.elements ?? []) {
      if (spec.propertyName) continue;
      // 새 이름은 어느 진입점의 것이든 같은 것으로 본다 — kokotable/table 의 useKokoTable 은 kokotable 의 것을 덮는다
      const target = renames[importedName(spec)] ?? (targets.has(importedName(spec)) ? importedName(spec) : undefined);
      if (!target) continue;
      if (!groups.has(target)) groups.set(target, []);
      groups.get(target).push({ decl, spec, rank: CORE_MODULES.includes(moduleNameOf(decl)) ? 0 : 1 });
    }
  }
  const removeByDecl = new Map();
  for (const [target, specs] of groups) {
    if (specs.length < 2) continue;
    // 코어의 훅은 클라이언트 모드만 — 서버도 만드는 kokotable/query · kokotable/table 의 것을 남긴다
    const best = Math.max(...specs.map((s) => s.rank));
    const ranked = specs.filter((s) => s.rank === best);
    const keep = ranked.find((s) => importedName(s.spec) === target) ?? ranked[0];
    for (const s of specs) {
      if (s === keep) continue;
      for (const ref of referencesOf(ctx, s.spec)) {
        ctx.replace(ref.node, ref.kind === "shorthand" ? `${s.spec.name.text}: ${keep.spec.name.text}` : keep.spec.name.text);
      }
      if (!removeByDecl.has(s.decl)) removeByDecl.set(s.decl, new Set());
      removeByDecl.get(s.decl).add(s.spec);
    }
  }
  for (const [decl, remove] of removeByDecl) editImport(ctx, decl, { remove });
}

/** 형 이름이 글에 보이는 선언 — 변수 · 매개변수 · 속성의 타입, 펼친 매개변수의 그 칸 타입 */
function declaredTypeText(ctx, decl, depth) {
  if ((ts.isVariableDeclaration(decl) || ts.isParameter(decl) || ts.isPropertySignature(decl) || ts.isPropertyDeclaration(decl)) && decl.type) {
    return textOf(ctx, decl.type);
  }
  if (ts.isBindingElement(decl) && ts.isObjectBindingPattern(decl.parent)) {
    const key = (decl.propertyName ?? decl.name).getText(ctx.sourceFile);
    const holder = decl.parent.parent;
    const typeNode = (ts.isParameter(holder) || ts.isVariableDeclaration(holder)) ? holder.type : undefined;
    const member = typeNode && memberOfType(ctx, typeNode, key, depth);
    return member?.type ? textOf(ctx, member.type) : undefined;
  }
  return undefined;
}

function memberOfType(ctx, typeNode, key, depth) {
  if (ts.isTypeLiteralNode(typeNode)) return typeNode.members.find((m) => m.name?.getText(ctx.sourceFile) === key);
  if (ts.isTypeReferenceNode(typeNode) && depth < 3) {
    for (const d of ctx.checker().getSymbolAtLocation(typeNode.typeName)?.declarations ?? []) {
      if (ts.isInterfaceDeclaration(d)) {
        const m = d.members.find((x) => x.name?.getText(ctx.sourceFile) === key);
        if (m) return m;
      }
      if (ts.isTypeAliasDeclaration(d)) return memberOfType(ctx, d.type, key, depth + 1);
    }
  }
  if (ts.isIntersectionTypeNode(typeNode)) {
    for (const t of typeNode.types) {
      const m = memberOfType(ctx, t, key, depth);
      if (m) return m;
    }
  }
  return undefined;
}

/** 표 묶음(옛 TableBundle)인 식인가 — 훅이 돌려준 것이거나 타입 이름이 글에 보일 때만 */
function isBundleExpr(ctx, node, depth = 0) {
  const n = unwrap(node);
  if (!n || depth > 3) return false;
  if (ts.isCallExpression(n)) return HOOK_CALLS.has(calledFunction(n)?.name ?? "");
  const id = ts.isIdentifier(n) ? n : ts.isPropertyAccessExpression(n) ? n.name : undefined;
  if (!id) return false;
  for (const d of ctx.checker().getSymbolAtLocation(id)?.declarations ?? []) {
    const typeText = declaredTypeText(ctx, d, depth);
    if (typeText !== undefined) return BUNDLE_TYPE.test(typeText);
    if (ts.isVariableDeclaration(d) && d.initializer) return isBundleExpr(ctx, d.initializer, depth + 1);
  }
  return false;
}

function screenPropsStep(ctx) {
  const sf = ctx.sourceFile;
  const visit = (node) => {
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && ts.isIdentifier(node.tagName) && SCREEN_TAGS.has(node.tagName.text)) {
      for (const attr of node.attributes.properties) {
        if (!ts.isJsxAttribute(attr)) continue;
        const name = attr.name.getText(sf);
        if (name === "bundle") ctx.replace(attr.name, "table");
        if (name === "definition") {
          ctx.warn(attr, `${node.tagName.text} definition= 는 없어졌다 — const table = useKokoTable(옵션); <${node.tagName.text} table={table} />`);
        }
      }
    }
    if (ts.isPropertyAccessExpression(node) && node.name.text === "table" && isBundleExpr(ctx, node.expression)) {
      ctx.replace(node.name, "tanstack");
    }
    if (ts.isObjectBindingPattern(node)) {
      const holder = node.parent;
      const source = ts.isVariableDeclaration(holder) ? holder.initializer : undefined;
      const typed = (ts.isParameter(holder) || ts.isVariableDeclaration(holder)) && holder.type && BUNDLE_TYPE.test(textOf(ctx, holder.type));
      if ((source && isBundleExpr(ctx, source)) || typed) {
        for (const el of node.elements) {
          if (el.dotDotDotToken) continue;
          if (el.propertyName && el.propertyName.getText(sf) === "table") ctx.replace(el.propertyName, "tanstack");
          else if (!el.propertyName && ts.isIdentifier(el.name) && el.name.text === "table") ctx.insert(el.name.getStart(sf), "tanstack: ");
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

/** Markdown 조각에서 import 없이 쓴 옛 이름 — 선언이 없는 식별자만 */
const FREE_HOOK_RENAMES = { ...HOOK_RENAMES[CORE], ...HOOK_RENAMES["kokotable/query"], ...HOOK_RENAMES["kokotable/table"], ...HOOK_RENAMES["kokotable/table/virtual"] };

function renameFreeNames(ctx, table) {
  if (!ctx.markdown) return;
  const visit = (node) => {
    if (ts.isIdentifier(node) && Object.hasOwn(table, node.text) && !isPropertyNameSlot(node) && !ctx.checker().getSymbolAtLocation(node)) {
      ctx.replace(node, table[node.text]);
    }
    ts.forEachChild(node, visit);
  };
  visit(ctx.sourceFile);
}

/** 없어진 `kokotable/query` 에서 `kokotable/engine` 으로 간 이름 — 나머지(훅 · 타입)는 `kokotable/table` */
const QUERY_TO_ENGINE = /^(toWireRequest|toServerSpec|serverPivotResult|serverPivotResultFromLong|ServerPivot\w*)$/;

/** `kokotable/query` import 를 `kokotable/table` · `kokotable/engine` 으로 가른다 */
function queryModuleStep(ctx) {
  const sf = ctx.sourceFile;
  for (const decl of sf.statements) {
    if (!(ts.isImportDeclaration(decl) || ts.isExportDeclaration(decl)) || !QUERY_MODULES.includes(moduleNameOf(decl) ?? "")) continue;
    const list = ts.isImportDeclaration(decl) ? namedImportsOf(decl) : decl.exportClause && ts.isNamedExports(decl.exportClause) ? decl.exportClause : undefined;
    const elements = list?.elements ?? [];
    const moved = elements.filter((e) => QUERY_TO_ENGINE.test(importedName(e)));
    const hasDefault = ts.isImportDeclaration(decl) && !!decl.importClause?.name;
    const allEngine = moved.length > 0 && moved.length === elements.length && !hasDefault;
    ctx.replace(decl.moduleSpecifier, quoted(ctx, decl.moduleSpecifier, allEngine ? ENGINE : "kokotable/table"));
    if (allEngine || !moved.length) continue;
    removeListElements(ctx, elements, new Set(moved));
    const kw = `${ts.isImportDeclaration(decl) ? "import" : "export"}${(ts.isImportDeclaration(decl) ? decl.importClause?.isTypeOnly : decl.isTypeOnly) ? " type" : ""}`;
    const semi = endsWithSemicolon(ctx, decl) ? ";" : "";
    ctx.insert(decl.getEnd(), `\n${kw} { ${moved.map((e) => e.getText(sf)).join(", ")} } from ${quoted(ctx, decl.moduleSpecifier, ENGINE)}${semi}`);
  }
}

/** 표 옵션 글자를 받는 부름 — 이름 바꾸기 뒤라 훅은 새 이름만 본다. defineTable 은 다음 단계가 벗긴다 */
const OPTIONS_CALLS = new Set(["useKokoTable", "defineTable"]);
/** 함수인지 형으로 모를 때 — 이름이 조회 함수 같으면 getRows */
const FETCHER_NAME = /^(fetch|load|query|get|read)[A-Z_]|Fn$/;
/** `server` 에서 getRows 로 옮기면서 버려도 되는 칸 — 나머지가 있으면 고치지 않고 알린다 */
const SERVER_DROPPABLE = new Set(["queryFn", "queryKey", "keepPreviousData", "staleTime"]);

/**
 * 자료 칸 — `data` → `rows`(배열) · `getRows`(조회 함수), 0.x `server: { queryFn }` → `getRows: queryFn`.
 * `mode: "client"` + 함수 · `deps` · `query` 는 대신할 칸이 없어 알리기만 한다.
 */
function dataSourceStep(ctx) {
  const visit = (node) => {
    const fn = calledFunction(node);
    const arg = fn && OPTIONS_CALLS.has(fn.name) ? unwrap(node.arguments[0]) : undefined;
    if (arg && ts.isObjectLiteralExpression(arg)) {
      const clientMode = findProp(arg, "mode");
      const loadOnce = clientMode && isStringNode(valueOf(clientMode)) && valueOf(clientMode).text === "client";
      const data = findProp(arg, "data");
      const server = findProp(arg, "server");
      if (loadOnce) {
        ctx.warn(clientMode, `mode: "client" + 함수 — 1.0 은 앱이 전체를 받아 rows 로 넘긴다(받는 동안 undefined). 손으로`);
      } else if (data && isValueProp(data)) {
        const value = valueOf(data) ?? data.name;
        let callable = isFunctionNode(value);
        if (!callable && !ts.isArrayLiteralExpression(value) && !isStringNode(value)) {
          const type = ctx.checker().getTypeAtLocation(value);
          const known = !(type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown));
          callable = known ? type.getCallSignatures().length > 0 : FETCHER_NAME.test(textOf(ctx, value).split(".").pop() ?? "");
        }
        if (isStringNode(value)) ctx.warn(data, "data 에 주소 — 1.0 은 조회 함수를 getRows 에. 주소는 JSON 꼴 options={{ endpoint }} 만 받는다");
        else ctx.replace(data, renamedPropText(ctx, data, callable ? "getRows" : "rows"));
      } else if (server && ts.isPropertyAssignment(server) && ts.isObjectLiteralExpression(unwrap(server.initializer))) {
        const inner = unwrap(server.initializer);
        const queryFn = findProp(inner, "queryFn");
        const others = inner.properties.filter((p) => !SERVER_DROPPABLE.has(propName(p) ?? ""));
        if (!queryFn || !isValueProp(queryFn) || others.length) {
          ctx.warn(server, "server: { … } — 1.0 은 getRows: (request, { signal }) => …. 재시도 · 응답 변환은 함수 안에서, 주기 조회는 table.refetch(). 손으로");
        } else {
          ctx.replace(server, `getRows: ${valueTextOf(ctx, queryFn)}`);
          if (findProp(inner, "queryKey")) ctx.warn(server, "server.queryKey 를 뺐다 — 바뀌는 바깥 값이 있으면 표에 React key 를 주어 새로 띄운다");
        }
      }
      for (const name of ["deps", "query"]) {
        const prop = findProp(arg, name);
        if (prop) ctx.warn(prop, name === "deps"
          ? "deps — 1.0 에 없다. 바뀌는 바깥 값은 <Orders key={id} /> 처럼 React key 로 표를 새로 띄운다"
          : "query — 1.0 에 없다. 재시도는 getRows 안에서, 주기 조회는 table.refetch(), react-query 캐시는 getRows 안의 queryClient.fetchQuery");
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(ctx.sourceFile);
}

/**
 * 1.0 에는 defineTable 도 tableOptions 도 없다 — 부름을 벗겨 옵션 객체만 남긴다.
 * 형 인자가 있으면 `{ … } satisfies KokoTableOptions<T>` 로 형 검사를 지키고, defineTable import 는 뺀다.
 */
function unwrapDefineTable(ctx) {
  const sf = ctx.sourceFile;
  const locals = new Set();
  const namespaces = new Set();
  const specs = [];
  let typeName;
  for (const decl of sf.statements.filter(ts.isImportDeclaration)) {
    const module = moduleNameOf(decl) ?? "";
    const core = CORE_MODULES.includes(module);
    if (!core && module !== "kokotable/table") continue;
    for (const spec of namedImportsOf(decl)?.elements ?? []) {
      // 이미 가져온 KokoTableOptions(옛 TableDefinition 을 바꾼 것 포함)는 그 이름을 쓴다
      if (importedName(spec) === "KokoTableOptions") typeName ??= spec.name.text;
      if (core && importedName(spec) === "defineTable") {
        locals.add(spec.name.text);
        specs.push({ decl, spec });
      }
    }
    const ns = core && namespaceImportOf(decl);
    if (ns) namespaces.add(ns.name.text);
  }
  let needsImport = false;
  const visit = (node) => {
    if (ts.isCallExpression(node) && node.arguments.length === 1 && !ts.isSpreadElement(node.arguments[0])) {
      const callee = node.expression;
      const ns = ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && namespaces.has(callee.expression.text)
        && callee.name.text === "defineTable" ? callee.expression.text : undefined;
      // Markdown 조각은 import 없이 쓴 defineTable 도
      const free = ctx.markdown && ts.isIdentifier(callee) && callee.text === "defineTable" && !ctx.checker().getSymbolAtLocation(callee);
      if (ns || free || (ts.isIdentifier(callee) && locals.has(callee.text))) {
        let out = textOf(ctx, node.arguments[0]);
        if (node.typeArguments?.length) {
          if (!ns && !free && !typeName) needsImport = true;
          out += ` satisfies ${ns ? `${ns}.KokoTableOptions` : typeName ?? "KokoTableOptions"}<${node.typeArguments.map((t) => textOf(ctx, t)).join(", ")}>`;
        }
        const parent = node.parent;
        const wrap = ((ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) && parent.expression === node)
          || ((ts.isArrowFunction(parent) || ts.isExpressionStatement(parent)) && out.startsWith("{"));
        ctx.replace(node, wrap ? `(${out})` : out);
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  const byDecl = new Map();
  for (const { decl, spec } of specs) {
    if (!byDecl.has(decl)) byDecl.set(decl, new Set());
    byDecl.get(decl).add(spec);
  }
  for (const [decl, remove] of byDecl) {
    const append = needsImport ? [decl.importClause?.isTypeOnly ? "KokoTableOptions" : "type KokoTableOptions"] : [];
    needsImport = false;
    editImport(ctx, decl, { remove, append });
  }
}

/** @type {Transform} */
export const tableHook = {
  name: "table-hook",
  description:
    "defineTable<T>({ … }) → { … } satisfies KokoTableOptions<T>(형 인자가 없으면 객체만), useClientTable · useTable · useServerTable → useKokoTable(kokotable/query → kokotable/table · 변환 함수는 kokotable/engine), 자료 칸 data · server.queryFn → rows · getRows, TableScreen → KokoTable(bundle= → table=), TableDefinition · TableBundle · UseTableResult → KokoTableOptions · KokoTableInstance, 표 묶음의 .table → .tanstack. definition= · deps · query · mode: \"client\" 는 알림",
  apply(ctx) {
    multiPass(ctx, [
      collapseHookImports, (sub) => renameImportedNames(sub, HOOK_RENAMES), (sub) => renameFreeNames(sub, FREE_HOOK_RENAMES), screenPropsStep,
      dataSourceStep, unwrapDefineTable, queryModuleStep,
    ]);
  },
};

// ─── 바꿈: 12월 중간판 옵션 → 1.0 옵션 ─────────────────────────────
// move-row-bundle 이 만든(또는 앱이 이미 쓰던) row 묶음 · initial 의 엔진 모양 · tableOptions 를 1.0 이름으로 편다.

/** 표 옵션 객체 — useKokoTable(…) 의 인자, `{ … } satisfies KokoTableOptions<T>` */
function tableOptionObjects(ctx) {
  const out = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && calledFunction(node)?.name === "useKokoTable") {
      const arg = node.arguments[0] && unwrap(node.arguments[0]);
      if (arg && ts.isObjectLiteralExpression(arg)) out.push(arg);
    }
    if (ts.isSatisfiesExpression?.(node) && /\bKokoTableOptions\b/.test(textOf(ctx, node.type))) {
      const obj = unwrap(node.expression);
      if (obj && ts.isObjectLiteralExpression(obj)) out.push(obj);
    }
    // 형 인자 없는 defineTable 을 벗긴 객체 — columns 와 자료 칸을 함께 가진 객체 글자
    if (ts.isObjectLiteralExpression(node) && findProp(node, "columns") && (findProp(node, "rows") || findProp(node, "getRows"))) out.push(node);
    ts.forEachChild(node, visit);
  };
  visit(ctx.sourceFile);
  return [...new Set(out)];
}

const ROW_FLAT = { id: "rowId", select: "select", detail: "detail", actions: "rowActions", numbers: "rowNumbers" };
const OPTION_RENAMES = { tableOptions: "tanstack", globalFilterFields: "searchIn", fieldErrors: "cellErrors" };
const FEATURE_RENAMES = { filterStatus: "appliedFilters", columnVisibilityMenu: "columnVisibility", globalFilter: "search" };

/** `{ id: "a", desc: true }` → `"-a"` — 글자 id 가 아니면 undefined */
function sortKeyText(ctx, node) {
  const o = unwrap(node);
  if (!o || !ts.isObjectLiteralExpression(o)) return undefined;
  const id = valueOf(findProp(o, "id"));
  if (!isStringNode(id) || o.properties.length > 2) return undefined;
  const descProp = findProp(o, "desc");
  const desc = descProp ? boolOf(valueOf(descProp)) : false;
  if (desc === undefined) return undefined;
  return JSON.stringify((desc ? "-" : "") + id.text);
}

/** initial 의 엔진 모양 칸 하나 → 1.0 칸 글(여럿일 수 있음). 고칠 수 없으면 undefined */
function initialPropText(ctx, prop) {
  const name = propName(prop);
  const value = valueOf(prop);
  if (name === "globalFilter") return renamedPropText(ctx, prop, "search");
  if (name === "grouping") return renamedPropText(ctx, prop, "groupBy");
  if (name === "pagination") {
    if (!value || !ts.isObjectLiteralExpression(value) || !value.properties.every((q) => isValueProp(q) && ["pageIndex", "pageSize"].includes(propName(q) ?? ""))) return undefined;
    return value.properties.map((q) => (propName(q) === "pageIndex" ? renamedPropText(ctx, q, "page") : textOf(ctx, q))).join(", ");
  }
  if (name === "sorting") {
    if (!value || !ts.isArrayLiteralExpression(value)) return undefined;
    const keys = value.elements.map((e) => sortKeyText(ctx, e));
    if (keys.some((k) => k === undefined)) return undefined;
    return `sort: ${keys.length === 1 ? keys[0] : `[${keys.join(", ")}]`}`;
  }
  if (name === "columnFilters") {
    if (!value || !ts.isArrayLiteralExpression(value)) return undefined;
    const pairs = value.elements.map((e) => {
      const o = unwrap(e);
      if (!o || !ts.isObjectLiteralExpression(o) || o.properties.length !== 2) return undefined;
      const id = valueOf(findProp(o, "id"));
      const v = findProp(o, "value");
      const key = isStringNode(id) && /^[A-Za-z_$][\w$]*$/.test(id.text) ? id.text : isStringNode(id) ? JSON.stringify(id.text) : undefined;
      return key && v && isValueProp(v) ? `${key}: ${valueTextOf(ctx, v)}` : undefined;
    });
    if (pairs.some((x) => x === undefined)) return undefined;
    return `filters: { ${pairs.join(", ")} }`;
  }
  return null;
}

/** @type {Transform} */
export const flattenOptions = {
  name: "flatten-options",
  description:
    "12월 중간판 표 옵션 → 1.0: row: { id, select, detail, actions, numbers } → rowId · select · detail · rowActions · rowNumbers, initial 의 pagination · sorting · columnFilters · globalFilter · grouping → page · pageSize · sort · filters · search · groupBy, tableOptions → tanstack, globalFilterFields → searchIn, fieldErrors → cellErrors, features 의 옛 이름. virtualize · virtualColumns 는 알림",
  apply(ctx) {
    const visitJsx = (node) => {
      if (ts.isJsxAttribute(node) && node.name.getText(ctx.sourceFile) === "contentProps" && node.initializer && ts.isJsxExpression(node.initializer)) {
        const obj = node.initializer.expression && unwrap(node.initializer.expression);
        const editing = obj && ts.isObjectLiteralExpression(obj) ? findProp(obj, "editing") : undefined;
        if (editing) ctx.warn(editing, "contentProps.editing — 1.0 은 표 옵션 edit(mode · activate · onCommit), 칸 편집은 열의 edit. 손으로");
      }
      ts.forEachChild(node, visitJsx);
    };
    visitJsx(ctx.sourceFile);
    for (const obj of tableOptionObjects(ctx)) {
      for (const prop of obj.properties) {
        const name = propName(prop);
        if (!name) continue;
        if (name === "row") {
          const value = valueOf(prop);
          const parts = value && ts.isObjectLiteralExpression(value) && value.properties.every((q) => isValueProp(q) && Object.hasOwn(ROW_FLAT, propName(q) ?? ""))
            ? value.properties.map((q) => renamedPropText(ctx, q, ROW_FLAT[propName(q)]))
            : undefined;
          if (parts) ctx.replace(prop, parts.join(", "));
          else ctx.warn(prop, "row: { … } — 1.0 은 rowId · select · detail · rowActions · rowNumbers 를 표 옵션에 바로 둔다. 펼침이나 모르는 칸이 있어 손으로");
        } else if (Object.hasOwn(OPTION_RENAMES, name)) {
          ctx.replace(prop, renamedPropText(ctx, prop, OPTION_RENAMES[name]));
          if (name === "fieldErrors") ctx.warn(prop, "fieldErrors → cellErrors — 값 모양이 { message } 에서 문구(string)로 바뀌었다. 만드는 곳을 손으로");
        } else if (name === "initial" && ts.isObjectLiteralExpression(valueOf(prop) ?? obj)) {
          for (const q of valueOf(prop).properties) {
            const text = initialPropText(ctx, q);
            if (text === undefined) ctx.warn(q, `initial.${propName(q)} — 글자 그대로가 아니어서 고치지 않음. 1.0 은 page · pageSize · sort: "-price" · filters: { 열: 값 } · search · groupBy`);
            else if (text !== null) ctx.replace(q, text);
          }
        } else if (name === "features" && ts.isObjectLiteralExpression(valueOf(prop) ?? obj)) {
          for (const q of valueOf(prop).properties) {
            const f = propName(q);
            if (f && Object.hasOwn(FEATURE_RENAMES, f)) ctx.replace(q, renamedPropText(ctx, q, FEATURE_RENAMES[f]));
            else if (f === "virtualize") ctx.warn(q, "features.virtualize — 1.0 은 VirtualKokoTable(kokotable/table/virtual)로 그린다. 손으로");
            else if (f === "virtualColumns") ctx.warn(q, "features.virtualColumns — 1.0 은 표 옵션 formulaColumns. 손으로");
          }
        } else if (name === "initialOperators") {
          ctx.warn(prop, "initialOperators — 1.0 은 initial.operators. 손으로");
        }
      }
    }
  },
};

export const TRANSFORMS = [
  renameSplitNames, moveToEngine, warnRemoved, moveRowBundle,
  renameTypes, renamePresets, builderMethods, freeSetters, warnColumnProps, arrayOperators,
  objectColumns, tableHook, flattenOptions,
];

/**
 * 글 하나를 고친다.
 * @param {string} text
 * @param {string} fileName 확장자로 TS·TSX·JS 를 가른다
 * @param {{ only?: string[], transforms?: Transform[], markdown?: boolean }} [options] `markdown` — Markdown 의 코드 조각(선언 · import 가 빠질 수 있음)
 */
export function transformSource(text, fileName, options = {}) {
  const all = options.transforms ?? TRANSFORMS;
  const only = options.only;
  if (only) {
    const unknown = only.filter((n) => !all.some((t) => t.name === n));
    if (unknown.length) throw new Error(`codemod: 모르는 바꿈 ${unknown.join(", ")} (있는 것: ${all.map((t) => t.name).join(", ")})`);
  }
  const transforms = only ? all.filter((t) => only.includes(t.name)) : all;
  let current = text;
  const warnings = [];
  for (const transform of transforms) {
    const ctx = createContext(fileName, current, !!options.markdown);
    transform.apply(ctx);
    warnings.push(...ctx.warnings.map((w) => ({ ...w, transform: transform.name })));
    if (ctx.edits.length) current = applyEdits(current, ctx.edits);
  }
  return { text: current, changed: current !== text, warnings };
}

// ─── Markdown ────────────────────────────────────────────────────────

const FENCE_OPEN = /^([ \t]*)(```|~~~)(tsx?|jsx?|typescript|javascript)\b.*$/;

/**
 * Markdown 글의 ts · tsx · js · jsx 코드 조각마다 바꿈을 돌려 제자리에 넣는다. 조각은 `.tsx` 로 읽고, 경고의 줄은 글의 줄이다.
 * 바꿈이 던지면(겹친 고칠 곳 등) 그 조각은 그대로 두고 알린다.
 * @param {string} text
 * @param {string} fileName
 * @param {{ only?: string[], transforms?: Transform[] }} [options]
 */
export function transformMarkdown(text, fileName, options = {}) {
  const lines = text.split("\n");
  const warnings = [];
  for (let i = 0; i < lines.length; i++) {
    const open = lines[i].match(FENCE_OPEN);
    if (!open) continue;
    const close = new RegExp(`^${open[1]}${open[2]}[ \\t]*\\r?$`);
    let end = i + 1;
    while (end < lines.length && !close.test(lines[end])) end++;
    if (end >= lines.length) break;
    const block = lines.slice(i + 1, end).join("\n");
    try {
      const result = transformSource(block, `${fileName}.block${i + 1}.tsx`, { ...options, markdown: true });
      warnings.push(...result.warnings.map((w) => ({ ...w, file: fileName, line: w.line + i + 1 })));
      if (result.changed) {
        const next = result.text.split("\n");
        lines.splice(i + 1, end - i - 1, ...next);
        end = i + 1 + next.length;
      }
    } catch (error) {
      warnings.push({ file: fileName, line: i + 1, column: 1, message: `코드 조각을 고치지 못함(${error.message}) — 그대로 둠`, transform: "markdown" });
    }
    i = end;
  }
  const out = lines.join("\n");
  return { text: out, changed: out !== text, warnings };
}

// ─── 파일·폴더 ───────────────────────────────────────────────────────

const SOURCE_EXT = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|md)$/;
const SKIP_DIRS = new Set(["node_modules", "dist", "build", ".git"]);

export function listSourceFiles(target) {
  if (!statSync(target).isDirectory()) return [target];
  const out = [];
  for (const name of readdirSync(target).sort()) {
    if (SKIP_DIRS.has(name)) continue;
    const p = path.join(target, name);
    if (statSync(p).isDirectory()) out.push(...listSourceFiles(p));
    else if (SOURCE_EXT.test(name)) out.push(p);
  }
  return out;
}

/**
 * 파일·폴더를 고친다. `dry` 면 쓰지 않는다.
 * @returns {{ changed: string[], warnings: Array<{file:string,line:number,column:number,message:string,transform:string}>, scanned: number }}
 */
export function runCodemod(targets, { dry = false, only } = {}) {
  const changed = [];
  const warnings = [];
  let scanned = 0;
  for (const target of targets) {
    for (const file of listSourceFiles(target)) {
      scanned++;
      const text = readFileSync(file, "utf8");
      // kokotable 을 부르지 않는 파일은 파싱하지 않는다(저장소 안 별칭 @koko-table · 예제 틀의 #kit 도 본다)
      if (!/kokotable|@koko-table|#kit|createColumnHelper|defineTable/.test(text)) continue;
      const result = file.endsWith(".md") ? transformMarkdown(text, file, { only }) : transformSource(text, file, { only });
      warnings.push(...result.warnings);
      if (result.changed) {
        changed.push(file);
        if (!dry) writeFileSync(file, result.text);
      }
    }
  }
  return { changed, warnings, scanned };
}

function main(argv) {
  const dry = argv.includes("--dry");
  const onlyArg = argv.find((a) => a.startsWith("--only="));
  const only = onlyArg ? onlyArg.slice("--only=".length).split(",").filter(Boolean) : undefined;
  const targets = argv.filter((a) => !a.startsWith("--"));
  if (!targets.length) {
    console.log("쓰는 법: node scripts/codemod/kokotable-props.mjs [--dry] [--only=이름,이름] <파일·폴더…>\n\n바꿈:");
    for (const t of TRANSFORMS) console.log(`  ${t.name.padEnd(20)} ${t.description}`);
    return 1;
  }
  const { changed, warnings, scanned } = runCodemod(targets, { dry, only });
  for (const file of changed) console.log(`${dry ? "고칠 파일" : "고침"}  ${file}`);
  for (const w of warnings) console.log(`경고  ${w.file}:${w.line}:${w.column}  ${w.message}`);
  console.log(`kokotable-props: 파일 ${scanned}개 중 ${changed.length}개 ${dry ? "고칠 것" : "고침"}, 경고 ${warnings.length}개`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
