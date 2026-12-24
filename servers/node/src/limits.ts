import { badRequest } from "./errors.js";
import type { PivotSpec } from "./pivot/types.js";
import type { TableRequest } from "./request.js";

/** 요청 하나가 시킬 수 있는 일의 상한 — 넘으면 400(Python `TableLimits` 와 같은 기본값). */
export interface TableLimits {
  /** `pagination.pageSize` 상한. 없으면 제한 없음(`PAGE_SIZE_ALL` 도 받는다). */
  maxPageSize?: number | null;
  /** `groupExpansion.limit` 상한. 없으면 `maxPageSize` 를 따른다. */
  maxGroupExpansionLimit?: number | null;
  /** 필터 값 안의 목록 길이. */
  maxInList?: number;
  /** 필터 값 안의 글자 · 전역 검색어 · 가상 열 식의 길이. */
  maxTextLength?: number;
}

const DEFAULT_LIMITS = { maxPageSize: null, maxGroupExpansionLimit: null, maxInList: 10_000, maxTextLength: 1_000 };
const MAX_OFFSET = 2 ** 53;

/** 항목 수 상한 — 모든 백엔드가 같은 수 · 같은 문구다. */
const MAX_ITEMS = {
  columnFilters: 100, stageFilters: 100, sorting: 20, grouping: 10, relationGroups: 20, relationConditions: 50, linearTerms: 100,
  relationLookups: 30, filterValues: 30_000, filterIdColumns: 20, virtualColumns: 100,
  pivotAxisColumns: 20, pivotValueColumns: 20, pivotAggs: 6, pivotSubtotals: 35,
};

/** 피벗 응답의 칸 수 상한 — 소계까지 더한 줄 수 × (행 · 열 단계 + 값마다의 집계). */
export const MAX_PIVOT_CELLS = 5_000_000;

function checkSize(where: string, size: number, max: number): void {
  if (size > max) throw badRequest(`${where}: 항목이 너무 많다 (${size}개, 최대 ${max})`);
}

const checkCount = (where: string, items: readonly unknown[], max: number): void => checkSize(where, items.length, max);

/** NUL 문자는 PostgreSQL 이 받지 못한다(글자에 넣을 수 없다) — DB 오류 500 이 아니라 400. */
export function checkText(where: string, text: string): void {
  if (text.includes("\u0000")) throw badRequest(`${where}: 문자열에 NUL 문자를 넣을 수 없다`);
}

/** 값 안의 목록 · 글자 길이. 목록 길이의 합을 돌려준다 — SQLite 는 SQL 하나에 변수 32,766개까지라 요청 전체에서도 센다. */
function checkValue(value: unknown, limits: Required<TableLimits>, where: string, depth = 0): number {
  if (depth > 8) throw badRequest(`${where}: 필터 값이 너무 깊게 중첩돼 있다`);
  if (typeof value === "string") {
    checkText(where, value);
    const length = [...value].length;
    if (length > limits.maxTextLength) throw badRequest(`${where}: 문자열이 너무 길다 (${length}자, 최대 ${limits.maxTextLength})`);
  } else if (Array.isArray(value)) {
    if (value.length > limits.maxInList) throw badRequest(`${where}: 값 목록이 너무 길다 (${value.length}개, 최대 ${limits.maxInList})`);
    return value.reduce<number>((sum, item) => sum + checkValue(item, limits, where, depth + 1), value.length);
  } else if (value !== null && typeof value === "object") {
    // 관계 조건 — 그룹 수 · 그룹마다 조건 수
    const groups = (value as { groups?: unknown }).groups;
    if (depth === 0 && Array.isArray(groups)) {
      checkCount(where, groups, MAX_ITEMS.relationGroups);
      for (const group of groups) {
        const conditions = (group as { conditions?: unknown } | null)?.conditions;
        if (Array.isArray(conditions)) checkCount(where, conditions, MAX_ITEMS.relationConditions);
      }
    }
    const entries = Object.values(value);
    if (entries.length > limits.maxInList) throw badRequest(`${where}: 값이 너무 크다 (${entries.length}개 키, 최대 ${limits.maxInList})`);
    return entries.reduce<number>((sum, item) => sum + checkValue(item, limits, where, depth + 1), 0);
  }
  return 0;
}

const listed = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

/**
 * 이 필터가 그리고(AND)로 거는 `EXISTS` 수. PostgreSQL 은 그리고로 이은 `EXISTS` 를 모두 조인으로 펴서, 50개면 행이 몇 없어도
 * 계획을 세우는 데만 십수 초가 걸린다. `a|b` 와 hasAny 의 그룹, 하나만 맞아도 되는 항목은 또는(OR)이라 펴지지 않는다.
 */
function relationLookups(id: string, operator: string, value: unknown): number {
  if (!/^(has|linear)/.test(operator) && (!id.includes(".") || id.includes("|"))) return 0;
  const { groups, terms, mode, match_all } = (value ?? {}) as { groups?: unknown; terms?: unknown; mode?: unknown; match_all?: unknown };
  // 필터가 고르는 순서 그대로 — linearExists 는 저장된 값에 mode "exact" 가 남아 있어도 이긴다
  const exact = operator !== "linearExists" && mode !== "exists" && (operator === "linearExact" || mode === "exact");
  const anyTerm = match_all === false && !exact;
  return 1 + listed(operator === "hasAll" ? groups : anyTerm ? [] : terms).length;
}

/** 쪽 위치 = 앞의 쪽 수 × 쪽 크기 — 곱한 뒤에 견주면 2^53 근처에서 반올림돼 넘은 값이 상한으로 보인다. */
const beyondMaxOffset = (pages: number, size: number) => BigInt(pages) * BigInt(size) > BigInt(MAX_OFFSET);

/** 피벗 스펙의 크기 상한 — 소계는 단계 조합마다 조건에 맞는 행 전체를 다시 묶는다. 문구는 Python `enforce_pivot_limits` 와 같다. */
export function enforcePivotLimits(spec: PivotSpec): void {
  spec.axes.forEach((axis, i) => checkCount(`spec.axes[${i}]`, axis, MAX_ITEMS.pivotAxisColumns));
  // 같은 열은 한 번만 집계하므로 열로 센다
  checkCount("spec.values", [...new Set(spec.values.map((value) => value.source))], MAX_ITEMS.pivotValueColumns);
  spec.values.forEach((value, i) => checkCount(`spec.values[${i}].aggs`, value.aggs ?? [], MAX_ITEMS.pivotAggs));
  const paging = spec.group_pagination;
  if (spec.axes[0].length && paging?.enabled && beyondMaxOffset((paging.page ?? 1) - 1, paging.page_size ?? 10)) {
    throw badRequest("spec.group_pagination: 페이지 위치(page × page_size)가 너무 크다");
  }
  const combinations = (spec.axes[0].length + 1) * (spec.axes[1].length + 1) - 1;
  if (spec.subtotals && combinations > MAX_ITEMS.pivotSubtotals) {
    throw badRequest(`spec.subtotals: 소계 조합이 너무 많다 (${combinations}개, 최대 ${MAX_ITEMS.pivotSubtotals}). 행이나 열의 단계를 줄이세요`);
  }
}

/** 요청 크기 상한 — 서버가 얹는 조건(soft delete)이 붙기 전에 잰다. 문구는 Python `enforce_request_limits` 와 같다. */
export function enforceLimits(request: TableRequest, partial: TableLimits | undefined): void {
  const limits = { ...DEFAULT_LIMITS, ...partial } as Required<TableLimits>;
  const { pageIndex, pageSize } = request.pagination;
  if (pageIndex < 0 || pageSize < 0) throw badRequest("pagination 의 pageIndex/pageSize 는 0 이상이어야 한다");
  if (!Number.isSafeInteger(pageIndex) || !Number.isSafeInteger(pageSize)) throw badRequest("pagination 의 pageIndex/pageSize 가 너무 크다");
  if (limits.maxPageSize != null && pageSize > limits.maxPageSize) throw badRequest(`pageSize 가 너무 크다 (${pageSize}, 최대 ${limits.maxPageSize})`);
  if (beyondMaxOffset(pageIndex, pageSize)) throw badRequest("페이지 위치(pageIndex × pageSize)가 너무 크다");
  const expansion = request.groupExpansion;
  if (expansion) {
    if (expansion.offset < 0 || expansion.limit < 0) throw badRequest("groupExpansion 의 offset/limit 은 0 이상이어야 한다");
    const cap = limits.maxGroupExpansionLimit ?? limits.maxPageSize;
    if (cap != null && expansion.limit > cap) throw badRequest(`groupExpansion.limit 이 너무 크다 (${expansion.limit}, 최대 ${cap})`);
    if (expansion.offset > MAX_OFFSET || expansion.limit > MAX_OFFSET) throw badRequest("groupExpansion 의 offset/limit 이 너무 크다");
    checkCount("groupExpansion.path", expansion.path, MAX_ITEMS.grouping);
    for (const { value } of expansion.path) if (typeof value === "string") checkText("groupExpansion", value);
  }
  checkCount("columnFilters", request.columnFilters, MAX_ITEMS.columnFilters);
  for (const stage of request.filterStages ?? []) checkCount("filterStages", stage.columnFilters, MAX_ITEMS.stageFilters);
  checkCount("sorting", request.sorting, MAX_ITEMS.sorting);
  checkCount("grouping", request.grouping, MAX_ITEMS.grouping);
  checkCount("virtualColumns", Object.keys(request.virtualColumns), MAX_ITEMS.virtualColumns);
  checkText("globalFilter", request.globalFilter);
  const globalLength = [...request.globalFilter].length;
  if (globalLength > limits.maxTextLength) throw badRequest(`globalFilter 가 너무 길다 (${globalLength}자, 최대 ${limits.maxTextLength})`);
  let lookups = 0;
  let values = 0;
  const checkFilter = (id: string, value: unknown, filterFns: Record<string, string> = {}, where: string): void => {
    const columns = id.split("|");
    checkCount(where, columns, MAX_ITEMS.filterIdColumns);
    checkCount(where, listed((value as { terms?: unknown } | null | undefined)?.terms), MAX_ITEMS.linearTerms);
    lookups += relationLookups(id, Object.hasOwn(filterFns, id) ? filterFns[id]! : "", value);
    // 여러 열을 함께 보면 같은 목록이 열마다 SQL 에 실린다
    values += checkValue(value, limits, where) * columns.length;
    checkSize("columnFilters 의 목록 값", values, Math.max(limits.maxInList, MAX_ITEMS.filterValues));
  };
  for (const { id, value } of request.columnFilters) checkFilter(id, value, request.columnFilterFns, `columnFilters[${id.slice(0, 60)}]`);
  for (const stage of request.filterStages ?? []) {
    const seen = new Set<string>();
    for (const { id, value } of stage.columnFilters) {
      if (!id.trim() || seen.has(id)) throw badRequest("filterStages: 같은 단계에 빈 열 ID나 중복된 열 ID가 있다");
      seen.add(id);
      checkFilter(id, value, stage.columnFilterFns, `filterStages.columnFilters[${id.slice(0, 60)}]`);
    }
  }
  checkSize("columnFilters 의 연결된 행 조건", lookups, MAX_ITEMS.relationLookups);
  for (const [alias, def] of Object.entries(request.virtualColumns)) {
    checkText(`virtualColumns[${alias.slice(0, 60)}]`, def.expr);
    if ([...def.expr].length > limits.maxTextLength) throw badRequest(`virtualColumns[${alias.slice(0, 60)}]: 수식이 너무 길다 (최대 ${limits.maxTextLength}자)`);
  }
}
