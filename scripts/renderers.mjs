import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const local = path => fileURLToPath(new URL("../" + path, import.meta.url));
const peers = {
  mui: ["@mui/material", "@emotion/react", "@emotion/styled"],
  shadcn: ["class-variance-authority"],
  tailwind: [],
  mantine: ["@mantine/core", "@mantine/hooks"],
};
const installed = name => {
  try { require.resolve(name); return true; } catch { return false; }
};
export const kitPeers = peers;
export const allKits = Object.keys(peers);
const requested = process.env.KOKO_KITS?.split(",").map(name => name.trim());
export const presentKits = allKits.filter(name =>
  existsSync(local(`packages/renderers/${name}/src/index.ts`)) &&
  [...peers[name], "clsx", "cmdk", "radix-ui", "tailwind-merge"].every(installed)
);
const selected = presentKits.filter(name => requested?.includes(name));
export const availableKits = selected.length ? selected : presentKits;
// npm 진입점만 추가한 키트는 별도 사이트·스토리 등록 전에도 설치하고 검사할 수 있다.
export const demoKits = availableKits.filter(kit => existsSync(local("demo-site/src/kits/" + kit + ".tsx")));
const registry = local("packages/registry/shadcn/registry.json");
export const hasRegistry = availableKits.includes("shadcn") && existsSync(registry);
export const shadcnAliases = hasRegistry
  ? JSON.parse(readFileSync(registry, "utf8")).items.flatMap(item => item.files.map(file => ({
      find: "@/" + file.target.replace(/\.tsx$/, ""),
      replacement: local("packages/renderers/core/src/view/" + file.path.slice(5)),
    })))
  : [];
export const rendererAliases = [
  ...availableKits.map(name => ({ find: `kokotable/renderers/${name}`, replacement: local(`packages/renderers/${name}/src/index.ts`) })),
  { find: "kokotable/table/virtual", replacement: local("packages/table-virtual.ts") },
  { find: "kokotable/table", replacement: local("packages/table.ts") },
];
if (demoKits.includes("shadcn")) {
  shadcnAliases.push(
    { find: "@/components/ui", replacement: local("demo-site/src/shadcn/components/ui") },
    { find: "@/lib/utils", replacement: local("demo-site/src/shadcn/lib/utils.ts") },
  );
}
