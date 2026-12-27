'use client';
import { useCallback, useMemo, useEffect, useRef } from "react";
import type { RowData } from "@tanstack/react-table";
import type { TableData, TableQueryFn } from "../types/data";
import type { TableBundle, TableBundleGrouping, TableDefinition } from "../definition/types";
import type { TableRequest, TableResponse } from "../contract";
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
import { hasUnknownTotal } from "./wire";
import { errorStatus } from "./transport";

const EMPTY_GROUPING: string[] = [];

/**
 * 전체 조회를 나눠 받는 크기 — 한 번에 다 물으면 서버가 응답을 통째로 메모리에 만든다(30만 행에 몇 GB).
 * 더 잘게 나누면 메모리는 더 줄지만, 색인이 없는 정렬은 요청마다 전체를 다시 줄 세워 CPU 가 그만큼 는다.
 */
const FETCH_ALL_BLOCK = 50_000;

/** 서버가 쪽 크기를 거절한 것으로 볼 오류인가 — 과부하(503) · 로그인(401) 에 더 큰 요청을 또 보내지 않는다. 상태를 모르면 첫 요청만 그렇게 본다 */
function refusesSize(error: unknown, first: boolean): boolean {
  const status = errorStatus(error);
  return status === undefined ? first : status === 400 || status === 413 || status === 422;
}

/**
 * 전체 행을 `FETCH_ALL_BLOCK` 씩 차례로 받는다. 받는 사이 자료가 바뀌어 빠지거나 겹친 행이 있을 수 있으면 `undefined` —
 * 부르는 쪽이 한 번에 다시 묻는다. 건수를 모르거나 행 id 가 순번뿐이라 알아볼 수 없을 때, 서버가 이 크기를 받지 않을 때도 그렇다.
 * 행의 값만 바뀐 것은 알 수 없다 — 앞뒤 묶음이 서로 다른 때의 값일 수 있다.
 *
 * 쪽 크기를 하나씩 줄여(50000 · 49999 · 49998 …) 앞에서 받은 끝 행이 다음 응답의 머리에 다시 오게 한다 —
 * 그 행이 다르면 앞쪽이 밀린 것이다. 앞 행이 지워지고 뒤에 하나가 더해져 건수가 그대로일 때는 이것으로만 안다.
 */
async function fetchInBlocks<T extends RowData>(
  request: TableRequest, queryFn: TableQueryFn<T>, signal: AbortSignal, getRowId: (row: T, index: number) => string,
  closed: () => boolean,
): Promise<T[] | undefined> {
  const rows: T[] = [];
  const ids: string[] = [];
  const seen = new Set<string>();
  let total: number | undefined;
  for (let pageIndex = 0; total === undefined || rows.length < total; pageIndex += 1) {
    const pageSize = FETCH_ALL_BLOCK - pageIndex;
    let part: TableResponse<T>;
    try {
      part = await queryFn({ ...request, pagination: { pageIndex, pageSize } }, { signal });
    } catch (error) {
      if (signal.aborted || !refusesSize(error, pageIndex === 0)) throw error;
      return undefined;
    }
    // `getRows` 가 signal 을 넘기지 않으면 요청은 끝까지 온다 — 화면이 사라졌으면 남은 것을 더 묻지 않는다
    if (closed()) throw new DOMException("화면이 사라져 전체 조회를 멈췄습니다", "AbortError");
    const answered = hasUnknownTotal(part.meta) ? undefined : part.meta?.total_count;
    if (answered == null || (total !== undefined && answered !== total)) return undefined;
    total = answered;
    const data = part.data ?? [];
    let at = pageIndex * pageSize;
    for (const row of data) {
      // 순번을 늘 0 으로 준다 — 순번이 행 id 인 표는 바로 겹쳐서 드러난다
      const id = getRowId(row, 0);
      if (at < rows.length ? ids[at] !== id : seen.has(id)) return undefined;
      if (at === rows.length) {
        rows.push(row);
        ids.push(id);
        seen.add(id);
      }
      at += 1;
    }
    if (data.length < pageSize && rows.length < total) return undefined;
  }
  return rows;
}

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
      `[kokotable] useServerTable("${definition.key}"): 서버 모드 정의(\`server.queryFn\`)가 아닙니다 — ` +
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
    keepPreviousData: server.keepPreviousData,
  });

  // 그룹 노드 응답은 `data` 가 비어 있다 — 펼쳐서 받아 온 말단 행을 3층에 실어야
  // 셀이 컬럼 정의대로 그려진다
  const data = useMemo(
    (): TableData<T> => (grouped ? { ...serverData, rows: group.rows } : serverData),
    [serverData, grouped, group.rows],
  );

  const { table, tableColumns, setTableColumns } = useDefinitionTable({ definition, search, data, lockedRows: grouped && group.staleRows.size > 0 ? group.staleRows : undefined });

  // 적은 줄 알면 전처럼 한 번에 묻는다. 묶은 표의 건수는 그룹 수라 행이 얼마인지 모른다
  const many = grouped || (!hasUnknownTotal(serverData.meta) && serverData.total > FETCH_ALL_BLOCK);
  const exportRef = useRef({ getRowId, many });
  exportRef.current = { getRowId, many };

  /**
   * 진행 중인 전체 조회. 새 내보내기가 앞의 것을 끊고, 화면이 사라지면 남은 것을 끊는다 —
   * 전체 조회는 크고 느려서 버려진 요청이 서버와 브라우저에 그대로 남으면 비용이 크다.
   */
  const exportAbortRef = useRef<AbortController | null>(null);
  const closedRef = useRef(false);
  useEffect(() => {
    closedRef.current = false;
    return () => {
      closedRef.current = true;
      exportAbortRef.current?.abort();
      exportAbortRef.current = null;
    };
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
      const { getRowId: idOf, many: split } = exportRef.current;
      // 엔진 옵션으로 `getRowId: undefined` 를 준 표는 순번이 행 id 다
      const joined = split && idOf ? await fetchInBlocks(request, queryFn, controller.signal, idOf, () => closedRef.current) : undefined;
      if (joined) return joined;
      const response = await queryFn(request, { signal: controller.signal });
      const rows = response.data ?? [];
      const total = response.meta?.total_count;
      if (total != null && rows.length < total) {
        throw new Error(
          `[kokotable] "${definition.key}": 조건에 맞는 ${total}건 가운데 ${rows.length}건만 받아 전체 행을 돌려줄 수 없습니다 — ` +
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
