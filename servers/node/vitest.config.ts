import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // 씨앗을 넣는 데 시간이 들고, Postgres 는 버리는 서버에 붙는다
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
