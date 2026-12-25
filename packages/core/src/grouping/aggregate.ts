import type { RowData } from "@tanstack/react-table";
import type { ColumnDataType, TableColumnDefs } from "../types/column";
import { columnKey } from "../filters/deriveOperators";
import { aggregationOf, flattenColumnDefs } from "../columns/read";
import { getValue } from "../utils/getValue";
import { formatLocaleNumber } from "../defaults";
import { compareNumbers, sumExact } from "../utils/exact";
import { createRegistry, type Registry } from "../registry";

/**
 * 내장 집계 함수 키 — 백엔드 `AGG_FUNCS` 와 이름을 맞춘다.
 * 서버에 없는 것(`median`·`stddev`·`ratio`·`mode`)은 클라이언트 전용이다.
 * `Record<AggFnKey, …>`(라벨·칩 색) 는 내장 키만 가진다.
 */
export type AggFnKey =
  | "sum" | "avg" | "median" | "min" | "max"
  | "stddev" | "count" | "count_distinct" | "count_true" | "ratio" | "mode";

/** `AggFnKey` 의 다른 이름 — 사용자 집계와 구분할 때 */
export type BuiltinAggFnKey = AggFnKey;

/**
 * 집계 함수 id — 내장 키는 자동완성되고, 레지스트리에 등록한 사용자 집계(`p90` 등)는 문자열로 들어온다.
 * 명세(`AggregationSpec`)·결과(`AggregateResult`)·칩은 이 타입을 쓴다.
 */
export type AggregationId = AggFnKey | (string & {});

/** 집계 함수 `compute` 가 받는 둘째 인자 — 전체 건수·대상 컬럼처럼 값 배열 밖의 정보를 담는다. */
export interface AggregateContext {
  /** `ratio` 계산 기준 — 전체 건수 */
  totalCount?: number;
  /** 집계 대상 컬럼 (`aggregateRows` 가 채운다) */
  columnId?: string;
}

/**
 * 집계 정의 — 설계 문서 4절. core 가 계산·적용 조건·라벨을 알고, mui 는 같은 id 로 칩·아이콘을 붙인다.
 *
 * - `applies(dataType)` — 어떤 컬럼 타입에 후보로 뜨는가 (`AggregationChips`·그룹 행 칩)
 * - `compute(values, ctx)` — 클라이언트 모드 계산. NULL 은 SQL 처럼 무시하는 것이 규약
 * - `server` — 백엔드가 계산할 수 있으면 true. 서버 그룹핑 화면은 이것만 고르게 한다
 * - `inheritFormat` — 결과를 열의 표기(통화 · 단위 · 날짜 …)로 찍는다
 * - `format` — 칩에 찍을 문자열 (미지정 시 숫자 규칙: 정수 천 단위, 소수 2자리)
 */
export interface AggregationDef {
  /** 항목을 구분하는 ID. */
  id: AggregationId;
  /** 화면에 표시할 이름. */
  label: string;
  /** 좁은 공간에 표시할 짧은 이름. */
  shortLabel: string;
  /** 이 데이터 타입에 집계를 제공할 수 있는지 판정한다. */
  applies: (dataType?: ColumnDataType) => boolean;
  /** 값 목록과 집계 문맥으로 결과를 계산한다. */
  compute: (values: unknown[], ctx: AggregateContext) => unknown;
  /** 서버에서도 지원하는 집계인지 여부. */
  server?: boolean;
  /**
   * 결과가 열의 값과 같은 단위인가 — 참이면 열의 표기(통화 · 단위 · 소수 자릿수 · 날짜 · 선택지 라벨)로 보여 준다.
   * 합계 · 최대 · 분위수처럼 금액에서 금액이 나오는 함수에 켠다. 개수 · 비율처럼 단위가 바뀌면 두지 않는다.
   * `format` 이 있으면 그쪽을 쓴다.
   */
  inheritFormat?: boolean;
  /** 집계 결과를 표시 문자열로 바꾼다. `locale` 은 표의 숫자 로캘(없으면 앱 기본). */
  format?: (value: unknown, locale?: string) => string;
}

/** 정의 헬퍼 — 타입만 고정한다 (`as const` 불필요) */
export function defineAggregation(def: AggregationDef): AggregationDef {
  return def;
}

// ─────────────────────────────────────────────────────────────
// 내장 세트 — 같은 API 로 등록한다 (dogfooding)
// ─────────────────────────────────────────────────────────────

/** 숫자로 읽히는 값 — 받은 그대로라 number 가 담지 못하는 글자와 `bigint` 의 자리가 남는다 */
const numerals = (values: unknown[]): unknown[] =>
  values.filter((value) => value !== null && value !== undefined && value !== "" && !Number.isNaN(Number(value)));

/** 고른 값 하나 — number 로 담을 수 있으면 number, 아니면 글자 */
const plainNumeral = (value: unknown): number | string => (typeof value === "number" ? value : sumExact([value]));

const numbers = (values: unknown[]): number[] => numerals(values).map(Number);

/** NULL 은 SQL 집계와 마찬가지로 전부 무시한다 */
const present = (values: unknown[]): unknown[] =>
  values.filter((v) => v !== null && v !== undefined);

/** 숫자가 아닌 값(날짜 글자 등)을 작은 것부터 — `numbers` 처럼 빈 글자도 뺀다 */
const texts = (values: unknown[]): string[] => present(values).map(String).filter((text) => text !== "").sort();

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

/** 표본 표준편차 (n-1). PostgreSQL `stddev` 와 같은 정의 */
function stddev(values: number[]): number | null {
  if (values.length < 2) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function mode(values: unknown[]): unknown {
  const counts = new Map<string, { value: unknown; count: number }>();
  for (const value of values) {
    const key = String(value);
    const entry = counts.get(key);
    if (entry) entry.count += 1;
    else counts.set(key, { value, count: 1 });
  }
  let best: { value: unknown; count: number } | undefined;
  for (const entry of counts.values()) {
    if (!best || entry.count > best.count) best = entry;
  }
  return best?.value ?? null;
}

const isNumeric = (dataType?: ColumnDataType) => dataType === "number";
/** 크고 작음이 있는 것 — 숫자와 날짜. 날짜의 최소 · 최대는 가장 이른 날과 가장 늦은 날이다 */
const isOrdered = (dataType?: ColumnDataType) => isNumeric(dataType) || dataType === "date" || dataType === "datetime";
const isBoolean = (dataType?: ColumnDataType) => dataType === "boolean";
/** 숫자·boolean 이 아닌 것 — enum/select/text/date 와 타입 미지정 */
const isCategorical = (dataType?: ColumnDataType) => !isNumeric(dataType) && !isBoolean(dataType);
const any = () => true;

/**
 * 내장 집계 정의. 배열 순서가 칩·메뉴의 기본 순서다.
 * `applies` 는 데이터 타입에 따라 집계 후보를 제한한다.
 */
export const BUILTIN_AGGREGATIONS: readonly AggregationDef[] = [
  defineAggregation({
    id: "sum", label: "합계", shortLabel: "합", applies: isNumeric, server: true, inheritFormat: true,
    compute: (values) => {
      const nums = numerals(values);
      return nums.length === 0 ? null : sumExact(nums);
    },
  }),
  defineAggregation({
    id: "avg", label: "평균", shortLabel: "평균", applies: isNumeric, server: true, inheritFormat: true,
    compute: (values) => {
      const nums = numerals(values);
      return nums.length === 0 ? null : Number(sumExact(nums)) / nums.length;
    },
  }),
  defineAggregation({
    id: "median", label: "중간값", shortLabel: "중앙", applies: isNumeric, inheritFormat: true,
    compute: (values) => median(numbers(values)),
  }),
  defineAggregation({
    id: "min", label: "최소", shortLabel: "최소", applies: isOrdered, server: true, inheritFormat: true,
    compute: (values) => {
      const nums = numerals(values);
      // 펼쳐 넘기면(`Math.min(...nums)`) 수십만 행에서 호출 스택이 넘친다(RangeError)
      if (nums.length > 0) return plainNumeral(nums.reduce((a, b) => (compareNumbers(b, a) < 0 ? b : a)));
      return texts(values)[0] ?? null;
    },
  }),
  defineAggregation({
    id: "max", label: "최대", shortLabel: "최대", applies: isOrdered, server: true, inheritFormat: true,
    compute: (values) => {
      const nums = numerals(values);
      if (nums.length > 0) return plainNumeral(nums.reduce((a, b) => (compareNumbers(b, a) > 0 ? b : a)));
      const rest = texts(values);
      return rest[rest.length - 1] ?? null;
    },
  }),
  defineAggregation({
    id: "stddev", label: "표준편차", shortLabel: "편차", applies: isNumeric, inheritFormat: true,
    compute: (values) => stddev(numbers(values)),
  }),
  defineAggregation({
    // 어떤 타입에서든 "개수" 는 NULL 이 아닌 행 수다 — 백엔드 COUNT(col)
    id: "count", label: "개수", shortLabel: "개수", applies: any, server: true,
    compute: (values) => present(values).length,
  }),
  defineAggregation({
    id: "count_distinct", label: "고유", shortLabel: "고유", applies: any, server: true,
    compute: (values) => new Set(present(values).map(String)).size,
  }),
  defineAggregation({
    // boolean 전용이다. 백엔드는 정수로 캐스팅해 sum 하므로 텍스트 컬럼에 걸면 타입 불일치로 버려진다
    id: "count_true", label: "참 개수", shortLabel: "참", applies: isBoolean, server: true,
    compute: (values) => present(values).filter((v) => v === true || v === "true" || v === 1 || v === "1").length,
  }),
  defineAggregation({
    id: "ratio", label: "점유율", shortLabel: "점유", applies: any,
    compute: (values, ctx) => {
      const total = ctx.totalCount ?? 0;
      return total === 0 ? null : present(values).length / total;
    },
    format: (value, locale) => typeof value === "number" && Number.isFinite(value)
      ? `${formatLocaleNumber(value * 100, { maximumFractionDigits: 1 }, locale)}%`
      : value === null || value === undefined ? "" : String(value),
  }),
  defineAggregation({
    id: "mode", label: "최빈값", shortLabel: "최빈", applies: isCategorical, inheritFormat: true,
    compute: (values) => mode(present(values)),
  }),
];

/**
 * 전역 기본 레지스트리. 내장 세트가 들어 있고, `aggregations.register(def)` 로 앱 전체에 추가한다.
 * 화면 단위로 바꾸려면 `aggregations.with({ add: [...] })` 결과를 `groupRows`/`useGrouping`/칩에 넘긴다
 * (mui 는 `KokoProvider aggregations` 로 같은 일을 한다).
 */
export const aggregations: Registry<AggregationDef> = createRegistry([...BUILTIN_AGGREGATIONS]);

/** 내장 키인가
 * @param id - 항목을 구분하는 ID.
 */
export function isBuiltinAggregation(id: string): id is AggFnKey {
  return BUILTIN_AGGREGATIONS.some((def) => def.id === id);
}

// ─────────────────────────────────────────────────────────────
// 레지스트리에서 파생하는 조회 — 이름은 예전 상수와 호환
// ─────────────────────────────────────────────────────────────

/** `dataType` 에 뜨는 집계 키. `serverOnly` 면 서버가 계산할 수 있는 것만
 * @param options - serverOnly=true이면 서버 지원 집계만 반환한다.
 */
export function aggregationKeysFor(
  dataType: ColumnDataType | undefined,
  registry: Registry<AggregationDef> = aggregations,
  options: { serverOnly?: boolean } = {},
): AggregationId[] {
  return registry.list()
    .filter((def) => def.applies(dataType) && (!options.serverOnly || def.server))
    .map((def) => def.id);
}

/** 백엔드가 계산할 수 있는 집계 키 */
export function serverAggregationKeys(registry: Registry<AggregationDef> = aggregations): AggregationId[] {
  return registry.list().filter((def) => def.server).map((def) => def.id);
}

/** 집계 id 를 백엔드가 계산할 수 있는지(`server: true`) 알려 준다 — 레지스트리에 없는 id 는 false. */
export function isServerAggregation(id: AggregationId, registry: Registry<AggregationDef> = aggregations): boolean {
  return !!registry.get(id)?.server;
}

/** `{ id: label }` — `kind` 로 짧은 라벨을 고른다
 * @param kind - 일반 이름(label)과 짧은 이름(shortLabel) 중 선택.
 */
export function aggregationLabels(
  registry: Registry<AggregationDef> = aggregations,
  kind: "label" | "shortLabel" = "label",
): Record<AggregationId, string> {
  const result: Record<string, string> = {};
  for (const def of registry.list()) result[def.id] = def[kind];
  return result;
}

/** 라벨 하나 — 레지스트리에 없으면 id 그대로
 * @param kind - 일반 이름(label)과 짧은 이름(shortLabel) 중 선택.
 */
export function aggregationLabel(
  id: AggregationId, registry: Registry<AggregationDef> = aggregations, kind: "label" | "shortLabel" = "label",
): string {
  return registry.get(id)?.[kind] ?? id;
}

const builtins = createRegistry([...BUILTIN_AGGREGATIONS]);

/** 숫자 컬럼에 뜨는 집계 (내장 세트 기준 — 동적 조회는 `aggregationKeysFor("number", registry)`) */
export const NUMERIC_AGG_KEYS: AggFnKey[] = aggregationKeysFor("number", builtins) as AggFnKey[];

/** enum/텍스트 컬럼에 뜨는 집계 (내장 세트 기준) */
export const ENUM_AGG_KEYS: AggFnKey[] = aggregationKeysFor("enum", builtins) as AggFnKey[];

/** boolean 컬럼에 뜨는 집계 (내장 세트 기준) — "참 개수" 가 본래 의미라 앞에 둔다 */
export const BOOLEAN_AGG_KEYS: AggFnKey[] = ["count_true", "count", "count_distinct", "ratio"];

/** 백엔드가 실제로 계산할 수 있는 집계 (내장 세트 기준 — 동적 조회는 `serverAggregationKeys(registry)`) */
export const SERVER_AGG_KEYS: AggFnKey[] = serverAggregationKeys(builtins) as AggFnKey[];

/** 내장 집계 키 → 긴 라벨(`sum` → "합계") — 내장 세트 기준, 사용자 집계는 `aggregationLabels(registry)`. */
export const AGG_LABELS: Record<AggFnKey, string> = aggregationLabels(builtins, "label") as Record<AggFnKey, string>;

/** 내장 집계 키 → 칩에 쓰는 짧은 라벨(`sum` → "합") — 내장 세트 기준. */
export const AGG_SHORT_LABELS: Record<AggFnKey, string> =
  aggregationLabels(builtins, "shortLabel") as Record<AggFnKey, string>;

/** 컬럼 → 적용할 집계 함수들 (사용자 집계 id 포함) */
export type AggregationSpec = Record<string, AggregationId[]>;

/** 컬럼 하나의 `{ 함수: 값 }` — 내장 키는 자동완성, 사용자 집계는 문자열 키 */
export type AggregateValues = Partial<Record<AggFnKey, unknown>> & Record<string, unknown>;

/** `{ 컬럼: { 함수: 값 } }` — 서버 응답 `aggregates` 와 같은 모양 */
export type AggregateResult = Record<string, AggregateValues>;

/** 값 배열 하나에 집계 함수 하나를 적용한다. 레지스트리에 없는 함수는 `null`
 * @param values - 집계할 셀 값 목록.
 */
export function aggregateValues(
  values: unknown[],
  fn: AggregationId,
  ctx: AggregateContext = {},
  registry: Registry<AggregationDef> = aggregations,
): unknown {
  const def = registry.get(fn);
  return def ? def.compute(values, ctx) : null;
}

/**
 * 컬럼 선언(`meta.enableAgg` + `meta.aggregations`)에서 집계 명세를 만든다.
 *
 * 집계 명세는 `{ 컬럼: [함수, …] }` 모양이다. `useTableSearch.request` 가
 * `grouping` 이 있을 때 이 값을 싣고, `SearchState.aggregation` 이 명시돼 있으면
 * 그쪽을 우선한다. 빈 명세면 `undefined` (요청에 키가 실리지 않는다).
 */
export function deriveAggregation<T extends RowData>(
  columns: TableColumnDefs<T>,
): AggregationSpec | undefined {
  const result: AggregationSpec = {};
  for (const column of flattenColumnDefs(columns)) {
    const { enabled, functions } = aggregationOf(column);
    if (!enabled) continue;
    const key = columnKey(column);
    if (!key) continue;
    if (functions.length === 0) continue;
    result[key] = functions;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** 행 묶음에 집계 명세를 적용한다
 * @param rows - 처리할 원본 행 목록.
 * @param read - 행에서 열 값을 읽는 함수. 계산 열을 집계하려면 `createRowValueReader(columns)`. 기본은 경로 읽기.
 */
export function aggregateRows<T>(
  rows: T[],
  spec: AggregationSpec,
  ctx: AggregateContext = {},
  registry: Registry<AggregationDef> = aggregations,
  read: (row: unknown, path: string) => unknown = getValue,
): AggregateResult {
  const result: AggregateResult = {};
  for (const [columnId, fns] of Object.entries(spec)) {
    if (!fns || fns.length === 0) continue;
    const values = rows.map((row) => read(row, columnId));
    const perColumn: AggregateValues = {};
    for (const fn of fns) perColumn[fn] = aggregateValues(values, fn, { ...ctx, columnId }, registry);
    result[columnId] = perColumn;
  }
  return result;
}
