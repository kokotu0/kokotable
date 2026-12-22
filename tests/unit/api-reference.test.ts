import { afterAll, describe, expect, it } from "vitest";
import ts from "typescript";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertTypeParameterScope, publicDocText, renderApiReference } from "../../scripts/api-reference.mjs";
import { collectDocTargets, collectHeadings } from "../../scripts/doc-headings.mjs";

const dir = mkdtempSync(path.join(path.dirname(fileURLToPath(import.meta.url)), ".api-reference-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
mkdirSync(path.join(dir, "guides"));
writeFileSync(path.join(dir, "guides/grouping.md"), "# 그룹핑\n\n## 트리 노드 `GroupTreeNode<T>`\n\nGroupTreeNode를 읽는다.\n");
const source = [
  "declare const brand: unique symbol;",
  "interface Base<V> { inherited?: V; get(): V; }",
  "/** 입력 옵션.\n * ## 주의\n * 필수 속성을 채운다.\n */",
  "export interface Props<T> extends Base<string> {",
  "  /** 값. @default 없음 */",
  "  value?: T;",
  "  /** 기본값 정보가 없는 옵션. */",
  "  undocumented?: boolean;",
  "  method<K extends T>(value: K): this;",
  "  method(value: string): this;",
  "  [brand]: true;",
  "  /** @internal */",
  "  hidden: string;",
  "  /** @deprecated 현재 동작함. value를 쓴다. */",
  "  old?: T;",
  "  /** @deprecated 입력해도 무시됨. */",
  "  ignored?: boolean;",
  "  literal?: `prefix-${T & string}`;",
  "}",
  "/** 트리 노드. @see demo-site/docs/guides/grouping.md#트리-노드-grouptreenodet */",
  "export interface GroupTreeNode<T> { value: T; }",
  "/** 변환한다. */",
  "export function convert<T>(value: T): T;",
  "export function convert(value: string, count: number): string;",
  "export function convert(value: unknown, count?: number): unknown { return value; }",
  "/** 필터 입력. @param props - 필드 속성. */",
  "export function field({ value }: {",
  "  /** 필드 값. @default 없음 */",
  "  value?: string;",
  "}): void {}",
].join("\n");
const filename = path.join(dir, "fixture.ts");
writeFileSync(filename, source);
const program = ts.createProgram([filename], { strict: true, noLib: true, target: ts.ScriptTarget.ESNext });
const checker = program.getTypeChecker();
const sf = program.getSourceFile(filename)!;
const items = checker.getExportsOfModule(checker.getSymbolAtLocation(sf)!).map((target) => ({
  name: target.getName(), target, kind: "타입", file: "fixture.ts",
}));
const result = renderApiReference({ checker, entries: { kokotable: items } }, {
  entries: [{ entry: "kokotable" }], notes: {}, docsDir: dir,
});
const md = result.files["api-kokotable.md"];

describe("API 참조 생성", () => {
  it("메서드 제네릭·overload·this 반환과 상속된 타입 인자를 보존한다", () => {
    expect(md).toContain("<K extends T>(value: K) => this");
    expect(md).toContain("(value: string) => this");
    expect(md.match(/\| `method` \|/g)).toHaveLength(2);
    expect(md).toContain("| `inherited?` | `string \\| undefined` |");
    expect(md).toContain("| `get` | `() => string` |");
    expect(md).not.toMatch(/`V`|=> V/);
    expect(md).toContain("`prefix-${T & string}`");
    expect(md).toContain("function convert<T>(value: T): T");
    expect(md).toContain("function convert(value: string, count: number): string");
    expect(md).not.toContain("function convert(value: unknown");
  });

  it("문맥 없이 남은 타입 변수를 검출한다", () => {
    const props = checker.getDeclaredTypeOfSymbol(items.find((i) => i.name === "Props")!.target);
    const at = sf.statements.find((node) => ts.isInterfaceDeclaration(node) && node.name.text === "Props")!;
    const value = checker.getTypeOfSymbolAtLocation(props.getProperty("value")!, at);
    const node = checker.typeToTypeNode(value, at, ts.NodeBuilderFlags.NoTruncation)!;
    expect(() => assertTypeParameterScope(node, new Set(), "Props.value")).toThrow("선언되지 않은 타입 변수 T");
    expect(() => assertTypeParameterScope(node, new Set(["T"]), "Props.value")).not.toThrow();
  });

  it("내부 브랜드를 숨기고 기본값 없음·미기재와 호환·무시 동작을 구분한다", () => {
    expect(md).not.toContain("__@");
    expect(md).not.toContain("`hidden`");
    expect(md).toContain("| `value?` | `T` | `없음` | 값.");
    expect(md).toContain("| `undocumented?` | `boolean` | 미기재 |");
    expect(md).toContain("**사용 비권장.** 현재 동작함. value를 쓴다.");
    expect(md).toContain("**사용 비권장.** 입력해도 무시됨.");
    expect(md).not.toContain("쓰지 않음");
  });

  it("제네릭 제목을 사이트와 같은 앵커로 연결하고 JSDoc 제목을 심볼 아래에 둔다", () => {
    expect(result.guides.get("GroupTreeNode")?.href).toBe("guides/grouping.md#트리-노드-grouptreenodet");
    const headings = collectHeadings(md);
    expect(headings.find((h) => h.text === "주의")?.depth).toBe(5);
    expect(headings.filter((h) => h.depth === 3).map((h) => h.text)).toEqual(items.map((i) => i.name));
    expect(collectHeadings("# `GroupTreeNode<T>`\n# `GroupTreeNode<T>`\n```ts\n# 가짜\n```\n").map((h) => h.anchor))
      .toEqual(["grouptreenodet", "grouptreenodet-1"]);
  });

  it("문서 링크는 실제 실습으로만 이동하고 코드 블록에 적힌 예시는 제외한다", () => {
    const { examples } = collectDocTargets([
      "<!-- example: presets-url/save-apply -->",
      "",
      "```md",
      "<!-- example: presets-url/remember -->",
      "```",
    ].join("\n"));
    expect(examples).toEqual(["example-presets-url-save-apply"]);
  });

  it("MUI 컴포넌트·타입·도우미를 나누고 페이지별 앵커와 이전 주소를 보존한다", () => {
    const type = items.find((item) => item.name === "Props")!;
    const helper = items.find((item) => item.name === "convert")!;
    const muiItems = [
      { ...type, kind: "타입" },
      { ...helper, name: "Panel", kind: "컴포넌트" },
      { ...helper, name: "props", kind: "함수" },
    ];
    const split = renderApiReference({ checker, entries: { "kokotable/table": muiItems } }, {
      entries: [{ entry: "kokotable/table" }], notes: {}, docsDir: dir,
    });
    expect(split.links.get("kokotable/table:Panel")).toBe("api-table-components.md#panel");
    expect(split.links.get("kokotable/table:Props")).toBe("api-table-props.md#props");
    expect(split.links.get("kokotable/table:props")).toBe("api-table-helpers.md#props");
    expect(split.files["api-table.md"]).toContain('<a id="props-1"></a>`props`');
    expect(collectHeadings(split.files["api-table.md"]).filter((heading) => heading.depth === 3)).toEqual([]);
    const sections = Object.entries(split.files).filter(([file]) => file !== "api-mui.md")
      .flatMap(([, text]) => collectHeadings(text).filter((heading) => heading.depth === 3).map((heading) => heading.text));
    expect(sections.sort()).toEqual(["Panel", "Props", "props"]);
    expect(split.files["api-table.md"]).toContain("[참조](api-table-helpers.md#props)");
  });

  it("본문·인자·예제의 작업 번호를 빼고 현재 동작 설명을 유지한다", () => {
    expect(publicDocText("현재 동작 (kalendar K58).\n기존 구현에서 바뀜.\n값을 반환한다 (kalendar K12)."))
      .toBe("현재 동작.\n\n값을 반환한다.");
    expect(publicDocText("기존 정렬을 유지한 채 추가한다."))
      .toBe("기존 정렬을 유지한 채 추가한다.");
  });

  it("인라인 props의 JSDoc은 인자 표에 싣고 시그니처의 타입 글에서는 뺀다", () => {
    const section = md.slice(md.indexOf("### `field`"));
    expect(section).toContain("| `props.value?` | `string \\| undefined` | `없음` | 필드 값.");
    expect(section.match(/```ts\n([\s\S]*?)\n```/)?.[1]).not.toContain("/**");
  });
});
