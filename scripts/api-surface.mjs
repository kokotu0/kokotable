#!/usr/bin/env node
/**
 * 공개 이름 목록 — 배포 진입점마다 내보내는 이름을 TypeScript 컴파일러로 세어 `tests/api/<진입점>.txt` 에 적는다.
 *
 *   node scripts/api-surface.mjs          목록 파일과 문서 'API 목록'(demo-site/docs/api.md)을 지금 코드대로 다시 씀 (npm run api:surface)
 *   node scripts/api-surface.mjs --check  다르면 무엇이 늘고 줄었는지 보이고 1 로 끝남(demo-site/docs/api.md 가 낡았어도)
 *
 * 공개 표면이 몰래 늘거나 바뀌지 않게 하려는 것이다 — 이름을 더하거나 빼면 목록 파일도 같이 고쳐야 하고,
 * `tests/api/api-surface.test.ts` 가 목록과 실제 내보내는 이름을 비교한다.
 * 줄마다 `이름` 하나, 이름순. 타입만인 이름과 값을 가르지 않는다 — 어느 쪽이든 쓰는 코드가 import 하는 이름이다.
 * 맨 윗줄 `#` 은 이 목록이 약속하는 판(`API_VERSION`)이다. `#` 줄은 이름이 아니다.
 */
import ts from "typescript";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { referenceFile, renderApiReference, publicDocText } from "./api-reference.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const API_DIR = path.join(ROOT, "tests/api");
export const API_DOC = path.join(ROOT, "demo-site/docs/api.md");
export const DOCS_DIR = path.join(ROOT, "demo-site/docs");

/** 목록이 약속하는 판 — 이 판부터 목록에서 이름을 빼는 것은 깨는 변경이다 */
export const API_VERSION = "1.0";

/** 패키지의 `exports` 경로 → 진입점 소스. 목록 파일 이름은 경로의 `/` 를 `-` 로 바꾼 것 */
export const ENTRIES = [
  { entry: "kokotable", file: "packages/index.ts", list: "kokotable.txt" },
  { entry: "kokotable/engine", file: "packages/engine.ts", list: "kokotable-engine.txt" },
  { entry: "kokotable/table", file: "packages/table.ts", list: "kokotable-table.txt" },
  { entry: "kokotable/table/virtual", file: "packages/table-virtual.ts", list: "kokotable-table-virtual.txt" },
  { entry: "kokotable/renderers/core", file: "packages/renderers/core/index.tsx", list: "kokotable-renderers-core.txt" },
];

/** 진입점마다 내보내는 이름(이름순) — 빌드 설정(`tsconfig.build.json`)과 같은 컴파일러 옵션으로 본다 */
export function collectApiSurface() {
  const { entries } = collectApiDetails();
  return Object.fromEntries(Object.entries(entries).map(([entry, items]) => [entry, items.map((i) => i.name)]));
}

/** 이름의 종류 — 문서의 '종류' 칸 */
function kindOf(name, symbol) {
  const f = symbol.getFlags();
  const isValue = f & (ts.SymbolFlags.Function | ts.SymbolFlags.Variable | ts.SymbolFlags.Class | ts.SymbolFlags.Enum);
  if (f & ts.SymbolFlags.Class) return "클래스";
  if (f & ts.SymbolFlags.Enum) return "열거";
  if (isValue && /^use[A-Z]/.test(name)) return "훅";
  if (isValue && /^[A-Z][a-z]/.test(name) && f & ts.SymbolFlags.Function) return "컴포넌트";
  if (f & ts.SymbolFlags.Function) return "함수";
  if (f & ts.SymbolFlags.Variable && symbol.valueDeclaration?.type && ts.isTypeQueryNode(symbol.valueDeclaration.type)
      && /^[A-Z]/.test(name)) return "컴포넌트";
  if (f & ts.SymbolFlags.Variable) return /^[A-Z][a-z]/.test(name) ? "컴포넌트 · 값" : "값";
  return "타입";
}

/** JSDoc 의 첫 문장 — 표 한 칸에 들어가게 줄바꿈·`|` 를 다듬는다 */
function summaryOf(symbol, checker) {
  const text = publicDocText(ts.displayPartsToString(symbol.getDocumentationComment(checker))).replace(/\s+/g, " ").trim();
  if (!text) return "";
  // 첫 문장까지 — `e.g.` 같은 점이 아니라 '…다.' · '…다 ' 나 마침표 뒤 빈칸에서 자른다
  const cut = text.search(/(?<=다\.?|\.)\s/);
  const first = cut > 0 ? text.slice(0, cut) : text;
  const short = first.length > 140 ? `${first.slice(0, 137)}…` : first;
  return short.replace(/\|/g, "\\|");
}

/** 진입점마다 이름 · 종류 · 설명 · 정의된 파일 */
export function collectApiDetails() {
  const configPath = path.join(ROOT, "tsconfig.build.json");
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, "\n"));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, ROOT);
  const program = ts.createProgram({
    rootNames: ENTRIES.map((e) => path.join(ROOT, e.file)),
    options: { ...parsed.options, noEmit: true },
  });
  const checker = program.getTypeChecker();

  const result = {};
  for (const { entry, file } of ENTRIES) {
    const source = program.getSourceFile(path.join(ROOT, file));
    if (!source) throw new Error(`진입점 소스를 못 찾음: ${file}`);
    const symbol = checker.getSymbolAtLocation(source);
    const byName = new Map();
    for (const exported of symbol ? checker.getExportsOfModule(symbol) : []) {
      const name = exported.getName();
      if (byName.has(name)) continue;
      const target = exported.getFlags() & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
      const decl = target.getDeclarations()?.[0];
      byName.set(name, {
        name,
        kind: kindOf(name, target),
        summary: summaryOf(target, checker),
        file: decl ? path.relative(ROOT, decl.getSourceFile().fileName).replace(/\\/g, "/") : "",
        target,
      });
    }
    result[entry] = [...byName.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }
  return { entries: result, checker };
}

/** 설명(JSDoc 첫 문장)이 빈 공개 이름 — 진입점 · 이름 · 정의된 파일 */
export function missingDescriptions(details = collectApiDetails()) {
  const out = [];
  const seen = new Set();
  for (const { entry } of ENTRIES) {
    for (const item of details.entries[entry]) {
      const key = `${item.file}:${item.name}`;
      if (item.summary || seen.has(key)) continue;
      seen.add(key);
      out.push({ entry, name: item.name, file: item.file });
    }
  }
  return out;
}

/** 진입점마다 한 줄 소개 — 문서 'API 목록' 의 절 머리 */
const ENTRY_NOTES = {
  kokotable: "표를 선언하는 데 쓰는 이름입니다. 표 훅(`useKokoTable` — `rows` 면 클라이언트, `getRows` 면 서버) · 피벗 훅(`usePivot`), 열 정의(`defineColumns`), 옵션 · 표 객체 타입, 계약 타입, 확장(`defineAggregation` · `defineFilterKind` · `defineExportFormatter`), 프리셋, 내보내기가 여기 있습니다. 안내: [컬럼 정의](column-definition.md) · [셀 정의](cell-definition.md) · [행 다루기](guides/rows.md) · [핵심 개념](concepts.md).",
  "kokotable/engine": "렌더러나 프리셋 팩을 만들거나 표를 손으로 조립할 때 쓰는 이름입니다. 조립 훅(`useTableSearch` · `useTableData` · `useGrouping` · `useUrlSync`), 상태 codec, 필터 엔진, 연산자 표, 클라이언트 파이프라인, 소스 어댑터, meta 접근자(`…Of`), 구조 값 열의 세터가 여기 있습니다. 배열로 [피벗 교차표](guides/pivot.md)를 만들 때는 여기서 `runClientPivot`을 가져옵니다. 안내: [확장 계약 설계](extension-design.md).",
  "kokotable/table": "앱 코드가 한 import 줄로 쓰는 이름입니다. 표 만들기(`defineColumns` · `useKokoTable`), `KokoProvider` · `KokoTable` · `TableRoot`, 자리에 놓는 부품이 여기 있습니다. 키트 모양은 `KokoProvider`의 `renderer`에 `kokotable/renderers/<키트>`의 렌더러(`muiRenderer` 등)를 넘겨 고릅니다. 안내: [KokoTable props](guides/table-screen.md) · [덮어쓰기와 확장](customization.md) · [테마](theming.md).",
  "kokotable/table/virtual": "행이 많은 표를 가상화해 그리는 표 화면입니다. 안내: [페이지 · 가상화](guides/pagination-virtualization.md).",
  "kokotable/renderers/core": "기본 HTML 표(`HtmlTable`)와 HTML·MUI·shadcn·Tailwind·Mantine이 공유하는 React 훅과 부품 규약입니다. 안내: [기본 HTML과 직접 조립하기](guides/headless.md) · [shadcn/ui 화면](guides/shadcn.md).",
};

/** 참조 글들(`demo-site/docs/api-*.md`) — 이름 하나당 절 하나 */
export function renderApiReferenceFiles(details = collectApiDetails()) {
  return renderApiReference(details, { entries: ENTRIES, notes: ENTRY_NOTES, docsDir: DOCS_DIR });
}

/** 앱 작업에서 시작하는 작은 색인. 이름·링크는 실제 공개 표면으로 검증한다. */
function renderTaskIndex(details, reference) {
  const api = (entry, name, suffix = "") => {
    if (!details.entries[entry]?.some((item) => item.name === name)) throw new Error(`작업별 API에 없는 이름: ${entry}:${name}`);
    return `[\`${name}${suffix}\`](${reference.links.get(`${entry}:${name}`)})`;
  };
  const core = (name, suffix) => api("kokotable", name, suffix);
  const mui = (name) => api("kokotable/table", name);
  const renderer = (name) => api("kokotable/renderers/core", name);
  return [
    "## 작업별 핵심 API", "",
    "앱 화면을 만든다면 하려는 일의 줄에서 시작하세요. 확장 구현, 호환 별칭, 전체 타입은 [진입점별 전체 색인](#진입점별-전체-색인)에 있습니다.", "",
    "| 하려는 일 | 먼저 볼 API | 입력·결과 계약 |",
    "|---|---|---|",
    `| 열을 정의하고 첫 표 그리기 | ${core("defineColumns")} → ${mui("useKokoTable")} → ${mui("KokoTable")} 또는 ${renderer("HtmlTable")} | ${core("KokoColumn")} · ${core("KokoTableOptions")} · ${core("KokoTableInstance")} · ${mui("KokoTableProps")} · ${renderer("HtmlTableProps")} |`,
    `| 같은 선언으로 서버 조회하기 | ${core("useKokoTable")} 의 \`getRows\` | ${core("TableSource")} · ${core("GetRows")} · ${core("GetRowsResult")} · ${core("TableRequest")} · ${core("TableResponse")} |`,
    `| 열 필터와 위쪽 검색 놓기 | ${mui("FilterArea")} · ${mui("SearchField")} · ${mui("SearchBar")} | ${core("TableFilters")} · ${core("FilterVariant")} · ${core("FilterOperator")} |`,
    `| 식 열 추가하기 | ${mui("FormulaColumnSection")} | ${core("TableFormulaColumns")} |`,
    `| 정렬과 페이지 바꾸기 | ${mui("SortControl")} · ${mui("Pagination")} | ${core("SortKey")} · ${core("TableInitial")} |`,
    `| 그룹으로 묶고 원래 행 펼치기 | ${mui("GroupingBar")} · ${mui("GroupingSettingsButton")} | ${core("TableGroup")} · ${core("GroupByEntry")} |`,
    `| 피벗 교차표 만들기 | ${core("usePivot")} → ${mui("PivotTable")} 또는 ${api("kokotable/engine", "runClientPivot")} → ${renderer("HtmlPivot")} | ${core("PivotSpec")} · ${core("PivotResult")} · ${renderer("RendererPivotStyles")} |`,
    `| 선택 행을 파일로 내보내기 | ${mui("ExportButtons")} · ${core("extractTableData")} → ${core("toCsv")} | ${core("TableSelectOption")} · ${core("ExportFormatterDef")} |`,
    `| 셀·행 표시와 편집 설정하기 | ${core("KokoColumn")} · ${mui("TableContent")} | ${core("CellProp")} · ${core("TableEdit")} · ${core("TableRowDetail")} · ${core("TableRowActions")} · ${mui("TableContentProps")} |`,
    `| URL·프리셋·사용자 설정 기억하기 | ${core("usePresets")} · ${mui("PresetBar")} · ${mui("ShareMenu")} | ${core("TableUrlSyncOptions")} · ${core("TableRememberOption")} · ${core("TablePreset")} · ${core("PresetStore")} |`,
    `| HTML과 화면 키트에 같은 스타일과 입력기 적용하기 | ${renderer("RendererProvider")} · ${renderer("defineRenderer")} | ${renderer("RendererStyles")} · ${renderer("RendererComponents")} |`,
    `| 앱 전체 기본값 바꾸기 | ${mui("KokoProvider")} | ${mui("KokoProviderDefaults")} · ${mui("KokoProviderProps")} |`,
    `| 많은 행·열 가상화하기 | ${api("kokotable/table/virtual", "VirtualKokoTable")} | ${api("kokotable/table/virtual", "VirtualKokoTableProps")} · ${api("kokotable/table/virtual", "VirtualTableContentProps")} |`,
    "",
    "렌더러나 팩을 확장한다면 [엔진 전체 참조](api-engine.md)에서 시작하세요. 여러 진입점이 같은 선언을 내보내면 처음 내보내는 진입점의 절로 연결합니다. 그래서 아래 이름 수는 진입점마다 센 것이고, 같은 선언이 여러 진입점에 함께 들어갈 수 있습니다.", "",
  ];
}

/** 문서 'API 목록'(demo-site/docs/api.md) 의 글 — 목록 파일과 같은 이름을 진입점마다 한 줄씩, 이름은 참조 글의 절로 */
export function renderApiDoc(details = collectApiDetails(), reference = renderApiReferenceFiles(details)) {
  const core = new Map((details.entries.kokotable ?? []).map((i) => [i.name, i.file]));
  const lines = [
    "# API 목록",
    "",
    `kokotable이 내보내는 공개 이름을 하려는 일과 진입점으로 찾는 목록입니다. 이름을 누르면 시그니처, 인자, 반환값, 속성이 있는 참조 글로 가고, '안내' 칸은 그 이름을 다루는 안내서 절로 갑니다. 설명 칸은 그 이름의 JSDoc 첫 문장입니다.`,
    "",
    `목록에 있는 이름이 공개 약속입니다. 키트마다 하나씩 있는 렌더러(\`kokotable/renderers/mui\`의 \`muiRenderer\`, \`shadcn\`의 \`shadcnRenderer\`, \`tailwind\`의 \`tailwindRenderer\`, \`mantine\`의 \`mantineRenderer\`)는 목록에 넣지 않았습니다. 이 글은 \`npm run api:surface\`가 코드에서 만듭니다.`,
    "",
    ...renderTaskIndex(details, reference),
    "## 진입점별 전체 색인",
    "",
    "| 진입점 | 이름 수 | 참조 |",
    "|---|---|---|",
    ...ENTRIES.map(({ entry }) => `| [\`${entry}\`](#${entry.replace(/\//g, "")}) | ${details.entries[entry].length} | [${referenceFile(entry)}](${referenceFile(entry)}) |`),
    "",
    "쪽 크기(기본 30) · 필터 거는 때 · 칸 정렬(`cellAlign`) · 쪽 크기 목록(`pageSizeOptions`)은 `KokoProvider`의 `defaults`로 바꿉니다([덮어쓰기와 확장](customization.md)).",
    "",
  ];
  for (const { entry } of ENTRIES) {
    lines.push(`## ${entry}`, "", ENTRY_NOTES[entry] ?? "", "", "| 이름 | 종류 | 설명 | 안내 |", "|---|---|---|---|");
    for (const item of details.entries[entry]) {
      const same = entry !== "kokotable" && core.get(item.name) === item.file && item.file ? "`kokotable`과 같은 선언입니다. " : "";
      const guide = reference.guides.get(item.name) ?? reference.findGuide(item.name);
      const guideCell = guide ? `[${guide.label.replace(/\|/g, "\\|")}](${guide.href})` : "";
      lines.push(`| [\`${item.name}\`](${reference.links.get(`${entry}:${item.name}`)}) | ${item.kind} | ${same}${item.summary} | ${guideCell} |`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

/** 목록 파일을 읽는다 — 없으면 `undefined` */
export function readApiList(list) {
  const file = path.join(API_DIR, list);
  if (!existsSync(file)) return undefined;
  return readFileSync(file, "utf8").split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
}

/** 목록과 실제의 차이 — 늘어난 이름과 빠진 이름 */
export function diffApi(listed, actual) {
  const listedSet = new Set(listed);
  const actualSet = new Set(actual);
  return {
    added: actual.filter((name) => !listedSet.has(name)),
    removed: listed.filter((name) => !actualSet.has(name)),
  };
}

function main() {
  const check = process.argv.includes("--check");
  const details = collectApiDetails();
  const surface = Object.fromEntries(Object.entries(details.entries).map(([entry, items]) => [entry, items.map((i) => i.name)]));
  const reference = renderApiReferenceFiles(details);
  const doc = renderApiDoc(details, reference);
  let failed = false;
  for (const { entry, list } of ENTRIES) {
    const actual = surface[entry];
    if (check) {
      const listed = readApiList(list);
      if (!listed) {
        console.error(`${entry}: tests/api/${list} 가 없음`);
        failed = true;
        continue;
      }
      const { added, removed } = diffApi(listed, actual);
      if (added.length || removed.length) {
        failed = true;
        console.error(`${entry}: 늘어남 ${added.length} · 빠짐 ${removed.length}`);
        for (const name of added) console.error(`  + ${name}`);
        for (const name of removed) console.error(`  - ${name}`);
      }
    } else {
      mkdirSync(API_DIR, { recursive: true });
      writeFileSync(path.join(API_DIR, list), [`# ${entry} ${API_VERSION}`, ...actual].join("\n") + "\n");
      console.log(`${entry}: ${actual.length} → tests/api/${list}`);
    }
  }
  const missing = missingDescriptions(details);
  if (check) {
    if (!existsSync(API_DOC) || readFileSync(API_DOC, "utf8") !== doc) {
      failed = true;
      console.error("demo-site/docs/api.md 가 지금 코드와 다릅니다(이름·종류·설명).");
    }
    for (const [file, text] of Object.entries(reference.files)) {
      const p = path.join(DOCS_DIR, file);
      if (!existsSync(p) || readFileSync(p, "utf8") !== text) {
        failed = true;
        console.error(`demo-site/docs/${file} 가 지금 코드와 다릅니다(시그니처·속성·설명).`);
      }
    }
    if (missing.length) {
      failed = true;
      console.error(`설명(JSDoc)이 빈 공개 이름 ${missing.length}개:`);
      for (const m of missing) console.error(`  ${m.name}  (${m.file})`);
    }
  } else {
    writeFileSync(API_DOC, doc);
    for (const [file, text] of Object.entries(reference.files)) writeFileSync(path.join(DOCS_DIR, file), text);
    console.log(`API 목록 → demo-site/docs/api.md, 참조 → ${Object.keys(reference.files).map((f) => `demo-site/docs/${f}`).join(" · ")}`);
    if (missing.length) console.warn(`설명(JSDoc)이 빈 공개 이름 ${missing.length}개 — npm run api:surface:check 가 막습니다.`);
  }
  if (failed) {
    console.error("공개 이름이 목록과 다릅니다. 의도한 변경이면 npm run api:surface 로 목록을 다시 쓰세요.");
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
