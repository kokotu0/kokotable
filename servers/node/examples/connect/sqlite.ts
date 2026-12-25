import Database from "better-sqlite3";
import { Kysely, SqliteDialect } from "kysely";
import { registerSqliteFunctions } from "../../src/index.js";

// 예: shop.db. 검색이 쓰는 함수가 SQLite 에는 없어 연결마다 등록한다
const database = registerSqliteFunctions(new Database(process.env.DATABASE_URL));
export const db = new Kysely<any>({ dialect: new SqliteDialect({ database }) });
