'use client';
/**
 * 표 하나의 요청 관리자 — react-query 대신 쓴다. 전역 캐시는 두지 않고 표마다 하나를 만든다.
 *
 * - 키(`[범위, 요청]` 을 안정 직렬화한 글자) → `{ data, error, updatedAt, promise, controller }`
 * - 같은 키가 받는 중이면 그 Promise 를 같이 쓴다(합치기)
 * - 키를 보는 쪽이 없어지면(키가 바뀜 · 언마운트) 받는 중인 요청을 끊는다 — 마이크로태스크 뒤에 끊어
 *   StrictMode 의 해제 → 재구독은 같은 요청을 그대로 잇는다
 * - 최근 50개와 지금 보는 것을 기억하고, 5분이 지난 결과는 다시 부른다
 * - 재시도 · 창 포커스 · 주기 조회는 하지 않는다
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { DEFAULT_TABLE_STALE_TIME } from "../defaults";
import { useHydrating } from "../hooks/useHydrating";

/** 한 키의 기억 — 바뀔 때마다 새 객체로 바꿔 넣는다(구독자가 참조로 바뀜을 안다) */
export interface CacheEntry<V = unknown> {
  readonly data?: V;
  readonly error?: unknown;
  /** 마지막으로 성공한 때(ms). 아직 없으면 0 */
  readonly updatedAt: number;
  readonly promise?: Promise<V>;
  readonly controller?: AbortController;
}

const MAX_ENTRIES = 50;

/** 객체 키 순서와 무관한 직렬화 — 같은 조건이면 같은 키 */
export function stableKey(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) => (
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, (v as Record<string, unknown>)[k]]))
      : v
  ));
}

export class RequestCache {
  private entries = new Map<string, CacheEntry>();
  private users = new Map<string, number>();
  private listeners = new Set<() => void>();
  private open = 0;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  peek<V>(key: string): CacheEntry<V> | undefined {
    return this.entries.get(key) as CacheEntry<V> | undefined;
  }

  private set(key: string, entry: CacheEntry | undefined): void {
    this.entries.delete(key);
    if (entry) this.entries.set(key, entry);
    // 오래된 것부터 버린다 — 받는 중이거나 화면이 보는 것은 남긴다. 보는 것을 버리면 다시 받고, 그 바람에 하위도 다시 받아 끝나지 않는다
    for (const [old, value] of this.entries) {
      if (this.entries.size <= MAX_ENTRIES) break;
      if (!value.promise && !this.users.get(old)) this.entries.delete(old);
    }
    for (const listener of [...this.listeners]) listener();
  }

  /**
   * 키의 결과를 받는다. 받는 중이면 그 Promise 를 같이 쓰고, `force` 면 끊고 새로 부른다.
   * 끊긴 요청의 결과 · 오류는 기억에 넣지 않는다.
   */
  fetch<V>(key: string, fn: (signal: AbortSignal) => Promise<V>, options: { force?: boolean } = {}): Promise<V> {
    const before = this.peek<V>(key);
    if (before?.promise) {
      if (!options.force) return before.promise;
      before.controller?.abort();
    }
    const controller = new AbortController();
    const current = () => this.entries.get(key)?.controller === controller;
    const promise = new Promise<V>((resolve) => resolve(fn(controller.signal))).then(
      (data) => {
        if (current()) this.set(key, { data, updatedAt: Date.now() });
        return data;
      },
      (error: unknown) => {
        if (current()) {
          const prev = this.peek<V>(key)!;
          // 실패해도 앞서 받은 결과는 둔다 — 행이 있으면 그대로 보이고 오류만 알린다
          this.set(key, { ...(prev.data !== undefined && { data: prev.data }), error, updatedAt: prev.updatedAt });
        }
        throw error;
      },
    );
    this.set(key, {
      ...(before?.data !== undefined && { data: before.data }),
      ...(before?.error !== undefined && { error: before.error }),
      updatedAt: before?.updatedAt ?? 0,
      promise,
      controller,
    });
    return promise;
  }

  /** 받는 중인 요청을 끊고 기억에서 뺀다 — 앞서 받은 결과는 남긴다 */
  abort(key: string): void {
    const entry = this.entries.get(key);
    if (!entry?.promise) return;
    entry.controller?.abort();
    const { data, error, updatedAt } = entry;
    this.set(key, data === undefined && error === undefined ? undefined : {
      ...(data !== undefined && { data }), ...(error !== undefined && { error }), updatedAt,
    });
  }

  /** 키를 보기 시작한다 */
  retain(key: string): void {
    this.users.set(key, (this.users.get(key) ?? 0) + 1);
  }

  /** 키를 그만 본다 — 아무도 안 보면 받는 중인 요청을 끊는다 */
  release(key: string): void {
    this.users.set(key, (this.users.get(key) ?? 1) - 1);
    queueMicrotask(() => {
      if ((this.users.get(key) ?? 0) > 0) return;
      this.users.delete(key);
      this.abort(key);
    });
  }

  /**
   * 기억을 비운다 — 보는 쪽이 지금 키를 다시 부른다. 받는 중인 요청은 끊지 않고 그 결과만 기억에 넣지 않는다
   * (묶음 펼치기가 기다리는 Promise 는 그대로 정착한다).
   */
  invalidate(): void {
    this.entries.clear();
    for (const listener of [...this.listeners]) listener();
  }

  /** 표가 마운트됐다 */
  mount(): void {
    this.open += 1;
  }

  /** 표가 사라졌다 — 받는 중인 것을 전부 끊는다 */
  unmount(): void {
    this.open -= 1;
    queueMicrotask(() => {
      if (this.open > 0) return;
      for (const key of [...this.entries.keys()]) this.abort(key);
    });
  }
}

/** 표 하나의 관리자 — 언마운트하면 받는 중인 요청을 끊는다 */
export function useRequestCache(): RequestCache {
  const [cache] = useState(() => new RequestCache());
  useEffect(() => {
    cache.mount();
    return () => cache.unmount();
  }, [cache]);
  return cache;
}

export interface CachedRequestOptions<V> {
  cache: RequestCache;
  /** 범위 — 표 key 등. 같은 범위 안에서만 새 키를 받는 동안 앞 결과를 보인다 */
  scope: string;
  /** 키를 이루는 요청 — `[scope, request]` 를 안정 직렬화해 키로 쓴다 */
  request: unknown;
  /** 부르는 함수. 렌더마다 새로 만들어도 다시 부르지 않는다 — 다시 부르는 기준은 키다 */
  fetcher: (signal: AbortSignal) => Promise<V>;
  /** false 면 부르지 않는다 @default true */
  enabled?: boolean;
  /** 결과를 신선하게 보는 시간(ms) @default 5분 */
  staleTime?: number;
  /** 새 키를 받는 동안 같은 범위의 앞 결과를 보인다 @default true */
  keepPrevious?: boolean;
}

export interface CachedRequest<V> {
  /** 지금 키의 결과, 없으면 같은 범위의 앞 결과 */
  readonly data: V | undefined;
  readonly error: unknown;
  /** 보일 결과가 없고 받는 중 — 첫 로드 */
  readonly isLoading: boolean;
  /** 요청이 나가 있다 */
  readonly isFetching: boolean;
  /** 지금 키의 결과를 받은 때(ms). 앞 결과를 보이는 중이면 0 */
  readonly updatedAt: number;
  /** 지금 키를 새로 부른다 — 받아 둔 결과는 새 것이 올 때까지 그대로 */
  refetch(): void;
}

/** 관리자 위의 훅 — 키가 바뀌면 부르고, 렌더 중 던지지 않는다(오류는 결과에 싣는다) */
export function useCachedRequest<V>(options: CachedRequestOptions<V>): CachedRequest<V> {
  const { cache, scope, request, enabled = true, staleTime = DEFAULT_TABLE_STALE_TIME, keepPrevious = true } = options;
  const key = useMemo(() => stableKey([scope, request]), [scope, request]);
  const fetcherRef = useRef(options.fetcher);
  fetcherRef.current = options.fetcher;

  const getEntry = useCallback(() => cache.peek<V>(key), [cache, key]);
  const entry = useSyncExternalStore(cache.subscribe, getEntry, getEntry);

  useEffect(() => {
    if (!enabled) return;
    cache.retain(key);
    return () => cache.release(key);
  }, [cache, key, enabled]);

  // 키를 볼 때(처음 · 키가 바뀜 · 무효화로 기억이 비었을 때) 없거나 오래됐거나 실패한 결과면 부른다
  const missing = entry === undefined;
  // 서버가 그린 화면을 이어받는 렌더의 조건에는 아직 링크가 걸리지 않았다 — 다음 렌더의 조건으로 부른다
  const hydrating = useHydrating();
  useEffect(() => {
    if (!enabled || hydrating) return;
    const now = cache.peek<V>(key);
    if (now?.promise) return;
    if (now && now.error === undefined && Date.now() - now.updatedAt < staleTime) return;
    cache.fetch(key, (signal) => fetcherRef.current(signal)).catch(() => {});
  }, [cache, key, enabled, staleTime, missing, hydrating]);

  // 같은 범위의 마지막 결과 — 새 키를 받는 동안 보인다
  const last = useRef<{ scope: string; data: V } | null>(null);
  if (entry?.data !== undefined) last.current = { scope, data: entry.data };
  const data = entry?.data ?? (keepPrevious && last.current?.scope === scope ? last.current.data : undefined);
  // 기억이 비었으면 이 렌더 뒤 효과가 곧 부른다 — 첫 렌더부터 받는 중으로 본다(재조회 이유가 키 변경을 알아본다)
  const isFetching = !!entry?.promise || (enabled && entry === undefined);

  const refetch = useCallback(() => {
    cache.fetch(key, (signal) => fetcherRef.current(signal), { force: true }).catch(() => {});
  }, [cache, key]);

  return {
    data,
    error: entry?.error,
    isLoading: data === undefined && isFetching,
    isFetching,
    updatedAt: entry?.data !== undefined ? entry.updatedAt : 0,
    refetch,
  };
}
