import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import ts from "typescript";
import { availableKits } from "./renderers.mjs";
import { surface } from "./renderer-api.mjs";

// 키트는 렌더러 객체 하나만 내보낸다 — 표 화면은 kokotable/table 한 벌이다.
// 키트마다 같은 파일 구성 · 같은 공개 이름(<키트>Renderer) · Renderer 타입인지 본다.
const config = ts.getParsedCommandLineOfConfigFile("tsconfig.renderers.json", {}, {
  ...ts.sys, onUnRecoverableConfigFileDiagnostic(error) { throw Error(error.messageText); },
});
const program = ts.createProgram(config.fileNames, config.options);
const checker = program.getTypeChecker();
const core = program.getSourceFile("packages/renderers/core/src/index.ts");
const rendererSymbol = checker.getExportsOfModule(checker.getSymbolAtLocation(core)).find(s => s.name === "Renderer");
assert(rendererSymbol, "Renderer");
const rendererType = checker.getDeclaredTypeOfSymbol(rendererSymbol);
const files = kit => readdirSync("packages/renderers/" + kit + "/src").sort();
const standard = availableKits.filter(kit => ["mui", "shadcn", "tailwind", "mantine"].includes(kit));
for (const kit of availableKits) {
  const api = surface(program, "packages/renderers/" + kit + "/src/index.ts");
  assert.deepEqual([...api.keys()], [kit + "Renderer"], kit + " 공개 이름");
  assert(checker.isTypeAssignableTo(api.get(kit + "Renderer"), rendererType), kit + "Renderer 는 Renderer 여야 한다");
}
for (const kit of standard.slice(1)) assert.deepEqual(files(kit), files(standard[0]), kit + " ↔ " + standard[0]);
console.log("렌더러", availableKits.map(kit => kit + "Renderer").join(" · "));
