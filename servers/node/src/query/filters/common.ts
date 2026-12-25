import { sql, type RawBuilder, type SqlBool } from "kysely";
import { badRequest } from "../../errors.js";
import type { ColumnType } from "../../table.js";

/** 한 칸이 여러 열을 보는 필터의 경로 구분자 — `name|memo`. */
export const ANY_OF_SEPARATOR = "|";
export const TRUE = sql<SqlBool>`(1 = 1)`;
export const FALSE = sql<SqlBool>`(1 = 0)`;

export const includes = (list: readonly string[], op: string) => list.includes(op);
type Category = "number" | "date" | "boolean" | "text";

export function category(type: ColumnType): Category {
  if (type === "integer" || type === "number") return "number";
  if (type === "date" || type === "datetime") return "date";
  if (type === "boolean") return "boolean";
  return "text";
}

export const and = (conditions: RawBuilder<SqlBool>[]) => (conditions.length === 1 ? conditions[0]! : sql<SqlBool>`(${sql.join(conditions, sql` AND `)})`);
export const or = (conditions: RawBuilder<SqlBool>[]) => (conditions.length === 1 ? conditions[0]! : sql<SqlBool>`(${sql.join(conditions, sql` OR `)})`);
export const not = (condition: RawBuilder<SqlBool>) => sql<SqlBool>`NOT (${condition})`;

/** 목록 필터의 '(비어 있음)' 선택지. */
export const EMPTY_FILTER_VALUE = "EMPTY";
/** 목록 필터의 '전체' 선택지 — 필터를 통째로 건너뛴다. */
export const ALL_FILTER_VALUE = "_ALL_SELECTED";

export const TEXT_OPERATORS = [
  "equals", "notEquals",
  "contains", "notContains", "startsWith", "endsWith", "fuzzy", "empty", "notEmpty",
];
/** 크기 비교는 숫자와 날짜 열에서만 뜻이 있다. 이름은 열 필터(`…OrEqualTo`)와 관계 조건(`…OrEqual`)이 다르다. 경로는 맞으므로 그 말 없이 까닭만 적은 400 이다. */
export function rejectSizeOperator(path: string, type: ColumnType, operator: string): void {
  if (!/^(?:less|greater)Than/.test(operator) || ["number", "date"].includes(category(type))) return;
  throw badRequest(`${path}: 크기 비교(${operator})는 숫자 · 날짜 열에만 쓸 수 있다`);
}

export const NUMBER_OPERATORS = [
  "equals", "notEquals", "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo",
  "between", "betweenInclusive", "outsideRange", "isEmpty",
];
/** `isEmpty` 는 열 종류를 보기 전에 처리해 여기 없다. */
export const DATE_OPERATORS = [
  "equals", "notEquals", "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo",
  "between", "betweenInclusive", "dateBetween", "inPeriod",
];
export const LIST_OPERATORS = ["in", "notIn", "between", "inArray", "inArrayFilter", "notInArray"];
export const BOOLEAN_OPERATORS = ["equals"];
export const RELATION_OPERATORS = ["hasAny", "hasAll", "hasChild", "hasNotChild"];
export const LINEAR_OPERATORS = ["linearExact", "linearContains", "linearExists"];

/** 값을 읽지 않는 연산자 — 값이 비어 와도 필터를 건다. */
export const VALUELESS_OPERATORS = ["empty", "notEmpty", "isEmpty", "hasChild", "hasNotChild"];

/** 필터 값이 비었는가 — 빈 필터는 걸지 않는다. */
export function isUnsetFilterValue(value: unknown): boolean {
  const unset = (item: unknown) => item === undefined || item === null || item === "";
  return Array.isArray(value) ? value.every(unset) : unset(value);
}

/** 검색어에서 공백을 모두 지우고 소문자로. */
export const normalizeSearchText = (text: string) => text.replace(/\s+/g, "").toLowerCase();
