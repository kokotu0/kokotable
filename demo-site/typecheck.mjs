import { demoKits } from "../scripts/renderers.mjs";
import { existsSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";

const config = JSON.parse(readFileSync("demo-site/tsconfig.json", "utf8"));
config.exclude = [
  ...["mui", "mantine", "shadcn", "tailwind"].filter(k => !demoKits.includes(k)).map(k => "src/kits/" + k + ".tsx"),
  ...(!demoKits.includes("mui") ? ["src/themes.ts", "src/examples/landing/app/App.tsx"] : []),
  ...(!demoKits.includes("shadcn") ? ["src/shadcn/components"] : []),
];
const { paths } = config.compilerOptions;
for (const [alias, targets] of Object.entries(paths)) {
  paths[alias] = targets.filter(target => existsSync(target.replace(/\/\*$/, "")));
  if (!paths[alias].length) delete paths[alias];
}
const file = "demo-site/.tsconfig-" + process.pid + ".json";
try {
  writeFileSync(file, JSON.stringify(config));
  execFileSync("tsc", ["-p", file], { stdio: "inherit" });
} finally {
  rmSync(file, { force: true });
}
