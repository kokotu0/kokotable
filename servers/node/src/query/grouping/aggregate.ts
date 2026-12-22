import { sql, type RawBuilder } from "kysely";
import { PathError } from "../../errors.js";
import type { TableRequest } from "../../request.js";
import { fromDb, toNumberValue } from "../../serialize.js";
import type { ColumnType, GroupAggregation } from "../../table.js";
import type { Field, Scope } from "../scope.js";

/** 집계가 늘 건너뛰는 키 — 식별자 · soft delete 표시는 집계 대상이 아니다. */
export const AGGREGATION_SKIPPED = new Set(["idx", "deleted"]);

type AggregateKind = "number" | "datetime" | "boolean" | "text";
const VALID_AGGREGATES: Record<AggregateKind, Set<string>> = {
  number: new Set(["sum", "avg", "min", "max", "count", "count_distinct"]),
  datetime: new Set(["min", "max", "count", "count_distinct"]),
  boolean: new Set(["count_true", "count", "count_distinct"]),
  text: new Set(["min", "max", "count", "count_distinct"]),
};

function aggregateKind(type: ColumnType): AggregateKind {
  if (type === "integer" || type === "number") return "number";
  if (type === "date" || type === "datetime") return "datetime";
  if (type === "boolean") return "boolean";
  return "text";
}

function aggregateSql(fn: string, expr: RawBuilder<unknown>): RawBuilder<unknown> {
  switch (fn) {
    case "count":
      return sql`COUNT(${expr})`;
    case "count_distinct":
      return sql`COUNT(DISTINCT ${expr})`;
    // 참이 하나도 없는 그룹은 0 — SUM 만 두면 NULL 이 나가 클라이언트 모드(0)와 갈린다
    case "count_true":
      return sql`COALESCE(SUM(CAST(${expr} AS INTEGER)), 0)`;
    default:
      return sql`${sql.raw(fn.toUpperCase())}(${expr})`;
  }
}

interface AggregatePlan {
  custom?: GroupAggregation;
  alias: string;
  column: string;
  fn: string;
  type: ColumnType;
  sql: RawBuilder<unknown>;
}

/** 집계 계획 — 서브쿼리에 실리는 칸(이 표의 열 · 계산 필드 · 가상 열)만, 열 종류에 맞는 함수만. 모르는 함수는 400 이 아니라 뺀다. */
export function aggregatePlan(scope: Scope, aggregation: TableRequest["aggregation"], skip: ReadonlySet<string>): AggregatePlan[] {
  const plan: AggregatePlan[] = [];
  for (const [column, fns] of Object.entries(aggregation ?? {})) {
    if (skip.has(column) || AGGREGATION_SKIPPED.has(column) || column.includes(".")) continue;
    let field: Field;
    try {
      field = scope.field(column);
    } catch (error) {
      if (error instanceof PathError) continue;
      throw error;
    }
    if (field.kind !== "value") continue;
    const valid = VALID_AGGREGATES[aggregateKind(field.type)];
    for (const fn of new Set(fns)) {
      const item = { alias: `a${plan.length}`, column, fn, type: field.type };
      if (valid.has(fn)) {
        plan.push({ ...item, sql: aggregateSql(fn, field.sql) });
        continue;
      }
      const custom = scope.table.aggregations[fn];
      if (!custom?.applies(field.type)) continue;
      // DB 가 묶은 값을 함께 받아야 쪽과 무관하게 같은 그룹 전체를 계산할 수 있다.
      const values = scope.dialect.name === "sqlite" ? sql`json_group_array(${field.sql})` : sql`json_agg(${field.sql})`;
      plan.push({ ...item, custom, sql: values });
    }
  }
  return plan;
}

export function aggregateValue(plan: AggregatePlan, value: unknown): unknown {
  if (plan.custom) {
    const values = typeof value === "string" ? JSON.parse(value) : value;
    if (!Array.isArray(values)) throw new Error(`그룹 집계 '${plan.fn}' 입력이 배열이 아니다`);
    return plan.custom.compute(values.map((raw) => fromDb(plan.type, raw)));
  }
  if (plan.fn === "min" || plan.fn === "max") return fromDb(plan.type, value);
  return toNumberValue(value);
}
