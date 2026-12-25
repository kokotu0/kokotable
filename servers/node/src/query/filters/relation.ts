import { sql, type RawBuilder, type SqlBool } from "kysely";
import { escapeLike } from "../../dialect.js";
import { PathError, pyRepr, pyStr } from "../../errors.js";
import type { Field, Scope } from "../scope.js";
import { readBoolean } from "./boolean.js";
import { and, or, not, category, rejectSizeOperator } from "./common.js";
import { parseDateBound, storedMoments } from "./date.js";
import { rejectUncastable } from "./number.js";

const RELATION_CONDITION_OPERATORS: Record<string, string> = {
  equals: "=",
  notEquals: "<>",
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
  // 틀린 모양을 조건 없음으로 읽으면 자식이 있는 모든 행이 나간다
  const groups = (value as { groups?: unknown } | null)?.groups;
  if (!Array.isArray(groups)) throw new PathError("관계 필터 값은 groups 목록이 있는 객체여야 합니다");
  return groups.map((group) => {
    const conditions = (group as { conditions?: unknown } | null)?.conditions;
    if (!Array.isArray(conditions)) {
      throw new PathError("관계 필터 그룹 형식이 올바르지 않습니다 (conditions 목록 필요)");
    }
    return conditions.map((condition) => {
      const c = condition as Partial<RelationConditionInput>;
      if (!c || typeof c !== "object" || !("operator" in c) || !("value" in c) || !("column" in c)) {
        throw new PathError("관계 필터 조건 형식이 올바르지 않습니다: column · operator · value 가 필요하다");
      }
      if (typeof c.operator !== "string") throw new PathError("관계 필터 조건의 operator 는 글자여야 합니다");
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
      if (condition.value !== null && typeof condition.value === "object") throw new PathError("관계 필터 조건의 값은 목록이나 객체일 수 없습니다");
      if (condition.value === null && condition.operator !== "isNull") throw new PathError("비교 값이 비어 있다");
      rejectSizeOperator(`${field.path}.${condition.column}`, target.type, condition.operator);
      const expr = target.sql;
      const dialect = scope.dialect;
      // 값은 자식 칸 타입으로 읽는다 — 숫자 칸에 숫자 글자는 숫자, 읽을 수 없는 글자는 400(DB 캐스팅 500 이 아니다)
      const value = () => {
        const raw = condition.value;
        const kind = category(target.type);
        if (kind === "boolean") return dialect.value(readBoolean(raw));
        // 글자 칸의 숫자 · 참거짓은 글자다 — 수로 묶으면 SQLite 가 모든 글자보다 작게 본다
        if (kind === "text" && typeof raw !== "string") return dialect.value(String(raw));
        if (kind !== "number") return dialect.value(raw);
        rejectUncastable(raw);
        if (typeof raw === "string" && raw.trim() === "") return dialect.value(null);
        return dialect.number(Number(raw));
      };
      // 부분 일치는 글자로, 대소문자를 가리지 않는다(열 필터의 contains 와 같다) — 숫자 칸도 글자로 본다
      const like = () => dialect.ilike(sql`lower(${dialect.castText(expr)})`, `%${escapeLike(pyStr(condition.value))}%`) as RawBuilder<SqlBool>;
      switch (condition.operator) {
        case "contains":
          return like();
        case "notContains":
          return not(like());
        case "isNull":
          return condition.value === true ? sql<SqlBool>`${expr} IS NULL` : sql<SqlBool>`${expr} IS NOT NULL`;
        default: {
          // `constructor` 같은 이름은 객체가 물려받은 함수를 준다
          const symbol = Object.hasOwn(RELATION_CONDITION_OPERATORS, condition.operator) && RELATION_CONDITION_OPERATORS[condition.operator];
          if (!symbol) throw new PathError(`Unsupported operator: ${condition.operator}`);
          if (category(target.type) === "date") {
            // 같은 시각의 저장 꼴이 둘일 수 있다 — 열 필터(`dateCondition`)와 같은 꼴과 견준다
            const moments = storedMoments(dialect, target.type, parseDateBound(condition.value).wall);
            if (symbol === "=") return sql<SqlBool>`${expr} IN (${sql.join(moments)})`;
            if (symbol === "<>") return sql<SqlBool>`${expr} NOT IN (${sql.join(moments)})`;
            return sql<SqlBool>`${expr} ${sql.raw(symbol)} ${symbol === ">" || symbol === "<=" ? moments.at(-1)! : moments[0]!}`;
          }
          return sql<SqlBool>`${expr} ${sql.raw(symbol)} ${value()}`;
        }
      }
    });
    exists.push(relation.kind === "oneToMany" ? scope.exists(relation, and(parts)) : and(parts));
  }
  const anyChild = scope.exists(relation);
  if (exists.length === 0) return anyChild;
  if (operator === "hasAll") return and([anyChild, ...exists]);
  // 하나만 연결된 행은 LEFT JOIN 이라, 연결된 행이 없어도 빈 값 조건에 맞는다
  return relation.kind === "oneToMany" ? or(exists) : and([anyChild, or(exists)]);
}
