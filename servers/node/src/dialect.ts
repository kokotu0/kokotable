import { PostgresAdapter, SqliteAdapter, sql, type Kysely, type RawBuilder } from "kysely";

export type DialectName = "sqlite" | "postgres";

/** 값 하나를 SQL 조각으로 — 방언마다 묶는(bind) 꼴이 다른 곳을 한 군데에 모은다. */
export interface Dialect {
  readonly name: DialectName;
  /** 값 묶기 — SQLite 드라이버는 참 · 거짓을 묶지 못해 1 · 0 으로 바꾼다. */
  value(value: unknown): RawBuilder<unknown>;
  /** 숫자 묶기 — Postgres 는 묶은 값의 타입을 문맥에서 짐작해 `int = '1.5'` 에서 터진다. 그래서 타입을 못 박는다. */
  number(value: number): RawBuilder<unknown>;
  /** 시각 · 날짜 묶기 — 글자 'YYYY-MM-DD HH:MM:SS' · 'YYYY-MM-DD'. SQLite 는 그 글자로 견주고 Postgres 는 그 타입으로 읽는다. */
  timestamp(text: string): RawBuilder<unknown>;
  /**
   * 같은 시각의 저장 꼴 전부, 작은 것부터. SQLAlchemy 가 만든 SQLite 파일은 '… 09:00:00.000000' 으로 저장해
   * 글자로 견주면 '… 09:00:00' 과 다르다. 열에 함수를 씌우면 인덱스를 못 쓰므로 값 쪽을 늘린다.
   */
  sameTimestamp(text: string): RawBuilder<unknown>[];
  date(text: string): RawBuilder<unknown>;
  /** 글자 묶기 — Postgres 의 `$1 || x` 처럼 타입을 짐작하지 못하는 자리에서. */
  text(value: string): RawBuilder<unknown>;
  /** `CAST(x AS VARCHAR)` — Python 의 `cast(column, String)` 과 같은 글자 비교. */
  castText(expr: RawBuilder<unknown>): RawBuilder<unknown>;
  /** 실수로 — 나눗셈이 정수 나눗셈이 되지 않게, Postgres 집계가 numeric 글자로 오지 않게. */
  castFloat(expr: RawBuilder<unknown>): RawBuilder<unknown>;
  /** 대소문자 무시 LIKE — 패턴은 이미 소문자이고 `%` · `_` · `\` 가 이스케이프돼 있다. */
  ilike(lowered: RawBuilder<unknown>, pattern: string): RawBuilder<boolean>;
  /** EXTRACT(field FROM x) — 숫자. */
  extract(field: string, expr: RawBuilder<unknown>): RawBuilder<unknown>;
  /** DATE_TRUNC — 결과는 시각. */
  dateTrunc(precision: string, expr: RawBuilder<unknown>): RawBuilder<unknown>;
  /** 날짜만(DATE) — 피벗의 `date` 변환. */
  dateOnly(expr: RawBuilder<unknown>): RawBuilder<unknown>;
  /** 거짓 리터럴 — soft delete 의 `deleted = false`. */
  readonly falseLiteral: RawBuilder<unknown>;
}

/** LIKE 이스케이프 문자 — SQLite 에는 기본 이스케이프가 없고 Postgres 는 백슬래시가 기본이라 늘 적는다. */
export const LIKE_ESCAPE = "\\";
const ESCAPE_CLAUSE = sql.raw(`ESCAPE '${LIKE_ESCAPE}'`);

/** 검색어를 LIKE 패턴의 글자 그대로로 — `%` · `_` 는 와일드카드가 아니라 글자다(클라이언트 모드와 같은 뜻). */
export function escapeLike(text: string): string {
  return text.replaceAll(LIKE_ESCAPE, LIKE_ESCAPE + LIKE_ESCAPE).replaceAll("%", `${LIKE_ESCAPE}%`).replaceAll("_", `${LIKE_ESCAPE}_`);
}

const SQLITE_EXTRACT: Record<string, string> = {
  year: "%Y",
  month: "%m",
  day: "%d",
  hour: "%H",
  minute: "%M",
  second: "%S",
  dow: "%w",
  doy: "%j",
  // ISO 주차 — Postgres EXTRACT(week) 와 같은 수(SQLite 3.46+)
  week: "%V",
  epoch: "%s",
};

const SQLITE_TRUNC: Record<string, string> = {
  year: "%Y-01-01 00:00:00",
  month: "%Y-%m-01 00:00:00",
  day: "%Y-%m-%d 00:00:00",
  hour: "%Y-%m-%d %H:00:00",
  minute: "%Y-%m-%d %H:%M:00",
  second: "%Y-%m-%d %H:%M:%S",
};

const sqlite: Dialect = {
  name: "sqlite",
  value: (value) => sql`${typeof value === "boolean" ? (value ? 1 : 0) : value}`,
  number: (value) => sql`${value}`,
  timestamp: (text) => sql`${text}`,
  // 둘째 꼴부터는 글자로 박는다 — 목록이 길면 변수가 두 배가 되어 SQLite 의 상한(32,766개)을 넘는다
  sameTimestamp(text) {
    if (!text.includes(".")) return [sql`${text}`, sql.lit(`${text}.000000`)];
    // 소수 초는 '.125' 로도 '.125000' 으로도 저장한다 — 끝의 0 을 뗀 꼴부터 여섯 자리까지
    const shortest = text.replace(/0+$/, "");
    const spellings = Array.from({ length: text.length - shortest.length }, (_, i) => sql.lit(shortest.padEnd(shortest.length + i + 1, "0")));
    return [sql`${shortest}`, ...spellings];
  },
  date: (text) => sql`${text}`,
  text: (value) => sql`${value}`,
  castText: (expr) => sql`CAST(${expr} AS VARCHAR)`,
  castFloat: (expr) => sql`CAST(${expr} AS REAL)`,
  ilike: (lowered, pattern) => sql<boolean>`${lowered} LIKE lower(${pattern}) ${ESCAPE_CLAUSE}`,
  extract(field, expr) {
    if (field === "quarter") return sql`((CAST(strftime('%m', ${expr}) AS INTEGER) + 2) / 3)`;
    return sql`CAST(strftime(${sql.lit(SQLITE_EXTRACT[field] ?? "%Y")}, ${expr}) AS INTEGER)`;
  },
  dateTrunc(precision, expr) {
    if (precision === "quarter") {
      return sql`printf('%s-%02d-01 00:00:00', strftime('%Y', ${expr}), ((CAST(strftime('%m', ${expr}) AS INTEGER) - 1) / 3) * 3 + 1)`;
    }
    // ISO 주의 시작(월요일) — Python `_truncate_datetime` 의 week 와 같다
    if (precision === "week") return sql`strftime('%Y-%m-%d 00:00:00', ${expr}, '-6 days', 'weekday 1')`;
    return sql`strftime(${sql.lit(SQLITE_TRUNC[precision] ?? SQLITE_TRUNC.day!)}, ${expr})`;
  },
  dateOnly: (expr) => sql`date(${expr})`,
  falseLiteral: sql`0`,
};

const postgres: Dialect = {
  name: "postgres",
  value: (value) => sql`${value}`,
  number: (value) => (Number.isSafeInteger(value) ? sql`CAST(${value} AS BIGINT)` : sql`CAST(${value} AS DOUBLE PRECISION)`),
  timestamp: (text) => sql`CAST(${text} AS TIMESTAMP)`,
  sameTimestamp: (text) => [postgres.timestamp(text)],
  date: (text) => sql`CAST(${text} AS DATE)`,
  text: (value) => sql`CAST(${value} AS TEXT)`,
  castText: (expr) => sql`CAST(${expr} AS VARCHAR)`,
  castFloat: (expr) => sql`CAST(${expr} AS DOUBLE PRECISION)`,
  ilike: (lowered, pattern) => sql<boolean>`${lowered} ILIKE ${pattern} ${ESCAPE_CLAUSE}`,
  // numeric 은 드라이버가 글자로 준다 — 실수로 받아 JSON 숫자로 낸다
  extract: (field, expr) => sql`CAST(EXTRACT(${sql.raw(field)} FROM ${expr}) AS DOUBLE PRECISION)`,
  dateTrunc: (precision, expr) => sql`date_trunc(${sql.lit(precision)}, ${expr})`,
  dateOnly: (expr) => sql`CAST(${expr} AS DATE)`,
  falseLiteral: sql`false`,
};

export const DIALECTS: Record<DialectName, Dialect> = { sqlite, postgres };

/** Kysely 인스턴스의 방언 — 어댑터로 판정한다. 다른 방언(MySQL · MSSQL)은 아직 시험하지 않아 막는다. */
export function detectDialect(db: Kysely<any>): DialectName {
  const adapter = db.getExecutor().adapter;
  if (adapter instanceof PostgresAdapter) return "postgres";
  if (adapter instanceof SqliteAdapter) return "sqlite";
  // Kysely 가 둘 깔려 instanceof 가 어긋날 때 — 이름으로 한 번 더 본다
  const name = adapter?.constructor?.name ?? "";
  if (/postgres/i.test(name)) return "postgres";
  if (/sqlite/i.test(name)) return "sqlite";
  throw new Error(`koko-table-server-node: 지원하지 않는 Kysely 방언이다 (${name || "알 수 없음"}) — sqlite · postgres 만 된다. options.dialect 로 정할 수 있다`);
}

/** better-sqlite3 의 Database 중 이 패키지가 쓰는 부분 — 드라이버를 의존성으로 끌지 않으려고 모양만 적는다. */
export interface SqliteFunctionHost {
  function(name: string, options: { deterministic?: boolean; varargs?: boolean }, fn: (...args: any[]) => unknown): unknown;
  prepare(source: string): { get(...params: unknown[]): unknown };
}

function regexpReplace(value: unknown, pattern: unknown, replacement: unknown, flags?: unknown): unknown {
  if (value === null || value === undefined) return null;
  const flagText = typeof flags === "string" ? flags : "";
  const regex = new RegExp(String(pattern), `u${flagText.includes("g") ? "g" : ""}${flagText.includes("i") ? "i" : ""}`);
  return String(value).replace(regex, String(replacement ?? ""));
}

function hasFunction(database: SqliteFunctionHost, probe: string): boolean {
  try {
    database.prepare(`SELECT ${probe}`).get();
    return true;
  } catch {
    return false;
  }
}

/**
 * SQLite 연결에 Postgres 함수를 심는다 — `regexp_replace(text, pattern, replacement, flags)`(공백을 지우는 `fuzzy` · 전역 검색),
 * 그리고 수학 함수를 빼고 빌드된 SQLite 라면 `trunc` · `floor`(피벗 AVG · 범위 변환). 연결마다 한 번 부른다.
 *
 * ```ts
 * const database = new Database("app.db");
 * registerSqliteFunctions(database);
 * const db = new Kysely<any>({ dialect: new SqliteDialect({ database }) });
 * ```
 */
export function registerSqliteFunctions<T extends SqliteFunctionHost>(database: T): T {
  database.function("regexp_replace", { deterministic: true, varargs: true }, regexpReplace);
  if (!hasFunction(database, "trunc(1.5)")) {
    database.function("trunc", { deterministic: true }, (value: unknown) =>
      value === null || value === undefined || !Number.isFinite(Number(value)) ? null : Math.trunc(Number(value)),
    );
  }
  if (!hasFunction(database, "floor(1.5)")) {
    database.function("floor", { deterministic: true }, (value: unknown) =>
      value === null || value === undefined || !Number.isFinite(Number(value)) ? null : Math.floor(Number(value)),
    );
  }
  return database;
}
