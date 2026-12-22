'use client';
/**
 * 검색 상태 스토어.
 *
 * 표 화면의 브리지(`useSearchStoreBridge`) 가 `search.params/draft/isDirty` 를 밀어넣고,
 * 표 트리 밖의 컴포넌트가 `useSearchStore(store, selector)` 로 구독한다.
 * 원격 조작(`patchParams` 등) 은 브리지가 연결한 search 메서드로 되돌아간다.
 * 타입은 `SearchState` 만 쓰므로 행 타입 `T` 가 없다 — 스토어를 모듈 스코프에 두어도 된다.
 *
 * 스토어 하나에는 표 하나가 붙는다. 둘째 표를 이으면 나중 것이 잡고(개발 중 경고), **잡은 표만** 상태를 싣는다.
 * 표가 내려가면 제 잇기만 푼다 — 먼저 이은 표가 내려가도 잡은 표의 연결은 남는다.
 */
import { useEffect, useRef, useSyncExternalStore } from "react";
import type { RowData } from "@tanstack/react-table";
import { defaultPagination } from "../../../core/src/defaults";
import type { SearchState, SearchStatePatch, TableSearch } from "../../../core/src/state/search";

/** 검색 스토어가 싣는 상태 한 장 — 적용된 `params`·고치는 중인 `draft`·`isDirty` 와 표가 붙었는지(`bound`)를 담는다. */
export interface SearchStoreSnapshot {
  /** 현재 적용된 검색 조건. */
  params: SearchState;
  /** 입력 중인 검색 조건 초안. */
  draft: SearchState;
  /** 초안과 적용 조건이 다른지 여부. */
  isDirty: boolean;
  /** 브리지가 붙어 있는가 — false 면 아직 표 화면이 마운트되지 않았다 */
  bound: boolean;
}

/** 브리지가 스토어에 연결하는 search 메서드 — `SearchState` 만 오간다 */
export interface SearchStoreActions {
  /** 적용된 조건을 부분 병합한다. 연산자 맵은 키별로 병합한다. */
  patchParams: (partial: Partial<SearchState>) => void;
  /** `TableSearch.patchImmediate` — 준 칸만 바로 적용하고 미적용 입력은 둔다 */
  patchImmediate: (partial: SearchStatePatch | ((state: SearchState) => SearchStatePatch)) => void;
  /** 검색 초안을 부분 병합한다. */
  patchDraft: (partial: Partial<SearchState>) => void;
  /** 적용된 검색 조건 전체를 교체한다. */
  setParams: (params: SearchState) => void;
  /** 검색 초안 전체를 교체한다. */
  setDraft: (draft: SearchState) => void;
  /** 초안을 적용된 조건으로 반영한다. */
  apply: () => void;
  /** 검색 조건을 초기 상태로 되돌린다. */
  reset: () => void;
}

/**
 * 검색 상태 스토어 — 표 트리 밖 컴포넌트가 검색 상태를 구독하고(`useSearchStore`) 조작 메서드로 표의 검색을 바꾼다.
 * `createSearchStore` 로 만들고 표 화면의 브리지(`useSearchStoreBridge`)가 상태를 싣는다.
 */
export interface SearchStore extends SearchStoreActions {
  /** 상태 변경을 구독하고 구독 해제 함수를 반환한다. */
  subscribe: (listener: () => void) => () => void;
  /** 외부 스토어의 현재 검색 상태 스냅샷을 반환한다. */
  getSnapshot: () => SearchStoreSnapshot;
  /** `getSnapshot` 의 별칭 */
  getState: () => SearchStoreSnapshot;
  /** @internal 브리지 전용 — 이 연결이 스토어를 잡는다. `null` 은 누구의 연결이든 푼다 */
  _bind: (actions: SearchStoreActions | null) => void;
  /** @internal 브리지 전용 — `actions` 가 지금 잡은 연결일 때만 푼다 */
  _unbind: (actions: SearchStoreActions) => void;
  /** @internal 브리지 전용 — `from` 을 주면 그 연결이 지금 잡은 것일 때만 싣는다 */
  _publish: (next: Pick<SearchStoreSnapshot, "params" | "draft" | "isDirty">, from?: SearchStoreActions) => void;
}

/** 번들러가 `process.env.NODE_ENV` 를 치환한다 — 치환되지 않은 브라우저에서는 참조가 throw 하므로 감싼다 */
declare const process: { env: Record<string, string | undefined> };

function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}

function emptyState(pageSize: number | undefined): SearchState {
  const pagination = defaultPagination();
  return {
    columnFilters: [],
    columnFilterFns: {},
    globalFilter: "",
    pagination: pageSize === undefined ? pagination : { ...pagination, pageSize },
    sorting: [],
  };
}

/** `createSearchStore` 의 옵션 — 표가 붙기 전에 들어온 조작을 받는 콜백을 정한다. */
export interface CreateSearchStoreOptions {
  /** 브리지가 붙기 전 조작을 받았을 때 (기본 무시). 경고 로그 등에 쓴다 */
  onUnboundAction?: (action: keyof SearchStoreActions) => void;
  /** 표가 붙기 전 스냅숏의 쪽 크기 — 앱 기본값(`<KokoProvider defaults={{ pageSize }}>`)과 맞출 때. 기본 내장값 */
  pageSize?: number;
}

/** 스토어 생성 — 모듈 스코프나 `useMemo` 안에서 만든다 */
export function createSearchStore(options: CreateSearchStoreOptions = {}): SearchStore {
  const initial = emptyState(options.pageSize);
  let snapshot: SearchStoreSnapshot = { params: initial, draft: initial, isDirty: false, bound: false };
  let actions: SearchStoreActions | null = null;
  const listeners = new Set<() => void>();

  const emit = () => { for (const listener of listeners) listener(); };

  const setActions = (next: SearchStoreActions | null) => {
    actions = next;
    const bound = next !== null;
    if (snapshot.bound !== bound) {
      snapshot = { ...snapshot, bound };
      emit();
    }
  };

  const call = <K extends keyof SearchStoreActions>(name: K, ...args: Parameters<SearchStoreActions[K]>) => {
    if (!actions) {
      options.onUnboundAction?.(name);
      return;
    }
    (actions[name] as (...a: Parameters<SearchStoreActions[K]>) => void)(...args);
  };

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    getState: () => snapshot,
    patchParams: (partial) => call("patchParams", partial),
    patchImmediate: (partial) => call("patchImmediate", partial),
    patchDraft: (partial) => call("patchDraft", partial),
    setParams: (params) => call("setParams", params),
    setDraft: (draft) => call("setDraft", draft),
    apply: () => call("apply"),
    reset: () => call("reset"),
    _bind: (next) => {
      if (next && actions && actions !== next && isDevelopment() && typeof console !== "undefined") {
        console.warn(
          "[koko-table] 이미 표가 이어진 검색 저장소(createSearchStore)에 둘째 표를 이었습니다 — 나중 표가 잡습니다. "
          + "표마다 저장소를 따로 만드세요.",
        );
      }
      setActions(next);
    },
    _unbind: (mine) => {
      if (actions === mine) setActions(null);
    },
    _publish: (next, from) => {
      if (from && from !== actions) return;
      if (
        snapshot.params === next.params && snapshot.draft === next.draft && snapshot.isDirty === next.isDirty
      ) return;
      snapshot = { ...snapshot, params: next.params, draft: next.draft, isDirty: next.isDirty };
      emit();
    },
  };
}

/**
 * 표 화면 안에서 `search` 를 스토어에 연결한다.
 * 언마운트하면 연결을 끊는다 — 스냅샷은 마지막 값으로 남아 있고 `bound` 만 false 가 된다.
 */
export function useSearchStoreBridge<T extends RowData>(store: SearchStore, search: TableSearch<T>): void {
  const searchRef = useRef(search);
  searchRef.current = search;

  // 이 표의 연결 — 잡은 표인지 가리는 표지다. ref 를 거쳐 부르므로 search 객체가 매 렌더 바뀌어도 그대로다
  const actionsRef = useRef<SearchStoreActions | null>(null);
  if (actionsRef.current === null) {
    actionsRef.current = {
      patchParams: (partial) => searchRef.current.patchParams(partial),
      patchImmediate: (partial) => searchRef.current.patchImmediate(partial),
      patchDraft: (partial) => searchRef.current.patchDraft(partial),
      setParams: (params) => searchRef.current.setParams(params),
      setDraft: (draft) => searchRef.current.setDraft(draft),
      apply: () => searchRef.current.apply(),
      reset: () => searchRef.current.reset(),
    };
  }
  const actions = actionsRef.current;

  useEffect(() => {
    store._bind(actions);
    // 이은 직후 지금 상태를 싣는다 — 먼저 이은 표의 상태가 남아 있지 않게
    const current = searchRef.current;
    store._publish({ params: current.params, draft: current.draft, isDirty: current.isDirty }, actions);
    return () => store._unbind(actions);
  }, [store, actions]);

  useEffect(() => {
    store._publish({ params: search.params, draft: search.draft, isDirty: search.isDirty }, actions);
  }, [store, actions, search.params, search.draft, search.isDirty]);
}

const identity = <S,>(snapshot: SearchStoreSnapshot) => snapshot as unknown as S;

/**
 * 스토어 구독 — `selector` 결과가 `equalityFn`(기본 `Object.is`) 으로 같으면 리렌더하지 않는다.
 * 배열·객체를 새로 만드는 selector 는 `equalityFn` 을 주거나 원시값으로 좁힌다.
 *
 * @param selector - 스냅샷에서 구독할 값을 고르는 함수.
 * @param equalityFn - 선택한 값이 같은지 비교해 재렌더링을 줄이는 함수.
 */
export function useSearchStore<S = SearchStoreSnapshot>(
  store: SearchStore,
  selector: (snapshot: SearchStoreSnapshot) => S = identity<S>,
  equalityFn: (a: S, b: S) => boolean = Object.is,
): S {
  const cache = useRef<{ snapshot: SearchStoreSnapshot; selected: S } | null>(null);
  const selectorRef = useRef(selector);
  selectorRef.current = selector;
  const equalityRef = useRef(equalityFn);
  equalityRef.current = equalityFn;

  const getSelected = () => {
    const snapshot = store.getSnapshot();
    const previous = cache.current;
    if (previous && previous.snapshot === snapshot) return previous.selected;
    const selected = selectorRef.current(snapshot);
    if (previous && equalityRef.current(previous.selected, selected)) {
      cache.current = { snapshot, selected: previous.selected };
      return previous.selected;
    }
    cache.current = { snapshot, selected };
    return selected;
  };

  return useSyncExternalStore(store.subscribe, getSelected, getSelected);
}
