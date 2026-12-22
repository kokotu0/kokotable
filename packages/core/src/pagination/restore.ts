import { PAGE_SIZE_ALL, getTableDefaults } from "../defaults";
import { isRecord, own } from "../state/restore";
import type { SanitizeSearchStateOptions } from "../state/sanitizeSearchState";
import type { Pagination } from "./types";

/** `pageSize` 상한 기본값 — 앱 기본 쪽 크기(`options.pageSize`)가 더 크면 그쪽 */
export const DEFAULT_MAX_PAGE_SIZE = 1000;

/** 정수로 — 숫자 또는 숫자 문자열(`"50"`). 못 읽으면 undefined */
function toInteger(value: unknown): number | undefined {
  let n: number | undefined;
  if (typeof value === "number") n = value;
  else if (typeof value === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(value)) n = Number(value);
  if (n === undefined || !Number.isFinite(n)) return undefined;
  return Math.min(Math.trunc(n), Number.MAX_SAFE_INTEGER);
}

function resolveMaxPageSize(options: SanitizeSearchStateOptions, fallback: number): number {
  const given = options.maxPageSize;
  if (typeof given === "number" && Number.isFinite(given) && given >= 1) return Math.floor(given);
  return Math.max(DEFAULT_MAX_PAGE_SIZE, fallback);
}

export function sanitizePagination(input: unknown, options: SanitizeSearchStateOptions): Pagination | undefined {
  if (!isRecord(input)) return undefined;
  // 앱 기본값은 부른 쪽이 풀어 넘긴다(`<KokoProvider defaults={{ pageSize }}>`) — 없으면 내장값
  const fallback = options.pageSize ?? getTableDefaults().pageSize;
  const max = resolveMaxPageSize(options, fallback);
  let pageSize = toInteger(own(input, "pageSize"));
  if (pageSize === undefined || pageSize < 1) {
    pageSize = Math.min(fallback, max);
  } else if (
    pageSize > max
    && !(options.allowAll && pageSize === PAGE_SIZE_ALL)
    && pageSize !== options.trusted?.pagination?.pageSize
  ) {
    pageSize = max;
  }
  const index = toInteger(own(input, "pageIndex"));
  const pageIndex = index === undefined || index < 0 ? 0 : index;
  return { pageIndex, pageSize };
}
