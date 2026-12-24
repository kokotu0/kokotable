// Express 5 에 koko-table-server-node 를 꽂는 본보기 — 공통 시험 묶음의 HTTP 실행기(tests/conformance/conformance.mjs)가 이 앱을 시험한다.
//
//   npx tsx examples/express.ts --port 8791                       # 씨앗을 넣은 SQLite(메모리)
//   npx tsx examples/express.ts --port 8791 --pg postgresql://…   # 씨앗을 넣은 Postgres(새 스키마)
//
// POST /:table/query  TableRequest → TableResponse
// POST /:table/pivot  { request, spec } → PivotLongResult
// 잘못된 요청은 400 { detail } — 프론트가 detail 을 사용자에게 그대로 보여 준다.
import express from "express";
import type { Kysely } from "kysely";
import { TableQueryError, runPivot, runTableRequest, type KokoTableOptions } from "../../src/index.js";
import { openPostgres, openSqlite } from "./seed.js";
import { TABLES } from "./tables.js";
import { listen, onError } from "../http.js";

export { listen };

export const clock = { now: () => new Date("2026-02-15T12:00:00") };

export function createApp(db: Kysely<any>, tables: Record<string, KokoTableOptions> = TABLES) {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  const tableOf = (name: string) => {
    // 선언한 표만 연다 — 경로의 이름으로 아무 테이블이나 읽지 못하게
    if (!Object.hasOwn(tables, name)) throw new TableQueryError(404, `표 '${name}' 가 없다`);
    return tables[name]!;
  };

  app.post("/:table/query", async (req, res) => {
    res.json(await runTableRequest(db, tableOf(req.params.table), req.body, clock));
  });
  app.post("/:table/pivot", async (req, res) => {
    res.json(await runPivot(db, tableOf(req.params.table), req.body, clock));
  });

  app.use(onError);
  return app;
}

export async function main() {
  const args = process.argv.slice(2);
  const option = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const port = Number(option("--port") ?? 8791);
  const pgUrl = option("--pg");
  const seeded = pgUrl ? await openPostgres(pgUrl, `conformance_node_http_${process.pid}`) : await openSqlite();
  const server = await listen(createApp(seeded.db), port);
  const address = server.address();
  console.log(`koko-table-server-node (${seeded.dialect}) http://127.0.0.1:${typeof address === "object" && address ? address.port : port}`);
  const stop = () => {
    server.close();
    void seeded.close().finally(() => process.exit(0));
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}
