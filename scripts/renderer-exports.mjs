// 배포 절차에서는 빌드 결과를 npm pack --ignore-scripts로 그대로 묶는다.
// 선택을 바꿔 재빌드하면 빠졌던 별칭과 선언 경로까지 같은 순서로 되살린다.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { presentKits } from "./renderers.mjs";

const path = "package.json";
const pkg = JSON.parse(readFileSync(path, "utf8"));
const result = {};
function entry(key, file) {
  result[key] = { types: file + ".d.ts", default: file + ".js" };
}
for (const [key, value] of Object.entries(pkg.exports)) {
  if (/^\.\/(renderers\/)?(mui|shadcn|tailwind|mantine)(\/virtual)?$/.test(key) || key.startsWith("./table")) continue;
  result[key] = value;
  // 표 화면은 한 벌(kokotable/table), 키트는 렌더러 객체 하나(kokotable/renderers/<키트>)
  if (key === "./renderers/core") {
    entry("./table", "./dist/table/index");
    entry("./table/virtual", "./dist/table/virtual");
  }
  if (key === "./package.json") {
    for (const kit of presentKits) {
      if (["mui", "shadcn", "tailwind", "mantine"].includes(kit)) entry("./renderers/" + kit, "./dist/renderers/" + kit + "/src/index");
    }
  }
}
for (const value of Object.values(result)) {
  for (const file of typeof value === "string" ? [value] : Object.values(value)) {
    if (!existsSync(file)) throw Error("배포 파일 누락: " + file);
  }
}
if (JSON.stringify(result) !== JSON.stringify(pkg.exports)) {
  writeFileSync(path, JSON.stringify({ ...pkg, exports: result }, null, 2) + "\n");
}
