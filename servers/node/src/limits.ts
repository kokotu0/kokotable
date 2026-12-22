import { badRequest } from "./errors.js";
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
const MAX_ITEMS = { columnFilters: 100, stageFilters: 100, sorting: 20, grouping: 10, relationGroups: 20, relationConditions: 50 };

function checkCount(where: string, items: readonly unknown[], max: number): void {
  if (items.length > max) throw badRequest(`${where}: 항목이 너무 많다 (${items.length}개, 최대 ${max})`);
}

/** NUL 문자는 PostgreSQL 이 받지 못한다(글자에 넣을 수 없다) — DB 오류 500 이 아니라 400. */
export function checkText(where: string, text: string): void {
  if (text.includes("\u0000")) throw badRequest(`${where}: 문자열에 NUL 문자를 넣을 수 없다`);
}

function checkValue(value: unknown, limits: Required<TableLimits>, where: string, depth = 0): void {
  if (depth > 8) throw badRequest(`${where}: 필터 값이 너무 깊게 중첩돼 있다`);
  if (typeof value === "string") {
    checkText(where, value);
    const length = [...value].length;
    if (length > limits.maxTextLength) throw badRequest(`${where}: 문자열이 너무 길다 (${length}자, 최대 ${limits.maxTextLength})`);
  } else if (Array.isArray(value)) {
    if (value.length > limits.maxInList) throw badRequest(`${where}: 값 목록이 너무 길다 (${value.length}개, 최대 ${limits.maxInList})`);
    for (const item of value) checkValue(item, limits, where, depth + 1);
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
    for (const item of entries) checkValue(item, limits, where, depth + 1);
  }
}

/** 요청 크기 상한 — 서버가 얹는 조건(soft delete)이 붙기 전에 잰다. 문구는 Python `enforce_request_limits` 와 같다. */
export function enforceLimits(request: TableRequest, partial: TableLimits | undefined): void {
  const limits = { ...DEFAULT_LIMITS, ...partial } as Required<TableLimits>;
  const { pageIndex, pageSize } = request.pagination;
  if (pageIndex < 0 || pageSize < 0) throw badRequest("pagination 의 pageIndex/pageSize 는 0 이상이어야 한다");
  if (!Number.isSafeInteger(pageIndex) || !Number.isSafeInteger(pageSize)) throw badRequest("pagination 의 pageIndex/pageSize 가 너무 크다");
  if (limits.maxPageSize != null && pageSize > limits.maxPageSize) throw badRequest(`pageSize 가 너무 크다 (${pageSize}, 최대 ${limits.maxPageSize})`);
  if (pageIndex * pageSize > MAX_OFFSET) throw badRequest("페이지 위치(pageIndex × pageSize)가 너무 크다");
  const expansion = request.groupExpansion;
  if (expansion) {
    if (expansion.offset < 0 || expansion.limit < 0) throw badRequest("groupExpansion 의 offset/limit 은 0 이상이어야 한다");
    const cap = limits.maxGroupExpansionLimit ?? limits.maxPageSize;
    if (cap != null && expansion.limit > cap) throw badRequest(`groupExpansion.limit 이 너무 크다 (${expansion.limit}, 최대 ${cap})`);
    if (expansion.offset > MAX_OFFSET || expansion.limit > MAX_OFFSET) throw badRequest("groupExpansion 의 offset/limit 이 너무 크다");
  }
  checkCount("columnFilters", request.columnFilters, MAX_ITEMS.columnFilters);
  for (const stage of request.filterStages ?? []) checkCount("filterStages", stage.columnFilters, MAX_ITEMS.stageFilters);
  checkCount("sorting", request.sorting, MAX_ITEMS.sorting);
  checkCount("grouping", request.grouping, MAX_ITEMS.grouping);
  checkText("globalFilter", request.globalFilter);
  const globalLength = [...request.globalFilter].length;
  if (globalLength > limits.maxTextLength) throw badRequest(`globalFilter 가 너무 길다 (${globalLength}자, 최대 ${limits.maxTextLength})`);
  for (const filter of request.columnFilters) checkValue(filter.value, limits, `columnFilters[${filter.id.slice(0, 60)}]`);
  for (const stage of request.filterStages ?? []) {
    const seen = new Set<string>();
    for (const { id, value } of stage.columnFilters) {
      if (!id.trim() || seen.has(id)) throw badRequest("filterStages: 같은 단계에 빈 열 ID나 중복된 열 ID가 있다");
      seen.add(id);
      checkValue(value, limits, `filterStages.columnFilters[${id.slice(0, 60)}]`);
    }
  }
  for (const [alias, def] of Object.entries(request.virtualColumns)) {
    checkText(`virtualColumns[${alias.slice(0, 60)}]`, def.expr);
    if ([...def.expr].length > limits.maxTextLength) throw badRequest(`virtualColumns[${alias.slice(0, 60)}]: 수식이 너무 길다 (최대 ${limits.maxTextLength}자)`);
  }
}
