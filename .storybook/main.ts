import { demoKits, rendererAliases } from "../scripts/renderers.mjs";
import type { StorybookConfig } from "@storybook/react-vite";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));

const kit = demoKits[0];
if (!kit) throw new Error("표를 보려면 화면 키트 하나와 필요한 패키지를 설치하세요.");
const controls = demoKits.includes("mui") ? "mui" : "native";
const config: StorybookConfig = {
  stories: [
    "../stories/*.stories.@(ts|tsx)",
    ...demoKits.map(kit => "../stories/kits/" + kit + ".stories.tsx"),
  ],
  addons: [],
  framework: { name: "@storybook/react-vite", options: {} },
  // 정적 덤프 경로 — `npm run storybook:build` 결과물
  staticDirs: [],
  viteFinal: async (viteConfig) => {
    const { default: tailwind } = await import("@tailwindcss/vite");
    viteConfig.plugins ??= [];
    viteConfig.plugins.push(tailwind());
    viteConfig.resolve ??= {};
    // 소스를 직접 가리켜 빌드 없이 스토리가 최신 코드를 본다
    viteConfig.resolve.alias = {
      ...(viteConfig.resolve.alias as Record<string, string> | undefined),
      ...Object.fromEntries(rendererAliases.map(({ find, replacement }) => [find, replacement])),
      "#story-controls": path.resolve(root, `../stories/${controls}/controls.tsx`),
      // 표 화면은 한 벌, 키트는 렌더러 하나 — 미리보기가 그 렌더러를 KokoProvider 로 넘긴다
      "#kit/renderer": path.resolve(root, `../packages/renderers/${kit}/src/index.ts`),
      "#kit/virtual": path.resolve(root, "../packages/table-virtual.ts"),
      "#kit": path.resolve(root, "../packages/table.ts"),
      "storybook-base": kit === "mantine" ? "@mantine/core/styles.layer.css" : path.resolve(root, "../stories/native/controls.css"),
      "storybook-theme": path.resolve(root, demoKits.includes("mui") ? "mui-theme.tsx" : "plain-theme.tsx"),
      "kokotable/engine": path.resolve(root, "../packages/core/src/engine.ts"),
      "kokotable/renderers/core": path.resolve(root, "../packages/renderers/core/index.tsx"),
      "kokotable": path.resolve(root, "../packages/core/src/index.ts"),
      "@koko-table/core": path.resolve(root, "../packages/core/src/index.ts"),
    };
    return viteConfig;
  },
};

export default config;
