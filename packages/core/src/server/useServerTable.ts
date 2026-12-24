'use client';
import { useCallback, useMemo, useEffect, useRef } from "react";
import type { RowData } from "@tanstack/react-table";
import type { TableData, TableQueryFn } from "../types/data";
import type { TableBundle, TableBundleGrouping, TableDefinition } from "../definition/types";
import type { TableRequest } from "../contract";
import { PAGE_SIZE_ALL } from "../defaults";
import { definitionTableOptions, useDefinitionSearch, useDefinitionTable, useGroupBatchSize } from "../definition/useDefinition";
import { resolveDefinitionMode } from "../definition/types";
import { useColumnLoads } from "../hooks/useColumnLoads";
import { useServerTableData } from "./useServerTableData";
import { useInfiniteRows } from "./useInfiniteRows";
import { firstPageRequest } from "../pagination/infinite";
import { useLastPage } from "../pagination/usePagination";
import { useServerGrouping } from "./useServerGrouping";
import { useRequestCache, type RequestCache } from "./requestCache";

const EMPTY_GROUPING: string[] = [];

/** `useServerTable` 의 결과 — 클라이언트 조립과 같은 `TableBundle`. `KokoTableScreen` 에 그대로 넘긴다. */
export interface ServerTableBundle<T extends RowData> extends TableBundle<T> {
  /** 이 번들은 서버 모드임을 나타낸다. */
  readonly mode: "server";
  /** 표의 요청 관리자 — 피벗이 같이 써서 `table.refetch()` 때 함께 다시 묻는다 */
  readonly cache: RequestCache;
}

/**
 * 서버 모드 조립 — 1층·3층·애드온은 코어(`useDefinitionSearch` / `useDefinitionTable`)를 그대로 쓰고,
 * 2층만 `useServerTableData` + `useServerGrouping` 으로 바꿔 끼운다.
 *
 * 그룹 컬럼이 있으면 **최상위 그룹 노드부터** 받고(`groupExpansion: { path: [] … }` — 서버 응답
 * `groups.nodes`), 펼칠 때 그 경로의 `groupExpansion` 으로 하위를 배치 단위로 받는다.
 * 그때 3층에는 펼쳐서 받은 말단 행(`grouping.rows`)이 실린다.
 *
 * 반환 모양은 클라이언트 조립(`useClientTable`)과 같은 `TableBundle` 이라
 * `<KokoTableScreen bundle={…} />` 이 어느 쪽인지 몰라도 된다.
 *
 * @see demo-site/docs/guides/server-mode.md#최소-예
 */
export function useServerTable<T extends RowData>(definition: TableDefinition<T>): ServerTableBundle<T> {
  const server = definition.server;
  if (resolveDefinitionMode(definition) !== "server" || !server) {
    throw new Error(
      `[koko-table] useServerTable("${definition.key}"): 서버 모드 정의(\`server.queryFn\`)가 아닙니다 — ` +
        "클라이언트 모드는 useClientTable 로 조립합니다.",
    );
  }

  definition = useColumnLoads(definition)[0];
  const { search, urlSync, history } = useDefinitionSearch(definition);

  // 응답 가공은 목록·그룹 확장·전체 조회가 같은 함수를 거친다
  const rawQueryFn = server.queryFn;
  const transform = server.transformResponse;
  const queryFn = useMemo<TableQueryFn<T>>(
    () => (transform
      ? async (request, context) => transform(await rawQueryFn(request, context), request)
      : rawQueryFn),
    [rawQueryFn, transform],
  );

  // 사용 중 묶기 도구만 꺼도 현재 묶음과 요청은 그대로 유지한다.
  const groupingEnabled = !!definition.grouping?.enabled || (definition.features?.group === false && !!search.params.grouping?.length);
  const uiGrouping = groupingEnabled ? (search.params.grouping ?? EMPTY_GROUPING) : EMPTY_GROUPING;
  // 통합 열은 요청처럼 단계 필드로 편 키로 묶는다(`search.request.grouping`)
  const groupingColumns = groupingEnabled ? (search.request.grouping ?? EMPTY_GROUPING) : EMPTY_GROUPING;
  const grouped = groupingColumns.length > 0;
  const { batchSize, setBatchSize } = useGroupBatchSize(definition.grouping?.batchSize, search.params.pagination.pageSize);

  // 범위 — 표 이름 뒤에 주소 등을 붙인다. 범위가 바뀌면 다른 자료라 앞 행을 보이지 않는다
  const queryKeyOption = server.queryKey;
  const queryKey = useMemo(() => [definition.key, ...(queryKeyOption ?? [])], [definition.key, queryKeyOption]);

  // 행 · 묶음 펼치기가 함께 쓰는 표 하나의 요청 관리자
  const cache = useRequestCache();
  // 무한 스크롤 — 묶은 표는 쪽으로 나눈다
  const infinite = !!definition.features?.infinite && !grouped;
  const rootRequest = useMemo(() => (infinite ? firstPageRequest(search.request) : search.request), [infinite, search.request]);
  const rootData = useServerTableData<T>({
    request: rootRequest,
    queryFn,
    cache,
    queryKey,
    keepPreviousData: server.keepPreviousData,
  });
  // `table.refetch()` 는 기억을 비우고 지금 키를 다시 부른다 — 펼친 묶음도 새 응답을 따라 다시 받는다
  const firstData = useMemo(() => ({ ...rootData, refetch: () => cache.invalidate() }), [rootData, cache]);
  const getRowId = useMemo(() => definitionTableOptions(definition).getRowId!, [definition]);
  const { data: serverData, more } = useInfiniteRows<T>({ enabled: infinite, request: rootRequest, first: firstData, queryFn, queryKey, getRowId });

  useLastPage(search, serverData, infinite);

  const group = useServerGrouping<T>({
    request: search.request,
    queryFn,
    grouping: groupingColumns,
    columns: definition.columns,
    labelOf: search.groupLabelOf,
    headers: serverData.groups,
    // 같은 조건의 새 응답(저장 뒤 무효화 등)을 알아채 펼친 하위도 다시 받게 한다
    dataUpdatedAt: serverData.updatedAt,
    batchSize,
    // 마운트 뒤 첫 응답을 이 깊이까지 펼쳐 받아 온다. `initialExpanded: true` 는 1단계로 본다
    initialExpandDepth: definition.grouping?.initialExpandDepth
      ?? (definition.grouping?.initialExpanded ? 1 : 0),
    // 하위 펼치기도 루트와 같은 관리자 · 키 공간을 쓴다
    cache,
    queryKey,
  });

  // 그룹 노드 응답은 `data` 가 비어 있다 — 펼쳐서 받아 온 말단 행을 3층에 실어야
  // 셀이 컬럼 정의대로 그려진다
  const data = useMemo(
    (): TableData<T> => (grouped ? { ...serverData, rows: group.rows } : serverData),
    [serverData, grouped, group.rows],
  );

  const { table, tableColumns, setTableColumns } = useDefinitionTable({ definition, search, data });

  /**
   * 진행 중인 전체 조회. 새 내보내기가 앞의 것을 끊고, 화면이 사라지면 남은 것을 끊는다 —
   * 전체 조회는 크고 느려서 버려진 요청이 서버와 브라우저에 그대로 남으면 비용이 크다.
   */
  const exportAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => {
    exportAbortRef.current?.abort();
    exportAbortRef.current = null;
  }, []);

  const fetchAllRows = useCallback(async (): Promise<T[]> => {
    const request: TableRequest = {
      ...search.request,
      // "전체" 는 PAGE_SIZE_ALL 을 명시한다 — 일부 서버는 pagination 미지정을 기본 10건으로
      // 해석하므로, 미지정으로 보내면 서버 버전에 따라 결과가 갈린다
      pagination: { pageIndex: 0, pageSize: PAGE_SIZE_ALL },
      grouping: undefined,
      aggregation: undefined,
      groupExpansion: undefined,
    };
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    try {
      const response = await queryFn(request, { signal: controller.signal });
      const rows = response.data ?? [];
      const total = response.meta?.total_count;
      if (total != null && rows.length < total) {
        throw new Error(
          `[koko-table] "${definition.key}": 조건에 맞는 ${total}건 가운데 ${rows.length}건만 받아 전체 행을 돌려줄 수 없습니다 — ` +
            "서버의 쪽 크기 상한에 걸린 것입니다. 상한을 올리거나 파일을 만들어 주는 주소를 따로 두세요.",
        );
      }
      return rows;
    } finally {
      if (exportAbortRef.current === controller) exportAbortRef.current = null;
    }
  }, [queryFn, search.request, definition.key]);

  const grouping = useMemo((): TableBundleGrouping<T> | undefined => {
    if (!groupingEnabled) return undefined;
    return {
      enabled: group.enabled,
      // 바의 칩은 화면의 그룹 기준(통합 열 그대로)
      grouping: uiGrouping,
      setGrouping: search.setGrouping,
      items: group.items,
      expand: group.expand,
      loadMore: group.loadMore,
      retry: group.retry,
      rows: group.rows,
      batchSize,
      setBatchSize,
    };
  }, [
    groupingEnabled, group.enabled, group.items, group.expand, group.loadMore, group.retry, group.rows,
    uiGrouping, search.setGrouping, batchSize, setBatchSize,
  ]);

  return useMemo(
    (): ServerTableBundle<T> => ({
      definition,
      mode: "server",
      cache,
      search,
      data,
      tanstack: table,
      grouping,
      more,
      urlSync,
      history,
      request: search.request,
      tableColumns,
      setTableColumns,
      fetchAllRows,
    }),
    [definition, cache, search, data, table, grouping, more, urlSync, history, tableColumns, setTableColumns, fetchAllRows],
  );
}
