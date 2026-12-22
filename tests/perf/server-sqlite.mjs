// servers/node 에서 표준 입력으로 실행해 같은 설치와 SQLite 파일을 쓴다.
import { appendFileSync } from "node:fs";
import Database from "better-sqlite3";
import { Kysely, SqliteDialect } from "kysely";
import { registerSqliteFunctions } from "./src/index.ts";
import { createApp, listen } from "./examples/express.ts";
import { loadSeed } from "./examples/conformance/seed.ts";

const database = registerSqliteFunctions(new Database(process.env.DB_FILE, {
  verbose(sql) {
    if (/^\s*(SELECT|WITH)/i.test(sql)) appendFileSync(process.env.SQL_LOG, JSON.stringify(sql) + "\n");
  },
}));
const db = new Kysely({ dialect: new SqliteDialect({ database }) });
await loadSeed(db, "sqlite");
await listen(createApp(db), Number(process.env.PORT));
