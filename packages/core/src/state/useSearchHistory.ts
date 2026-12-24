import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RowData } from "@tanstack/react-table";
import type { SearchState, TableSearch } from "./search";
import { correctedFrom } from "../pagination/usePagination";

/** `useSearchHistory` 가 돌려주는 검색 이력 조작이다 — 적용했던 조건으로 뒤로/앞으로 가고, 갈 수 있는지와 쌓인 수를 알려 준다. */
export interface SearchHistory {
  /** 이전 검색 상태로 돌아간다. */
  back: () => void;
  /** 다음 검색 상태로 이동한다. */
  forward: () => void;
  /** 돌아갈 이전 검색 상태가 있는지 여부. */
  canGoBack: boolean;
  /** 이동할 다음 검색 상태가 있는지 여부. */
  canGoForward: boolean;
  /** 보관한 검색 상태의 수. */
  size: number;
}

/** `useSearchHistory` 의 옵션이다 — 보관할 이력의 최대 수를 정한다. */
export interface UseSearchHistoryOptions {
  /** 보관할 최대 항목 수
   * @default 50
   */
  limit?: number;
  /** 끄면 아무것도 기록하지 않는다 — 훅은 조건 없이 불러야 하므로 정의에서 이력을 끈 표가 쓴다
   * @default true
   */
  enabled?: boolean;
}

const sameState = (a: SearchState, b: SearchState) => JSON.stringify(a) === JSON.stringify(b);

/**
 * 검색 조건 히스토리 애드온 — 적용된 조건(`params`)만 기록한다.
 *
 * 뒤로/앞으로 이동해서 생긴 변경은 기록하지 않는다. 기록하면 되돌아간 지점이
 * 다시 스택 맨 위로 쌓여 앞으로 가기가 영영 살아나지 않는다.
 */
export function useSearchHistory<T extends RowData>(
  search: TableSearch<T>,
  options: UseSearchHistoryOptions = {},
): SearchHistory {
  const { limit = 50, enabled = true } = options;

  const stackRef = useRef<SearchState[]>([search.params]);
  const indexRef = useRef(0);
  const navigatingRef = useRef(false);
  const [version, setVersion] = useState(0);

  const searchRef = useRef(search);
  searchRef.current = search;

  const startedRef = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    // 기록은 켜진 때의 조건에서 시작한다 — 서버가 그린 화면을 이어받는 표는 링크의 조건이 걸린 뒤에 켜진다
    if (!startedRef.current) {
      startedRef.current = true;
      stackRef.current = [search.params];
      return;
    }
    const { pagination } = search.params;
    const from = correctedFrom.get(pagination);
    correctedFrom.delete(pagination);
    if (navigatingRef.current) {
      navigatingRef.current = false;
      return;
    }
    const current = stackRef.current[indexRef.current];
    if (current && sameState(current, search.params)) {
      stackRef.current[indexRef.current] = search.params;
      return;
    }
    // 표가 쪽만 옮겼으면 지금 자리를 고친다 — 쌓으면 뒤로 가도 사라진 쪽에서 다시 옮겨져 그 앞으로 못 간다
    if (current && from === current.pagination && sameState({ ...current, pagination }, search.params)) {
      // 앞뒤 칸이 이제 같은 자리면(사라진 쪽이라 같은 쪽으로 옮겨질 것도) 하나로 — 뒤로 · 앞으로 가도 그대로인 칸이 남지 않게
      const isSame = (at: number) => {
        const state = stackRef.current[at];
        if (!state) return false;
        const { pageIndex, pageSize } = state.pagination;
        const gone = pageSize === pagination.pageSize && pageIndex > pagination.pageIndex;
        return sameState(gone ? { ...state, pagination } : state, search.params);
      };
      stackRef.current[indexRef.current] = search.params;
      while (isSame(indexRef.current + 1)) stackRef.current.splice(indexRef.current + 1, 1);
      while (isSame(indexRef.current - 1)) stackRef.current.splice(--indexRef.current, 1);
      setVersion((v) => v + 1);
      return;
    }

    // 새 조건은 현재 위치 뒤를 잘라내고 쌓는다 (브라우저 히스토리와 같은 규약)
    const next = [...stackRef.current.slice(0, indexRef.current + 1), search.params];
    const trimmed = next.length > limit ? next.slice(next.length - limit) : next;
    stackRef.current = trimmed;
    indexRef.current = trimmed.length - 1;
    setVersion((v) => v + 1);
  }, [search.params, limit, enabled]);

  const go = useCallback((delta: number) => {
    const target = indexRef.current + delta;
    const state = stackRef.current[target];
    if (!state) return;
    indexRef.current = target;
    navigatingRef.current = true;
    searchRef.current.setParams(state);
    setVersion((v) => v + 1);
  }, []);

  const back = useCallback(() => go(-1), [go]);
  const forward = useCallback(() => go(1), [go]);

  void version; // 스택은 ref 에 있으므로 리렌더 트리거용으로만 쓴다

  const canGoBack = indexRef.current > 0;
  const canGoForward = indexRef.current < stackRef.current.length - 1;
  const size = stackRef.current.length;
  // 값이 같으면 같은 객체 — 번들(`TableBundle`)의 참조가 렌더마다 바뀌지 않게
  return useMemo(
    () => ({ back, forward, canGoBack, canGoForward, size }),
    [back, forward, canGoBack, canGoForward, size],
  );
}
