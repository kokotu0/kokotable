import { demoKits } from "../../scripts/renderers.mjs";
import { expect, it } from "vitest";
import ts from "typescript";
import { compilerOptions } from "../../tsconfig.json";
import { compilerOptions as siteOptions } from "../../demo-site/tsconfig.json";
import { toAppCode } from "../../demo-site/src/examples/_frame/appCode";
import { copyCode, configFor, declaredCode, titles, type Resource } from "../../demo-site/src/examples/real/config";
import analysis from "../../demo-site/src/examples/real/Analysis.tsx?raw";
import { ownCode, sample } from "../../demo-site/src/examples/quick/ownData";
import { initialControls } from "../../demo-site/src/examples/_frame/controls";
import { DEMO_API, type ExampleFile } from "../../demo-site/src/examples/_shared/contract";

const modules = import.meta.glob<ExampleFile>("../../demo-site/src/examples/*/*.example.tsx", { eager: true });
const sources = import.meta.glob<string>("../../demo-site/src/examples/*/*.example.tsx", { eager: true, query: "?raw", import: "default" });
const examples = Object.entries(modules).filter(([path]) => !path.endsWith("/quick/own-data.example.tsx")).map(([path, mod]) => ({
  name: path.split("/examples/")[1]!.replace(".example.tsx", "").replace("/", "-"),
  source: sources[path]!,
  mod,
}));
const renderer = demoKits[0]!;

it("예제마다 복사하는 앱 코드가 예제 틀 없이 컴파일된다", () => {
  const files = new Map<string, string>();
  const add = (name: string, code: string | null) => {
    expect(code, name).toBeTypeOf("string");
    files.set(ts.sys.resolvePath(`${name}.tsx`), code!);
  };
  for (const { name, source, mod: { meta, controls = [] } } of examples) {
    for (const mode of meta.modes) {
      add(`${name}-${mode}`, toAppCode(source, mode, meta.resource, meta.features, { values: initialControls(controls), controls }, { api: DEMO_API, renderer }));
    }
  }
  for (const name of Object.keys(titles) as Resource[]) {
    const config = configFor(name, true, "/sample.json", "auto");
    add(`practice-${name}`, declaredCode(name, true, config.url, renderer) ?? copyCode(analysis, config, renderer));
  }
  add("own-data", ownCode({ ...sample, rows: [...sample.rows, { order_no: "한글<>&\n\"\\", amount: 1000 }] }, renderer, "button"));
  // 앱은 서버 응답 모양 그대로 주문을 넘긴다
  add("consumer", `
    import { OrdersPage as ServerPage } from "./headless-plain-server";
    import { OrdersPage as ClientPage } from "./headless-plain-client";
    import { OrdersPage as LinePage } from "./computed-columns-row-fields-client";
    import type { OrderRow } from "./demo-site/src/examples/_shared/contract";
    declare const orders: OrderRow[];
    <ServerPage />;
    <ClientPage rows={orders} />;
    <LinePage rows={orders} />;
  `);

  const { options } = ts.convertCompilerOptionsFromJson({ ...compilerOptions, paths: siteOptions.paths }, process.cwd());
  const host = ts.createCompilerHost(options);
  host.fileExists = (path) => files.has(path) || ts.sys.fileExists(path);
  host.readFile = (path) => files.get(path) ?? ts.sys.readFile(path);
  const program = ts.createProgram([...files.keys()], options, host);
  const diagnostics = [...files.keys()].flatMap((file) => ts.getPreEmitDiagnostics(program, program.getSourceFile(file)!));
  expect(ts.formatDiagnostics(diagnostics, host)).toBe("");
}, 120_000);

it("컨트롤 값만 쓰는 열 메모는 앱 코드에서 모듈 상수로 오르고, 감싼 조회는 앱의 fetch 함수가 된다", () => {
  const app = (name: string) => {
    const { source, mod } = examples.find((e) => e.name === name)!;
    const controls = mod.controls ?? [];
    return toAppCode(source, "server", mod.meta.resource, mod.meta.features, { values: initialControls(controls), controls }, { api: DEMO_API, renderer });
  };
  const code = app("grouping-switches")!;
  expect(code).toMatch(/^const columns = defineColumns<OrderRow>\(\[/m);
  expect(code).not.toMatch(/useMemo/);
  const editing = app("editing-pending-commit")!;
  expect(editing).toMatch(/^const readOrders = async \(request: TableRequest, \{ signal \}: \{ signal: AbortSignal \}\): Promise<TableResponse<OrderRow>> => \{/m);
  expect(editing).toContain("getRows: withSaved(readOrders),");
  expect(editing).not.toContain("_shared");
});
