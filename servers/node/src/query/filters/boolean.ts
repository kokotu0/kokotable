import { sql, type RawBuilder, type SqlBool } from "kysely";
import type { Dialect } from "../../dialect.js";
import { PathError, pyRepr } from "../../errors.js";
import { EMPTY_FILTER_VALUE, or } from "./common.js";

/** 참거짓 읽기 — true/false · 1/0 · 그 글자(앞뒤 공백 · 대소문자 무시). 나머지는 `undefined`. */
export function filterValueToBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  const text = typeof value === "string" ? value.trim().toLowerCase() : value;
  if (text === 1 || text === "1" || text === "true") return true;
  if (text === 0 || text === "0" || text === "false") return false;
  return undefined;
}

/** 참거짓 열의 값 하나 — 읽을 수 없으면 400. */
export function readBoolean(value: unknown): boolean {
  const wanted = filterValueToBoolean(value);
  if (wanted === undefined) throw new PathError(`불리언 필터 값이 아니다: ${pyRepr(value)}`);
  return wanted;
}

export function booleanCondition(dialect: Dialect, expr: RawBuilder<unknown>, value: unknown): RawBuilder<SqlBool> {
  const items = Array.isArray(value) ? value : [value];
  const conditions = items.map((item) => {
    // '(비어 있음)' 선택지는 값이 없는 행이다
    if (item === EMPTY_FILTER_VALUE) return sql<SqlBool>`${expr} IS NULL`;
    return sql<SqlBool>`${expr} = ${dialect.value(readBoolean(item))}`;
  });
  if (conditions.length === 0) throw new PathError("불리언 필터 값이 비어 있다");
  return or(conditions);
}
