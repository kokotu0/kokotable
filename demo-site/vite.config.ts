import { drawdbPlugin } from "./drawdbPlugin";
import { demoKits, rendererAliases, shadcnAliases } from "../scripts/renderers.mjs";
import { kitsPlugin, servers } from "./availability.mjs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { llmsPlugin } from "./llms";
import { storyIndexPlugin } from "./storyIndex";

// 랜딩·문서·라이브 데모 — GitHub Pages 로 나간다 (.github/workflows/pages.yml).
// 스토리북과 같이 소스를 직접 가리켜 빌드 없이 최신 코드를 본다.
const root = path.dirname(fileURLToPath(import.meta.url));
const pkg = (p: string) => path.resolve(root, "../packages", p);

/**
 * 예제 파일(`*.example.tsx` · `_shared/*` · 홈의 표 훅)이 가져오는 `kokotable/table(/virtual)` 만 틀의 얼굴(`_frame/table.tsx`)로 돌린다 —
 * 예제 소스는 앱 코드 그대로 두고, 틀이 표 상태를 패널에 싣고 데모 설정을 얹는다. 타입 검사 · 시험 · Storybook 은 원래 것을 본다.
 */
const exampleFrame: Plugin = {
  name: "example-frame",
  enforce: "pre",
  resolveId(id, importer) {
    // 별칭(rendererAliases)이 먼저 돌면 소스 경로로 온다
    const virtual = id === "kokotable/table/virtual" || id === pkg("table-virtual.ts");
    if (!virtual && id !== "kokotable/table" && id !== pkg("table.ts")) return null;
    if (!importer || !/[\\/]src[\\/]examples[\\/](?:[^_\\/][^\\/]*[\\/][^\\/]+\.example\.tsx|landing[\\/]app[\\/]table\.tsx|_shared[\\/][^\\/]+)$/.test(importer.split("?")[0]!)) return null;
    return path.resolve(root, "src/examples/_frame", virtual ? "table-virtual.tsx" : "table.tsx");
  },
};

export default defineConfig({
  root,
  // 전체 사이트와 키트를 제한한 사이트가 동시에 떠도 서로의 사전 번들 파일을 지우지 않는다.
  cacheDir: path.resolve(root, "../node_modules/.vite/site-" + demoKits.join("-")),
  // 워커가 처음 파일을 읽을 때 의존성 탐색으로 페이지가 다시 열리면 입력이 사라진다.
  // drawdb/ 의 html 은 원본 React 18 을 따로 묶으므로 사이트 의존성 훑기에서 뺀다.
  optimizeDeps: { entries: ["index.html"], include: ["papaparse", "@e965/xlsx", "fflate"] },
  // Pages 는 https://<owner>.github.io/<repo>/ 아래에 놓인다 — CI 가 SITE_BASE 로 넘긴다
  base: process.env.SITE_BASE ?? "/",
  // 안내서의 스토리 지도를 Storybook 링크로 — 이야기 제목·id 표만 싣는다(storyIndex.ts)
  define: { "import.meta.env.KOKO_KITS": JSON.stringify(demoKits), "import.meta.env.KOKO_SERVERS": JSON.stringify(servers) },
  plugins: [exampleFrame, drawdbPlugin(root), kitsPlugin, react(), tailwindcss(), llmsPlugin(root), storyIndexPlugin(path.resolve(root, "../stories"))],
  resolve: {
    alias: [
      ...shadcnAliases,
      ...rendererAliases,
      { find: /^kokotable\/engine$/, replacement: pkg("core/src/engine.ts") },
      { find: /^kokotable\/renderers\/core$/, replacement: pkg("renderers/core/index.tsx") },
      { find: /^kokotable$/, replacement: pkg("core/src/index.ts") },
      { find: /^@koko-table\/core$/, replacement: pkg("core/src/index.ts") },
    ],
  },
  server: { fs: { allow: [path.resolve(root, "..")] } },
  build: { outDir: path.resolve(root, "../site-dist"), emptyOutDir: true, chunkSizeWarningLimit: 2000 },
});
