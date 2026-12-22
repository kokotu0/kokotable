import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { allKits, availableKits } from "./renderers.mjs";

const tests = process.argv[2] === "tests";
const base = tests ? "./tsconfig.tests.json" : "./tsconfig.json";
const { compilerOptions: { paths } } = JSON.parse(readFileSync("tsconfig.json", "utf8"));
const { exclude = [] } = JSON.parse(readFileSync(base, "utf8"));
const kit = availableKits[0];
// 표 화면은 한 벌이다. 키트마다 다른 것은 기본 부품(primitives)뿐이다.
paths["#kit"] = ["./packages/table.ts"];
paths["#kit/primitives"] = ["./packages/renderers/" + kit + "/src/primitives.tsx"];
paths["#kit/virtual"] = ["./packages/table-virtual.ts"];
paths["#kit/renderer"] = ["./packages/renderers/" + kit + "/src/index.ts"];
if (!availableKits.includes("mui")) {
  exclude.push("stories/mui", ".storybook/mui-theme.tsx", "tests/renderers/__tests__/dark-mode.dom.test.tsx");
  paths["#story-controls"] = ["./stories/native/controls.tsx"];
}
for (const other of allKits) {
  if (!availableKits.includes(other)) exclude.push("stories/kits/" + other + ".stories.tsx");
}
const file = ".tsconfig-" + process.pid + ".json";
try {
  writeFileSync(file, JSON.stringify({ extends: base, compilerOptions: { paths }, exclude }));
  execFileSync("tsc", ["-p", file, "--noEmit"], { stdio: "inherit" });
} finally {
  rmSync(file, { force: true });
}
