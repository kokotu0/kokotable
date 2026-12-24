/**
 * 관계(1:N) 열 — `type: "relation"`. 슬라이스 `RelationMeta { relationColumns }`.
 * 하위 컬럼 `type`/`operators`/`options` 는 조건 편집기의 연산자·기본값·값 입력을 정한다
 * (`relationConditionOperators` · `relationConditionDefaultValue` · `newRelationCondition`).
 * 읽는 곳: mui `filter/inputs/RelationFilterInput.tsx` · `filter/CompactFilterField.tsx`(요약 문구);
 * core `contracts/aiColumnMeta.ts` · `contracts/describeColumns.ts`(AI 컨텍스트 — 컬럼 정의만 읽는 쪽이 자식 구조를 안다).
 */
import type { RelationCondition } from "../../filters/relation";
import type { ColumnMetaSource } from "../read";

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

/** 관계 열의 하위 컬럼 하나 — 조건 편집기에서 고를 필드와, 그 연산자 · 값 입력을 정하는 `type` · `operators` · `options`. */
export interface RelationInnerColumn {
  /** 관계 행 안에서 비교할 필드 경로. */
  key: string;
  /** 관계 필드의 표시 이름. */
  label: string;
  /**
   * 하위 컬럼 타입 — 조건 편집기의 연산자 목록·기본값·값 입력 모양을 정한다.
   * `string` · `number` · `boolean` · `select` · `tree`(단계 경로, `levels`) · `isNull`. 모르는 값이면 전체 연산자에 기본 `equals`.
   */
  type?: string;
  /** 이 컬럼에만 허용할 연산자 (첫 번째가 기본) — 주면 `type` 표보다 우선한다 */
  operators?: readonly RelationConditionOperator[];
  /** `type: "select"` 값 입력의 선택지 · `type: "tree"` 의 나무 선택지(`parent` 로 잇는다) */
  options?: RelationInnerOption[];
  /**
   * `type: "tree"` 의 단계 필드(자식 행 안의 경로, 위 → 아래) — 조건 값은 고른 경로 목록이고,
   * 요청에는 경로마다 단계별 `equals` 조건 묶음으로 펴서 실린다(`expandRelationTrees`). `key` 는 조건 편집기의 이름일 뿐이다.
   */
  levels?: readonly string[];
  /** `type: "tree"` 선택지를 편집기가 열릴 때 불러온다 — 주면 `options` 대신 쓴다(한 번 불러 기억한다) */
  loadOptions?: () => Promise<RelationInnerOption[]>;
}

/** 조건 연산자 전체 — `type` 을 모르는 하위 컬럼이 받는 목록 */
export const RELATION_CONDITION_OPERATORS: readonly RelationConditionOperator[] = [
  "equals", "notEquals", "contains", "notContains",
  "greaterThan", "greaterThanOrEqualTo", "lessThan", "lessThanOrEqualTo",
  "isNull", "isNotNull",
];

/**
 * 하위 컬럼 타입별 조건 연산자 — **첫 번째가 기본값**이다.
 *
 */
export const RELATION_OPERATORS_BY_TYPE: Readonly<Record<string, readonly RelationConditionOperator[]>> = {
  string: ["contains", "notContains", "equals", "notEquals"],
  number: ["equals", "notEquals", "greaterThan", "lessThan", "greaterThanOrEqualTo", "lessThanOrEqualTo"],
  boolean: ["equals", "notEquals"],
  select: ["equals"],
  tree: ["equals"],
  isNull: ["isNull", "isNotNull"],
};

/** 이 하위 컬럼에 보일 연산자 — 컬럼 `operators` > `type` 표 > 전체 */
export function relationConditionOperators(column?: RelationInnerColumn): readonly RelationConditionOperator[] {
  if (column?.operators?.length) return column.operators;
  const byType = column?.type ? RELATION_OPERATORS_BY_TYPE[column.type] : undefined;
  return byType ?? RELATION_CONDITION_OPERATORS;
}

/** 값을 안 쓰는 조건 연산자 — 값 입력을 그리지 않는다 */
export function isValuelessConditionOperator(operator: RelationConditionOperator): boolean {
  return operator === "isNull" || operator === "isNotNull";
}

/**
 * 하위 컬럼·연산자에 맞는 기본값 —
 * string `""` · number `0` · boolean `true` · select 첫 선택지 · isNull 계열 `true`.
 */
export function relationConditionDefaultValue(
  column?: RelationInnerColumn,
  operator?: RelationConditionOperator,
): RelationCondition["value"] {
  if (operator && isValuelessConditionOperator(operator)) return true;
  switch (column?.type) {
    case "number": return 0;
    case "boolean": return true;
    case "select": return column.options?.[0]?.value ?? "";
    case "tree": return [];
    case "isNull": return true;
    default: return "";
  }
}

/** 하위 컬럼 하나로 새 조건 한 줄 — 연산자는 그 타입의 첫 번째, 값은 그 타입의 기본값 */
export function newRelationCondition(column?: RelationInnerColumn): RelationCondition {
  const operator = relationConditionOperators(column)[0] ?? "equals";
  return { column: column?.key ?? "", operator, value: relationConditionDefaultValue(column, operator) };
}

/** 열 meta 의 관계 슬라이스 — 하위 컬럼 목록(`relationColumns`)을 담는다. 읽기는 `relationColumnsOf`. */
export interface RelationMeta {
  /** 1:N 관계 컬럼의 하위 필드 */
  relationColumns?: RelationInnerColumn[];
}

/** 관계 하위 컬럼 읽기 — 없으면 `undefined` */
export function relationColumnsOf(column: ColumnMetaSource): RelationInnerColumn[] | undefined {
  return (column?.meta as RelationMeta | undefined)?.relationColumns;
}
