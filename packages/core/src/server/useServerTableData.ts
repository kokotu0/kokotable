'use client';
import { useMemo, useRef } from "react";
import type { RowData } from "@tanstack/react-table";
import type { TableData, TableQueryFn } from "../types/data";
import type { TableRequest, TableResponse } from "../contract";
import { DEFAULT_TABLE_STALE_TIME } from "../defaults";
import { toWireRequest } from "./wire";
import { useAppDefaults } from "../options/appDefaults";
import { useAggregationRegistry } from "../grouping/aggregationRegistry";
import { stableKey, useCachedRequest, useRequestCache, type RequestCache } from "./requestCache";

/** 코어 `TableQueryFn` 과 같은 타입 — 이 진입점에서도 사용할 수 있다 */
export type { TableQueryFn };

/** `useServerTableData` 의 옵션 — 보낼 요청과 `queryFn`, 요청 관리자 · 범위 · 신선도, 응답 가공, 이전 행 유지를 받는다. */
export interface ServerTableDataOptions<T extends RowData> {
  /** 현재 검색·정렬·페이지·그룹 조건을 담아 서버로 보낼 요청. */
  request: TableRequest;
  /**
   * TableRequest와 취소 signal을 받아 TableResponse를 반환하는 조회 함수.
   */
  queryFn: TableQueryFn<T>;
  /** 표 하나의 요청 관리자 — 묶음 펼치기와 같이 쓴다. 없으면 이 훅이 하나 만든다 */
  cache?: RequestCache;
  /**
   * 범위 — 표마다 달라야 서로의 기억을 밟지 않는다
   * @default ["koko-table"] (최종 키는 [...queryKey, request])
   */
  queryKey?: readonly unknown[];
  /**
   * false이면 자동 조회를 멈춘다.
   * @default true
   */
  enabled?: boolean;
  /**
   * 결과를 신선한 것으로 보는 시간(ms).
   * @default 300000 (5분)
   */
  staleTime?: number;
  /**
   * 응답 가공 — **기억에 들어가기 전** 한 번 적용된다.
   * @default 없음
   */
  transformResponse?: (response: TableResponse<T>, request: TableRequest) => TableResponse<T>;
  /**
   * 조건(`request`)이 바뀌어 재조회하는 동안 이전 행을 유지한다 (기본 true).
   * 범위(`queryKey` — 표 이름 · 주소)가 바뀌면 다른 자료라 유지하지 않고 첫 로드처럼 비운 채 시작한다.
   * 끄면 조건이 바뀔 때마다 `isInitialLoading` 이 다시 true 가 되어 스켈레톤이 뜬다.
   * @default true
   */
  keepPreviousData?: boolean;
}

/** `useServerTableData` 의 결과 — 클라이언트 모드와 같은 `TableData` 에 받은 때와 요청이 나가 있는지를 더한다. */
export interface ServerTableData<T extends RowData> extends TableData<T> {
  /** 지금 조건의 응답을 받은 때(ms). 앞 조건의 행을 보이는 중이면 0 */
  updatedAt: number;
  /** 요청이 나가 있다 — 조건이 그대로인 배경 재조회도 참 */
  isFetching: boolean;
}

const EMPTY: never[] = [];

/** 번들러가 `process.env.NODE_ENV` 를 치환한다 — 치환되지 않은 브라우저에서는 참조가 throw 하므로 감싼다 */
declare const process: { env: Record<string, string | undefined> };

function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}

let searchFieldsWarned = false;

/**
 * 보낸 전역 검색 대상 열(`globalFilterFields`)과 서버가 실제로 본 열(`meta.globalFilterFields`)이 다르면
 * 개발 경고를 한 번 낸다 — 옛 서버(목록을 모름)거나 서버가 허용 밖 이름을 버린 경우다.
 */
export function warnSearchFieldsMismatch(request: TableRequest, response: TableResponse<unknown> | undefined): void {
  const sent = request.globalFilterFields;
  if (!sent || searchFieldsWarned || typeof console === "undefined" || !isDevelopment()) return;
  const seen = response?.meta?.globalFilterFields;
  if (Array.isArray(seen) && seen.length === sent.length && sent.every((field) => seen.includes(field))) return;
  searchFieldsWarned = true;
  console.warn(
    Array.isArray(seen)
      ? `[koko-table] 서버가 전역 검색 대상 열 일부를 보지 않았습니다 — 보냄 ${JSON.stringify(sent)}, 서버가 본 열 ${JSON.stringify(seen)}. ` +
          "빠진 열은 서버의 허용 열(global_filter_columns · 응답 모델 경계) 밖입니다. 두 모드의 검색 결과가 다를 수 있습니다."
      : "[koko-table] 서버 응답에 meta.globalFilterFields 가 없습니다 — 서버가 계약 0.101.0 보다 오래되어 " +
          "보낸 전역 검색 대상 열을 모르고 자기 규칙으로 찾았을 수 있습니다. 두 모드의 검색 결과가 다를 수 있습니다.",
  );
}

/**
 * 2층 서버 모드 — 요청을 그대로 서버에 보낸다.
 *
 * 캐싱 · 취소 · 이전 행 유지는 표의 요청 관리자(`requestCache`)가 한다. 반환 타입은
 * 같은 `TableData` 라서 3층·렌더러는 어느 쪽인지 몰라도 된다.
 */
export function useServerTableData<T extends RowData>(
  options: ServerTableDataOptions<T>,
): ServerTableData<T> {
  const {
    request, queryFn, queryKey, enabled = true,
    staleTime = DEFAULT_TABLE_STALE_TIME,
    transformResponse, keepPreviousData = true,
  } = options;

  // 서버 계약(백엔드 `TableRequest`)에 맞춘 본문 — `grouping` 이 있으면 최상위 `groupExpansion`.
  // 그룹이 없으면 요청 객체 그대로(참조 동일)다.
  // 서버가 모르는 집계 함수는 뺀다 — Provider 로 등록한 서버 집계는 알아본다
  const aggregationRegistry = useAggregationRegistry();
  const appPageSize = useAppDefaults().pageSize;
  const effectiveRequest = useMemo(
    (): TableRequest => toWireRequest(request, { aggregations: aggregationRegistry, pageSize: appPageSize }),
    [request, aggregationRegistry, appPageSize],
  );

  const ownCache = useRequestCache();
  const cache = options.cache ?? ownCache;
  const scope = useMemo(() => stableKey(queryKey ?? ["koko-table"]), [queryKey]);
  const latest = useRef({ queryFn, transformResponse });
  latest.current = { queryFn, transformResponse };
  // 조회 실패는 렌더 중 throw 하지 않는다 — 상위 ErrorBoundary 가 표를 부수면 다시 마운트해도 같은 오류를
  // 다시 읽어 복구가 안 된다. 에러는 결과에 실어 보내고 콘텐츠 구역이 제자리에서 재시도 UI 를 그린다.
  const { data: response, isLoading, isFetching, error, refetch, updatedAt } = useCachedRequest<TableResponse<T>>({
    cache,
    scope,
    request: effectiveRequest,
    enabled,
    staleTime,
    keepPrevious: keepPreviousData,
    fetcher: async (signal) => {
      const { queryFn: fn, transformResponse: transform } = latest.current;
      const result = await fn(effectiveRequest, { signal });
      warnSearchFieldsMismatch(effectiveRequest, result);
      return transform ? transform(result, effectiveRequest) : result;
    },
  });
  const isError = error !== undefined;

  // 재조회 이유 — 마지막으로 정착한(fetch 가 끝난) 요청 키와 지금 요청 키를 비교한다.
  // 조건이 바뀐 재조회는 두 키가 다르고(`request`), 같은 조건의 무효화·백그라운드 재조회는 같다(`background`).
  // 첫 조회(`isLoading`)는 재조회가 아니다.
  const requestKey = useMemo(() => JSON.stringify(effectiveRequest), [effectiveRequest]);
  const settledKey = useRef(requestKey);
  if (!isFetching) settledKey.current = requestKey;
  const isRefetching = isFetching && !isLoading;
  const refetchReason = isRefetching ? (settledKey.current === requestKey ? "background" : "request") : undefined;

  return useMemo((): ServerTableData<T> => {
    const rows = response?.data ?? (EMPTY as T[]);
    return {
      rows,
      // 서버가 총 건수를 안 주면 받은 만큼만 안다 — 페이지 수가 1로 보이는 게
      // 없는 수를 지어내는 것보다 낫다
      total: response?.meta?.total_count ?? rows.length,
      meta: response?.meta ?? null,
      groups: response?.groups ?? null,
      isLoading: isLoading || isFetching,
      isInitialLoading: isLoading,
      isRefetching,
      refetchReason,
      isError,
      error: isError ? (error as Error) : undefined,
      refetch,
      mode: "server",
      updatedAt,
      isFetching,
    };
  }, [response, isLoading, isFetching, isRefetching, refetchReason, isError, error, refetch, updatedAt]);
}
