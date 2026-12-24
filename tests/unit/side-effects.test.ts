// package.json 의 sideEffects 에 없는 파일은 묶는 도구가 쓰지 않는 것으로 보고 뺀다.
// 불러오는 것만으로 무언가를 등록하는 파일이 목록에서 빠지면 앱을 묶었을 때만 그 등록이 사라진다.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";
import pkg from "../../package.json" with { type: "json" };

const root = path.resolve(import.meta.dirname, "../../packages");
const sources = readdirSync(root, { recursive: true, encoding: "utf8" })
  .map((file) => file.split(path.sep).join("/"))
  .filter((file) => /\.tsx?$/.test(file) && !/(^|\/)(__tests__|checks|bench|registry|node_modules)\/|\.test\.|\.d\.ts$/.test(file));

/** 맨 바깥에서 무언가를 실행하거나(선언 · 지시문이 아닌 문장), 이름 없이 불러와 남의 등록에 기대는 파일인가 */
function hasSideEffect(file: string): boolean {
  const source = ts.createSourceFile(file, readFileSync(path.join(root, file), "utf8"), ts.ScriptTarget.Latest, false, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  return source.statements.some((node) => ts.isImportDeclaration(node) ? !node.importClause
    : ts.isExpressionStatement(node) ? !ts.isStringLiteral(node.expression)
    : ts.isIterationStatement(node, false) || ts.isIfStatement(node) || ts.isTryStatement(node) || ts.isBlock(node));
}

it("불러올 때 무언가를 하는 파일은 모두 package.json 의 sideEffects 에 있다", () => {
  expect(sources.length).toBeGreaterThan(200);
  const listed = pkg.sideEffects.filter((entry) => entry !== "*.css");
  const built = sources.filter(hasSideEffect).map((file) => `./dist/${file.replace(/\.tsx?$/, ".js")}`);
  expect(built).toContain("./dist/core/src/filters/kinds/index.js");
  expect(listed).toEqual(expect.arrayContaining(built));
  // engine 에는 그런 문장이 없지만, `kokotable/engine` 의 filterKinds 만 쓰는 앱에도 내장 필터가 등록돼 있어야 한다
  expect(listed).toContain("./dist/core/src/engine.js");
  // 문서 사이트와 Storybook 은 dist 가 아니라 소스를 묶는다 — 소스 쪽은 전처럼 모두 남긴다
  expect(listed).toEqual(expect.arrayContaining(["./packages/**", "./demo-site/**", "./stories/**", "./.storybook/**"]));
});
