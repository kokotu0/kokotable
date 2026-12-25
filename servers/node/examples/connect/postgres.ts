import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";

// date(1082) 와 timestamp(1114) 를 글자 그대로 받는다. Date 로 바꾸면 서버의 시간대에 따라 값이 달라진다
const types: pg.CustomTypesConfig = {
  getTypeParser: (oid, format) => (oid === 1082 || oid === 1114 ? String : pg.types.getTypeParser(oid, format)),
};
// 예: postgresql://app:비밀번호@localhost/shop
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, types });
export const db = new Kysely<any>({ dialect: new PostgresDialect({ pool }) });
