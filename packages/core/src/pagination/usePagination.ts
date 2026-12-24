import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import type { RowData } from "@tanstack/react-table";
import type { Pagination } from "./types";
import type { SearchState, TableSearch } from "../state/search";
import type { TableData } from "../types/data";

export function usePagination(
  paramsRef: RefObject<SearchState>,
  setImmediate: (partial: Partial<SearchState>) => void,
) {
  const setPagination = useCallback(
    (pagination: Pagination) => setImmediate({ pagination }),
    [setImmediate],
  );

  const setPageIndex = useCallback(
    (pageIndex: number) => setPagination({ ...paramsRef.current.pagination, pageIndex }),
    [setPagination, paramsRef],
  );

  const setPageSize = useCallback(
    (pageSize: number) => setPagination({ pageIndex: 0, pageSize }),
    [setPagination],
  );

  return { setPagination, setPageIndex, setPageSize };
}

/** `useLastPage` 가 옮긴 쪽 → 옮기기 전의 쪽. 사용자가 고른 것이 아니라서 검색 이력이 새로 쌓지 않는다(읽으면 지운다 — 뒤에 같은 상태를 되살린 것은 사용자가 고른 것이다) */
export const correctedFrom = new WeakMap<Pagination, Pagination>();

/** 검색 상태 안쪽의 '쪽만 옮기기' — `from` 을 보고 있을 때만 `to` 로. 공개하지 않는다 */
export const MOVE_PAGE: unique symbol = Symbol("kokotable.movePage");
export type MovePage = (from: readonly Pagination[], to: Pagination) => void;

/** 같은 (total·pageSize) 로 잇달아 옮기는 횟수의 상한 — 없는 쪽을 계속 되돌려 놓는 앱과 끝없이 다투지 않는다 */
const MAX_CORRECTIONS = 10;
/** 이만큼(ms) 지나 또 옮길 일이 생기면 잇달은 것이 아니라 사용자가 다시 고른 것이다 */
const SETTLED = 1000;

/**
 * 지금 페이지가 **총 건수를 넘으면** 마지막 페이지로 옮긴다 — 두 모드의 조립이 같이 쓴다.
 *
 * 마지막 페이지의 행을 다 지우거나 조건이 좁아진 링크를 열면 빈 표가 뜨고 사용자는 데이터가 없다고 읽는다.
 * 조회가 끝난 뒤에만 보고(`isLoading` 중이거나 실패하면 total 이 옛 값이다), 0건이면 손대지 않는다(필터 결과가 빈 것은 정상).
 */
export function useLastPage<T extends RowData>(search: TableSearch<T>, { total, isLoading, isError }: TableData<T>, infinite: boolean): void {
  const done = useRef({ of: "", count: 0, at: 0 });
  const { params: { pagination }, draft: { pagination: draftPagination } } = search;
  const movePage = (search as { [MOVE_PAGE]?: MovePage })[MOVE_PAGE];
  // 그리기 전에 옮긴다 — 빈 표가 한 번 비치지 않게
  useLayoutEffect(() => {
    const { pageIndex, pageSize } = pagination;
    if (infinite || isLoading || isError || total <= 0 || pageSize <= 0) return;
    const of = `${total}:${pageSize}`;
    const lastPage = Math.max(0, Math.ceil(total / pageSize) - 1);
    if (done.current.of !== of || pageIndex < lastPage || Date.now() - done.current.at > SETTLED) done.current = { of, count: 0, at: 0 };
    if (pageIndex <= lastPage || done.current.count >= MAX_CORRECTIONS) return;
    done.current = { of, count: done.current.count + 1, at: Date.now() };
    const corrected = { pageIndex: lastPage, pageSize };
    correctedFrom.set(corrected, pagination);
    // 그사이 앱이 다른 쪽을 골랐으면 그대로 둔다
    movePage?.([pagination, draftPagination], corrected);
  }, [infinite, isLoading, isError, total, pagination, draftPagination, movePage]);
}
