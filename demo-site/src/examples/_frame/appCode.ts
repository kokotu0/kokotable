import { inlineLanding } from "../landing/inlineLanding";
import orderStatusSource from "../_shared/orderStatus.tsx?raw";
import { DEMO_API, type DemoResource, type ExampleFeature, type ExampleMode, type ExampleControl, type ExampleControlValues } from "../_shared/contract";
import { defaultRenderer, type DemoSettings } from "../../siteMode";
import { describeControl, effectiveControls } from "./controls";
import { rowTypeDeclarations } from "./rowTypes";
import pivotSource from "../_shared/orderPivot.tsx?raw";
import lookupSource from "../_shared/lookup.ts?raw";
import sllFeedSource from "../_shared/sllFeed.ts?raw";
import appearance from "./appearance.css?raw";

const ROW_TYPE: Record<DemoResource, string> = {
  orders: "OrderRow", customers: "CustomerRow", products: "ProductRow", order_items: "OrderLineRow",
};

/**
 * 예제 파일 → 앱에 그대로 붙일 코드.
 *
 * 예제 파일은 앱 코드와 같은 컴포넌트지만 자료 자리(`source`)와 컨트롤 값(`opts`)을 틀에서 받고, 틀이 읽는 `meta` · `controls` 를
 * 함께 내보낸다. 여기서 그 틀 몫을 걷어내고 — 컨트롤 값은 지금 고른 값의 글자로, 자료 자리는 지금 모드의 모양
 * (서버: 앱의 조회 함수 `getRows: readOrders`, 클라이언트: 앱이 가진 행 배열 `rows`)으로 — 키트 Provider 로 감싼
 * 페이지 컴포넌트(`OrdersPage`)를 붙인다.
 *
 * 예제 파일의 꼴이 약속(`_shared/contract.ts`)과 달라 걷어내지 못한 `source` · `opts` 가 남으면 `null` — 틀은 원본을 보인다.
 */
export function toAppCode(
  source: string,
  mode: ExampleMode,
  resource: DemoResource,
  features: ExampleFeature[] = [],
  picked: { values: ExampleControlValues; controls?: ExampleControl[] } = { values: {} },
  display: Pick<DemoSettings, "renderer" | "density"> & Partial<Pick<DemoSettings, "spacing" | "striped" | "lines" | "searchMode" | "batchSize">> & { api: string } = { api: DEMO_API, renderer: defaultRenderer, density: undefined },
): string | null {
  const { searchMode = "auto", batchSize = "page" } = display;
  const values = effectiveControls(picked.controls, { ...picked.values, searchMode }, { mode, searchMode });
  let code = inlineLanding(source).replace(/\r\n/g, "\n");
  const local = mode === "client" && /^ {2}local: true,/m.test(source);
  const kit = "kokotable/table";
  const rendererName = display.renderer + "Renderer";

  // 공유 부품 — 앱 코드에는 그 소스를 그대로 싣는다(사이트 설정 import 는 뺀다)
  code = code.replace(/^import \{ ([^}]+) \} from "\.\.\/_shared\/orderStatus";\n/m, (_all, names: string) => {
    let shared = orderStatusSource.replace(/^import .* from "(?:\.\.\/\.\.\/siteMode|\.\/contract)";\n/gm, "")
      .replace("const { renderer } = useDemoSettings();", `const renderer = String("${display.renderer}");`);
    // 상태 칩만 쓰면 주문 화면(알림 · 오류 화면) 몫은 싣지 않는다
    if (!/\bOrderScreen\b/.test(names)) {
      shared = shared.slice(0, shared.indexOf("// 다른 조건으로 요청한 쿼리가 실패하면"))
        .replace(/^import \{[^}]*\} from "react";\n/m, "").replace(/^import [^\n]* from "kokotable\/table";\n/m, "");
    }
    return `${shared.trimEnd()}\n\n`;
  });
  code = code.replace('import { Button } from "../_shared/inputs";\n', "")
    .replaceAll('<Button size="small"', '<button type="button"').replaceAll("</Button>", "</button>");

  // 0. 표 위 컨트롤 — 선언은 틀 몫이라 걷고, `opts.<key>` 자리를 지금 고른 값의 글자로 바꾼 뒤 갈래를 접는다
  code = code.replace(/export const controls: ExampleControl\[\] = \[[\s\S]*?\n\];\n\n?/, "");
  code = code.replace(/^export \{ filterControls as controls \} from "\.\.\/_shared\/contract";\n/m, "");
  code = code.replace(/(?<![\w.])opts\.(\w+)\b|(?<![\w.])opts\["([^"]+)"\]/g, (all, a?: string, b?: string) => {
    const key = (a ?? b)!;
    return Object.hasOwn(values, key) ? `${INLINED}${JSON.stringify(values[key])}${INLINED}` : all;
  });
  code = foldLiteralBranches(code);

  // 예제의 앱 기본값(`export const defaults = (opts) => ({ debounceMs: 400 });`) — 아래 키트 Provider 의 defaults 에 싣는다
  let appDefaults: string | undefined;
  code = code.replace(/^(?:\/\/[^\n]*\n)?export const defaults(?:: [^=\n]+)? = \(?\w*\)? => \(\{ ([^\n]*) \}\);\n\n?/m, (_all, entries: string) => {
    appDefaults = entries;
    return "";
  });

  // 1. 틀이 읽는 meta · 틀의 프리셋 막대에만 앞세우는 예시 프리셋
  code = code.replace(/export const meta: ExampleMeta = \{[\s\S]*?\n\};\n\n?/, "");
  code = code.replace(/(?:\/\/ 미리 만든 프리셋[^\n]*\n)?(?:const path = [^\n]*\n)?export const presets: ExamplePreset\[\] = \[[\s\S]*?\n\];\n\n?/, "");

  // 2. 약속 파일 import → 행 타입만 앱의 타입 파일에서
  const FRAME_NAMES = new Set(["ExampleFile", "ExampleProps", "ExampleMeta", "ExampleControl", "ExampleControlValues", "ExampleChoice", "ExamplePreset"]);
  let usesDemoApi = false;
  let rowTypes: string[] = [];
  code = code.replace(/^import (?:type )?\{([^}]*)\} from "\.\.\/_shared\/contract";\n/m, (_all, names: string) => {
    const list = names.split(",").map((n) => n.trim().replace(/^type\s+/, "")).filter(Boolean);
    usesDemoApi = list.includes("DEMO_API");
    // `readOrders` 같은 조회는 아래에서 앱의 fetch 함수로 적는다
    rowTypes = list.filter((n) => n !== "DEMO_API" && !FRAME_NAMES.has(n) && !/^read[A-Z]/.test(n));
    return "";
  });
  if (code.includes('import { lookup } from "../_shared/lookup";')) {
    usesDemoApi = true;
    rowTypes.push("DemoLookupParams", "DemoLookupPath", "DemoLookups");
    code = code.replace('import { lookup } from "../_shared/lookup";', lookupSource.replace(/^import [^\n]+\n/, "").trim());
  }
  // 바깥 자료 노드(SLL) — 앱 코드에는 노드 파일을 그대로 붙인다
  const sllImport = /^import \{ [^}]+ \} from "\.\.\/_shared\/sllFeed";\n/m;
  if (sllImport.test(code)) {
    const at = code.search(/^const columns = /m);
    const body = sllFeedSource.trim();
    code = code.replace(sllImport, "");
    code = at >= 0 ? `${code.slice(0, code.search(/^const columns = /m))}${body}\n\n${code.slice(code.search(/^const columns = /m))}` : `${code}\n${body}\n`;
  }
  const pivotImport = /^import \{ [^}]+ \} from "\.\.\/_shared\/orderPivot";\n/m;
  if (pivotImport.test(code)) {
    usesDemoApi = true;
    code = code.replace(pivotImport, "");
    // 교차표 부품은 열 선언 앞에 — 표 컴포넌트가 쓴다. 부품의 import 는 아래 '머리 import' 가 모은다
    const pivotImports = [...pivotSource.matchAll(/^import (type )?\{([^}]*)\} from "([^".][^"]*)";$/gm)];
    // 사이트의 요청 기록(fetchMeasured) · 데모 서버 깨우기(retryWake) 대신 그냥 fetch
    const body = pivotSource.replace(/^import [^\n]+\n/gm, "").replace(/^export /gm, "")
      .replace("// 데모 서버가 깨는 중이면 다시 보낸다\n", "")
      .replace("retryWake(async () => (await fetchMeasured<ServerPivotLongResponse>(", "(await fetch(")
      .replace("})).body, signal);", "})).json();")
      .trim();
    const at = code.search(/^const columns = /m);
    code = at >= 0 ? `${code.slice(0, at)}${body}\n\n${code.slice(at)}` : `${code}\n${body}\n`;
    for (const [, allTypes, names, from] of pivotImports) {
      const list = names!.split(",").map((n) => n.trim()).filter(Boolean).map((n) => (allTypes && !n.startsWith("type ") ? `type ${n}` : n));
      code = `import { ${list.join(", ")} } from "${from}";\n${code}`;
    }
    code = mergeImports(code);
  }

  // 3. 화면 컴포넌트 — 자료 자리를 지금 모드의 모양으로
  // 꼴: `export default function Orders({ source, opts }: ExampleProps<OrderRow>) {` — 예제 안의 행만 쓰면 `{ opts }` 이거나 props 가 없다
  const head = /^export default function \w+\((?:\{ (?:source(?:, opts)?|opts) \}: ExampleProps<\w+>)?\) \{$/m;
  if (!head.test(code)) return null;
  // 주문을 품목으로 펼치는 예제처럼 앱이 받는 행과 표에 그릴 행이 다를 수 있다.
  const inputType = ROW_TYPE[resource];
  // `order_items` → `orderItems` — 앱 코드의 컴포넌트 이름
  const base = resource.replace(/_(\w)/g, (_m, c: string) => c.toUpperCase());
  const Base = `${base[0]!.toUpperCase()}${base.slice(1)}`;
  const tableName = `${Base}Table`;
  const pageName = `${Base}Page`;
  const withRows = mode === "client" && !local;
  // 행을 손봐 넘기는 예제(`const orders = source.rows;`)는 앱이 넘긴 배열을 그 이름으로 받는다
  const rowsName = withRows ? /^ {2}(?:\/\/[^\n]*\n {2})?const (\w+) = source\.rows;\n/m.exec(code) : null;
  if (rowsName) code = code.replace(rowsName[0], "");
  const props = withRows ? `{ rows${rowsName ? `: ${rowsName[1]}` : ""} }: { rows: ${inputType}[] | undefined }` : "";
  code = code.replace(head, `function ${tableName}(${props}) {`);
  // 응답을 손보는 예제(`withSaved(readOrders)`)는 조회 함수를 받는다 — 그 함수를 앱 코드에 적는다
  const reader = `read${Base}`;
  // 서버 모드의 자료 자리는 앱의 조회 함수 — 함수 본문은 아래 '머리' 에 fetch 로 적는다(앱은 axios · SDK 로 바꾼다)
  const wrapsServer = mode === "server" && (/^ {4}\.\.\.source,$/m.test(code) || new RegExp(`\\b${reader}\\b`).test(code));
  const apply = searchMode === "auto" && !/^ {4}apply: /m.test(code) ? `\n    apply: "instant",` : "";
  // 필터 적용은 화면의 첫 표에만 — 뒤의 표(칸 목록 같은)는 조건 칸이 없다
  let first = true;
  code = code.replace(/^( {4})\.\.\.source,$/gm, (_all, indent: string) => {
    const line = `${indent}${mode === "server" ? `getRows: ${reader}` : "rows"},${first ? apply : ""}`;
    first = false;
    return line;
  });
  // 자료 자리를 넘겨받는 작은 컴포넌트(누른 칸의 주문 목록 같은) — 서버는 조회 함수를 그대로 쓰고, 클라이언트는 행을 넘긴다
  code = code
    .replace(/ source=\{source\}/g, withRows ? " rows={rows}" : "")
    .replace(/^( {2})source: ExampleProps<\w+>\["source"\];\n/gm, withRows ? `$1rows: ${inputType}[] | undefined;\n` : "")
    .replace(/^(function \w+\(\{ )source, /gm, withRows ? "$1rows, " : "$1");
  // 자료 자리를 쓰지 않는 표(예제 안의 행 · 손본 행)는 필터 적용만 맨 앞에 적는다
  if (apply && !/^ {4}apply: /m.test(code)) code = code.replace(/^( {2}const table = useKokoTable\(\{)$/m, `$1${apply}`);

  // 4. 예제와 같은 자리 — 프리셋은 표 도구 모음 왼쪽, 공유는 표 위
  const presets = features.includes("presets") && values.presets !== false && values.grouping !== false;
  const share = /^ {4}urlSync: /m.test(code);
  if (presets) {
    code = code.replace(/^( {2}const table = useKokoTable\(\{[\s\S]*?\n {2}\}\);\n)/m, (all) =>
      `${all}  const presets = usePresets({ table, store: presetStore });\n`);
    code = code.replace(/^( {2}return <(?:KokoTable|OrderScreen) table=\{table\})/m,
      '$1 toolbarLeft={<>프리셋<PresetBar presets={presets} scopes={["user"]} /></>}');
  }
  if (share) {
    code = code.replace(/^( {2}return )(<(?:KokoTable|OrderScreen) table=\{table\}[^\n]*\/>);$/m, (_all, ret: string, table: string) =>
      `${ret}(\n    <>\n      {table.urlSync && <ShareMenu table={table} variant="button" />}\n      ${table}\n    </>\n  );`);
  }

  // 틀이 넘긴다는 설명 주석은 앱 코드에서 뜻이 없다
  code = code.replace(/^[ \t]*\/\/[^\n]*\b(?:source|opts)\b[^\n]*\n/gm, "");
  if (/\.\.\.source\b|\bsource\.rows\b|(?<![\w.])opts\b|ExampleProps/.test(code)) return null;

  // 5. 머리 import · 앱의 백엔드 주소 · 페이지 — 예제가 이미 가져온 이름은 다시 쓰지 않는다
  const imported = new Set([...code.matchAll(/^import [^\n]*\{([^}]*)\}[^\n]*\n/gm)]
    .flatMap((m) => m[1]!.split(",").map((n) => n.trim().replace(/^type\s+/, ""))));
  const need = (names: Array<[string, boolean]>, from: string): string | null => {
    const left = names.filter(([n]) => !imported.has(n));
    if (left.length === 0) return null;
    for (const [name] of left) imported.add(name);
    // 같은 모듈의 값 import 가 이미 있으면 그 줄에 더한다
    const line = new RegExp(`^import \\{([^}]*)\\} from "${from.replace(/\//g, "\\/")}";$`, "m");
    if (line.test(code)) {
      code = code.replace(line, (_all, names: string) =>
        `import { ${[...names.split(",").map((n) => n.trim()).filter(Boolean), ...left.map(([n, t]) => (t ? `type ${n}` : n))].join(", ")} } from "${from}";`);
      return null;
    }
    const allTypes = left.every(([, t]) => t);
    const list = left.map(([n, t]) => (t && !allTypes ? `type ${n}` : n)).join(", ");
    return `import ${allTypes ? "type " : ""}{ ${list} } from "${from}";`;
  };
  const imports: Array<string | null> = [];
  if (presets) imports.push(need([["createLocalStoragePresetStore", false], ["usePresets", false]], "kokotable"));
  const toolNames: Array<[string, boolean]> = [...(presets ? [["PresetBar", false] as [string, boolean]] : []), ...(share ? [["ShareMenu", false] as [string, boolean]] : [])];
  imports.push(need([...toolNames, ["KokoProvider", false], ...(wrapsServer ? [["TableRequest", true], ["TableResponse", true]] as Array<[string, boolean]> : [])], kit));
  // 키트 모양은 렌더러가 정한다 — 앱에서는 보통 뿌리에 한 번 둔다
  imports.push(need([[rendererName, false]], "kokotable/renderers/" + display.renderer));

  code = code.replace(/\bDEMO_API\b/g, "API");
  const lastImport = [...code.matchAll(/^import [^;]*;\n/gm)].at(-1);
  const at = lastImport ? lastImport.index! + lastImport[0].length : 0;
  const http = usesDemoApi || mode === "server"
    ? "// 앱의 백엔드 주소 — 여기서는 문서의 데모 백엔드\n" +
      `const API = ${JSON.stringify(display.api)};\n`
    : "";
  const types = rowTypes.length
    ? `\n// 행 타입 — 백엔드 응답 모양과 같은 TypeScript. 앱에서는 types.ts 로 떼어 두면 된다\n${rowTypeDeclarations(rowTypes)}\n`
    : "";
  const readFn = wrapsServer
    ? `\n// 조회 함수 — POST 로 TableRequest 를 보내고 TableResponse 를 받는다. axios · 생성된 SDK 를 쓰면 그것으로 바꾼다\n` +
      `const ${reader} = async (request: TableRequest, { signal }: { signal: AbortSignal }): Promise<TableResponse<${inputType}>> => {\n` +
      `  const response = await fetch(\`\${API}/${resource}/query\`, {\n` +
      `    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request), signal,\n` +
      `  });\n  if (!response.ok) throw new Error(\`HTTP \${response.status}\`);\n  return response.json();\n};\n`
    : "";
  code = `${code.slice(0, at)}${imports.filter(Boolean).join("\n")}\n${types}${http ? `\n${http}` : ""}${readFn}${code.slice(at)}`;

  // 앱 기본값 — 데모 설정의 밀도 · 그룹 더 보기 크기를 Provider 한 곳에
  const defaults = [
    display.density ? `density: "${display.density}"` : null,
    batchSize !== "page" ? `groupBatchSize: ${batchSize}` : null,
    appDefaults,
  ].filter(Boolean);
  const providerProps = `renderer={${rendererName}}${defaults.length ? ` defaults={{ ${defaults.join(", ")} }}` : ""}`;
  const provider = `<KokoProvider ${providerProps}><${tableName}${withRows ? " rows={rows}" : ""} /></KokoProvider>`;
  const { spacing, striped, lines } = display;
  const styled = spacing !== undefined || striped !== undefined || lines !== undefined;
  const render = styled
    ? `(\n    <div className="koko-demo" data-spacing="${spacing ?? ""}" data-striped={${striped}}${lines ? ` data-lines="${lines}"` : ""}>\n` +
      `      <style>{\`\n${appearance.trim()}\n\`}</style>\n      ${provider}\n    </div>\n  )`
    : provider;
  const storeLine = presets ? `\n// 이 브라우저의 localStorage 에 쌓는 프리셋 저장소\nconst presetStore = createLocalStoragePresetStore("my-app:presets");\n` : "";
  const note = mode === "server"
    ? "// 화면 — 키트(renderer)는 보통 앱 뿌리에 한 번 둔다. 서버 조회는 표가 직접 관리한다"
    : local
      ? "// 화면 — 키트(renderer)는 보통 앱 뿌리에 한 번 둔다"
      : `// 화면 — rows 는 앱이 받아 둔 배열(데모는 GET ${display.api}/${resource}/all 한 번), 받는 중이면 undefined. 키트(renderer)는 보통 앱 뿌리에 한 번 둔다`;
  const page = `${storeLine}
${note}
export function ${pageName}(${withRows ? `{ rows }: { rows: ${inputType}[] | undefined }` : ""}) {
  return ${render};
}
`;
  const chosen = (picked.controls ?? [])
    .filter((c) => (c.when?.(values, { mode, searchMode }) ?? true) && !c.disabled?.(values, { mode, searchMode }))
    .map((c) => `${c.label} ${describeControl(c, values[c.key])}`).join(" · ");
  const comment = chosen ? `// 표 위 컨트롤: ${chosen} — 아래 선언의 값이 지금 고른 값이다\n` : "";
  const install = `// 설치와 테마는 ${display.renderer} 안내서의 소개 및 설치 참고 (kokotable@1.11.0)\n`;
  return `${comment}${install}${code.replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "\n")}${page}`;
}

/** 같은 모듈의 `import { … }` 줄을 하나로 — 값으로도 가져온 이름은 `type` 표시를 뗀다 */
function mergeImports(code: string): string {
  const modules = new Map<string, Set<string>>();
  const rest = code.replace(/^import (type )?\{([^}]*)\} from "([^"]+)";\n/gm, (_all, allTypes: string | undefined, names: string, from: string) => {
    const set = modules.get(from) ?? new Set<string>();
    for (const n of names.split(",").map((s) => s.trim()).filter(Boolean)) set.add(allTypes && !n.startsWith("type ") ? `type ${n}` : n);
    modules.set(from, set);
    return "";
  });
  const lines = [...modules].map(([from, names]) => {
    const list = [...names].filter((n) => !(n.startsWith("type ") && names.has(n.slice(5))));
    const allTypes = list.every((n) => n.startsWith("type "));
    return allTypes
      ? `import type { ${list.map((n) => n.slice(5)).join(", ")} } from "${from}";`
      : `import { ${list.join(", ")} } from "${from}";`;
  });
  return `${lines.join("\n")}\n${rest.replace(/^\n+/, "")}`;
}

/** 여러 줄 갈래를 놓일 자리의 들여쓰기에 맞춘다 — 갈래의 마지막 줄(닫는 괄호)이 그 줄의 들여쓰기에 오게 */
function reindent(branch: string, linePrefix: string): string {
  const lines = branch.split("\n");
  if (lines.length < 2) return branch;
  const target = /^\s*/.exec(linePrefix)![0].length;
  const last = /^\s*/.exec(lines.at(-1)!)![0].length;
  const shift = target - last;
  return lines
    .map((line, i) => {
      if (i === 0 || shift === 0) return line;
      return shift > 0 ? " ".repeat(shift) + line : line.replace(new RegExp(`^ {0,${-shift}}`), "");
    })
    .join("\n");
}

/** 바꿔 넣은 컨트롤 값의 앞뒤 표시 — 접기가 그 값에서 나온 갈래만 접게 한다(코드에 나오지 않는 사용자 영역 글자) */
const INLINED = "\uE000";

/** 따옴표 글자나 숫자 글을 값으로 */
function literal(text: string): string | number {
  return /^["']/.test(text) ? text.slice(1, -1) : Number(text);
}

/**
 * `true ? A : B` · `false ? A : B` 를 고른 갈래로, `true && X` 를 `X` 로 접는다 — 옵션 값을 글자로 바꾸고 나면 남는 꼴.
 * 갈래는 괄호 · 따옴표 깊이를 세어 자른다(쉼표 · 세미콜론 · 닫는 괄호 · 줄 끝에서 끝난다).
 */
function foldLiteralBranches(code: string): string {
  // 바꿔 넣은 컨트롤 값만 표시(M)로 감싸 접는다 — 예제가 본디 쓴 `index % 2 === 0 ? …` 같은 식은 건드리지 않는다
  const M = INLINED;
  const LIT = String.raw`("[^"\n]*"|'[^'\n]*'|-?\d+(?:\.\d+)?)`;
  // 1. 바꿔 넣은 값과 글자 · 숫자의 견줌(`"cards" === "table"`) → 표시된 true / false. 앞이 산술이면(`x + 값 === 1`) 접지 않는다
  const cmp = (a: string, op: string, b: string) => {
    const same = JSON.stringify(literal(a)) === JSON.stringify(literal(b));
    return `${M}${String(op === "===" ? same : !same)}${M}`;
  };
  code = code.replace(new RegExp(String.raw`(?<![-+*/%]\s*)${M}${LIT}${M} (===|!==) ${LIT}(?!\s*[-+*/%.\w(\[])`, "g"), (_all, a: string, op: string, b: string) => cmp(a, op, b));
  code = code.replace(new RegExp(String.raw`(?<![-+*/%]\s*)${LIT} (===|!==) ${M}${LIT}${M}(?!\s*[-+*/%.\w(\[])`, "g"), (_all, a: string, op: string, b: string) => cmp(a, op, b));

  // 조건 자리의 글자 · 숫자 값(`"" ? a : b` · `"x" && a`)은 참 거짓으로
  code = code.replace(new RegExp(String.raw`${M}${LIT}${M}(?=\s*(?:\?(?![.?])|&&))`, "g"), (_all, v: string) => `${M}${String(Boolean(literal(v)))}${M}`);
  code = code.replace(new RegExp(String.raw`!${M}${LIT}${M}`, "g"), (_all, v: string) => `${M}${String(!literal(v))}${M}`);
  // `!값` → 반대 표시 값 — `!opts.x && <A />` 꼴
  code = code.replace(new RegExp(String.raw`!${M}(true|false)${M}`, "g"), (_all, v: string) => `${M}${v === "true" ? "false" : "true"}${M}`);

  const OPEN = "([{";
  const CLOSE = ")]}";
  /**
   * `from` 부터 깊이 0 에서 끝나는 곳 — `stops` 의 글자, 깊이를 닫는 괄호, (`lowPrec` 이면) `||` · `??` · `?`.
   * 갈래 안에 또 삼항이 있으면(`nested`) -1. 주석은 건너뛰고, 한 줄 안에서 닫히지 않는 따옴표(JSX 글의 `'`)는 글자로 본다.
   */
  const scan = (from: number, stops: string, opts: { nested?: boolean; lowPrec?: boolean } = {}): number => {
    let depth = 0;
    for (let i = from; i < code.length; i++) {
      const c = code[i]!;
      if (c === "/" && code[i + 1] === "/") {
        const nl = code.indexOf("\n", i);
        if (nl < 0) return code.length;
        if (depth === 0 && stops.includes("\n")) return nl;
        i = nl - 1;
        continue;
      }
      if (c === "/" && code[i + 1] === "*") {
        const close = code.indexOf("*/", i + 2);
        if (close < 0) return -1;
        i = close + 1;
        continue;
      }
      if (c === '"' || c === "'" || c === "`") {
        let j = i + 1;
        for (; j < code.length; j++) {
          if (code[j] === "\\") j++;
          else if (code[j] === c) break;
          else if (code[j] === "\n" && c !== "`") break;
        }
        if (code[j] === c) i = j;
        continue;
      }
      if (OPEN.includes(c)) depth++;
      else if (CLOSE.includes(c)) {
        if (depth === 0) return i;
        depth--;
      } else if (depth === 0 && stops.includes(c)) return i;
      else if (depth === 0 && opts.lowPrec && ((c === "|" && code[i + 1] === "|") || (c === "?" && code[i + 1] === "?") || (c === "?" && code[i + 1] !== "."))) return i;
      else if (depth === 0 && opts.nested && c === "?" && code[i + 1] !== "." && code[i + 1] !== "?") return -1;
    }
    return code.length;
  };
  /** 접지 못한 자리는 표시를 떼어 다시 집지 않는다 — 뒤의 자리는 계속 접는다 */
  const giveUp = (at: number, len: number) => {
    code = `${code.slice(0, at)}${code.slice(at, at + len).split(M).join("")}${code.slice(at + len)}`;
  };
  const TERNARY = new RegExp(String.raw`${M}(true|false)${M}\s*\?\s+`);
  const AND = new RegExp(String.raw`${M}(true|false)${M}\s*&&\s+`);
  for (let guard = 0; guard < 500; guard++) {
    const m = TERNARY.exec(code);
    const and = AND.exec(code);
    if (m && (!and || m.index < and.index)) {
      const aStart = m.index + m[0].length;
      const colon = scan(aStart, ":", { nested: true });
      if (colon < 0 || code[colon] !== ":") {
        giveUp(m.index, m[0].length);
        continue;
      }
      const bStart = colon + 1;
      const bEnd = scan(bStart, ",;\n", { nested: true });
      if (bEnd < 0) {
        giveUp(m.index, m[0].length);
        continue;
      }
      let pick = m[1] === "true" ? code.slice(aStart, colon).trim() : code.slice(bStart, bEnd).trim();
      // 닫는 괄호 앞 빈칸(`{ a: x ? 1 : 2 }`)은 남긴다
      const trail = /[ \t]*$/.exec(code.slice(bStart, bEnd))![0];
      pick = reindent(pick, code.slice(code.lastIndexOf("\n", m.index) + 1, m.index));
      // 접어서 값이 없어진 자리 — 아래에서 그 옵션 · props 를 치운다
      if (pick === "undefined") pick = `${M}undefined${M}`;
      // 화살표 함수가 곧바로 돌려주는 객체는 괄호로 — 없으면 블록으로 읽힌다
      if (pick.startsWith("{") && /=>\s*$/.test(code.slice(0, m.index))) pick = `(${pick})`;
      code = `${code.slice(0, m.index)}${pick}${trail}${code.slice(bEnd)}`;
    } else if (and) {
      const xStart = and.index + and[0].length;
      // `a && b || c` · `a && b ? x : y` 에서 && 는 || · ? 보다 먼저 묶인다 — 그 앞에서 끊는다
      const xEnd = scan(xStart, ",;\n", { lowPrec: true });
      if (xEnd < 0) {
        giveUp(and.index, and[0].length);
        continue;
      }
      // 거짓이면 값이 없는 것 — 옵션 · props 자리는 아래에서 줄째 치운다
      const tail = code.slice(xEnd);
      // 뒤에 `?` · `||` 가 이어지면 거짓으로 남겨 그 갈래도 접는다
      const value = and[1] === "true" ? code.slice(xStart, xEnd).trim() : `${M}${/^\s*[|?]/.test(tail) ? "false" : "undefined"}${M}`;
      const trail = /[ \t]*$/.exec(code.slice(xStart, xEnd))![0];
      code = `${code.slice(0, and.index)}${value}${/^[|?]/.test(tail) ? " " : trail}${tail}`;
    } else break;
  }
  // 접어서 값이 없어진 옵션 · props — 예제가 본디 적은 `x: undefined` 는 두고
  const U = `${M}undefined${M}`;
  code = code.replace(new RegExp(String.raw`\n[ \t]*[\w"]+: ${U},(?=\n)`, "g"), "")
    .replace(new RegExp(String.raw` \w+=\{${U}\}`, "g"), "")
    .replace(new RegExp(String.raw`\n[ \t]*\{${U}\}`, "g"), "")
    .replace(new RegExp(String.raw`, [\w"]+: ${U}(?= \})`, "g"), "")
    .replace(new RegExp(String.raw`\{ [\w"]+: ${U}, `, "g"), "{ ")
    .replace(new RegExp(String.raw`\n[ \t]*\.\.\.\(?${U}\)?,`, "g"), "").replace(new RegExp(String.raw`\.\.\.\(?${U}\)?,?\s?`, "g"), "");
  code = code.split(M).join("");
  // 글자 값만 끼운 템플릿(`-${"amount"}`)은 글자 하나로
  for (let i = 0; i < 20; i++) {
    const next = code.replace(/`([^`$\\\n]*)\$\{("[^"\\\n]*")\}([^`$\\\n]*)`/g, (_all, a: string, v: string, b: string) => JSON.stringify(a + JSON.parse(v) + b));
    if (next === code) break;
    code = next;
  }
  // 접고 나면 남는 빈 펼침 `...{}` 과 JSX 의 `{false}` 를 치운다
  code = code.replace(/\n[ \t]*\.\.\.\{\},/g, "").replace(/\.\.\.\{\},?\s?/g, "").replace(/\n[ \t]*\{false\}/g, "")
    .replace(/\n[ \t]*\.\.\.\(?false\)?,/g, "").replace(/\.\.\.\(?false\)?,?\s?/g, "")
    // 이름과 같은 값(`columns: columns`)
    .replace(/^([ \t]+)(\w+): \2,$/gm, "$1$2,")
    // JSX 의 글자 값은 따옴표로
    .replace(/(\s\w+)=\{"([^"\\{}\n]*)"\}/g, '$1="$2"');
  return unwrapJsx(hoistColumns(code));
}

/** `i` 의 여는 괄호와 짝인 닫는 괄호 자리 — 글자 · 템플릿 안은 건너뛴다. 못 찾으면 -1 */
function closingOf(code: string, i: number): number {
  let depth = 0;
  for (let k = i; k < code.length; k++) {
    const c = code[k]!;
    if (c === '"' || c === "'" || c === "`") {
      for (k++; k < code.length && code[k] !== c; k++) if (code[k] === "\\") k++;
      continue;
    }
    if (c === "(" || c === "[" || c === "{") depth++;
    else if ((c === ")" || c === "]" || c === "}") && --depth === 0) return k;
  }
  return -1;
}

/**
 * 컨트롤 값을 끼우고 나면 열 메모의 의존성이 글자뿐이다(`useMemo(() => defineColumns(…), ["between"])`) —
 * 앱 코드에서는 모듈 상수로 올린다(`const columns = defineColumns(…)`).
 */
function hoistColumns(code: string): string {
  const start = /^ {2}const columns = useMemo\(\(\) => defineColumns/m.exec(code);
  if (!start) return code;
  const open = code.indexOf("(", start.index + "  const columns = useMemo(".length - 1);
  const close = closingOf(code, open);
  const tail = close < 0 ? null : /^;\n/.exec(code.slice(close + 1));
  if (!tail) return code;
  const inner = code.slice(open + 1, close);   // () => defineColumns…(…), [deps]
  const comma = inner.lastIndexOf(", [");
  const deps = comma < 0 ? "" : inner.slice(comma + 3, -1);
  // 의존성에 이름이 남았으면(앱 상태 등) 메모 그대로 둔다
  if (comma < 0 || /[A-Za-z_$]/.test(deps.replace(/"(?:[^"\\]|\\.)*"|\btrue\b|\bfalse\b|\bnull\b/g, ""))) return code;
  const expr = inner.slice("() => ".length, comma).split("\n").map((line, i) => (i && line.startsWith("  ") ? line.slice(2) : line)).join("\n");
  let next = code.slice(0, start.index) + code.slice(close + 1 + tail[0].length);
  const fn = Math.max(next.lastIndexOf("\nfunction ", start.index), next.lastIndexOf("\nexport default function ", start.index));
  if (fn < 0) return code;
  next = `${next.slice(0, fn + 1)}const columns = ${expr};\n\n${next.slice(fn + 1)}`;
  if (!/\buseMemo\(/.test(next)) {
    next = next.replace(/^import \{ useMemo \} from "react";\n/m, "")
      .replace(/^(import \{[^}]*?)\buseMemo, ([^}]*\} from "react";)$/m, "$1$2")
      .replace(/^(import \{[^}]*?), useMemo( \} from "react";)$/m, "$1$2");
  }
  return next;
}

/** JSX 자식 자리의 `{<A … />}` 처럼 요소 하나만 감싼 중괄호를 벗긴다 — 갈래를 접고 나면 남는 꼴 */
function unwrapJsx(code: string): string {
  let out = "";
  let from = 0;
  for (const m of code.matchAll(/(?<=[>\n]\s*)\{(?=<[A-Za-z])/g)) {
    if (m.index < from) continue;
    let depth = 0;
    let end = -1;
    for (let i = m.index; i < code.length; i++) {
      const c = code[i];
      if (c === "{") depth++;
      else if (c === "}" && --depth === 0) { end = i; break; }
    }
    if (end < 0) break;
    const inner = code.slice(m.index + 1, end).trim();
    // 요소 하나(`<A … />` 이거나 `<A>…</A>`)일 때만 — `{a && <B />}` 같은 식은 두고
    const tag = /^<([A-Za-z][\w.]*)/.exec(inner)?.[1];
    const single = tag && (inner.endsWith("/>") || inner.endsWith(`</${tag}>`)) && !/\/>\s*<|<\/[\w.]+>\s*</.test(inner.replace(/\{[^{}]*\}/g, ""));
    if (!single) continue;
    out += code.slice(from, m.index) + inner;
    from = end + 1;
  }
  return out + code.slice(from);
}
