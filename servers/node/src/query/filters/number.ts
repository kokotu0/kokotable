import { sql, type RawBuilder, type SqlBool } from "kysely";
import type { Dialect } from "../../dialect.js";
import { PathError } from "../../errors.js";
import { EMPTY_FILTER_VALUE, toNumber, TRUE } from "./common.js";

/** 숫자로 읽기 — 코어 `toNumber`(클라이언트 모드와 같은 읽기). 참 · 거짓은 1 · 0(Python `_to_number`). */
function readNumber(value: unknown): unknown {
  if (typeof value === "boolean") return value ? 1 : 0;
  return toNumber(value);
}

function numberValue(dialect: Dialect, value: unknown): RawBuilder<unknown> {
  return typeof value === "number" ? dialect.number(value) : dialect.value(value);
}

export function numberCondition(dialect: Dialect, expr: RawBuilder<unknown>, operator: string, raw: unknown): RawBuilder<SqlBool> {
  if (operator === "isEmpty") return raw === false ? sql<SqlBool>`${expr} IS NOT NULL` : sql<SqlBool>`${expr} IS NULL`;
  let value = raw;
  if (Array.isArray(value)) {
    if (value.length === 2 && ["between", "betweenInclusive", "outsideRange"].includes(operator)) {
      const lo = readNumber(value[0]);
      const hi = readNumber(value[1]);
      // 두 경계가 다 비면 조건 없음, 한쪽만이면 열림 · 닫힘 없이 포함 비교 — 범위 밖은 그 여집합
      if (lo === null && hi === null) return TRUE;
      const v = (x: unknown) => numberValue(dialect, x);
      if (hi === null) return operator === "outsideRange" ? sql<SqlBool>`${expr} < ${v(lo)}` : sql<SqlBool>`${expr} >= ${v(lo)}`;
      if (lo === null) return operator === "outsideRange" ? sql<SqlBool>`${expr} > ${v(hi)}` : sql<SqlBool>`${expr} <= ${v(hi)}`;
      if (operator === "between") return sql<SqlBool>`(${expr} > ${v(lo)} AND ${expr} < ${v(hi)})`;
      if (operator === "betweenInclusive") return sql<SqlBool>`(${expr} >= ${v(lo)} AND ${expr} <= ${v(hi)})`;
      return sql<SqlBool>`(${expr} < ${v(lo)} OR ${expr} > ${v(hi)})`;
    }
    value = value.length > 0 ? value[0] : null;
  }
  const number = readNumber(value);
  if (number === null) {
    // 빈 입력은 조건 없음 — 비교 연산자에 NULL 을 넣으면 아무 행도 남지 않는다
    if (["lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo"].includes(operator)) return TRUE;
    return operator === "notEquals" ? sql<SqlBool>`${expr} IS NOT NULL` : sql<SqlBool>`${expr} IS NULL`;
  }
  const v = numberValue(dialect, number);
  switch (operator) {
    case "notEquals":
      return sql<SqlBool>`${expr} <> ${v}`;
    case "lessThan":
      return sql<SqlBool>`${expr} < ${v}`;
    case "lessThanOrEqualTo":
      return sql<SqlBool>`${expr} <= ${v}`;
    case "greaterThan":
      return sql<SqlBool>`${expr} > ${v}`;
    case "greaterThanOrEqualTo":
      return sql<SqlBool>`${expr} >= ${v}`;
    default:
      return sql<SqlBool>`${expr} = ${v}`;
  }
}

/** 숫자 칸에 숫자로 읽을 수 없는 값 — DB 까지 보내면 캐스팅에서 500 이 난다. 틀린 요청은 서버 오류가 아니다. */
export function rejectUncastable(value: unknown): void {
  const check = (item: unknown) => {
    if (item === null || item === undefined || typeof item === "number" || typeof item === "boolean") return;
    if (typeof item === "string") {
      const text = item.trim();
      // 'NaN' · 'Infinity' 는 숫자로 견줄 수 없다 — EMPTY 는 목록의 '값 없는 칸'
      if (text === "" || item === EMPTY_FILTER_VALUE || Number.isFinite(Number(text))) return;
      throw new PathError(`숫자 컬럼에 '${item}' 를 넣을 수 없다 (코드 컬럼이면 라벨이 아니라 idx 를 보내야 한다)`);
    }
    if (Array.isArray(item)) throw new PathError("숫자 컬럼에 넣을 수 없는 값 타입: list");
  };
  if (Array.isArray(value)) value.forEach(check);
  else if (value === null || typeof value !== "object") check(value);
}
