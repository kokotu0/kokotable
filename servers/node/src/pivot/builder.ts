import { Ajv2020, type ValidateFunction } from "ajv/dist/2020.js";
import { sql, type RawBuilder, type SqlBool, type Kysely } from "kysely";
import { PathError, badRequest, pyRepr, pyStr } from "../errors.js";
import { MAX_PIVOT_CELLS, enforcePivotLimits } from "../limits.js";
import { prepareScope } from "../query/builder.js";
import { category } from "../query/filters/common.js";
import { listValues } from "../query/filters/list.js";
import { readNumber, rejectUncastable } from "../query/filters/number.js";
import type { Field, Scope } from "../query/scope.js";
import { assertContract, normalizeRequest, type SourceRequest } from "../request.js";
import { toNumberValue } from "../serialize.js";
import type { ColumnType, KokoTableOptions } from "../table.js";
import { TRANSFORMS, dimensionLabel, dimensionValue, transformSql } from "./transforms.js";
import type { AggFunc, DimensionAttributes, PivotColumnSpec, PivotSpec, PivotValueSpec, PivotRequestBody, PivotFact, PivotLongResult, PivotRunOptions } from "./types.js";

const AGG_FUNCS: AggFunc[] = ["SUM", "COUNT", "AVG", "MIN", "MAX", "COUNT_DISTINCT"];

const columnSpecSchema = {
  type: "object",
  required: ["source"],
  properties: { source: { type: "string" }, transform: { enum: TRANSFORMS }, alias: { type: ["string", "null"] } },
};
const pivotSpecSchema = {
  type: "object",
  required: ["axes", "values"],
  properties: {
    axes: { type: "array", minItems: 2, maxItems: 2, items: { type: "array", items: columnSpecSchema } },
    values: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        required: ["agg", "source"],
        properties: { agg: { enum: AGG_FUNCS }, source: { type: "string" }, alias: { type: ["string", "null"] }, aggs: { type: ["array", "null"], items: { enum: AGG_FUNCS } } },
      },
    },
    having: {
      type: "array",
      items: { type: "object", required: ["agg", "source", "operator", "value"], properties: { agg: { enum: AGG_FUNCS }, source: { type: "string" }, operator: { enum: ["eq", "ne", "gt", "gte", "lt", "lte"] }, value: { type: "number" } } },
    },
    max_pivot_values: { type: "integer", minimum: 0 },
    row_grouping: {
      type: ["object", "null"],
      properties: {
        enabled: { type: "boolean" },
        group_columns: { type: "array", items: { type: "string" } },
        expanded: { type: "boolean" },
        aggregations: { type: "object", additionalProperties: { enum: AGG_FUNCS } },
      },
    },
    group_pagination: {
      type: ["object", "null"],
      properties: { enabled: { type: "boolean" }, page: { type: "integer", minimum: 1 }, page_size: { type: "integer", minimum: 1, maximum: 100 }, group_column: { type: ["string", "null"] } },
    },
    sort: {
      type: ["object", "null"],
      required: ["value"],
      properties: { value: { type: "string" }, agg: { enum: AGG_FUNCS }, column: { type: ["object", "null"] }, direction: { enum: ["asc", "desc"] } },
    },
    subtotals: { type: "boolean" },
    subtotals_if_many: { type: "boolean" },
  },
};

let validateSpec: ValidateFunction | undefined;

/** 열 종류마다 받는 집계 — 값은 숫자여야 하므로(facts 의 values) 글자 · 날짜 칸은 건수만 센다. */
function availableAggs(type: ColumnType): AggFunc[] {
  return type === "integer" || type === "number" ? AGG_FUNCS : ["COUNT", "COUNT_DISTINCT"];
}

function checkAgg(field: Extract<Field, { kind: "value" }>, agg: AggFunc): void {
  if (!availableAggs(field.type).includes(agg)) throw badRequest(`pivot: '${field.path}' 에는 ${agg} 집계를 쓸 수 없다`);
}

function aggSql(agg: AggFunc, expr: RawBuilder<unknown>): RawBuilder<unknown> {
  switch (agg) {
    case "SUM":
      return sql`COALESCE(SUM(${expr}), 0)`;
    case "COUNT":
      return sql`COUNT(${expr})`;
    // 평균은 자르지 않는다 — 클라이언트 모드 · Python 과 같은 값
    case "AVG":
      return sql`COALESCE(AVG(${expr}), 0)`;
    case "COUNT_DISTINCT":
      return sql`COUNT(DISTINCT ${expr})`;
    default:
      return sql`${sql.raw(agg)}(${expr})`;
  }
}

const resultName = (spec: PivotColumnSpec) => spec.alias || ((spec.transform ?? "none") === "none" ? spec.source : `${spec.source}_${spec.transform}`);

function dimensionType(type: ColumnType): string {
  return type === "integer" ? "number" : type;
}

type ValueNeed = { value: PivotValueSpec; every: boolean; aggs: Set<AggFunc> };

/**
 * 원본 열마다 셀 집계 — 같은 열의 선언 · HAVING · 정렬이 쓰는 것을 합친다. 이름과 자리는 첫 선언을 따른다.
 * `aggs` 를 생략한 선언이 하나라도 있으면(`every`) 그 열이 받는 집계를 모두 센다.
 */
function valueNeeds(spec: PivotSpec): Map<string, ValueNeed> {
  const needs = new Map<string, ValueNeed>();
  for (const value of spec.values) {
    const { source, agg, aggs } = value;
    let need = needs.get(source);
    if (!need) needs.set(source, (need = { value, every: false, aggs: new Set() }));
    if (!aggs) need.every = true;
    if (!aggs?.includes(agg)) need.aggs.add(agg);
    for (const fn of aggs ?? []) need.aggs.add(fn);
  }
  for (const { source, agg } of spec.having ?? []) needs.get(source)?.aggs.add(agg);
  if (spec.sort) needs.get(spec.sort.value)?.aggs.add(spec.sort.agg ?? "SUM");
  // 값이 모두 NULL 인 칸도 평균을 0 으로 싣는다. 건수가 있어야 화면이 실제 0 과 구별한다
  for (const { aggs } of needs.values()) if (aggs.has("AVG")) aggs.add("COUNT");
  return needs;
}

function validatePivotBody(body: unknown): { request: SourceRequest; spec: PivotSpec } {
  if (body === null || typeof body !== "object" || Array.isArray(body)) throw badRequest("spec: 피벗 스펙이 올바르지 않습니다");
  const { request, spec } = body as { request?: unknown; spec?: unknown };
  if (request !== undefined && request !== null) assertContract(request, "request");
  validateSpec ??= new Ajv2020({ strict: false }).compile(pivotSpecSchema);
  if (!validateSpec(spec)) throw badRequest("spec: 피벗 스펙이 올바르지 않습니다");
  const input = spec as PivotSpec;
  // 목록 축은 아래에서 거절한다. 고유 개수와 가중치를 모르는 평균은 원본 소계가 필요하다.
  const needs = valueNeeds(input);
  const unweighted = ({ source, agg }: { source: string; agg: AggFunc }) => {
    const need = needs.get(source);
    return agg === "AVG" && need !== undefined && !need.every && !need.aggs.has("SUM");
  };
  const skip = input.subtotals && input.subtotals_if_many && input.sort?.agg !== "COUNT_DISTINCT"
    && !input.values.some(v => v.agg === "COUNT_DISTINCT" || v.aggs?.includes("COUNT_DISTINCT") || unweighted(v))
    && !input.having?.some(h => h.agg === "COUNT_DISTINCT" || unweighted(h));
  const typed = skip ? { ...input, subtotals: false } : input;
  enforcePivotLimits(typed);
  const grouping = typed.row_grouping as { enabled?: boolean; group_columns?: string[] } | null | undefined;
  if (grouping?.enabled) {
    for (const column of grouping.group_columns ?? []) {
      if (!typed.axes[0].some((axis) => axis.source === column)) throw badRequest(`spec: group_column '${column}' 이 axes[0] 에 없습니다`);
    }
  }
  if (typed.sort) {
    if (!typed.values.some((value) => value.source === typed.sort!.value)) throw badRequest(`spec: sort.value '${typed.sort.value}' 이 values 에 없습니다`);
    const names = new Set(typed.axes[1].map(resultName));
    const unknown = Object.keys(typed.sort.column ?? {}).filter((key) => !names.has(key)).sort();
    if (unknown.length) throw badRequest(`spec: sort.column 의 ${pyRepr(unknown)} 이 axes[1] 에 없습니다`);
    if (Object.values(typed.sort.column ?? {}).some((value) => value !== null && typeof value === "object")) throw badRequest("spec: sort.column 의 값은 목록이나 객체일 수 없다");
  }
  const groupColumn = typed.group_pagination?.enabled ? typed.group_pagination.group_column : null;
  if (groupColumn && !typed.axes[0].some((axis) => axis.source === groupColumn)) throw badRequest(`spec: group_column '${groupColumn}' 이 axes[0] 에 없습니다`);
  return { request: normalizeRequest(request ?? {}), spec: typed };
}

function checkedAttributes(fields: DimensionAttributes): DimensionAttributes {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) throw new TypeError("attributes는 객체여야 합니다");
  const entries = Object.entries(fields);
  for (const [, value] of entries) {
    if (value !== null && typeof value !== "string" && typeof value !== "boolean" && !Number.isFinite(value)) {
      throw new TypeError("attributes 값은 JSON 스칼라여야 합니다");
    }
  }
  return Object.fromEntries(entries);
}

/**
 * 피벗 — 소스 요청(필터 · 전역 검색 · 가상 열)을 지난 행을 axes 의 모든 칸으로 묶어 값마다 집계한다(long 모양).
 * 표의 쪽 설정은 무시한다. 축 · 값 열도 클라이언트 경로라 표와 같은 허용 정책을 지난다.
 */
export async function runPivot(db: Kysely<any>, table: KokoTableOptions, body: PivotRequestBody | unknown, options: PivotRunOptions = {}): Promise<PivotLongResult> {
  if (body === undefined || body === null) throw badRequest("요청 본문은 JSON 이어야 한다");
  const { request, spec } = validatePivotBody(body);
  // 피벗은 원본 행을 한 쪽도 요청하지 않는다. 표의 쪽 크기 상한과 무관하게 필터 상한만 검사한다.
  const scope = prepareScope(db, table, { ...request, pagination: { pageIndex: 0, pageSize: 0 }, sorting: [], grouping: [], groupExpansion: null, aggregation: null, groupingTransforms: null }, options);

  // 스펙이 이름 대는 열 전부(축 · 값 · HAVING · 정렬 기준) — 이름 순으로 허용 검사
  const referenced = [...new Set([...spec.axes.flat().map((axis) => axis.source), ...spec.values.map((value) => value.source), ...(spec.having ?? []).map((h) => h.source), ...(spec.sort ? [spec.sort.value] : [])])].sort();
  scope.rejectInvalid();
  for (const path of referenced) scope.authorize(path, "pivot");

  const sources = new Map<string, Extract<Field, { kind: "value" }>>();
  const missing: string[] = [];
  // HAVING은 화면이 합계를 만든 뒤 적용한다. 전체 셀을 반환하되 위의 경로 권한 검사는 생략하지 않는다.
  for (const source of [...new Set([...spec.axes.flat().map((axis) => axis.source), ...spec.values.map((value) => value.source)])]) {
    let field: Field | undefined;
    try {
      field = scope.field(source);
    } catch {
      field = undefined;
    }
    // 관계 자체 · 1:N 의 열은 피벗 소스의 칸이 아니다(1:N 을 펼치면 부모 행이 자식 수만큼 겹친다)
    if (!field || field.kind !== "value" || field.child) missing.push(source);
    else sources.set(source, field);
  }
  if (missing.length) throw badRequest(`피벗 스펙이 없는 컬럼을 참조합니다: [${missing.sort().map((name) => `'${name}'`).join(", ")}]`);

  const dims = [...spec.axes[0], ...spec.axes[1]].map((axis, i) => {
    const field = sources.get(axis.source)!;
    const transform = axis.transform ?? "none";
    return { axis, transform, field, name: resultName(axis), alias: `d${i}`, sql: transformSql(scope.dialect, axis, field.type, field.sql) };
  });
  const needs = valueNeeds(spec);
  const valuePlan = [...needs].flatMap(([source, need]) => {
    const field = sources.get(source)!;
    const aggs = [...new Set([...(need.every ? availableAggs(field.type) : []), ...need.aggs])];
    for (const agg of aggs) checkAgg(field, agg);
    return aggs.map((agg) => ({ value: need.value, agg, key: `${source}@@${agg}`, sql: aggSql(agg, field.sql) }));
  });

  if (spec.sort) checkAgg(sources.get(spec.sort.value)!, spec.sort.agg ?? "SUM");

  // 쪽을 나누지 않아도 만든다 — 정렬 열의 값이 틀리면 늘 400
  const metric = sortMetric(scope, spec, dims.slice(spec.axes[0].length), sources);
  // 행 축 쪽 — 첫 행 열(또는 지정 열)의 값을 쪽으로 잘라 그 값들만 집계한다
  let totalRowGroups: number | null = null;
  let pageKeys: unknown[] | null = null;
  const pageConditions: RawBuilder<SqlBool>[] = [];
  const paging = spec.group_pagination;
  if (spec.axes[0].length && paging?.enabled) {
    const groupDim = dims.find((dim) => dim.axis.source === paging.group_column) ?? dims[0]!;
    let keysQuery = scope.base().select(sql`${groupDim.sql}`.as("k")).groupBy(sql`1`);
    if (metric) keysQuery = keysQuery.orderBy(sql`${metric} ${sql.raw(spec.sort?.direction === "asc" ? "ASC" : "DESC")} NULLS LAST`);
    // 빈 값(NULL) 그룹은 방언과 상관없이 뒤 — 표의 그룹 노드와 같은 규칙
    keysQuery = keysQuery.orderBy(sql`1 ASC NULLS LAST`);
    const counted = await scope.db.selectFrom(keysQuery.as("keys")).select(sql`COUNT(*)`.as("n")).executeTakeFirst();
    totalRowGroups = toNumberValue((counted as { n?: unknown } | undefined)?.n) ?? 0;
    const pageSize = paging.page_size ?? 10;
    const page = (await keysQuery.limit(pageSize).offset(((paging.page ?? 1) - 1) * pageSize).execute()) as { k: unknown }[];
    pageKeys = page.map((row) => row.k);
    const nonNull = pageKeys.filter((key) => key !== null && key !== undefined);
    const conditions: RawBuilder<SqlBool>[] = [];
    if (nonNull.length) conditions.push(sql<SqlBool>`${groupDim.sql} IN (${sql.join(nonNull.map((key) => scope.dialect.value(key)))})`);
    if (nonNull.length < pageKeys.length) conditions.push(sql<SqlBool>`${groupDim.sql} IS NULL`);
    pageConditions.push(conditions.length ? sql<SqlBool>`(${sql.join(conditions, sql` OR `)})` : sql<SqlBool>`(1 = 0)`);
    pageKeys = pageKeys.map((key) => dimensionValue(groupDim.transform, groupDim.field.type, key));
  }

  const positions = dims.map((_, i) => sql.raw(String(i + 1)));
  let factQuery = scope
    .base(pageConditions)
    .select([...dims.map((dim) => sql`${dim.sql}`.as(dim.alias)), ...valuePlan.map((item, i) => item.sql.as(`v${i}`))]);
  if (positions.length) factQuery = factQuery.groupBy(positions);
  for (const position of positions) factQuery = factQuery.orderBy(sql`${position} ASC NULLS LAST`);
  const maxRows = Math.floor(MAX_PIVOT_CELLS / (dims.length + valuePlan.length));
  let rowsLeft = maxRows;
  // 다 받기 전에 끊는다 — 값이 수만 가지인 축에 소계를 겹치면 줄이 원본의 수십 배가 된다
  const fetchRows = async (query: typeof factQuery): Promise<Record<string, unknown>[]> => {
    const fetched = (await query.limit(rowsLeft + 1).execute()) as Record<string, unknown>[];
    if (fetched.length > rowsLeft) throw badRequest(`pivot: 결과가 너무 크다 (최대 ${maxRows}줄). 필터로 줄이거나 행이나 열의 단계를 줄이세요`);
    rowsLeft -= fetched.length;
    return fetched;
  };
  const rows = await fetchRows(factQuery);

  const toFact = (row: Record<string, unknown>, kept: typeof dims): PivotFact => {
    const dimValues: Record<string, unknown> = Object.create(null);
    for (const dim of kept) dimValues[dim.name] = dimensionValue(dim.transform, dim.field.type, row[dim.alias]);
    const values: Record<string, number> = {};
    valuePlan.forEach((item, i) => {
      const number = toNumberValue(row[`v${i}`]);
      // 값이 없거나(NULL) 수가 아니면 0 — JSON 에 NaN 을 싣지 않는다
      values[item.key] = number !== null && Number.isFinite(number) ? number : 0;
    });
    return { dim_values: dimValues, values };
  };
  let facts: PivotFact[] = rows.map((row) => toFact(row, dims));
  const nRows = spec.axes[0].length;
  // 행 축 앞 `depth` 단계만 묶어 원본에서 다시 센 정렬 지표. 줄 수는 이미 상한을 지난 말단 칸보다 많을 수 없다
  const measure = async (depth: number): Promise<RowMetrics> => {
    const kept = dims.slice(0, depth);
    const measured = (await scope
      .base(pageConditions)
      .select([...kept.map((dim) => sql`${dim.sql}`.as(dim.alias)), metric!.as("m")])
      .groupBy(positions.slice(0, depth))
      .execute()) as Record<string, unknown>[];
    const out: RowMetrics = new Map();
    for (const row of measured) {
      const number = toNumberValue(row.m);
      if (number !== null && Number.isFinite(number)) out.set(JSON.stringify(kept.map((dim) => dimensionValue(dim.transform, dim.field.type, row[dim.alias]) ?? null)), number);
    }
    return out;
  };
  if (nRows && spec.sort && facts.length) {
    // 합과 건수는 칸을 더하면 행의 값이다. 나머지는 더할 수 없다 — 평균 50 인 칸 둘을 더하면 평균 80 인 행을 앞선다
    let exact: { rows: RowMetrics; groups: RowMetrics } | undefined;
    if (!["SUM", "COUNT"].includes(spec.sort.agg ?? "SUM")) {
      // 쪽을 나누면 첫 단계의 순서는 쪽을 고른 SQL 이 정했다
      const groups: RowMetrics = pageKeys ? new Map() : await measure(1);
      exact = { rows: nRows === 1 ? groups : await measure(nRows), groups };
    }
    facts = sortFacts(spec, facts, pageKeys, exact);
  }

  // 소계 · 총계 꼭짓점 — 같은 소스 · 같은 쪽 조건으로 축 앞부분만 다시 묶는다(HAVING 은 화면이 말단 행에만 건다)
  const rolled: PivotFact[] = [];
  if (spec.subtotals && facts.length) {
    for (const [r, c] of vertices(nRows, spec.axes[1].length)) {
      const kept = dims.filter((_, i) => i < r || (i >= nRows && i < nRows + c));
      const folded = dims.filter((dim) => !kept.includes(dim)).map((dim) => dim.name);
      const keptPositions = kept.map((_, i) => sql.raw(String(i + 1)));
      let vertex = scope
        .base(pageConditions)
        .select([...kept.map((dim) => sql`${dim.sql}`.as(dim.alias)), ...valuePlan.map((item, i) => item.sql.as(`v${i}`))]);
      if (kept.length) vertex = vertex.groupBy(keptPositions);
      for (const position of keptPositions) vertex = vertex.orderBy(sql`${position} ASC NULLS LAST`);
      for (const row of await fetchRows(vertex)) rolled.push({ ...toFact(row, kept), rolled_up: folded });
    }
  }

  const dimensions: PivotLongResult["dimensions"] = dims.map((dim) => {
    const seen = [...new Set(facts.map((fact) => fact.dim_values[dim.name]))];
    return {
      source: dim.name,
      transform: dim.transform,
      label: dim.axis.alias || dim.axis.source,
      type: dimensionType(dim.field.type),
      values: seen.map((raw) => ({ raw, label: dimensionLabel(dim.transform, raw) })),
    };
  });
  const totalRow = await scope.base().select(sql`COUNT(*)`.as("n")).executeTakeFirst();
  if (options.dimensionAttributesLoader) {
    for (const [i, dim] of dims.entries()) {
      const { values } = dimensions[i]!;
      // 요청이 만든 가상 열이나 결과 이름이 겹친 축은 조회 키로 쓰지 않는다.
      if (!values.length || scope.virtuals.has(dim.axis.source) || dims.some((other) => other !== dim && other.name === dim.name)) continue;
      const attributes = await options.dimensionAttributesLoader(dim.axis.source, dim.transform, values.map((v) => v.raw));
      for (const value of values) {
        const fields = attributes.get(value.raw);
        if (fields !== undefined) value.attributes = checkedAttributes(fields);
      }
    }
  }
  return {
    dimensions,
    values_meta: [...needs].map(([source, { value }]) => ({
      source,
      label: value.alias || source,
      available_aggs: valuePlan.filter((item) => item.value === value).map((item) => item.agg),
    })),
    facts: [...facts, ...rolled],
    total_source_rows: toNumberValue((totalRow as { n?: unknown } | undefined)?.n),
    total_row_groups: totalRowGroups,
  };
}

/** 소계 꼭짓점 (행 앞 r 단계, 열 앞 c 단계) — 큰 것부터, 맨 아래 칸 (R, C) 는 뺀다. 네 백엔드가 같은 차례다. */
export function vertices(nRows: number, nCols: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let r = nRows; r >= 0; r--) for (let c = nCols; c >= 0; c--) if (r !== nRows || c !== nCols) out.push([r, c]);
  return out;
}

type SortColumn = { name: string; sql: RawBuilder<unknown>; transform: string; field: { type: ColumnType } };

/** 정렬 열의 값 — 변환을 거친 열의 타입으로 읽는다(`date` 는 날짜, 그 밖의 변환은 숫자). 읽지 못하면 400. */
function sortColumnCondition(scope: Scope, { name, sql: expr, transform, field }: SortColumn, raw: unknown): RawBuilder<SqlBool> {
  const type = transform === "none" ? field.type : transform === "date" ? "date" : "number";
  try {
    let value = raw;
    if (category(type) === "number") {
      rejectUncastable(raw);
      value = readNumber(raw);
    }
    return value === null ? sql<SqlBool>`${expr} IS NULL` : sql<SqlBool>`${expr} IN (${sql.join(listValues(scope.dialect, type, value))})`;
  } catch (error) {
    if (error instanceof PathError) throw badRequest(`spec: sort.column 의 값이 '${name}' 에 맞지 않다 — ${error.message}`);
    throw error;
  }
}

/**
 * 행 정렬의 지표 — 고른 말단 열에만 값을 흘려(CASE) 집계한다. 열 조건이 없으면 행 합계.
 * 고른 열에 칸이 없는 행과 값이 모두 NULL 인 평균은 0 이 아니라 NULL 이다 — 쪽을 나누든 아니든 맨 뒤에 선다.
 */
function sortMetric(scope: Scope, spec: PivotSpec, columns: SortColumn[], sources: Map<string, Extract<Field, { kind: "value" }>>): RawBuilder<unknown> | null {
  const sort = spec.sort;
  if (!sort) return null;
  let source: RawBuilder<unknown> = sources.get(sort.value)!.sql;
  const conditions = columns
    .filter((dim) => sort.column && Object.hasOwn(sort.column, dim.name))
    .map((dim) => sortColumnCondition(scope, dim, sort.column![dim.name]));
  const chosen = conditions.length ? sql`${sql.join(conditions, sql` AND `)}` : null;
  if (chosen) source = sql`CASE WHEN ${chosen} THEN ${source} ELSE NULL END`;
  const metric = aggSql(sort.agg ?? "SUM", source);
  const present = sort.agg === "AVG" ? source : chosen && sql`CASE WHEN ${chosen} THEN 1 END`;
  return present ? sql`CASE WHEN COUNT(${present}) > 0 THEN ${metric} END` : metric;
}

/** 행 축 값들의 JSON → 정렬 지표. 값이 없는 행은 싣지 않는다. */
type RowMetrics = Map<string, number>;

/**
 * facts 를 정렬 기준으로 세운다 — 화면은 facts 의 등장 순서로 행을 세운다(Python `_sort_facts`).
 * `exact` 는 원본에서 다시 센 행 · 첫 행 축의 지표다. 없으면 칸을 더한다.
 */
function sortFacts(spec: PivotSpec, facts: PivotFact[], pageKeys: unknown[] | null, exact?: { rows: RowMetrics; groups: RowMetrics }): PivotFact[] {
  const sort = spec.sort!;
  const rowNames = spec.axes[0].map(resultName);
  const colNames = new Set(spec.axes[1].map(resultName));
  const valueKey = `${sort.value}@@${sort.agg ?? "SUM"}`;
  const wanted = Object.entries(sort.column ?? {}).filter(([key]) => colNames.has(key));
  const matches = (fact: PivotFact) => wanted.every(([key, value]) => pyStr(fact.dim_values[key]) === pyStr(value));
  const rowKey = (fact: PivotFact) => JSON.stringify(rowNames.map((name) => fact.dim_values[name] ?? null));
  const metric: RowMetrics = exact?.rows ?? new Map();
  const groupTotal: RowMetrics = exact?.groups ?? new Map();
  if (!exact) {
    for (const fact of facts) {
      if (!matches(fact)) continue;
      metric.set(rowKey(fact), (metric.get(rowKey(fact)) ?? 0) + (fact.values[valueKey] ?? 0));
    }
    for (const [key, value] of metric) {
      const first = JSON.stringify((JSON.parse(key) as unknown[]).slice(0, 1));
      groupTotal.set(first, (groupTotal.get(first) ?? 0) + value);
    }
  }
  const sign = (sort.direction ?? "desc") === "desc" ? -1 : 1;
  const rank = new Map((pageKeys ?? []).map((key, i) => [JSON.stringify(key ?? null), i]));
  const pageAxis = spec.axes[0].find((axis) => axis.source === spec.group_pagination?.group_column);
  const groupName = pageKeys && pageAxis ? resultName(pageAxis) : rowNames[0]!;
  const groupKey = (fact: PivotFact) => {
    const first = fact.dim_values[groupName] ?? null;
    if (pageKeys) return rank.get(JSON.stringify(first)) ?? rank.size;
    const total = groupTotal.get(JSON.stringify([first]));
    return total === undefined ? Infinity : sign * total;
  };
  // 지표가 같은 갈래는 쪽을 고르는 SQL 처럼 축 값 차례다(facts 는 그 차례로 온다). 말단 행의 값으로 섞지 않는다
  const seen = new Map<unknown, number>();
  const tieOf = (fact: PivotFact) => {
    if (pageKeys) return 0;
    const first = fact.dim_values[groupName] ?? null;
    if (!seen.has(first)) seen.set(first, seen.size);
    return seen.get(first)!;
  };
  const keyed = facts.map((fact, index) => {
    const m = metric.get(rowKey(fact));
    return { fact, index, group: groupKey(fact), tie: tieOf(fact), missing: m === undefined ? 1 : 0, metric: sign * (m ?? 0) };
  });
  keyed.sort((a, b) => a.group - b.group || a.tie - b.tie || a.missing - b.missing || a.metric - b.metric || a.index - b.index);
  return keyed.map((item) => item.fact);
}
