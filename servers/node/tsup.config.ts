import { defineConfig } from "tsup";

// 코어 규칙 파일(../../packages/core/src/filters …)과 계약 스키마는 저장소 안의 파일이라 묶음에 들어간다.
// 드라이버 · Kysely · ajv 는 의존성으로 남긴다(앱이 고른 판을 쓴다).
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  platform: "node",
  target: "node24",
  dts: true,
  clean: true,
  sourcemap: false,
  splitting: false,
  external: ["kysely", "ajv", "better-sqlite3", "pg"],
});
