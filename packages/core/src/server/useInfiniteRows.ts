'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RowData } from "@tanstack/react-table";
import type { TableQueryFn } from "../types/data";
import type { TableRequest, TableResponse } from "../contract";
import type { TableMore } from "../pagination/infinite";
import { useAppDefaults } from "../options/appDefaults";
import { useAggregationRegistry } from "../grouping/aggregationRegistry";
import { stableKey } from "./requestCache";
import type { ServerTableData } from "./useServerTableData";
import { hasUnknownTotal, toWireRequest } from "./wire";

/** `useInfiniteRows` 의 옵션. */
export interface InfiniteRowsOptions<T extends RowData> {
  /** 이어 받을지 — 묶은 표는 끈다 */
  enabled: boolean;
  /** 첫 쪽의 요청(`pageIndex: 0`) */
  request: TableRequest;
  /** 첫 쪽 — `useServerTableData` 의 결과. 다시 받기 · 기억은 그쪽이 맡는다 */
  first: ServerTableData<T>;
  queryFn: TableQueryFn<T>;
  /** 표 이름 · 주소 — 바뀌면 다른 자료다 */
  queryKey: readonly unknown[];
  /** 행 id — 쪽 사이에 겹친 행을 거른다 */
  getRowId: (row: T, index: number) => string;
}

/** 첫 쪽 뒤에 이어 받은 것 */
interface Tail<T> {
  /** 이 꼬리가 속한 조건 — 다르면 버린다 */
  key: string;
  /** 두 번째 쪽부터 */
  pages: T[][];
  /** `pages` 와 같은 때에 받은 첫 쪽 — 다시 받는 사이나 다시 받기가 막힌 뒤에도 새 첫 쪽과 옛 꼬리를 섞지 않는다 */
  head: ServerTableData<T>;
  /** 마지막 응답이 말한 전체 건수. 첫 쪽만 있으면 없다 */
  total?: number;
  /** 꼬리를 받을 때의 첫 쪽 — 첫 쪽이 새로 오면 꼬리도 다시 받는다 */
  base: { rows: readonly T[]; updatedAt: number };
  loading: boolean;
  error?: Error;
  /** 처음부터 다시 받다가 막혔다 — 다시 시도도 처음부터 */
  stale?: boolean;
}

const NO_PAGES: never[] = [];

/** 전체 건수를 모를 때 새 행 없는 쪽이 이만큼 잇따르면 끝으로 본다 — 쪽 번호를 무시하고 같은 쪽만 주는 서버에 끝없이 묻지 않게 */
const MAX_REPEATED_PAGES = 3;

/**
 * 앞 쪽에 이미 있는 행을 빼고 잇는다. 받는 사이 위에 행이 끼면 다음 쪽 앞머리에 앞 쪽의 끝 행이 다시 온다.
 * **같은 쪽 안에서 겹친 id 는 그대로 둔다** — 그건 자료의 `id` 가 겹친 것이라 빼면 행을 조용히 잃는다.
 */
export function joinPages<T>(pages: ReadonlyArray<readonly T[]>, getRowId: (row: T, index: number) => string): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    const ids: string[] = [];
    for (const row of page) {
      const id = getRowId(row, out.length);
      if (seen.has(id)) continue;
      ids.push(id);
      out.push(row);
    }
    for (const id of ids) seen.add(id);
  }
  return out;
}

/** 끝에서부터 잇따라 새 행이 하나도 없는 쪽 수. 행 id 가 차례 번호뿐이면 겹침을 알 수 없어 바로 앞쪽과 내용이 같은지도 본다 */
function repeatedPages<T>(pages: ReadonlyArray<readonly T[]>, getRowId: (row: T, index: number) => string): number {
  const seen = new Set<string>();
  let index = 0;
  let repeated = 0;
  let before: string | undefined;
  for (const page of pages) {
    const ids = page.map((row) => getRowId(row, index++));
    const body = stableKey(page);
    repeated = body === before || ids.every((id) => seen.has(id)) ? repeated + 1 : 0;
    for (const id of ids) seen.add(id);
    before = body;
  }
  return repeated;
}

/** 이어 받는 사이 건수가 줄었을 때 처음부터 다시 받는 횟수의 끝 — 넘으면 받은 건수를 그대로 믿는다 */
const MAX_RESTARTS = 3;

/**
 * 서버 모드의 무한 스크롤 — 첫 쪽(`first`) 뒤에 다음 쪽을 이어 붙인다. 요청 모양은 쪽 나누기와 같다(`pageIndex` 만 늘어난다).
 *
 * - 조건 · 쪽 크기가 바뀌면 처음부터
 * - 첫 쪽이 새로 오면(`refetch` · 저장 뒤 무효화) 받아 둔 쪽을 차례로 다시 받아 한 번에 바꾼다. 그때까지, 그리고 중간에 막히면 앞 행을 통째로 둔다
 * - 전체 건수가 **줄었으면** 뒤 행이 앞으로 당겨져 건너뛴 행이 있을 수 있다 — 받은 곳까지 다시 받는다. 늘었으면 겹친 행만 뺀다
 */
export function useInfiniteRows<T extends RowData>(options: InfiniteRowsOptions<T>): { data: ServerTableData<T>; more?: TableMore } {
  const { enabled, request, first, queryKey } = options;
  const aggregations = useAggregationRegistry();
  const appPageSize = useAppDefaults().pageSize;
  const wire = useMemo(
    () => toWireRequest(request, { aggregations, pageSize: appPageSize }),
    [request, aggregations, appPageSize],
  );
  const key = useMemo(() => stableKey([queryKey, wire]), [queryKey, wire]);
  const pageSize = request.pagination?.pageSize ?? appPageSize;

  const [stored, setStored] = useState<Tail<T> | null>(null);
  const tail = enabled && stored?.key === key ? stored : null;
  const pages = tail?.pages ?? (NO_PAGES as T[][]);
  // 이어 받은 쪽이 있으면 그 쪽과 같은 때의 첫 쪽을 보인다
  const head = tail && pages.length > 0 ? tail.head : first;
  const unknownTotal = hasUnknownTotal(head.meta);
  const knownTotal = (pages.length > 0 ? tail?.total : undefined) ?? head.total;
  // 앞 조건의 행을 보이는 중(`updatedAt` 0)이거나 첫 쪽을 다시 받는 중에는 이어 받지 않는다
  const settled = first.updatedAt > 0 && !first.isFetching && !first.isError;
  const lastPage = pages.length > 0 ? pages[pages.length - 1]! : first.rows;
  const { getRowId } = options;
  const getRowIdRef = useRef(getRowId);
  getRowIdRef.current = getRowId;
  const stuck = useMemo(
    () => unknownTotal && pages.length >= MAX_REPEATED_PAGES
      && repeatedPages([head.rows, ...pages], getRowIdRef.current) >= MAX_REPEATED_PAGES,
    [unknownTotal, head.rows, pages],
  );
  const hasMore = first.updatedAt > 0 && lastPage.length > 0 && (unknownTotal
    ? lastPage.length >= pageSize && !stuck
    : (pages.length + 1) * pageSize < knownTotal);

  const now = { options, wire, key, pageSize, tail, pages, head, knownTotal, settled, hasMore };
  const latest = useRef(now);
  latest.current = now;
  /** 나가 있는 이어 받기 — 조건이 바뀌거나 화면이 사라지면 끊는다 */
  const running = useRef<AbortController | null>(null);
  /** 첫 쪽이 새로 오면 여기까지 받는다 — 건수가 줄어 다시 받기로 한 때 */
  const wanted = useRef(0);
  /** 다시 받는 사이 건수가 또 줄어 처음으로 돌아간 횟수 — 요청마다 건수가 다른 서버에서 끝없이 돌지 않게 센다 */
  const restarts = useRef(0);

  /** 두 번째 쪽부터 `count` 쪽을 차례로 받는다. 새로 받기(`fresh`)가 아니면 가진 쪽 뒤부터 */
  const run = useCallback((count: number, fresh: boolean) => {
    const { options: { first: newest, queryFn }, key: at, pages: had, head: held, knownTotal: before, pageSize: size, wire: body } = latest.current;
    // 처음부터 다시 받을 때는 새 첫 쪽 뒤에, 아니면 보이던 첫 쪽 뒤에 잇는다
    const head = fresh ? newest : held;
    const blind = hasUnknownTotal(head.meta);
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const shown: Tail<T> = {
      key: at, pages: had, head: held, total: before, base: { rows: newest.rows, updatedAt: newest.updatedAt }, loading: true,
    };
    setStored(shown);
    void (async () => {
      const next = fresh ? [] : had.slice();
      let total = fresh ? head.total : before;
      try {
        while (next.length < count) {
          const pageIndex = next.length + 1;
          // 다시 받는 사이 자료가 줄었으면 남은 쪽은 없다
          if (fresh && (blind ? (next[next.length - 1] ?? head.rows).length < size : pageIndex * size >= total)) break;
          const response: TableResponse<T> = await queryFn(
            { ...body, pagination: { pageIndex, pageSize: size } }, { signal: controller.signal },
          );
          if (running.current !== controller) return;
          // 뒤쪽 요청에는 건수를 안 주는 서버도 있다 — 받은 행 수로 채운 건수를 줄어든 것으로 읽지 않는다
          const answered = blind || hasUnknownTotal(response.meta) ? undefined : response.meta?.total_count ?? undefined;
          if (answered !== undefined && answered < total && restarts.current < MAX_RESTARTS) {
            restarts.current += 1;
            // `running` 은 그대로 둔다 — 새 첫 쪽이 와서 다시 받기 시작할 때까지 이어 받지 않는다
            wanted.current = count;
            newest.refetch();
            return;
          }
          if (answered !== undefined) total = answered;
          next.push(response.data ?? []);
        }
        running.current = null;
        restarts.current = 0;
        setStored({ ...shown, pages: next, head, total, loading: false });
      } catch (error) {
        if (running.current !== controller) return;
        running.current = null;
        setStored({ ...shown, loading: false, stale: fresh, error: error instanceof Error ? error : new Error(String(error)) });
      }
    })();
  }, []);

  const load = useCallback(() => {
    const { options: { enabled: on, first: head }, settled: ready, hasMore: rest, tail: own, pages: got } = latest.current;
    if (!on || running.current || own?.loading) return;
    if (head.isError && !head.isFetching) {
      // 첫 쪽에서 막혔다 — 첫 쪽부터 다시. 받아 둔 쪽은 첫 쪽이 오면 이어서 새로 받는다
      if (own) setStored({ ...own, loading: true, error: undefined });
      head.refetch();
      return;
    }
    if (!ready) return;
    if (own?.stale) run(got.length, true);
    else if (rest) run(got.length + 1, false);
  }, [run]);

  // 조건이 바뀌었거나 화면이 사라졌다
  useEffect(() => () => {
    running.current?.abort();
    running.current = null;
    wanted.current = 0;
    restarts.current = 0;
    setStored(null);
  }, [key, enabled]);

  // 첫 쪽이 새로 왔다 — 받아 둔 쪽도 새로 받는다. 끝날 때까지 앞 행을 그대로 보인다
  const { rows: firstRows, updatedAt } = first;
  useEffect(() => {
    const own = latest.current.tail;
    if (!own || !settled) return;
    if (own.base.updatedAt === updatedAt && own.base.rows === firstRows && wanted.current === 0) return;
    const count = Math.max(own.pages.length, wanted.current);
    wanted.current = 0;
    // 아직 한 쪽도 못 붙였어도 나가 있던 요청은 앞 자료를 읽은 것이다 — 끊고 새로 받는다
    if (count > 0 || running.current) run(Math.max(count, 1), true);
    else setStored(null);
  }, [firstRows, updatedAt, settled, run]);

  // 다시 받으려던 첫 쪽이 실패했다 — 멈추고 다시 시도하게 둔다
  const firstError = first.isError && !first.isFetching ? first.error : undefined;
  useEffect(() => {
    if (!firstError) return;
    running.current = null;
    setStored((prev) => (prev?.loading ? { ...prev, loading: false, error: firstError } : prev));
  }, [firstError]);

  const { rows: headRows, meta: headMeta } = head;
  const rows = useMemo(
    () => (pages.length === 0 ? headRows : joinPages([headRows, ...pages], getRowIdRef.current)),
    [headRows, pages],
  );
  const data = useMemo((): ServerTableData<T> => {
    if (rows === first.rows && knownTotal === first.total) return first;
    return { ...first, rows, meta: headMeta, total: unknownTotal ? rows.length : knownTotal };
  }, [first, rows, headMeta, knownTotal, unknownTotal]);

  const loading = (tail?.loading ?? false) || first.isFetching;
  const error = tail?.error ?? firstError;
  // 새 조건의 첫 쪽을 못 받았으면 남아 있는 행은 앞 조건의 것이다
  const loaded = firstError && first.updatedAt === 0 ? 0 : rows.length;
  const more = useMemo(
    (): TableMore | undefined => (enabled ? { loaded, hasMore, loading, error, load, totalKnown: !unknownTotal, key } : undefined),
    [enabled, loaded, hasMore, loading, error, load, key, unknownTotal],
  );
  return more ? { data, more } : { data: first };
}
