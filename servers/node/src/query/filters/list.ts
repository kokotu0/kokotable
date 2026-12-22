import { sql, type RawBuilder, type SqlBool } from "kysely";
import type { Dialect } from "../../dialect.js";
import type { ColumnType } from "../../table.js";
import { DateParseError, formatDate, formatDateTime, parseIsoWall } from "./date.js";
import { EMPTY_FILTER_VALUE, TRUE, category, and, or, not, filterValueToBoolean } from "./common.js";

/** 목록 값 하나를 열 타입으로 읽는다 — 숫자 글자는 숫자, 'false' 는 거짓, 시각은 저장 꼴 전부('T' 든 공백이든 같은 시각). */
function listValues(dialect: Dialect, type: ColumnType, item: unknown): RawBuilder<unknown>[] {
  const kind = category(type);
  if (kind === "number" && typeof item === "string" && item.trim() !== "") return [dialect.number(Number(item))];
  if (kind === "boolean") {
    const wanted = filterValueToBoolean(item);
    if (wanted !== undefined) return [dialect.value(wanted)];
  }
  if (kind === "date" && typeof item === "string") {
    try {
      const { wall, dateOnly } = parseIsoWall(item);
      return type === "date" && dateOnly ? [dialect.date(formatDate(wall))] : dialect.sameTimestamp(formatDateTime(wall));
    } catch (error) {
      if (!(error instanceof DateParseError)) throw error;
    }
  }
  return [typeof item === "number" ? dialect.number(item) : dialect.value(item)];
}

export function listCondition(dialect: Dialect, expr: RawBuilder<unknown>, type: ColumnType, operator: string, raw: unknown): RawBuilder<SqlBool> {
  if (operator === "between" && Array.isArray(raw) && raw.length === 2) {
    // 빈 경계(null · '')는 그쪽이 열린 것 — 날짜 · 숫자의 between 과 같은 읽기
    const open = (item: unknown) => item === null || item === "";
    const parts: RawBuilder<SqlBool>[] = [];
    if (!open(raw[0])) parts.push(sql<SqlBool>`${expr} >= ${listValues(dialect, type, raw[0])[0]!}`);
    if (!open(raw[1])) parts.push(sql<SqlBool>`${expr} <= ${listValues(dialect, type, raw[1]).at(-1)!}`);
    return parts.length ? and(parts) : TRUE;
  }
  // 스칼라는 한 칸 목록 — 글자를 글자 단위로 쪼개지 않는다. 빈 글자 · null 은 빼고(목록의 null 은 무시) EMPTY 는 '값 없음' 으로 읽는다
  let values = (Array.isArray(raw) ? raw : [raw]).filter((item) => item !== "" && item !== null && item !== undefined);
  const includeEmpty = values.includes(EMPTY_FILTER_VALUE);
  values = values.filter((item) => item !== EMPTY_FILTER_VALUE);
  const negate = operator === "notIn" || operator === "notInArray";
  // 빈 글자는 글자 칸에서만 '값 없음' 이다 — 숫자 칸에 '' 를 견주면 Postgres 가 캐스팅에서 터진다
  const textual = category(type) === "text";
  const conditions: RawBuilder<SqlBool>[] = [];
  if (includeEmpty) {
    if (negate) conditions.push(textual ? sql<SqlBool>`(${expr} IS NOT NULL AND ${expr} <> '')` : sql<SqlBool>`${expr} IS NOT NULL`);
    else conditions.push(textual ? sql<SqlBool>`(${expr} IS NULL OR ${expr} = '')` : sql<SqlBool>`${expr} IS NULL`);
  }
  if (values.length > 0) {
    const list = sql.join(values.flatMap((item) => listValues(dialect, type, item)));
    // 제외는 SQL 3값 논리라 NULL 칸을 남기지 않는다 — NULL 은 '목록에 없음' 이 아니라 '알 수 없음' 이다
    conditions.push(negate ? not(sql<SqlBool>`${expr} IN (${list})`) : sql<SqlBool>`${expr} IN (${list})`);
  }
  if (conditions.length === 0) return TRUE;
  return negate ? and(conditions) : or(conditions);
}
