import { kitsPlugin } from "./demo-site/availability.mjs";
import { shadcnAliases, rendererAliases } from "./scripts/renderers.mjs";
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [kitsPlugin],
  resolve: {
    alias: {
      // dist 가 아니라 소스를 본다 — 빌드 없이 최신 코드를 테스트한다
      ...Object.fromEntries([...rendererAliases, ...shadcnAliases].map(({ find, replacement }) => [find, replacement])),
      "#kit/virtual": path.resolve(root, "packages/table/virtual.tsx"),
      "#kit": path.resolve(root, "packages/table/index.tsx"),
      "kokotable/engine": path.resolve(root, "packages/core/src/engine.ts"),
      "kokotable/renderers/core": path.resolve(root, "packages/renderers/core/src/index.ts"),
      "kokotable": path.resolve(root, "packages/core/src/index.ts"),
    },
  },
  test: {
    include: ["packages/**/*.test.ts", "packages/**/*.test.tsx", "tests/**/*.test.ts", "tests/**/*.test.tsx"],
    // 시간대를 못 박는다 — 날짜 codec 은 ISO 시각(`…T15:00:00Z`)을 **앱의 로컬 달력일**로 읽는다.
    // 머신 시간대에 따라 하루가 밀리면 그 규칙을 검증할 수 없다(CI 는 UTC 다).
    env: { TZ: "Asia/Seoul" },
    // RTL 자동 cleanup 은 전역 afterEach 가 있어야 등록된다 —
    // 없으면 이전 테스트의 DOM 이 남아 "Found multiple elements" 로 깨진다
    globals: true,
    // 훅·렌더 테스트만 DOM 이 필요하다. 순수 필터 테스트는 node 로 돌아 더 빠르다.
    environment: "node",
    environmentMatchGlobs: [["**/*.dom.test.ts?(x)", "jsdom"]],
    // 시험마다 일꾼이 I/O 단계로 한 번 넘어가게 한다 — 까닭은 vitest.setup.ts
    setupFiles: ["./vitest.setup.ts"],
  },
});
