import { sql, type RawBuilder, type SqlBool } from "kysely";
import { filterValueToBoolean } from "../filters/boolean.js";
import { category } from "../filters/common.js";
import { DateParseError, formatDateTime, parseIsoWall } from "../filters/date.js";
import { readNumber, rejectUncastable } from "../filters/number.js";
import { PathError, badRequest } from "../../errors.js";
import type { GroupingTransform, TableRequest } from "../../request.js";
import { dateSql } from "../../pivot/date.js";
import { RANGE_UNIT, rangeSql } from "../../pivot/number.js";
import { fromDb, materializeRows, rowSelections, toNumberValue, type TableResponse, envelope } from "../../serialize.js";
import { count } from "../pagination.js";
import type { Field, Scope } from "../scope.js";
import { orderings } from "../sorting.js";
import { aggregatePlan, aggregateValue } from "./aggregate.js";

/** 그룹 노드 하나 — `groupExpansion` 응답의 다음 단계. */
export interface GroupNode {
  group_key: string;
  group_value: unknown;
  count: number;
  /** 열 → 집계 함수 → 값. 그 단계에서 묶은 열과 `idx` · `deleted` 는 집계하지 않는다. */
  aggregates: Record<string, Record<string, unknown>>;
}

/** 그룹 경로 값 — 시각 칸은 응답이 준 ISO 글자('…T…')를 저장 꼴 전부로 바꿔 견준다. 그 열에 들어갈 수 없는 값의 그룹은 없다(빈 목록). */
function pathValues(scope: Scope, field: Extract<Field, { kind: "value" }>, value: unknown): RawBuilder<unknown>[] {
  const kind = category(field.type);
  if (kind === "date") {
    if (typeof value !== "string") return [];
    try {
      const { wall } = parseIsoWall(value);
      return field.type === "date" && value.length === 10 ? [scope.dialect.date(value)] : scope.dialect.sameTimestamp(formatDateTime(wall));
    } catch (error) {
      if (error instanceof DateParseError) return [];
      throw error;
    }
  }
  if (kind === "number") {
    try {
      rejectUncastable(value);
    } catch (error) {
      if (error instanceof PathError) return [];
      throw error;
    }
    const number = readNumber(value);
    return number === null ? [] : [scope.dialect.number(number as number)];
  }
  // 참거짓으로 읽을 수 없는 값의 그룹은 없다 — NULL 과는 아무것도 같지 않다
  if (field.type === "boolean") return [scope.dialect.value(filterValueToBoolean(value) ?? null)];
  return [scope.dialect.value(typeof value === "number" ? String(value) : value)];
}

interface GroupLabel {
  path: string;
  field: Extract<Field, { kind: "value" }>;
  /** 묶는 단위 — 있으면 그룹 값 · 경로 비교를 변환한 값으로 한다. */
  transform?: GroupingTransform;
}

/**
 * 묶는 단위를 씌운 식 — 클라이언트 엔진과 같은 값:
 * `date` → 'YYYY-MM-DD' 글자, `year_month` → 연*100+월, `year_quarter` → 연*10+분기, `year` → 연, `hour` · `minute` · `second` → 'YYYY-MM-DD HH[:MM[:SS]]' 글자, `range_*` · `range:N` → floor(값/단위)*단위.
 */
function transformSql(scope: Scope, label: GroupLabel): RawBuilder<unknown> {
  const { dialect } = scope;
  const expr = label.field.sql;
  switch (label.transform) {
    case undefined:
      return expr;
    case "date":
      // 시각 · 날짜 모두 앞 10자가 날짜다 — SQLite 는 글자 그대로, PostgreSQL 은 varchar 로 바꿔 자른다
      return sql`SUBSTR(${dialect.castText(expr)}, 1, 10)`;
    case "hour":
    case "minute":
    case "second":
      // 앞 13 · 16 · 19자 — SQLite 는 'T' 구분, PostgreSQL 은 공백 구분이라 공백으로 맞춘다
      return sql`REPLACE(SUBSTR(${dialect.castText(expr)}, 1, ${sql.raw(String(TIME_LENGTH[label.transform]))}), 'T', ' ')`;
    case "year":
      return sql`CAST(${dialect.extract("year", expr)} AS BIGINT)`;
    case "year_month":
    case "year_quarter":
      return dateSql(dialect, label.transform, expr);
    default: {
      const unit = RANGE_UNIT[label.transform as keyof typeof RANGE_UNIT] ?? Number(label.transform.slice("range:".length));
      return sql`CAST(${rangeSql(dialect, unit, expr)} AS BIGINT)`;
    }
  }
}

const TIME_LENGTH = { hour: 13, minute: 16, second: 19 } as const;

function fitsTransform(type: string, transform: GroupingTransform): boolean {
  if (transform in TIME_LENGTH) return type === "datetime";
  return transform.startsWith("range") ? type === "number" || type === "integer" : type === "date" || type === "datetime";
}

/** 펼친 경로 값이 묶는 단위의 값 꼴인가 — JSON 타입 그대로 본다(글자 '1' 은 숫자가 아니다). */
function fitsPathValue(transform: GroupingTransform, value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (transform.startsWith("range")) return typeof value === "number" && Number.isFinite(value);
  if (transform === "date" || transform in TIME_LENGTH) return typeof value === "string";
  return Number.isInteger(value);
}

const RELATION_KEY = "관계 자체로는 그룹할 수 없다 — 관계 대상의 컬럼을 고른다";

/** 묶을 열 — 경로 허용을 지나야 하고, 관계 자체로는 묶을 수 없다. */
export function groupLabels(scope: Scope, grouping: readonly string[], transforms: TableRequest["groupingTransforms"] = null): GroupLabel[] {
  const labels: GroupLabel[] = [];
  if (grouping.length) {
    for (const key of Object.keys(transforms ?? {})) if (!grouping.includes(key)) throw badRequest(`groupingTransforms: 묶지 않는 열 — '${key}'`);
  }
  for (const path of grouping) {
    if (!path || !path.trim()) continue;
    scope.authorize(path, "grouping");
    try {
      const field = scope.field(path);
      const transform = transforms?.[path];
      if (field.kind !== "value" && transform) throw badRequest(`groupingTransforms: 열 타입에 맞지 않는 단위 — '${path}'`);
      if (field.kind !== "value") throw new PathError(RELATION_KEY);
      if (field.child) throw new PathError("1:N 관계의 열로는 묶을 수 없다 — 부모 행이 자식 수만큼 겹친다");
      if (transform && !fitsTransform(field.type, transform)) throw badRequest(`groupingTransforms: 열 타입에 맞지 않는 단위 — '${path}'`);
      labels.push(transform ? { path, field, transform } : { path, field });
    } catch (error) {
      if (error instanceof PathError) scope.invalid.push(`grouping 경로 오류 - ${path}: ${error.message}`);
      else throw error;
    }
  }
  return labels;
}

/** 그룹 값 — 묶는 단위가 있으면 날짜는 글자, 나머지는 정수(PostgreSQL BIGINT 는 글자로 온다). */
function groupValue(label: GroupLabel, raw: unknown): unknown {
  if (!label.transform) return fromDb(label.field.type, raw);
  if (raw === null || raw === undefined) return null;
  return label.transform === "date" || label.transform in TIME_LENGTH ? String(raw) : toNumberValue(raw);
}

export async function groupedPage(scope: Scope, request: TableRequest, labels: GroupLabel[]): Promise<TableResponse> {
  const pagination = request.pagination;
  const expansion = request.groupExpansion ?? { path: [], offset: pagination.pageIndex * pagination.pageSize, limit: pagination.pageSize };
  // 펼친 경로의 값으로 거른다 — 키마다 '그 값인가' 를 묻는 조건이라 경로 정책을 지난다.
  const pathConditions: (() => RawBuilder<SqlBool>)[] = [];
  for (const item of expansion.path) {
    scope.authorize(item.key, "groupExpansion.path");
    if (item.value !== null && typeof item.value === "object") throw badRequest("groupExpansion.path: 그룹 값은 스칼라여야 한다");
    const pathTransform = request.groupingTransforms?.[item.key];
    if (pathTransform && !fitsPathValue(pathTransform, item.value)) throw badRequest(`groupExpansion: 묶는 단위에 맞지 않는 경로 값 — '${item.key}'`);
    try {
      const field = scope.field(item.key);
      if (field.kind !== "value") throw new PathError(RELATION_KEY);
      if (field.child) throw badRequest("groupExpansion.path: 1:N 관계의 열로는 묶을 수 없다");
      const transform = pathTransform;
      if (transform) {
        // 묶는 단위가 있으면 그 단위의 값으로 펼친다 — 빈 그룹은 원래 열이 NULL 인 행이다
        const value = typeof item.value === "number" ? scope.dialect.number(item.value) : scope.dialect.value(item.value);
        pathConditions.push(() =>
          item.value === null || item.value === undefined
            ? sql<SqlBool>`${field.sql} IS NULL`
            : sql<SqlBool>`${transformSql(scope, { path: item.key, field, transform })} = ${value}`,
        );
        continue;
      }
      const values = item.value === null || item.value === undefined ? null : pathValues(scope, field, item.value);
      const condition = values === null ? sql<SqlBool>`${field.sql} IS NULL` : values.length ? sql<SqlBool>`${field.sql} IN (${sql.join(values)})` : sql<SqlBool>`(1 = 0)`;
      pathConditions.push(() => condition);
    } catch (error) {
      // 건너뛰면 펼치지 않은 그룹의 행까지 나간다
      if (error instanceof PathError) scope.invalid.push(`${item.key}: ${error.message}`);
      else throw error;
    }
  }

  const depth = expansion.path.length;
  const next = labels[depth];
  const order = next ? [] : orderings(scope, request.sorting);
  const plan = next ? aggregatePlan(scope, request.aggregation, new Set([next.path])) : [];
  scope.rejectInvalid();
  const conditions = pathConditions.map((build) => build());

  if (!next) {
    // 말단 — 그 그룹의 행. 쪽은 groupExpansion 의 offset · limit, 총 건수는 그 그룹의 행 수
    const total = await count(scope, conditions);
    const selections = rowSelections(scope);
    let query = scope.base(conditions).select(selections);
    for (const item of order) query = query.orderBy(item);
    query = query.limit(expansion.limit).offset(expansion.offset);
    const rows = (await query.execute()) as Record<string, unknown>[];
    return envelope(await materializeRows(scope, rows, selections.types, undefined, selections.rowKeys), total, null);
  }

  // 그룹 노드 — 다음 단계 열의 값마다 건수와 집계. 정렬은 그 열의 방향만 본다(NULL 그룹은 늘 뒤)
  const groupSql = transformSql(scope, next);
  const descending = request.sorting.some((sort) => sort.id === next.path && sort.desc);
  const query = scope
    .base(conditions)
    .select([
      sql`${groupSql}`.as("group_value"),
      sql`COUNT(*)`.as("group_count"),
      sql`COUNT(*) OVER ()`.as("group_total"),
      ...plan.map((item) => item.sql.as(item.alias)),
    ])
    .groupBy(sql`1`)
    .orderBy(sql`1 ${sql.raw(descending ? "DESC" : "ASC")} NULLS LAST`)
    .limit(expansion.limit)
    .offset(expansion.offset);
  const rows = (await query.execute()) as Record<string, unknown>[];
  let total: number;
  if (rows.length > 0) total = toNumberValue(rows[0]!.group_total) ?? 0;
  else {
    // 넘은 쪽이면 창 함수가 없다 — 그룹 수를 따로 센다
    const grouped = scope.base(conditions).select(sql`${groupSql}`.as("g")).groupBy(sql`1`);
    const row = await scope.db.selectFrom(grouped.as("grouped")).select(sql`COUNT(*)`.as("n")).executeTakeFirst();
    total = toNumberValue((row as { n?: unknown } | undefined)?.n) ?? 0;
  }
  const nodes: GroupNode[] = rows.map((row) => {
    const aggregates: Record<string, Record<string, unknown>> = {};
    for (const item of plan) (aggregates[item.column] ??= {})[item.fn] = aggregateValue(item, row[item.alias]);
    return { group_key: next.path, group_value: groupValue(next, row.group_value), count: toNumberValue(row.group_count) ?? 0, aggregates };
  });
  return envelope([], total, nodes);
}
