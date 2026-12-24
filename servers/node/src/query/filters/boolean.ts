import { sql, type RawBuilder, type SqlBool } from "kysely";
import type { Dialect } from "../../dialect.js";
import { PathError, pyRepr } from "../../errors.js";
import { EMPTY_FILTER_VALUE, filterValueToBoolean, or } from "./common.js";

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
