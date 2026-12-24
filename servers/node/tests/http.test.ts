// HTTP 실행기(tests/conformance/conformance.mjs)를 Express 예제(examples/express.ts)에 돌린다 — 같은 프로세스에 앱을 띄우고
// 실행기는 따로 돌린다. SQLite 는 늘, Postgres 는 KOKO_CONFORMANCE_PG_URL 이 있을 때.
import { spawn } from "node:child_process";
import type { Server } from "node:http";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { REPO_ROOT } from "../../../tests/conformance/compare.mjs";
import { openPostgres, openSqlite, type SeededDb } from "../examples/conformance/seed.js";
import { createApp, listen } from "../examples/express.js";

const PG_URL = process.env.KOKO_CONFORMANCE_PG_URL;

function runHttpRunner(base: string): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(REPO_ROOT, "tests/conformance/conformance.mjs"), base, "--without", "lists"], { cwd: REPO_ROOT });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, output }));
  });
}

function suite(label: string, open: () => Promise<SeededDb>) {
  describe(label, () => {
    let seeded: SeededDb;
    let server: Server;
    beforeAll(async () => {
      seeded = await open();
      server = await listen(createApp(seeded.db), 0);
    });
    afterAll(async () => {
      await new Promise((resolve) => server?.close(resolve));
      await seeded?.close();
    });

    it("HTTP 실행기의 서버 케이스가 모두 통과한다", async () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      const { code, output } = await runHttpRunner(`http://127.0.0.1:${port}`);
      // 실패하면 실행기가 케이스마다 무엇이 어떻게 다른지 적는다 — 그 글을 그대로 보인다
      expect(code, output).toBe(0);
      expect(output).toMatch(/공통 시험 묶음 \(HTTP .*\): (\d+)\/\1 통과/);
    });
  });
}

suite("HTTP · SQLite", () => openSqlite());
if (PG_URL) suite("HTTP · Postgres", () => openPostgres(PG_URL, `conformance_node_http_${process.pid}`));
