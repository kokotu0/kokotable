import { sql, type RawBuilder, type SqlBool } from "kysely";
import { badRequest } from "../../errors.js";
import type { Scope } from "../scope.js";
import { and, category, or, not } from "./common.js";

interface LinearFilterValue {
  relation: string;
  mode: "exact" | "contains" | "exists";
  terms: { target_idx: number; quantity?: number | null; quantity_op?: "eq" | "gte" | "lte" | "gt" | "lt" }[];
  /** 거짓이면 항 하나만 맞아도 된다. */
  match_all: boolean;
  target_fk?: string;
  quantity_field?: string;
}

const QUANTITY_COMPARISON = { eq: "=", gte: ">=", lte: "<=", gt: ">", lt: "<" };

export function linearCondition(scope: Scope, operator: string, value: unknown): RawBuilder<SqlBool> | null {
  const input = value as Partial<LinearFilterValue>;
  if (!Array.isArray(input?.terms) || typeof input.relation !== "string" || !input.relation) throw badRequest("선형결합 필터에는 relation 과 terms 가 필요하다");
  if (!input.terms.length) return null;
  scope.authorize(input.relation, "columnFilters");
  const field = scope.field(input.relation);
  if (field.kind !== "relation" || field.relation.kind !== "oneToMany") throw badRequest("선형결합 필터에는 1:N 관계가 필요하다");
  const childColumn = (column: string) => {
    if (typeof column !== "string" || column.includes(".")) throw badRequest("선형결합 필터의 열은 자식의 값 칸이어야 한다");
    const path = `${field.path}.${column}`;
    scope.authorize(path, "columnFilters");
    const target = scope.field(path);
    if (target.kind !== "value" || target.child !== field.relation) throw badRequest(`선형결합 필터의 열이 아니다: ${path}`);
    // 정수와 견주는 자리다 — 글자 칸이면 PostgreSQL 이 `text = bigint` 로 500 을 낸다
    if (category(target.type) !== "number") throw badRequest(`선형결합 필터의 열은 숫자 칸이어야 한다: ${column}`);
    return target.sql;
  };
  const id = childColumn(input.target_fk ?? "idx");
  const exists = operator === "linearExists" || input.mode === "exists";
  // 요청이 적은 수량 칸은 늘 확인하고, 안 적은 수량 칸은 수량을 보는 항이 있을 때만 묻는다 — 없으면 수량 칸이 없는 관계에도 건다
  const readsQuantity = !exists && input.terms.some((term) => term?.quantity != null);
  const quantity = input.quantity_field != null || readsQuantity ? childColumn(input.quantity_field ?? "quantity") : null;
  const exact = !exists && (operator === "linearExact" || input.mode === "exact");
  const matches = input.terms.map((term) => {
    if (!Number.isSafeInteger(term?.target_idx) || (term.quantity != null && !Number.isSafeInteger(term.quantity))) {
      throw badRequest("선형결합 필터의 대상과 수량은 정수여야 한다");
    }
    const op = term.quantity_op === undefined ? "gte" : term.quantity_op;
    if (!Object.hasOwn(QUANTITY_COMPARISON, op)) throw badRequest("선형결합 필터의 수량 연산자가 올바르지 않다");
    const parts = [sql<SqlBool>`${id} = ${scope.dialect.number(term.target_idx)}`];
    if (!exists && quantity && term.quantity != null) {
      parts.push(sql<SqlBool>`${quantity} ${sql.raw(exact ? "=" : QUANTITY_COMPARISON[op])} ${scope.dialect.number(term.quantity)}`);
    }
    return scope.exists(field.relation, and(parts));
  });
  if (exact) {
    const targets = input.terms.map((term) => scope.dialect.number(term.target_idx));
    matches.push(not(scope.exists(field.relation, sql<SqlBool>`${id} NOT IN (${sql.join(targets)})`)));
  }
  return exact || input.match_all !== false ? and(matches) : or(matches);
}
