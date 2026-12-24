/**
 * 필터 값 → 사람이 읽는 문구 (순수 함수, JSX 없음).
 *
 * 기존 mui `searchSummary.formatConditionValue` 의 규칙을 core 로 옮긴 것이다 —
 * 내장 kind 의 `operators[op].describe` 가 이 조각들을 조합하고, kind 가 없는 컬럼은
 * `describeFilterValue` 의 일반 규칙(값 모양으로 추정)을 그대로 쓴다.
 * 문구는 `FilterDescribeLabels` 로 바꿀 수 있다 (기본 한국어).
 */
import type { FilterOperator } from "./operators";
import { isValuelessOperator } from "./operators";
import type { SelectOption } from "../types/column";
import type { AnyFilterKind, FilterDescribeContext, FilterDescribeLabels } from "./filterKind";
import type { RelationFilterValue } from "./relation";
import type { LinearFilterValue } from "./linear";
import { isUnsetFilterValue } from "../utils/getValue";
import { formatLocalDate } from "../utils/dateText";

/** 필터 값 문구의 기본 한국어 라벨 — `(없음)`·`예`/`아니오`·`외 N개` 등, `labels` 를 주지 않으면 이것을 쓴다. */
export const DEFAULT_DESCRIBE_LABELS: FilterDescribeLabels = {
  empty: "(없음)",
  valueless: "-",
  yes: "예",
  no: "아니오",
  more: (count) => `외 ${count}개`,
  relationGroups: (groups, conditions) => `${groups}개 그룹 · 조건 ${conditions}개`,
  matchAll: "모두 충족",
  matchAny: "하나라도 충족",
};

const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}/;
const ISO_TIME_PREFIX = /^\d{4}-\d{2}-\d{2}T/;

/** `describe…` 함수들의 선택 인자 — 필터 문구 문맥(`FilterDescribeContext`)의 일부, 빠진 칸은 기본값(라벨은 `DEFAULT_DESCRIBE_LABELS`)으로 채운다. */
export type DescribeOptions = Partial<FilterDescribeContext>;

function ctxOf(options: DescribeOptions): FilterDescribeContext {
  return {
    header: options.header ?? "",
    labels: options.labels ?? DEFAULT_DESCRIBE_LABELS,
    options: options.options,
    relationColumns: options.relationColumns,
    maxListItems: options.maxListItems,
  };
}

const labelMap = (options?: readonly SelectOption[]) =>
  options ? new Map(options.map((o) => [o.value, o.label])) : undefined;

/** 스칼라 하나 — 선택지 라벨 · 예/아니오 · 날짜(`YYYY-MM-DD`) · 객체는 JSON
 * @param value - 라벨을 찾아 표시할 단일 필터 값.
 */
export function describeScalar(value: unknown, options: DescribeOptions = {}): string {
  const ctx = ctxOf(options);
  const labels = labelMap(ctx.options);
  if (value === null || value === undefined || value === "") return ctx.labels.empty;
  if (value === true) return ctx.labels.yes;
  if (value === false) return ctx.labels.no;
  if (value instanceof Date) return formatLocalDate(value) ?? ctx.labels.empty;
  if (typeof value === "string") {
    const mapped = labels?.get(value);
    if (mapped !== undefined) return mapped;
    // 기존 SearchConfig 의 Date 직렬화(ISO 시각) 는 날짜만 보인다
    if (ISO_TIME_PREFIX.test(value)) return value.slice(0, 10);
    return value;
  }
  if (typeof value === "number" || typeof value === "bigint") {
    return labels?.get(String(value)) ?? String(value);
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

const isRangeElement = (v: unknown) =>
  v === null || v === undefined || v === "" || typeof v === "number" || v instanceof Date
  || (typeof v === "string" && DATE_PREFIX.test(v));

const isRangeAnchor = (v: unknown) =>
  typeof v === "number" || v instanceof Date || (typeof v === "string" && DATE_PREFIX.test(v));

/** 두 경계 — `a ~ b`, 빈 쪽은 `…`, 둘 다 비면 empty
 * @param value - 범위 조건을 요약할 필터 값.
 */
export function describeRange(value: unknown, options: DescribeOptions = {}): string {
  const ctx = ctxOf(options);
  if (!Array.isArray(value)) return describeScalar(value, options);
  const [lo, hi] = value as [unknown, unknown];
  const unsetLo = lo === null || lo === undefined || lo === "";
  const unsetHi = hi === null || hi === undefined || hi === "";
  if (unsetLo && unsetHi) return ctx.labels.empty;
  return `${unsetLo ? "…" : describeScalar(lo, options)} ~ ${unsetHi ? "…" : describeScalar(hi, options)}`;
}

/** 목록 — 쉼표, 길면 "외 N개"
 * @param value - 목록 조건을 요약할 필터 값.
 */
export function describeList(value: unknown, options: DescribeOptions = {}): string {
  const ctx = ctxOf(options);
  const list = Array.isArray(value) ? value : [value];
  if (list.length === 0) return ctx.labels.empty;
  const items = list.map((v) => describeScalar(v, options));
  const max = ctx.maxListItems ?? 5;
  if (items.length > max) return `${items.slice(0, max).join(", ")} ${ctx.labels.more(items.length - max)}`;
  return items.join(", ");
}

/** 관계 필터 — 그룹이 전부 "equals 하나" 면 컬럼별 값 묶음, 아니면 그룹 수 */
export function describeRelation(value: RelationFilterValue, options: DescribeOptions = {}): string {
  const ctx = ctxOf(options);
  const groups = value?.groups ?? [];
  if (groups.length === 0) return ctx.labels.empty;
  const label = (key: string) => ctx.relationColumns?.find((c) => c.key === key)?.header ?? key;
  const allSingleEquals = groups.every(
    (g) => (g.conditions?.length ?? 0) === 1 && g.conditions[0]?.operator === "equals",
  );
  if (allSingleEquals) {
    const byColumn = new Map<string, string[]>();
    for (const group of groups) {
      const condition = group.conditions[0];
      if (!condition?.column) continue;
      const list = byColumn.get(condition.column) ?? [];
      list.push(describeScalar(condition.value, { labels: ctx.labels }));
      byColumn.set(condition.column, list);
    }
    const parts = Array.from(byColumn, ([column, values]) => `${label(column)}: ${values.join(", ")}`);
    if (parts.length > 0) return parts.join(" / ");
  }
  const conditionCount = groups.reduce((sum, g) => sum + (g.conditions?.length ?? 0), 0);
  return ctx.labels.relationGroups(groups.length, conditionCount);
}

const QUANTITY_OP_SYMBOL: Record<string, string> = { eq: "=", gte: "≥", lte: "≤", gt: ">", lt: "<" };

/** 선형결합 필터 — "볼트 ≥2, 너트 (모두 충족)" */
export function describeLinear(value: LinearFilterValue, options: DescribeOptions = {}): string {
  const ctx = ctxOf(options);
  const terms = value?.terms ?? [];
  if (terms.length === 0) return ctx.labels.empty;
  const items = terms.map((term) => {
    const name = term.target_name ?? term.target_code ?? `#${term.target_idx}`;
    if (term.quantity === undefined || value.mode === "exists") return name;
    return `${name} ${QUANTITY_OP_SYMBOL[term.quantity_op ?? "gte"] ?? "≥"}${term.quantity}`;
  });
  return `${items.join(", ")} (${value.match_all ? ctx.labels.matchAll : ctx.labels.matchAny})`;
}

/** `describeFilterValue` 의 선택 인자 — 문구 문맥에 연산자와 값 모양 힌트(`variant`)를 더한다. */
export interface DescribeFilterValueOptions extends DescribeOptions {
  /** 필터 값을 비교할 연산자. */
  operator?: FilterOperator | string;
  /** 값 모양이 애매할 때 판단 근거 (relation/linear) */
  variant?: string;
}

const RANGE_OPERATORS: ReadonlySet<string> = new Set(["between", "betweenInclusive", "outsideRange", "dateBetween"]);

/**
 * kind 가 없는 컬럼의 일반 규칙 — 값 모양으로 추정한다.
 *
 * - 값 없는 연산자(`empty`/`hasChild` …) → `labels.valueless`
 * - 선택지가 있으면 값 대신 라벨
 * - 두 원소 범위(숫자·날짜) → `a ~ b`, 그 외 배열은 쉼표
 * - 관계(`groups`)/선형(`terms`) 은 요약 문구
 *
 * @param value - kind와 연산자에 맞춰 요약할 필터 값.
 */
export function describeFilterValue(value: unknown, options: DescribeFilterValueOptions = {}): string {
  const ctx = ctxOf(options);
  const { operator, variant } = options;
  if (operator && isValuelessOperator(operator as FilterOperator)) return ctx.labels.valueless;
  if (value === null || value === undefined || value === "") return ctx.labels.empty;

  if (Array.isArray(value)) {
    if (value.length === 0) return ctx.labels.empty;
    const rangeOperator = operator === undefined || RANGE_OPERATORS.has(operator);
    if (value.length === 2 && rangeOperator && !ctx.options && value.every(isRangeElement) && value.some(isRangeAnchor)) {
      return describeRange(value, options);
    }
    return describeList(value, options);
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (variant === "relation" || Array.isArray(record.groups)) {
      return describeRelation(value as RelationFilterValue, options);
    }
    if (variant === "linear" || Array.isArray(record.terms)) {
      return describeLinear(value as LinearFilterValue, options);
    }
    if (value instanceof Date) return describeScalar(value, options);
    return JSON.stringify(value);
  }

  return describeScalar(value, options);
}

/**
 * kind 경로의 문구 — 값 없는 연산자·빈 값을 먼저 처리하고 `operators[op].describe` 를 부른다.
 * 연산자가 kind 에 없으면 `describeFilterValue` 의 일반 규칙으로 떨어진다.
 *
 * @param operator - 필터 값을 비교할 연산자.
 * @param value - 사용자에게 설명할 필터 값.
 */
export function describeFilter(
  kind: AnyFilterKind | undefined,
  operator: string | undefined,
  value: unknown,
  options: DescribeFilterValueOptions = {},
): string {
  const def = kind && operator ? kind.operators[operator] : undefined;
  if (!def) return describeFilterValue(value, options);
  const ctx = ctxOf(options);
  if (def.valueless) return ctx.labels.valueless;
  const empty = kind?.isEmpty ? kind.isEmpty(value) : isUnsetFilterValue(value);
  if (empty) return ctx.labels.empty;
  return def.describe(value, ctx);
}
