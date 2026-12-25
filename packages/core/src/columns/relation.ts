/**
 * 관계(1:N) 열 — `type: "relation"`. 슬라이스 `RelationMeta { relationColumns }` 에 앱이 적은 `fields` 가 그대로 남는다.
 * 하위 컬럼 `type`/`operators`/`options` 는 조건 편집기의 연산자·기본값·값 입력을 정한다
 * (`relationConditionOperators` · `relationConditionDefaultValue` · `newRelationCondition`).
 * 읽는 곳: mui `filter/inputs/RelationFilterInput.tsx` · `filter/CompactFilterField.tsx`(요약 문구);
 * addons `aiColumnMeta.ts` · `describeColumns.ts`(AI 컨텍스트 — 컬럼 정의만 읽는 쪽이 자식 구조를 안다).
 */
import type { RelationCondition } from "../filters/relation";
import type { RelationField } from "./defineColumns";
import { loadedItemsOf } from "./options";
import { isLoadedOptions, type LoadedOptions } from "./props";
import type { ColumnMetaSource } from "./read";

/** 관계 조건 한 줄의 연산자 — `RelationCondition["operator"]` 와 같다 */
export type RelationConditionOperator = RelationCondition["operator"];

/** `type: "select"` 하위 컬럼의 값 선택지 */
export interface RelationInnerOption {
  /** 선택한 관계 값의 식별자. */
  value: string | number;
  /** 관계 값의 표시 이름. */
  label: string;
  /** `type: "tree"` 선택지의 부모 값 — 없으면 맨 위 단계 */
  parent?: string | number;
}

/** 조건 연산자 전체 — `type` 을 모르는 하위 컬럼이 받는 목록 */
export const RELATION_CONDITION_OPERATORS: readonly RelationConditionOperator[] = [
  "equals", "notEquals", "contains", "notContains", "startsWith", "endsWith", "empty", "notEmpty",
  "greaterThan", "greaterThanOrEqualTo", "lessThan", "lessThanOrEqualTo",
  "isNull", "isNotNull",
];

/**
 * 하위 컬럼 타입별 조건 연산자 — **첫 번째가 기본값**이다.
 *
 */
export const RELATION_OPERATORS_BY_TYPE = {
  text: ["contains", "notContains", "equals", "notEquals", "startsWith", "endsWith", "empty", "notEmpty"],
  number: ["equals", "notEquals", "greaterThan", "lessThan", "greaterThanOrEqualTo", "lessThanOrEqualTo"],
  boolean: ["equals", "notEquals"],
  select: ["equals"],
  tree: ["equals"],
  isNull: ["isNull", "isNotNull"],
} as const satisfies Readonly<Record<string, readonly RelationConditionOperator[]>>;

/** 하위 컬럼 타입 `D` 에 적을 수 있는 연산자 — 그 타입의 것과, 어느 타입이나 되는 빈 값 찾기 */
export type RelationOperatorOf<D extends keyof typeof RELATION_OPERATORS_BY_TYPE> =
  (typeof RELATION_OPERATORS_BY_TYPE)[D][number] | "isNull" | "isNotNull";

/** 이 하위 컬럼에 보일 연산자 — 컬럼 `operators` > `type` 표 > 전체 */
export function relationConditionOperators(column?: RelationField): readonly RelationConditionOperator[] {
  if (column?.operators?.length) return column.operators;
  const byType = column?.type ? RELATION_OPERATORS_BY_TYPE[column.type] : undefined;
  return byType ?? RELATION_CONDITION_OPERATORS;
}

/** 값을 안 쓰는 조건 연산자 — 값 입력을 그리지 않는다 */
export function isValuelessConditionOperator(operator: RelationConditionOperator): boolean {
  return operator === "isNull" || operator === "isNotNull" || operator === "empty" || operator === "notEmpty";
}

/** 하위 컬럼의 선택지 — `load(fn)` 이면 받은 목록이고, 아직 못 받았으면 비어 있다 */
export function relationOptionsOf(column?: RelationField): readonly RelationInnerOption[] {
  const options = column?.options;
  if (isLoadedOptions(options)) return loadedItemsOf(options as LoadedOptions<RelationInnerOption>) ?? [];
  return (options as readonly RelationInnerOption[] | undefined) ?? [];
}

/**
 * 하위 컬럼·연산자에 맞는 기본값 —
 * text `""` · number `0` · boolean `true` · select 첫 선택지 · 값을 안 쓰는 연산자 `true`.
 */
export function relationConditionDefaultValue(
  column?: RelationField,
  operator?: RelationConditionOperator,
): RelationCondition["value"] {
  if (operator && isValuelessConditionOperator(operator)) return true;
  switch (column?.type) {
    case "number": return 0;
    case "boolean": return true;
    case "select": return relationOptionsOf(column)[0]?.value ?? "";
    case "tree": return [];
    case "isNull": return true;
    default: return "";
  }
}

/** 하위 컬럼 하나로 새 조건 한 줄 — 연산자는 그 타입의 첫 번째, 값은 그 타입의 기본값 */
export function newRelationCondition(column?: RelationField): RelationCondition {
  const operator = relationConditionOperators(column)[0] ?? "equals";
  return { column: column?.key ?? "", operator, value: relationConditionDefaultValue(column, operator) };
}

/** 열 meta 의 관계 슬라이스 — 하위 컬럼 목록(`relationColumns`)을 담는다. 읽기는 `relationColumnsOf`. */
export interface RelationMeta {
  /** 1:N 관계 컬럼의 하위 필드 */
  relationColumns?: readonly RelationField[];
}

/** 관계 하위 컬럼 읽기 — 없으면 `undefined` */
export function relationColumnsOf(column: ColumnMetaSource): readonly RelationField[] | undefined {
  return (column?.meta as RelationMeta | undefined)?.relationColumns;
}
