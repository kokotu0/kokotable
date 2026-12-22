import { useCallback, type RefObject } from "react";
import type { Pagination } from "./types";
import type { SearchState } from "../state/search";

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
