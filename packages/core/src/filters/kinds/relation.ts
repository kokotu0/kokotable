import type { RelationOperator } from "../operators";
import { RELATION_OPERATORS } from "../operators";
import { defineFilterKind, operatorTable } from "../kind";
import { matchRelation, toContractRelationValue, type RelationCondition, type RelationFilterValue } from "../relation";
import { toListFilterValue } from "../list";
import { splitCascadePath } from "./cascade";
import { describeRelation } from "../describe";
import { isUnsetFilterValue } from "../../utils/getValue";

/** `{ groups }` · `hasChild`/`hasNotChild` 는 방향 boolean */
export type RelationKindValue = RelationFilterValue | boolean;

/** 내장 관계(1:N) 필터 kind — 자식 행 조건 묶음(`hasAny`·`hasAll`)과 자식 유무(`hasChild`·`hasNotChild`)를 판정하고, 기본 연산자는 `hasAny` 다. */
export const relationKind = defineFilterKind({
  id: "relation",
  dataKind: "relation",
  variant: "relation",
  operators: operatorTable<RelationOperator, RelationKindValue>(RELATION_OPERATORS, (op) => ({
    client: (_cell, value, ctx) => matchRelation(ctx.row, ctx.columnId, value, op),
    describe: (value, ctx) => describeRelation(value as RelationFilterValue, ctx),
    serialize: (value: RelationKindValue) => toContractRelationValue(value),
    valueless: op === "hasChild" || op === "hasNotChild",
  })),
  defaultOperator: "hasAny",
  isEmpty: isUnsetFilterValue,
});

/** 나무 하위 컬럼 key → 단계 필드. */
export type RelationTreeLevels = ReadonlyMap<string, readonly string[]>;

/** 하위 컬럼 목록에서 나무(`type: "tree"`)만 골라 key → 단계 필드로. */
export function relationTreeLevels(columns: ReadonlyArray<{ key: string; type?: string; levels?: readonly string[] }> | undefined): Map<string, readonly string[]> {
  return new Map((columns ?? []).filter((c) => c.type === "tree" && c.levels?.length).map((c) => [c.key, c.levels!] as const));
}

/**
 * 나무 조건을 평범한 조건 묶음으로 편다 — 경로 하나가 단계별 `equals` 조건이 되고, 한 묶음 안의 나무 조건은
 * 경로마다 묶음을 나눈다(곱). 묶음끼리는 `hasAny` 면 OR("이 중 하나라도 있는 주문"), `hasAll` 이면 AND("모두 있는 주문")라
 * 얕은 선택("식품 전체")도 자손으로 펴지 않고 그 단계까지만 건다. 나무 조건이 없으면 같은 참조를 돌려준다.
 *
 * @param value - 관계 필터 값.
 * @param trees - 나무 하위 컬럼 key → 단계 필드.
 */
export function expandRelationTrees(value: RelationKindValue, trees: RelationTreeLevels): RelationKindValue {
  if (typeof value !== "object" || value === null || !Array.isArray(value.groups)) return value;
  if (!value.groups.some((group) => group.conditions?.some((c) => trees.has(c.column)))) return value;
  const groups = value.groups.flatMap((group) => {
    let variants: RelationCondition[][] = [group.conditions.filter((c) => !trees.has(c.column))];
    for (const condition of group.conditions) {
      const levels = trees.get(condition.column);
      if (!levels) continue;
      const paths = toListFilterValue(condition.value).map(splitCascadePath);
      // 아무것도 안 고른 나무 조건은 조건이 없는 것이다
      if (paths.length === 0) continue;
      variants = variants.flatMap((base) => paths.map((segments) => [
        ...base,
        ...segments.slice(0, levels.length).map((segment, i): RelationCondition => ({ column: levels[i]!, operator: "equals", value: segment })),
      ]));
    }
    return variants.map((conditions) => ({ conditions }));
  });
  return { ...value, groups };
}

/**
 * 나무 하위 컬럼이 있는 관계 열의 kind — 판정 · 요청 · 문구 모두 `expandRelationTrees` 를 거친 값으로 한다(클라이언트 · 서버가 같다).
 * @param trees - 나무 하위 컬럼 key → 단계 필드.
 */
export function relationTreeKind(trees: RelationTreeLevels) {
  return defineFilterKind({
    id: "relation",
    dataKind: "relation",
    variant: "relation",
    operators: operatorTable<RelationOperator, RelationKindValue>(RELATION_OPERATORS, (op) => ({
      client: (_cell, value, ctx) => matchRelation(ctx.row, ctx.columnId, expandRelationTrees(value, trees), op),
      describe: (value, ctx) => describeRelation(expandRelationTrees(value, trees) as RelationFilterValue, ctx),
      serialize: (value: RelationKindValue) => toContractRelationValue(expandRelationTrees(value, trees)),
      valueless: op === "hasChild" || op === "hasNotChild",
    })),
    defaultOperator: "hasAny",
    isEmpty: isUnsetFilterValue,
  });
}
