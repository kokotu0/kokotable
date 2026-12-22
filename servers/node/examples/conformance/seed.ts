// 공통 시험 묶음의 씨앗 DB — tests/conformance/seed/schema.<방언>.sql 을 돌리고 rows.json 을 README '씨앗' 의 저장 꼴로 넣는다.
// 시험(tests/)과 Express 예제(examples/express.ts)가 같은 씨앗을 쓴다.
import { readFileSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { Kysely, PostgresDialect, SqliteDialect, sql } from "kysely";
import pg from "pg";
import { CONFORMANCE_DIR, loadRows, loadTables } from "../../../../tests/conformance/compare.mjs";
import { registerSqliteFunctions } from "../../src/index.js";

export interface SeededDb {
  db: Kysely<any>;
  dialect: "sqlite" | "postgres";
  close(): Promise<void>;
}

function statements(ddl: string): string[] {
  const body = ddl
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");
  return body
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
}

/** rows.json 의 값 → 저장 꼴. SQLite 는 시각을 'YYYY-MM-DD HH:MM:SS' 글자로, 참 · 거짓을 1 · 0 으로 넣는다. */
function stored(dialect: SeededDb["dialect"], type: string | undefined, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (type === "datetime") return String(value).replace("T", " ");
  if (type === "boolean" && dialect === "sqlite") return value ? 1 : 0;
  return value;
}

export async function loadSeed(db: Kysely<any>, dialect: SeededDb["dialect"], options: { withRows?: boolean } = {}): Promise<void> {
  const ddl = readFileSync(path.join(CONFORMANCE_DIR, `seed/schema.${dialect}.sql`), "utf8");
  for (const statement of statements(ddl)) await sql.raw(statement).execute(db);
  if (options.withRows === false) return;
  const tables = loadTables();
  for (const [table, rows] of Object.entries(loadRows())) {
    if (rows.length === 0) continue;
    const columns = tables[table]?.columns ?? {};
    const values = rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, stored(dialect, columns[key]?.type, value)])));
    await db.insertInto(table).values(values).execute();
  }
}

/** 씨앗을 넣은 SQLite(기본은 메모리). `regexp_replace` 를 연결에 심는다. */
export async function openSqlite(file = ":memory:", options: { withRows?: boolean } = {}): Promise<SeededDb> {
  const database = registerSqliteFunctions(new Database(file));
  const db = new Kysely<any>({ dialect: new SqliteDialect({ database }) });
  await loadSeed(db, "sqlite", options);
  return { db, dialect: "sqlite", close: () => db.destroy() };
}

// 시간대 없는 시각 · 날짜는 글자 그대로 받는다 — Date 로 바꾸면 프로세스 시간대에 매인다
const RAW_TYPES = new Set([1082, 1114]);
const types = {
  getTypeParser: ((oid: number, format?: "text" | "binary") =>
    RAW_TYPES.has(oid) ? (value: string) => value : pg.types.getTypeParser(oid, format as "text")) as typeof pg.types.getTypeParser,
};

/** 씨앗을 넣은 Postgres — 주어진 스키마를 새로 만들어 그 안에 넣는다(같은 DB 를 여러 실행기가 나눠 써도 겹치지 않게). */
export async function openPostgres(url: string, schema: string, options: { withRows?: boolean } = {}): Promise<SeededDb> {
  if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error(`스키마 이름이 식별자가 아니다: ${schema}`);
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  const pool = new pg.Pool({ connectionString: url, max: 4, options: `-c search_path=${schema}`, types });
  const db = new Kysely<any>({ dialect: new PostgresDialect({ pool }) });
  await loadSeed(db, "postgres", options);
  return {
    db,
    dialect: "postgres",
    async close() {
      await db.destroy();
      const cleanup = new pg.Client({ connectionString: url });
      await cleanup.connect();
      await cleanup.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await cleanup.end();
    },
  };
}
