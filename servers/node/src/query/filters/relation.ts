import { sql, type RawBuilder, type SqlBool } from "kysely";
import { escapeLike } from "../../dialect.js";
import { PathError, pyRepr, pyStr } from "../../errors.js";
import type { Field, Scope } from "../scope.js";
import { and, or, not, category } from "./common.js";
import { rejectUncastable } from "./number.js";

const RELATION_CONDITION_OPERATORS: Record<string, string> = {
  greaterThan: ">",
  lessThan: "<",
  greaterThanOrEqual: ">=",
  lessThanOrEqual: "<=",
};

interface RelationConditionInput {
  column: string;
  operator: string;
  value: unknown;
}

function relationGroups(value: unknown): RelationConditionInput[][] {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return [];
  const groups = (value as { groups?: unknown }).groups;
  if (groups === undefined) return [];
  if (!Array.isArray(groups)) throw new PathError("관계 필터 groups 는 목록이어야 합니다");
  return groups.map((group) => {
    const conditions = (group as { conditions?: unknown })?.conditions ?? [];
    if (group === null || typeof group !== "object" || !Array.isArray(conditions)) {
      throw new PathError("관계 필터 그룹 형식이 올바르지 않습니다 (conditions 목록 필요)");
    }
    return conditions.map((condition) => {
      const c = condition as Partial<RelationConditionInput>;
      if (!c || typeof c !== "object" || !("operator" in c) || !("value" in c) || !("column" in c)) {
        throw new PathError("관계 필터 조건 형식이 올바르지 않습니다: column · operator · value 가 필요하다");
      }
      if (typeof c.column !== "string" || c.column === "") throw new PathError("관계 필터에서 column은 필수입니다.");
      return c as RelationConditionInput;
    });
  });
}

export function relationCondition(scope: Scope, field: Extract<Field, { kind: "relation" }>, operator: string, value: unknown): RawBuilder<SqlBool> {
  const relation = field.relation;
  if (operator === "hasChild") return scope.exists(relation);
  if (operator === "hasNotChild") return not(scope.exists(relation));
  const groups = relationGroups(value);
  // 조건의 열은 관계 대상 기준 경로다 — `items` + `sku` = `items.sku`, 관계에 적은 열만 열린다
  for (const group of groups) for (const condition of group) scope.authorize(`${field.path}.${condition.column}`, "columnFilters");
  const exists: RawBuilder<SqlBool>[] = [];
  for (const group of groups) {
    if (group.length === 0) continue;
    const parts = group.map((condition) => {
      const target = scope.field(`${field.path}.${condition.column}`);
      if (target.kind !== "value") throw new PathError(`관계 필터 조건의 컬럼을 찾을 수 없습니다: ${pyRepr(condition.column)}`);
      const expr = target.sql;
      const dialect = scope.dialect;
      // 값은 자식 칸 타입으로 읽는다 — 숫자 칸에 숫자 글자는 숫자, 읽을 수 없는 글자는 400(DB 캐스팅 500 이 아니다)
      const value = () => {
        const raw = condition.value;
        if (category(target.type) !== "number" || raw === null || typeof raw === "boolean") return dialect.value(raw);
        rejectUncastable(raw);
        if (typeof raw === "string" && raw.trim() === "") return dialect.value(null);
        return dialect.number(Number(raw));
      };
      // 부분 일치는 글자로, 대소문자를 가리지 않는다(열 필터의 contains 와 같다) — 숫자 칸도 글자로 본다
      const like = () => dialect.ilike(sql`lower(${dialect.castText(expr)})`, `%${escapeLike(pyStr(condition.value))}%`) as RawBuilder<SqlBool>;
      switch (condition.operator) {
        case "equals":
          return sql<SqlBool>`${expr} = ${value()}`;
        case "notEquals":
          return sql<SqlBool>`${expr} <> ${value()}`;
        case "contains":
          return like();
        case "notContains":
          return not(like());
        case "isNull":
          return condition.value === true ? sql<SqlBool>`${expr} IS NULL` : sql<SqlBool>`${expr} IS NOT NULL`;
        default: {
          const symbol = RELATION_CONDITION_OPERATORS[condition.operator];
          if (!symbol) throw new PathError(`Unsupported operator: ${condition.operator}`);
          return sql<SqlBool>`${expr} ${sql.raw(symbol)} ${value()}`;
        }
      }
    });
    exists.push(relation.kind === "oneToMany" ? scope.exists(relation, and(parts)) : and(parts));
  }
  const anyChild = scope.exists(relation);
  if (exists.length === 0) return anyChild;
  return operator === "hasAll" ? and([anyChild, ...exists]) : or(exists);
}
