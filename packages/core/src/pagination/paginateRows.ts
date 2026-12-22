import type { Pagination } from "./types";
import type { TableRequest } from "../contract";
import { PAGE_SIZE_ALL } from "../defaults";

/**
 * 페이지 슬라이스 — 서버 `OFFSET/LIMIT` 과 같은 의미.
 *
 * "전체" 는 `pagination` 미지정 또는 `PAGE_SIZE_ALL` 로만 표현한다.
 * `pageSize 0` 은 서버 `LIMIT 0` 처럼 **0건**이다.
 *
 * @param rows - 처리할 원본 행 목록.
 */
export function paginateRows<T>(rows: T[], pagination: Pagination | undefined): T[] {
  if (!pagination) return rows;
  const { pageIndex, pageSize } = pagination;
  if (!Number.isFinite(pageSize) || pageSize >= PAGE_SIZE_ALL) return rows;
  if (pageSize <= 0) return [];
  const start = Math.max(0, pageIndex) * pageSize;
  return rows.slice(start, start + pageSize);
}

/** 요청의 `pagination` 으로 행을 자른다 — `paginateRows(rows, request.pagination)` 와 같다.
 * @param rows - 처리할 원본 행 목록.
 */
export function applyPagination<T>(rows: T[], request: TableRequest): T[] {
  return paginateRows(rows, request.pagination);
}
