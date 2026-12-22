import { demoKits } from "../../scripts/renderers.mjs";
import { assert, beforeAll, expect, it } from "vitest";
import ts from "typescript";
import { compilerOptions } from "../../tsconfig.json";
import { compilerOptions as siteOptions } from "../../demo-site/tsconfig.json";
import { toAppCode } from "../../demo-site/src/examples/_frame/appCode";
import { copyCode, configFor, declaredCode, titles, type Resource } from "../../demo-site/src/examples/real/config";
import analysis from "../../demo-site/src/examples/real/Analysis.tsx?raw";
import { ownCode, sample } from "../../demo-site/src/examples/quick/ownData";
import { initialControls } from "../../demo-site/src/examples/_frame/controls";
import { DEMO_API, type ExampleControl, type ExampleFile } from "../../demo-site/src/examples/_shared/contract";
import type { DemoSearchMode } from "../../demo-site/src/siteMode";

const modules = import.meta.glob<ExampleFile>("../../demo-site/src/examples/*/*.example.tsx", { eager: true });
const sources = import.meta.glob<string>("../../demo-site/src/examples/*/*.example.tsx", { eager: true, query: "?raw", import: "default" });

const files = new Map<string, string>();
const examples = Object.entries(modules).filter(([path]) => !path.endsWith("/quick/own-data.example.tsx")).map(([path, mod]) => ({
  name: path.split("/examples/")[1]!.replace(".example.tsx", "").replace("/", "-"),
  source: sources[path]!,
  mod,
  paths: [] as string[],
}));
const { options } = ts.convertCompilerOptionsFromJson({ ...compilerOptions, paths: siteOptions.paths }, process.cwd());
const host = ts.createCompilerHost(options);
host.fileExists = (path) => files.has(path) || ts.sys.fileExists(path);
host.readFile = (path) => files.get(path) ?? ts.sys.readFile(path);
host.resolveModuleNames = (names, from) => names.map((name) => {
  if (/-(shadcn|mantine|tailwind)\.tsx$/.test(from) && (name.startsWith("@mui/") || name.startsWith("kokotable/mui"))) return undefined;
  return ts.resolveModuleName(name, from, options, host).resolvedModule;
});
let program: ts.Program;

const practiceFiles: string[] = [];
const ownFiles: string[] = [];
const alternatives = (c: ExampleControl) => (
  c.kind === "switch" ? [!c.default] : c.kind === "number" ? [c.min, c.max] : c.choices.map((v) => v.value)
).filter((value) => value !== c.default);

beforeAll(() => {
  for (const name of Object.keys(titles) as Resource[]) {
    for (const renderer of demoKits) {
      for (const client of [true, false]) {
        const path = ts.sys.resolvePath(`practice-${name}-${client}-${renderer}.tsx`);
        const config = configFor(name, client, client ? "/sample.json" : DEMO_API + "/" + name, "auto");
        files.set(path, declaredCode(name, client, config.url, renderer) ?? copyCode(analysis, config, renderer));
        practiceFiles.push(path);
      }
    }
  }
  for (const mode of ["auto", "button"] as const) {
    for (const renderer of demoKits) {
      const file = ts.sys.resolvePath(`own-data-${mode}-${renderer}.tsx`);
      const rows = mode === "auto" ? [] : [...sample.rows, { order_no: "한글<>&\n\"\\", amount: 1000 }];
      const own = ownCode({ ...sample, rows }, renderer, mode, { density: "spacious", spacing: "wide", striped: true, appearance: ".koko-demo {}" });
      assert.include(own, 'density: "spacious"');
      assert.include(own, 'data-spacing="wide" data-striped={true}');
      // 필터 적용 기본은 '검색' 단추 — 자동일 때만 적는다
      if (mode === "auto") assert.include(own, 'apply: "instant"');
      else assert.notInclude(own, "apply:");
      files.set(file, own);
      ownFiles.push(file);
    }
  }
  for (const { name, source, mod, paths } of examples) {
    const { meta } = mod;
    const controls = mod.controls ?? [];
    assert.isFalse(controls.some((c) => ["searchMode", "density", "striped"].includes(c.key)), name);
    assert.isNotEmpty(controls, `${name}의 실시간 옵션`);
    const defaults = initialControls(controls);
    for (const mode of meta.modes) {
      const generate = (values: typeof defaults, suffix = "", searchMode: DemoSearchMode = "auto", batchSize: 10 | "page" = "page") => {
        const code = toAppCode(source, mode, meta.resource, meta.features, { values, controls }, { api: DEMO_API, renderer: demoKits[0]!, density: "compact", searchMode, batchSize });
        assert.isString(code, `${name} ${mode} 앱 코드`);
        const file = ts.sys.resolvePath(`${name}-${mode}${suffix}.tsx`);
        files.set(file, code);
        paths.push(file);
        return code;
      };
      const code = generate(defaults);
      const button = generate(defaults, "-search-button", "button");
      // 필터 적용 기본은 '검색' 단추 — 데모가 자동이면 `apply: "instant"` 한 줄을 더한다(예제가 직접 적은 apply 는 그대로)
      if (source.includes("usePagedPivot(") && !source.includes("useKokoTable(")) {
        // 그룹 쪽만 조회하는 예제에는 원본 표의 검색 적용 시점이 없다.
        for (const text of [code, button]) {
          assert.include(text, "usePagedPivot(");
          assert.include(text, "async getAll(");
          assert.notInclude(text, 'apply: "instant"');
        }
      } else if (!/^ {4}apply: /m.test(source)) {
        const applies = (text: string) => text.split("\n").filter((s) => /^\s*apply: /.test(s));
        assert.deepEqual(applies(code).map((s) => s.trim()), ['apply: "instant",'], `${name} ${mode} 자동 적용`);
        assert.lengthOf(applies(button), 0, `${name} ${mode} 검색 단추`);
      }
      if (/\bgroupBy\b|group: true/.test(source)) {
        // 그룹 더 보기 크기는 앱 기본값으로 Provider 에 싣는다
        const sized = generate(defaults, "-batch", "auto", 10);
        assert.include(sized, "defaults={{ density: \"compact\", groupBatchSize: 10 }}", name);
      }
      for (const renderer of demoKits.slice(1)) {
        const snippet = toAppCode(source, mode, meta.resource, meta.features, { values: defaults, controls }, {
          api: "http://127.0.0.1:8766", renderer, density: "comfortable", spacing: "wide", striped: true, searchMode: "button",
        });
        assert.isString(snippet, `${name} ${mode} ${renderer} 앱 코드`);
        const file = ts.sys.resolvePath(`${name}-${mode}-${renderer}.tsx`);
        files.set(file, snippet);
        paths.push(file);
      }
      // 먼저 행 선택을 켜야 선택 방식이 보이는 식으로 다른 옵션에 의존하는 경우도 실제로 컴파일한다.
      const combinations = [defaults, ...controls.flatMap((c) =>
        alternatives(c).map((value) => ({ ...defaults, [c.key]: value })))];
      for (const c of controls) {
        const env = { mode, searchMode: "auto" as const };
        const active = combinations.find((options) => options[c.key] === c.default
          && (c.when?.(options, env) ?? true) && !c.disabled?.(options, env));
        if (!active) continue;
        const baseline = active === defaults ? code : generate(active, `-${c.key}-enabled`);
        for (const [i, value] of alternatives(c).entries()) {
          const changed = generate({ ...active, [c.key]: value }, `-${c.key}-${i}`);
          const body = (text: string) => text.replace(/^\/\/ 표 위 컨트롤:[^\n]*\n/, "");
          assert.notEqual(body(changed), body(baseline), `${name} ${mode} ${c.key}=${value}`);
        }
      }
    }
  }
  files.set(ts.sys.resolvePath("consumer.tsx"), `
    import { OrdersPage as ServerPage } from "./headless-plain-server";
    import { OrdersPage as ClientPage } from "./headless-plain-client";
    import { OrdersPage as LinePage } from "./computed-columns-row-fields-client";
    import type { OrderRow } from "./demo-site/src/examples/_shared/contract";
    declare const orders: OrderRow[];
    <ServerPage />;
    <ClientPage rows={orders} />;
    <LinePage rows={orders} />;
  `);
  program = ts.createProgram([...files.keys()], options, host);
  // 예제마다 모드 · 옵션 · 필터 적용별 앱 코드를 모두 만든다 — 기본 10초로는 모자란다
}, 120_000);

it("헤드리스와 계산 열 예제에 서버 응답 모양 그대로 주문을 넘길 수 있다", () => {
  const diagnostics = ts.getPreEmitDiagnostics(program, program.getSourceFile(ts.sys.resolvePath("consumer.tsx"))!);
  expect(ts.formatDiagnostics(diagnostics, host)).toBe("");
});

it.each(examples)("$name: 지원 모드와 옵션별 앱 코드가 예제 틀 없이 컴파일된다", ({ paths }) => {
  assert.isNotEmpty(paths);
  const diagnostics = paths.flatMap((file) => ts.getPreEmitDiagnostics(program, program.getSourceFile(file)!));
  expect(ts.formatDiagnostics(diagnostics, host)).toBe("");
  // 첫 사례가 타입 검사기를 처음 만든다 — 바쁜 VM 에서 기본 5초를 넘긴다
}, 30_000);

it("내 데이터 예제의 빈 표와 직접 입력한 값으로 만든 코드가 네 렌더러에서 컴파일된다", () => {
  const diagnostics = ownFiles.flatMap((file) => ts.getPreEmitDiagnostics(program, program.getSourceFile(file)!));
  expect(ts.formatDiagnostics(diagnostics, host)).toBe("");
});

it("실거래와 음악 실습의 복사 파일이 각 키트에서 두 모드로 컴파일된다", () => {
  const diagnostics = practiceFiles.flatMap(file => ts.getPreEmitDiagnostics(program, program.getSourceFile(file)!));
  expect(ts.formatDiagnostics(diagnostics, host)).toBe("");
}, 60_000);

it("컨트롤 값만 쓰는 열 메모는 앱 코드에서 모듈 상수로 오르고, 감싼 조회는 앱의 fetch 함수가 된다", () => {
  const app = (name: string) => {
    const { source, mod } = examples.find((e) => e.name === name)!;
    const controls = mod.controls ?? [];
    return toAppCode(source, "server", mod.meta.resource, mod.meta.features, { values: initialControls(controls), controls }, { api: DEMO_API, renderer: demoKits[0]! });
  };
  const code = app("grouping-switches")!;
  expect(code).toMatch(/^const columns = defineColumns<OrderRow>\(\[/m);
  expect(code).not.toMatch(/useMemo/);
  const editing = app("editing-pending-commit")!;
  expect(editing).toMatch(/^const readOrders = async \(request: TableRequest, \{ signal \}: \{ signal: AbortSignal \}\): Promise<TableResponse<OrderRow>> => \{/m);
  expect(editing).toContain("getRows: withSaved(readOrders),");
  expect(editing).not.toContain("_shared");
});
