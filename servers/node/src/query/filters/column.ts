import { sql, type RawBuilder, type SqlBool } from "kysely";
import { PathError, badRequest } from "../../errors.js";
import type { ColumnType } from "../../table.js";
import type { Scope } from "../scope.js";
import { booleanCondition } from "./boolean.js";
import {
  ALL_FILTER_VALUE,
  BOOLEAN_OPERATORS,
  DATE_OPERATORS,
  LINEAR_OPERATORS,
  LIST_OPERATORS,
  NUMBER_OPERATORS,
  RELATION_OPERATORS,
  TEXT_OPERATORS,
  isUnsetFilterValue,
  VALUELESS_OPERATORS,
  ANY_OF_SEPARATOR,
  includes,
  category,
  rejectSizeOperator,
  not,
  or,
} from "./common.js";
import { dateCondition } from "./date.js";
import { linearCondition } from "./linear.js";
import { listCondition } from "./list.js";
import { numberCondition, rejectUncastable } from "./number.js";
import { relationCondition } from "./relation.js";
import { TextLogicError, textCondition } from "./text.js";

function rejectNonScalar(value: unknown): void {
  const items = Array.isArray(value) ? value : [value];
  const nonScalar = (item: unknown) => item !== null && typeof item === "object";
  if ((value !== null && typeof value === "object" && !Array.isArray(value)) || items.some(nonScalar)) {
    throw new PathError("필터 값 형식이 올바르지 않다 (스칼라 또는 스칼라 목록이어야 한다)");
  }
}

/** 스칼라 계열 조건 — 열 종류와 연산자로 고른다(Python `_scalar_condition` 과 같은 차례). */
function scalarCondition(scope: Scope, expr: RawBuilder<unknown>, type: ColumnType, operator: string, value: unknown): RawBuilder<SqlBool> {
  const dialect = scope.dialect;
  const kind = category(type);
  if (operator === "isEmpty") return value === false ? sql<SqlBool>`${expr} IS NOT NULL` : sql<SqlBool>`${expr} IS NULL`;
  if (kind === "number" && includes(NUMBER_OPERATORS, operator)) return numberCondition(dialect, expr, operator, value);
  if (kind === "date" && includes(DATE_OPERATORS, operator)) return dateCondition(scope, expr, type, operator, value);
  if (kind === "boolean" && includes(BOOLEAN_OPERATORS, operator)) return booleanCondition(dialect, expr, value);
  // 글자 비교로 떨어지면 저장 꼴(1 · true)과 견줘 값이 있는 행이 모두 남았다 — NULL 은 어느 쪽에도 걸리지 않는다
  if (kind === "boolean" && operator === "notEquals") return not(booleanCondition(dialect, expr, value));
  if (includes(LIST_OPERATORS, operator)) return listCondition(dialect, expr, type, operator, value);
  if (includes(TEXT_OPERATORS, operator)) return textCondition(dialect, expr, operator, value);
  // 아무 데도 맞지 않으면 텍스트 fuzzy — Python 의 옛 동작과 같다
  return textCondition(dialect, expr, "fuzzy", value);
}

function textLogicRejection(path: string, error: TextLogicError) {
  // 경로는 맞고 값이 틀렸다 — '해석할 수 없는 컬럼 경로' 가 아니다. 문구는 클라이언트 모드의 FilterValueError 와 같다
  return badRequest(`${path}: 텍스트 논리식이 올바르지 않습니다 — ${error.message}`);
}

function anyOfCondition(scope: Scope, paths: string[], operator: string, value: unknown): RawBuilder<SqlBool> | null {
  for (const path of paths) scope.authorize(path, "columnFilters");
  const conditions: RawBuilder<SqlBool>[] = [];
  for (const path of paths) {
    try {
      const field = scope.field(path);
      if (field.kind === "relation") throw new PathError("관계 경로는 여러 컬럼 필터(`a|b`)에 쓸 수 없다");
      rejectNonScalar(value);
      rejectSizeOperator(path, field.type, operator);
      if (category(field.type) === "number") rejectUncastable(value, operator);
      conditions.push(scope.wrap(field, scalarCondition(scope, field.sql, field.type, operator, value)));
    } catch (error) {
      if (error instanceof TextLogicError) throw textLogicRejection(path, error);
      if (error instanceof PathError) scope.invalid.push(`${path}: ${error.message}`);
      else throw error;
    }
  }
  return conditions.length > 0 ? or(conditions) : null;
}

/** 열 필터 하나의 조건 — 걸 것이 없으면 `null`. Python `_filter_condition` 과 같은 차례(허용 → 해석 → 값 검사 → 종류별 조건). */
function filterCondition(scope: Scope, path: string, operator: string, value: unknown): RawBuilder<SqlBool> | null {
  // custom 은 앱이 따로 거르는 자리다 — 경로 · 값 검사 없이 조건을 걸지 않는다(여러 열 id 도 같다)
  if (operator === "custom") return null;
  // 선형결합 필터는 관계를 값에서 읽는다 — id 는 이름일 뿐이라 가르지 않는다
  if (includes(LINEAR_OPERATORS, operator)) return linearCondition(scope, operator, value);
  if (path.includes(ANY_OF_SEPARATOR)) {
    const paths = path.split(ANY_OF_SEPARATOR).map((part) => part.trim()).filter(Boolean);
    if (paths.length > 1) return anyOfCondition(scope, paths, operator, value);
  }
  scope.authorize(path, "columnFilters");
  try {
    const field = scope.field(path);
    if (field.kind === "value" && category(field.type) === "number") rejectUncastable(value, operator);
    if (field.kind === "relation") {
      if (includes(RELATION_OPERATORS, operator)) return relationCondition(scope, field, operator, value);
      // 관계 자체에 스칼라 연산자를 걸면 뜻이 없다
      throw new PathError(`관계 경로에는 관계 연산자(hasAny/hasAll/hasChild/hasNotChild)만 쓸 수 있다 (${operator})`);
    }
    rejectNonScalar(value);
    rejectSizeOperator(path, field.type, operator);
    return scope.wrap(field, scalarCondition(scope, field.sql, field.type, operator, value));
  } catch (error) {
    if (error instanceof TextLogicError) throw textLogicRejection(path, error);
    if (error instanceof PathError) {
      scope.invalid.push(`${path}: ${error.message}`);
      return null;
    }
    throw error;
  }
}

/** 값이 없는 필터는 건너뛴다 — `null` · `""` · `[]`(빈 칸뿐인 배열) · `_ALL_SELECTED`. 값 없는 연산자(empty …)는 값이 `null` 이어도 건다. */
function skipFilter(operator: string, value: unknown): boolean {
  if (value === ALL_FILTER_VALUE || (Array.isArray(value) && value.includes(ALL_FILTER_VALUE))) return true;
  return !includes(VALUELESS_OPERATORS, operator) && isUnsetFilterValue(value);
}

export function applyColumnFilters(scope: Scope, filters: readonly { id: string; value: unknown }[], filterFns: Record<string, string>): void {
  for (const filter of filters) {
    const operator = Object.hasOwn(filterFns, filter.id) ? filterFns[filter.id]! : "fuzzy";
    if (skipFilter(operator, filter.value)) continue;
    // 값 없는 연산자에 값이 비어 오면 `true` 로 본다(프론트가 싣는 값)
    const value = filter.value === null || filter.value === undefined ? true : filter.value;
    const condition = filterCondition(scope, filter.id, operator, value);
    if (condition) scope.conditions.push(condition);
  }
}
