import { existsSync, rmSync, writeFileSync } from "node:fs";
import { availableKits, presentKits } from "./renderers.mjs";

// 화면 선택은 데모와 시험에만 적용한다. npm 묶음은 설치한 모든 렌더러를 제공한다.
// 표 화면(kokotable/table)은 한 벌이고, 키트는 렌더러 객체 하나씩이라 키트별로 복사할 것이 없다.
const kits = process.argv.includes("--package") ? presentKits : availableKits;
const include = ["packages/index.ts", "packages/engine.ts", "packages/renderers/core/src/index.ts",
  "packages/table/index.tsx", "packages/table/virtual.tsx"];
for (const kit of kits) {
  include.push("packages/renderers/" + kit + "/src/index.ts");
  // 예전 판이 키트마다 만들던 화면 복사본을 치운다
  const old = "packages/renderers/" + kit + "/src/view";
  if (existsSync(old)) rmSync(old, { recursive: true });
}
writeFileSync("tsconfig.renderers.json", JSON.stringify({ extends: "./tsconfig.build.json", include }, null, 2));
console.log("사용할 화면", ["HTML", ...kits].join(", "));
