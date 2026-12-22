import { sql, type RawBuilder, type SqlBool } from "kysely";
import type { ColumnType } from "../../table.js";

/** 한 칸이 여러 열을 보는 필터의 경로 구분자 — `name|memo`. */
export const ANY_OF_SEPARATOR = "|";
export const TRUE = sql<SqlBool>`(1 = 1)`;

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

// 프론트 코어(packages/core/src)의 필터 규칙 파일을 그대로 쓴다 — 연산자 표 · 텍스트 논리식 · 값 읽기가
// 클라이언트 모드와 한 벌이어야 두 모드가 같은 요청에 같은 답을 낸다.
// npm `kokotable` 에 기대지 않는다: 그 패키지는 React 를 필수 peer 로 둔다. 이 파일만 저장소의 코어를 가리키고
// 빌드(tsup)가 가리킨 파일을 dist 에 묶는다. React · @tanstack 을 끌고 오지 않는 파일만 고른다 —
// tests/bundle.test.ts 가 묶음에 그런 import 가 없는지 막는다.
export {
  readTextLogic,
  TextLogicError,
  MAX_TEXT_LOGIC_TERMS,
  OP_SYMBOLS,
} from "../../../../../packages/core/src/filters/text";
export type { LinearFilterValue } from "../../../../../packages/core/src/filters/linear";
export { toNumber } from "../../../../../packages/core/src/filters/number";
export {
  ALL_FILTER_VALUE,
  EMPTY_FILTER_VALUE,
  filterValueToBoolean,
  toListFilterValue,
} from "../../../../../packages/core/src/filters/list";
export { resolvePeriod, PERIOD_TOKENS } from "../../../../../packages/core/src/filters/date";
export { isUnsetFilterValue } from "../../../../../packages/core/src/utils/getValue";
export { normalizeSearchText } from "../../../../../packages/core/src/utils/compare";
export {
  BOOLEAN_OPERATORS,
  DATE_OPERATORS,
  LINEAR_OPERATORS,
  LIST_OPERATORS,
  NUMBER_OPERATORS,
  RELATION_OPERATORS,
  TEXT_OPERATORS,
  isValuelessOperator,
  type FilterOperator,
} from "../../../../../packages/core/src/filters/operators";
