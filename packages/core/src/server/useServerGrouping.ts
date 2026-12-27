'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RowData } from "@tanstack/react-table";
import type { AggregateResult } from "../grouping/aggregate";
import type { TableColumnDefs } from "../types/column";
import type { ExpandState, FlatItem, GroupPath, GroupTreeNode } from "../grouping/grouping";
import type { TableRequest, TableResponse } from "../contract";
import { flattenGroups } from "../grouping/groupRows";
import { createLabelResolver } from "../columns/labels";
import { groupingTransformLabel } from "../grouping/transforms";
import { DEFAULT_GROUP_BATCH_SIZE, DEFAULT_TABLE_STALE_TIME } from "../defaults";
import { isPathWithin, pathKey } from "../grouping/grouping";
import type { TableQueryFn } from "./useServerTableData";
import { toWireRequest } from "./wire";
import { useAggregationRegistry } from "../grouping/aggregationRegistry";
import { stableKey, useRequestCache, type RequestCache } from "./requestCache";

/** 한 경로 아래로 받아 온 것 */
interface LoadedLevel<T> {
  /** 다음 그룹 레벨 */
  nodes?: Array<GroupTreeNode<T>>;
  /** 말단 행 */
  rows?: T[];
  loaded: number;
  total?: number;
  hasMore: boolean;
  pending: boolean;
  /**
   * 마지막 받기가 실패했다 — 빈 결과와 가르려고 따로 둔다. 빈 채로 기록하면 "하위 없음" 으로 읽히고
   * 다시 펼쳐도 받아 둔 것으로 여겨 재시도하지 않는다.
   */
  failed?: boolean;
  error?: unknown;
  /** 앞 조건에서 받은 것 — 새 최상위가 온 뒤 다시 받을 때까지만 보인다 */
  stale?: boolean;
  /** 같은 조건의 새 최상위가 와서 조용히 다시 받을 것 */
  refresh?: boolean;
  /** 다시 받을 때 채울 개수 — "더 보기" 로 늘린 길이를 지킨다. 없으면 한 배치 */
  refill?: number;
  /** 실패한 받기의 offset — 다시 시도가 첫 배치인지 "더 보기" 인지 가른다 */
  failedOffset?: number;
}

/** 나가 있는 하위 요청 하나 */
interface Flight {
  key: string;
  epoch: number;
  /** 지금 받는 쪽의 기억 키 — 끊을 때 쓴다 */
  request?: string;
  silent?: boolean;
  /** 이만큼 찰 때까지 받는다 — 받는 사이 "더 보기" 를 누르면 는다 */
  upTo: number;
}

interface FetchLevelOptions {
  /** 이만큼 찰 때까지 배치 크기씩 이어 받는다 — 서버가 한 번에 주는 수에 상한이 있어 한 요청으로 받지 않는다 */
  upTo?: number;
  /** 재조회용 — pending 을 켜지 않아 받아 둔 하위가 새 것이 올 때까지 그대로 보인다 */
  silent?: boolean;
}

/** `useServerGrouping` 의 옵션 — 적용된 요청과 `queryFn`, 그룹 컬럼, 최상위 그룹 응답, 배치 크기·첫 펼침 깊이·캐시 키를 받는다. */
export interface UseServerGroupingOptions<T extends RowData> {
  /** 적용된 요청 — 필터·정렬이 그대로 그룹 조회에 실린다 */
  request: TableRequest;
  /** 하위 그룹 · 말단 행을 받을 조회 함수 — 루트 조회(`useServerTableData`)에 준 것과 같은 것 */
  queryFn: TableQueryFn<T>;
  /** 상위 → 하위 순서의 그룹 컬럼. 비어 있으면 아무것도 하지 않는다 */
  grouping: string[];
  /** 열 정의 — 그룹 값의 라벨(코드 → 이름)을 여기서 찾는다 */
  columns?: TableColumnDefs<T>;
  /** 그룹 값 → 라벨 — 주면 열 선택지 해석 대신 쓴다(`search.groupLabelOf`: 통합 열의 단계 필드 라벨) */
  labelOf?: (columnId: string, value: unknown) => string | undefined;
  /**
   * 최상위 그룹 조회 응답의 `groups` (`useServerTableData(...).groups`).
   *
   * 백엔드는 `groupExpansion: { path: [] … }` 에 `groups.nodes`(한 레벨 `GroupNode[]`)로 답한다.
   */
  headers?: TableResponse<T>["groups"];
  /**
   * 최상위 응답을 받은 시각 (`useServerTableData(...).updatedAt`).
   *
   * 같은 요청으로 새 응답이 오면(저장 뒤 `table.refetch()`) 펼쳐 둔 하위를 다시 받고,
   * 접힌 그룹의 받아 둔 하위는 버린다. 미지정이면 `headers` 참조가 바뀔 때만 다시 받는다.
   */
  dataUpdatedAt?: number;
  /**
   * 한 번에 받아 올 하위 개수 — "더 보기" 한 번이 받는 양
   * @default 100
   */
  batchSize?: number;
  /**
   * 마운트 뒤 첫 응답이 오면 이 깊이까지 펼쳐 받아 온다. 0·미지정이면 전부 접힌 채 시작한다.
   *
   * 단계 펼치기와 같은 경로(`targetDepth`)를 쓰므로 동시 요청 수 제한도 같다. **한 번만** 돈다 —
   * 사용자가 접은 뒤 재조회가 와도 다시 펼치지 않는다. 필터 · 정렬이 바뀌면 새로 나온 그룹만 이 깊이까지 펼친다.
   */
  initialExpandDepth?: number;
  /**
   * 루트 조회와 같은 요청 관리자 · 범위 (`useServerTableData` 에 준 것과 같은 값).
   *
   * 최종 키는 루트와 같은 모양 `[범위, 요청]` 이고, 요청 안의 `groupExpansion`(path·offset·limit)이 레벨을 가른다 —
   * 같은 경로·오프셋의 동시 요청이 **하나로 합쳐진다**. 미지정 범위는 `useServerTableData` 와 같은 기본값이다.
   */
  cache?: RequestCache;
  queryKey?: readonly unknown[];
  /** 조건이 바뀌어 다시 받는 동안 펼친 그룹의 앞 행을 보인다 (루트 조회의 `keepPreviousData` 와 같은 값) @default true */
  keepPreviousData?: boolean;
  /** 하위 레벨 결과의 신선도. 미지정이면 루트 조회와 같은 기본값 */
  staleTime?: number;
}

/** `useServerGrouping` 의 결과 — 그룹 트리·평탄화 항목·받아 온 말단 행, 펼침 상태와 "더 보기"·실패 확인·재시도를 담는다. */
export interface ServerGroupingResult<T extends RowData> {
  /** 현재 로드한 서버 그룹 트리. */
  tree: Array<GroupTreeNode<T>>;
  /** 펼침 상태를 반영한 그룹·말단 행 목록. */
  items: Array<FlatItem<T>>;
  /**
   * 지금까지 받아 온 **말단 행 전체**.
   *
   * 3층(`useDataTable`)에 넘겨야 셀이 컬럼 정의대로 그려진다. 헤더만 받는
   * 모드에서는 `data.rows` 가 비어 있어서, 이걸 안 넘기면 그룹을 펼쳐도
   * 행이 조용히 빈 채로 남는다.
   */
  rows: T[];
  /** `rows` 가운데 앞 조건의 것 — 새 최상위 아래에서 다시 받는 중이라 곧 바뀐다. 고를 수 없게 한다 */
  staleRows: ReadonlySet<T>;
  /** 그룹 펼침 상태와 단계별 펼침 API. */
  expand: ExpandState;
  /** "더 보기" — 그 경로의 하위를 배치만큼 더 받는다 */
  loadMore: (path: GroupPath) => void;
  /**
   * 그 경로의 하위 받기가 마지막에 실패했는가. 실패는 빈 결과로 기록하지 않는다 —
   * 렌더러는 이것으로 "빈 그룹" 과 "못 받은 그룹" 을 가른다. 다시 받는 중에는 거짓이다.
   */
  isGroupFailed: (path: GroupPath) => boolean;
  /** 그 경로의 마지막 실패 에러 (`queryFn` 이 던진 것). 실패가 아니면 `undefined` */
  getGroupError: (path: GroupPath) => unknown;
  /** 실패한 받기를 다시 한다 — 첫 배치가 실패했으면 첫 배치를, "더 보기" 가 실패했으면 그 배치를. 접혀 있으면 펼친다 */
  retry: (path: GroupPath) => void;
  /** 서버 그룹핑이 활성화되어 있는지 여부. */
  readonly enabled: boolean;
}

const DEFAULT_BATCH = DEFAULT_GROUP_BATCH_SIZE;
/** `useServerTableData` 가 쓰는 것과 같은 기본 접두 — 키 공간을 루트와 맞춘다 */
const DEFAULT_QUERY_KEY: readonly unknown[] = ["koko-table"];
/** 단계 펼치기에서 동시에 내보내는 하위 요청 수 */
const EXPANSION_CONCURRENCY = 4;

function toAggregates(raw: Record<string, Record<string, unknown>> | undefined): AggregateResult | undefined {
  return raw as AggregateResult | undefined;
}

/** 최상위 그룹의 경로 한 칸 */
function rootStep(node: { group_key: string; group_value?: unknown }, grouping: readonly string[]) {
  return { key: node.group_key || grouping[0] || "", value: node.group_value ?? null };
}

/**
 * 서버 그룹핑 — 최상위 그룹 노드를 먼저 받고, 펼칠 때 하위를 가져온다.
 *
 * 요청은 백엔드의 그룹 규칙 그대로다: `groupExpansion.path` 깊이가
 * `grouping` 깊이보다 얕으면 다음 레벨 노드(`groups.nodes`), 같으면 말단 행(`data`)이 오고,
 * `meta.total_count` 는 그 레벨의 전체 개수(노드 수 또는 행 수)다.
 *
 * 클라이언트 그룹핑(`useGrouping`)과 **결과 모양이 같다** (`tree` / `items` /
 * `expand`). 그래서 렌더러는 어느 쪽인지 몰라도 되고, 같은 화면을 데이터 규모에
 * 따라 갈아끼울 수 있다.
 *
 * 차이는 하나: 하위가 페이지 단위로 오므로 `items` 에 "더 보기"(`loadMore`) 행이
 * 섞인다. 전부 받아 놓고 자르는 게 아니라 **필요할 때만** 요청한다.
 */
export function useServerGrouping<T extends RowData>(
  options: UseServerGroupingOptions<T>,
): ServerGroupingResult<T> {
  const {
    request, queryFn, grouping, columns, labelOf, headers, dataUpdatedAt, batchSize = DEFAULT_BATCH,
    queryKey, staleTime = DEFAULT_TABLE_STALE_TIME, initialExpandDepth = 0, keepPreviousData = true,
  } = options;
  const ownCache = useRequestCache();
  const cache = options.cache ?? ownCache;
  const scope = useMemo(() => stableKey(queryKey ?? DEFAULT_QUERY_KEY), [queryKey]);
  const enabled = grouping.length > 0;
  const transforms = request.groupingTransforms;
  // 묶는 단위로 묶은 열은 단위 라벨("2026년 11월")로, 아니면 선택지 라벨로
  const resolveLabel = useMemo(() => {
    const byOptions = labelOf ?? createLabelResolver(columns);
    return (key: string, value: unknown) => {
      const transform = transforms?.[key];
      return (transform && groupingTransformLabel(value, transform)) || byOptions(key, value);
    };
  }, [columns, labelOf, transforms]);

  const [levels, setLevels] = useState<Record<string, LoadedLevel<T>>>({});
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  /**
   * 단계 펼치기 목표 깊이. 서버 모드는 하위를 **받아 와야** 펼쳐지므로, 목표를 상태로 두고
   * 트리·레벨이 바뀔 때마다 "목표보다 얕은 노드 중 아직 안 받은 것" 을 받아 오는 effect 가 채운다.
   * 예전 구현은 키만 켜고 받아 오지 않아 헤더의 단계 펼치기가 최상위에서 멈췄다(실측).
   */
  const [targetDepth, setTargetDepth] = useState<number | null>(null);
  /** 목표 깊이를 채울 범위 — 없으면 표 전체, 있으면 그 노드 아래만 (행 메뉴 "하위 펼치기") */
  const [targetScope, setTargetScope] = useState<GroupPath | null>(null);

  /**
   * 첫 응답이 오면 `initialExpandDepth` 까지 펼친다.
   *
   * **한 번만** 돈다 — 사용자가 접은 뒤 백그라운드 재조회가 와도 다시 펼치지 않는다. 조건이 바뀌면
   * 이 ref 를 풀어 새로 나온 그룹도 펼친다(사용자가 접은 그룹은 `closedRef` 가 막는다).
   */
  const initialExpandDone = useRef(false);
  /** 모든 그룹에 적용할 깊이 — 모두 펼치기 · 모두 접기 · 단계 펼치기로 바뀐다. 없으면 `initialExpandDepth` */
  const baseDepthRef = useRef<number | undefined>(undefined);
  /** 그 깊이 안에서 사용자가 접은 그룹(키 → 경로) — 조건이 바뀌어도 다시 펼치지 않는다 */
  const closedRef = useRef(new Map<string, GroupPath>());

  // 요청이 바뀌면(필터·정렬) 받아 둔 하위는 앞 조건의 것이다. 묶는 기준이 그대로면 펼침은 두고 하위만 다시 받는다
  const requestRef = useRef(request);
  // 아무것도 바꾸지 않고 '조회' 를 눌러도 요청은 새 객체다 — 맨 위 요청처럼 내용으로 본다. 접어 둔 그룹이 다시 펼쳐지지 않게
  const requestKey = useMemo(() => stableKey(request), [request]);
  const requestKeyRef = useRef(requestKey);
  /** 같은 기준으로 묶는가 — 바뀌면 펼침도 처음으로 돌아간다 */
  const groupingKey = useMemo(() => stableKey([grouping, transforms ?? null]), [grouping, transforms]);
  const groupingKeyRef = useRef(groupingKey);
  const scopeRef = useRef(scope);
  const batchRef = useRef(batchSize);
  /** 조건 · 범위 · 배치가 바뀔 때마다 오른다 — 앞 세대의 응답은 버린다 */
  const epochRef = useRef(0);
  /**
   * 나가 있는 하위 요청 — 단계 펼치기 · 메우기가 "동시 4개" 를 지키려고 센다.
   * 상태(`levels[key].pending`)는 다음 렌더에야 보이므로 같은 렌더의 두 effect 가 따로 4개씩 쏘지 않게 ref 로 둔다.
   * 앞 세대의 것도 끝날 때까지 센다 — 끊는 신호를 듣지 않는 조회 함수면 서버에서 아직 돌고 있다.
   */
  const inFlightRef = useRef(new Set<Flight>());
  /** 새 최상위가 온 횟수(저장 뒤 등) — 받는 사이에 오르면 그 응답은 옛 것이다 */
  const dataRevRef = useRef(0);
  /** 화면에 있는가 — 사라진 표가 남은 쪽을 이어 받지 않게 한다 */
  const aliveRef = useRef(false);
  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);
  /** 앞 세대의 요청이 끝나 자리가 났다 — 상태를 바꾸지 않는 끝이라 메우기를 따로 깨운다 */
  const [woken, wake] = useState(0);
  const isInFlight = (key: string) => [...inFlightRef.current].some((item) => item.key === key && item.epoch === epochRef.current);

  /** 펼친 하위를 앞 조건의 것으로 표시해 남긴다 — 비우면 표가 줄었다 늘면서 보던 자리를 잃는다. 접힌 것은 버린다 */
  const markStale = (refill: boolean) => {
    const kept: Record<string, LoadedLevel<T>> = {};
    for (const [key, level] of Object.entries(levels)) {
      if (!expandedKeys.has(key)) continue;
      kept[key] = {
        nodes: level.nodes, rows: level.rows, loaded: level.loaded, total: level.total, hasMore: false, pending: false, stale: true,
        refill: refill ? Math.max(level.refill ?? 0, level.loaded) : undefined,
      };
    }
    return kept;
  };
  const requestChanged = requestKeyRef.current !== requestKey;
  const scopeChanged = scopeRef.current !== scope;
  // 배치 크기가 바뀌면 받아 둔 레벨은 옛 배치로 잘린 것이다 — 새 배치 하나로 다시 받는다(즉시 반영)
  const batchChanged = batchRef.current !== batchSize;
  if (requestChanged || scopeChanged || batchChanged) {
    requestKeyRef.current = requestKey;
    requestRef.current = request;
    scopeRef.current = scope;
    batchRef.current = batchSize;
    epochRef.current += 1;
    const regrouped = groupingKeyRef.current !== groupingKey;
    groupingKeyRef.current = groupingKey;
    // 범위가 바뀌면 다른 자료다 — 앞 행을 보이지 않는다
    const drop = regrouped || scopeChanged || !keepPreviousData;
    if (Object.keys(levels).length > 0) setLevels(drop ? {} : markStale(!batchChanged));
    if (regrouped) {
      baseDepthRef.current = undefined;
      closedRef.current = new Map();
      if (expandedKeys.size > 0) setExpandedKeys(new Set());
    }
    if (requestChanged || scopeChanged) {
      // 조건이 바뀌면 초기 펼침도 다시 한 번
      initialExpandDone.current = false;
      // 하던 단계 펼치기도 앞 조건의 것이다 — 남기면 새 그룹을 건너뛰거나, 새 최상위를 받지 못했을 때 끝나지 않는다
      if (targetDepth !== null) setTargetDepth(null);
      if (targetScope !== null) setTargetScope(null);
    }
  }
  // 앞 세대의 하위 요청을 끊는다 — 아래의 받기 effect 보다 먼저 돈다
  useEffect(() => {
    for (const item of inFlightRef.current) if (item.epoch !== epochRef.current && item.request) cache.abort(item.request);
  }, [cache, requestKey, scope, batchSize]);

  /** 조건이 바뀌어 이전 최상위를 잠시 보이는 중 — 곧 사라질 그룹의 하위를 받지 않고, 새 최상위가 오면 펼친다 */
  const rootsPending = dataUpdatedAt === 0;

  /** 서버 응답 `groups.nodes` → 최상위 노드 */
  const roots = useMemo((): Array<GroupTreeNode<T>> => {
    const nodes = headers?.nodes ?? [];
    return nodes.map((node) => {
      const step = rootStep(node, grouping);
      const { key } = step;
      return {
        groupKey: key,
        groupValue: node.group_value ?? null,
        label: resolveLabel(key, node.group_value) ?? undefined,
        transform: transforms?.[key],
        count: node.count,
        aggregates: toAggregates(node.aggregates),
        path: [step],
        depth: 0,
      } satisfies GroupTreeNode<T>;
    });
  }, [headers, grouping, resolveLabel, transforms]);

  /** 받아 둔 레벨을 노드에 붙여 트리를 만든다 */
  const attach = useCallback(
    (node: GroupTreeNode<T>): GroupTreeNode<T> => {
      const level = levels[pathKey(node.path)];
      if (!level) {
        // 아직 안 받았으면 "펼칠 수 있다"만 표시한다 — 자식 배열을 비워 두면
        // 렌더러가 "자식 없음"으로 오해한다
        return { ...node, hasMore: false };
      }
      const children = level.nodes?.map((child) =>
        attach({ ...child, depth: node.depth + 1 }),
      );
      return {
        ...node,
        children,
        rows: level.rows,
        hasMore: level.hasMore,
        loadedCount: level.loaded,
        totalCount: level.total,
        // 새 최상위 아래의 앞 행은 모두 받는 중으로 보인다. 최상위를 기다리는 동안은 표 전체가 받는 중이다
        isPending: level.pending || (!!level.stale && (!rootsPending || (!level.nodes && !level.rows))),
        isFailed: level.failed,
      };
    },
    [levels, rootsPending],
  );

  const tree = useMemo(() => (enabled ? roots.map(attach) : []), [enabled, roots, attach]);

  /**
   * 이 시각보다 먼저 받은 하위 결과는 staleTime 안이어도 다시 받는다 — 최상위가 새로 왔는데 하위만
   * 옛 결과로 그리면 그룹 머리의 개수·집계와 그 아래 행이 어긋난다.
   */
  const rootVersion: unknown = dataUpdatedAt !== undefined ? dataUpdatedAt : headers;
  const rootVersionRef = useRef(rootVersion);
  const freshAfterRef = useRef(typeof dataUpdatedAt === "number" ? dataUpdatedAt : 0);
  // 하위 요청도 맨 위 요청과 같이 서버가 모르는 집계를 뺀다(같은 레지스트리)
  const aggregationRegistry = useAggregationRegistry();
  const aggregationRegistryRef = useRef(aggregationRegistry);
  aggregationRegistryRef.current = aggregationRegistry;

  /** 받는 중인 것을 빼고 새로 보낼 경로 — 동시 요청이 `EXPANSION_CONCURRENCY` 를 넘지 않게 자른다 */
  const takeExpansionSlots = useCallback((paths: GroupPath[]): GroupPath[] => {
    const free = Math.max(0, EXPANSION_CONCURRENCY - inFlightRef.current.size);
    return paths.filter((path) => !isInFlight(pathKey(path))).slice(0, free);
  }, []);

  const fetchLevel = useCallback(
    async (path: GroupPath, offset: number, fetchOptions: FetchLevelOptions = {}) => {
      const key = pathKey(path);
      const epoch = epochRef.current;
      const dataRev = dataRevRef.current;
      const flight: Flight = { key, epoch, silent: fetchOptions.silent, upTo: fetchOptions.upTo ?? 0 };
      inFlightRef.current.add(flight);
      const startedRequest = requestRef.current;
      if (!fetchOptions.silent) {
        setLevels((prev) => ({
          ...prev,
          [key]: { ...(prev[key] ?? { loaded: 0, hasMore: false }), pending: true, failed: false, error: undefined },
        }));
      }
      // 조건·배치가 바뀌는 사이에 끝난 응답은 버린다 — 비운 상태에 옛 조건의 하위가 다시 들어간다
      const outdated = () => epochRef.current !== epoch;

      const nodes: Array<GroupTreeNode<T>> = [];
      const rows: T[] = [];
      let loaded = offset;
      let total: number | undefined;
      let hasMore = false;
      let received = 0;
      const unfilled = () => hasMore && received > 0 && loaded < flight.upTo;
      /** 받은 것을 레벨에 넣는다 */
      const commit = (extra: Partial<LoadedLevel<T>>) => setLevels((prev) => {
        const before = prev[key];
        // 이어받기는 받아 둔 끝에서 시작한 응답만 붙인다 — 같은 배치가 두 번 와도 한 벌만 남는다
        if (offset > 0 && (before?.loaded ?? 0) !== offset) return prev;
        // offset 0 은 그 레벨의 첫 배치다 — 이어붙이면 안 되고 **교체**해야 한다.
        // 펼치기 토글과 단계 펼치기 effect 가 둘 다 `!levels[key]` 로만 막는데
        // `setLevels` 가 비동기라 상태 반영 전에 둘 다 통과할 수 있고, 그러면
        // 같은 노드가 한 벌 더 쌓인다(실측: 2단계 그룹이 제조 ×2 · 수동조정 ×6).
        // 교체로 두면 중복 요청이 나도 멱등이라 경쟁을 따로 막지 않아도 된다.
        // 빈 응답도 그대로 교체한다 — 재조회에서 그룹이 비었는데 옛 행을 남기면 저장 결과가 안 보인다.
        const allNodes = offset === 0 ? nodes : [...(before?.nodes ?? []), ...nodes];
        const allRows = offset === 0 ? rows : [...(before?.rows ?? []), ...rows];
        // 받는 사이 저장됐거나, 앞의 행이 다시 받기를 기다리던 중이거나, 화면이 사라져 다 받지 못했으면 한 번 더 받는다
        const again = dataRevRef.current !== dataRev || (offset > 0 && !!before?.refresh) || (!extra.failed && unfilled());
        return {
          ...prev,
          [key]: {
            nodes: allNodes.length > 0 ? allNodes : undefined,
            rows: allRows.length > 0 ? allRows : undefined,
            loaded, total, hasMore, pending: false,
            ...(again && { refresh: true, refill: Math.max(loaded, flight.upTo) }),
            ...extra,
          },
        };
      });

      try {
        do {
          // 백엔드 `GroupExpansion` — path 깊이로 노드/말단을 가른다.
          const wire = toWireRequest({
            ...startedRequest,
            groupExpansion: { path: [...path], offset: loaded, limit: batchSize },
          }, { aggregations: aggregationRegistryRef.current });
          // 루트와 **같은 키 모양**으로 관리자를 태운다 — 같은 경로 · offset 의 동시 요청이 합쳐지고,
          // 언마운트하면 관리자가 받는 중인 것을 끊는다. 최상위가 새로 온 뒤(freshAfter)에는 앞서 받은 것을 쓰지 않는다
          const fullKey = stableKey([scope, wire]);
          const cached = cache.peek<TableResponse<T>>(fullKey);
          // 조용한 다시 받기는 받아 둔 것이 옛 것이라 하는 일이다 — 최상위보다 늦게 끝난 옛 응답을 새 것으로 보지 않는다
          const fresh = !fetchOptions.silent && cached?.data !== undefined && !cached.promise && cached.updatedAt > freshAfterRef.current
            && Date.now() - cached.updatedAt < staleTime;
          flight.request = fullKey;
          const response = fresh ? cached.data! : await cache.fetch(fullKey, (signal) => queryFn(wire, { signal }));
          if (outdated()) return;

          const levelNodes = response.groups?.nodes ?? [];
          for (const node of levelNodes) {
            nodes.push({
              groupKey: node.group_key,
              groupValue: node.group_value,
              label: resolveLabel(node.group_key, node.group_value),
              transform: transforms?.[node.group_key],
              count: node.count,
              aggregates: toAggregates(node.aggregates),
              path: [...path, { key: node.group_key, value: node.group_value }],
              depth: path.length,
            });
          }
          rows.push(...(response.data ?? []));
          received = levelNodes.length > 0 ? levelNodes.length : (response.data ?? []).length;
          loaded += received;
          // 백엔드는 has_more 를 주지 않는다 — `meta.total_count`(그 레벨의 전체
          // 노드/행 수, 그룹 노드는 `_total` 윈도우 값)로 판정하고, 없으면 배치가 가득 찼는지로 추정한다
          total = response.meta?.total_count ?? undefined;
          hasMore = total != null ? loaded < total : received === batchSize;
        } while (unfilled() && aliveRef.current);
        commit({});
      } catch (error) {
        if (outdated()) return;
        // 화면이 숨으며 끊긴 것은 실패가 아니다 — 다시 보이면(`Activity`) 메우기가 다시 받는다
        if (!aliveRef.current) {
          setLevels(({ [key]: level, ...others }) => (level?.nodes || level?.rows
            ? { ...others, [key]: { ...level, pending: false, refresh: !level.stale, refill: Math.max(level.loaded, flight.upTo) } }
            : others));
          return;
        }
        // 실패는 빈 결과가 아니다 — 받아 둔 것(재조회 실패면 옛 하위)은 그대로 두고 실패만 적는다.
        // 펼침 상태도 유지한다: 접혀 버리면 사용자가 뭘 눌렀는지 잃는다
        // 여러 쪽 가운데 앞의 것은 받았으면 그것까지 보이고, 다시 시도는 거기서 이어 앞의 길이까지 받는다
        if (loaded > offset && !fetchOptions.silent) {
          commit({ refill: flight.upTo, failed: true, error, failedOffset: loaded });
          return;
        }
        setLevels((prev) => ({
          ...prev,
          [key]: {
            // 앞 조건의 행은 남기지 않는다 — 새 조건에 맞지 않는 행이 계속 보인다
            ...(prev[key] && !prev[key].stale ? prev[key] : { loaded: 0, hasMore: false }),
            pending: false,
            // 이어받기가 실패했어도 앞의 행이 저장 앞의 것이면 처음부터 다시 받는다. 첫 쪽의 실패는 다시 시도가 처음부터 받는다
            refresh: offset > 0 && (dataRevRef.current !== dataRev || !!prev[key]?.refresh),
            refill: Math.max(flight.upTo, offset),
            failed: true,
            error,
            failedOffset: offset,
          },
        }));
      } finally {
        inFlightRef.current.delete(flight);
        if (outdated()) wake((n) => n + 1);
      }
    },
    [queryFn, batchSize, resolveLabel, cache, scope, staleTime],
  );

  const toggle = useCallback(
    (path: GroupPath) => {
      const key = pathKey(path);
      // 받아 오기를 setState 업데이터 **밖**에서 한다. 안에 두면 StrictMode 가
      // 업데이터를 두 번 부르면서 같은 경로를 offset 0 으로 두 번 받아 오고,
      // 그 두 응답이 이어붙어 하위 그룹이 한 벌씩 더 쌓인다(실측).
      const willExpand = !expandedKeys.has(key);
      if (willExpand) closedRef.current.delete(key);
      else closedRef.current.set(key, path);
      setExpandedKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
      if (!willExpand) return;
      const level = levels[key];
      // 처음 펼치는 경로면 그때 받아 오고, 실패했던 경로면 다시 펼칠 때 다시 시도한다
      if (!level) void fetchLevel(path, 0);
      else if (level.failed && !level.pending) void fetchLevel(path, level.failedOffset ?? 0, { upTo: level.refill });
    },
    [expandedKeys, levels, fetchLevel],
  );

  const loadMore = useCallback(
    (path: GroupPath) => {
      const key = pathKey(path);
      // 받는 중에 또 누르면 같은 offset 을 한 번 더 받는다 — 상태(`pending`)는 다음 렌더에야 보여 ref 로 막는다
      const flight = [...inFlightRef.current].find((item) => item.key === key && item.epoch === epochRef.current);
      const level = levels[key];
      if (flight) {
        // 저장 뒤 조용히 다시 받는 중이면 그 받기를 한 배치 늘린다
        if (flight.silent && level && !level.pending) {
          flight.upTo = Math.max(flight.upTo, level.loaded + batchSize);
          setLevels((prev) => (prev[key] ? { ...prev, [key]: { ...prev[key], pending: true } } : prev));
        }
        return;
      }
      void fetchLevel(path, level?.loaded ?? 0);
    },
    [levels, fetchLevel, batchSize],
  );

  const retry = useCallback(
    (path: GroupPath) => {
      const key = pathKey(path);
      const level = levels[key];
      if (level?.pending) return;
      setExpandedKeys((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
      void fetchLevel(path, level?.failed ? (level.failedOffset ?? 0) : 0, { upTo: level?.refill });
    },
    [levels, fetchLevel],
  );

  const isGroupFailed = useCallback(
    (path: GroupPath) => {
      const level = levels[pathKey(path)];
      return !!level?.failed && !level.pending;
    },
    [levels],
  );

  const getGroupError = useCallback(
    (path: GroupPath) => {
      const level = levels[pathKey(path)];
      return level?.failed ? level.error : undefined;
    },
    [levels],
  );

  /**
   * 같은 요청으로 최상위 응답이 새로 오면(저장 뒤 무효화, 주기 재조회) 받아 둔 하위도 옛 것이다.
   * 하위는 요청이 바뀔 때만 비우므로 여기서 따로 맞춘다 — 보이는 펼친 경로는 다시 받고(받아 둔 것은
   * 새 것이 올 때까지 그대로 둬서 비었다가 차는 깜빡임이 없다), 접혀 안 보이는 경로의 하위는 버려
   * 다시 펼칠 때 새로 받게 한다. 다시 받기는 levels 만 바꾸고 최상위 응답은 건드리지 않으므로 되돌아 돌지 않는다.
   */
  useEffect(() => {
    if (Object.is(rootVersionRef.current, rootVersion)) return;
    rootVersionRef.current = rootVersion;
    // 0·null 은 아직 응답이 없다(조건이 바뀌어 이전 응답을 잠시 보이는 중 포함)
    if (!enabled || !rootVersion) return;
    freshAfterRef.current = typeof rootVersion === "number" ? rootVersion : Date.now();
    // 받는 중인 하위는 이 최상위보다 앞의 것일 수 있다 — 끝나면 한 번 더 받는다(`commit`)
    dataRevRef.current += 1;

    const keep = new Set<string>();
    const walk = (nodes: Array<GroupTreeNode<T>>) => {
      for (const node of nodes) {
        const key = pathKey(node.path);
        if (!levels[key] || !expandedKeys.has(key)) continue;
        keep.add(key);
        if (node.children) walk(node.children);
      }
    };
    walk(tree);
    setLevels((prev) => {
      const next: Record<string, LoadedLevel<T>> = {};
      for (const [key, level] of Object.entries(prev)) {
        // 받는 중인 것은 끝난 뒤 다시 받는다. 앞 조건의 것(`stale`)은 어차피 다시 받는다
        if (level.pending || level.stale) next[key] = level;
        else if (keep.has(key)) next[key] = { ...level, refresh: true, refill: Math.max(level.loaded, level.failed ? level.refill ?? 0 : 0) };
      }
      return next;
    });
  }, [rootVersion, enabled, tree, levels, expandedKeys]);

  useEffect(() => {
    const depth = baseDepthRef.current ?? initialExpandDepth;
    if (!enabled || rootsPending || depth <= 0) return;
    if (initialExpandDone.current) return;
    if (roots.length === 0) return;
    initialExpandDone.current = true;
    setTargetScope(null);
    setTargetDepth(Math.min(depth, grouping.length));
  }, [enabled, rootsPending, request, initialExpandDepth, roots.length, grouping.length]);

  useEffect(() => {
    if (targetDepth == null || !enabled || rootsPending) return;
    const need = new Set<string>();
    const toFetch: GroupPath[] = [];
    let pending = false;
    const walk = (nodes: Array<GroupTreeNode<T>>) => {
      for (const node of nodes) {
        if (node.depth >= targetDepth) continue;
        if (targetScope && !isPathWithin(node.path, targetScope)) {
          // 범위의 조상이면 그 아래로 내려가기만 한다(이미 보이는 노드라 조상은 펼쳐져 있다). 그 밖은 건드리지 않는다
          if (isPathWithin(targetScope, node.path) && node.children) walk(node.children);
          continue;
        }
        const key = pathKey(node.path);
        if (closedRef.current.has(key)) continue;
        need.add(key);
        const level = levels[key];
        if (!level || (level.stale && !level.pending)) toFetch.push(node.path);
        else if (level.pending) pending = true;
        else if (node.children) walk(node.children);
      }
    };
    walk(tree);
    setExpandedKeys((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const key of need) if (!next.has(key)) { next.add(key); changed = true; }
      return changed ? next : prev;
    });
    if (toFetch.length > 0) {
      // 한 번에 너무 많이 쏘지 않는다 — 받는 중인 것까지 세어 동시 4개, 나머지는 하나가 끝날 때 다음 effect 가 이어 받는다
      for (const path of takeExpansionSlots(toFetch)) void fetchLevel(path, 0, { upTo: levels[pathKey(path)]?.refill });
      return;
    }
    if (!pending) { setTargetDepth(null); setTargetScope(null); }
  }, [targetDepth, targetScope, enabled, rootsPending, tree, levels, fetchLevel, takeExpansionSlots, woken]);

  /**
   * 펼쳐져 있는데 레벨이 없거나 앞 조건의 것인 경로를 받아 온다 — 필터 · 정렬이 바뀌었거나 배치 변경으로
   * 레벨을 비웠을 때, 또는 외부에서 expandedKeys 만 바뀐 경우를 메운다(동시 4개).
   */
  useEffect(() => {
    if (!enabled || rootsPending) return;
    const toFetch: GroupPath[] = [];
    const walk = (nodes: Array<GroupTreeNode<T>>) => {
      for (const node of nodes) {
        if (!expandedKeys.has(pathKey(node.path))) continue;
        const level = levels[pathKey(node.path)];
        if (!level || level.stale || level.refresh) toFetch.push(node.path);
        if (level && !level.stale && node.children) walk(node.children);
      }
    };
    walk(tree);
    for (const path of takeExpansionSlots(toFetch)) {
      const level = levels[pathKey(path)];
      void fetchLevel(path, 0, { upTo: level?.refill, silent: level?.refresh });
    }
    // 새 조건에서 사라진 그룹의 하위는 받을 일이 없다 — 남기면 `rows` 에 앞 조건의 행이 섞인다
    if (toFetch.length === 0 && ![...inFlightRef.current].some((item) => item.epoch === epochRef.current) && Object.values(levels).some((level) => level.stale)) {
      setLevels((prev) => Object.fromEntries(Object.entries(prev).filter(([, level]) => !level.stale)));
    }
  }, [enabled, rootsPending, tree, levels, expandedKeys, fetchLevel, takeExpansionSlots, woken]);

  const isLoading = useMemo(
    () => targetDepth != null || Object.values(levels).some((level) => level.pending || (level.stale && !rootsPending)),
    [targetDepth, levels, rootsPending],
  );

  /** 현재 펼침 깊이 — 그 깊이보다 얕은 노드가 전부 펼쳐져 있는 최대 d */
  const currentDepth = useMemo(() => {
    let depth = 0;
    for (let d = 1; d <= grouping.length; d += 1) {
      let all = true;
      const walk = (nodes: Array<GroupTreeNode<T>>) => {
        for (const node of nodes) {
          if (node.depth >= d) continue;
          if (!expandedKeys.has(pathKey(node.path))) { all = false; return; }
          if (node.children) walk(node.children);
        }
      };
      walk(tree);
      if (!all || tree.length === 0) break;
      depth = d;
    }
    return depth;
  }, [tree, expandedKeys, grouping.length]);

  /** 모든 그룹의 깊이를 새로 정한다 — 하나씩 접은 것은 잊는다 */
  const setBaseDepth = useCallback((depth: number) => {
    baseDepthRef.current = depth;
    closedRef.current = new Map();
  }, []);

  const expand = useMemo(
    (): ExpandState => ({
      isExpanded: (path) => expandedKeys.has(pathKey(path)),
      toggle,
      // 서버 모드의 "모두 펼치기" 는 모든 레벨을 받아 온다 — 배치(기본 100) 단위라 큰 트리는 여러 요청이 나간다
      expandAll: () => { setBaseDepth(grouping.length); setTargetScope(null); setTargetDepth(grouping.length); },
      collapseAll: () => { setBaseDepth(0); setTargetDepth(null); setTargetScope(null); setExpandedKeys(new Set()); },
      expandToDepth: (depth) => {
        setBaseDepth(Math.max(0, depth));
        setTargetScope(null);
        if (depth <= 0) { setTargetDepth(null); setExpandedKeys(new Set()); return; }
        const clamped = Math.min(depth, grouping.length);
        // 더 얕게 접을 때는 그 깊이 이상의 키만 걷어낸다
        setExpandedKeys((prev) => {
          const next = new Set<string>();
          const walk = (nodes: Array<GroupTreeNode<T>>) => {
            for (const node of nodes) {
              if (node.depth >= clamped) continue;
              const key = pathKey(node.path);
              if (prev.has(key)) next.add(key);
              if (node.children) walk(node.children);
            }
          };
          walk(tree);
          return next;
        });
        setTargetDepth(clamped);
      },
      expandNodeToDepth: (path, depth) => {
        const clamped = Math.min(depth, grouping.length);
        // 지금 트리에 없는 하위(접어 둔 그룹의 것)도 앞서 접은 것을 잊는다
        for (const [key, closed] of closedRef.current) if (isPathWithin(closed, path) && closed.length <= clamped) closedRef.current.delete(key);
        // 범위 안에서 목표보다 깊은 키만 걷어내고, 얕은 것은 아래 effect 가 받아 오며 켠다. 범위 밖은 그대로
        setExpandedKeys((prev) => {
          const next = new Set(prev);
          const walk = (nodes: Array<GroupTreeNode<T>>) => {
            for (const node of nodes) {
              if (isPathWithin(node.path, path) && node.depth >= clamped) {
                next.delete(pathKey(node.path));
                closedRef.current.set(pathKey(node.path), node.path);
              }
              if (node.children) walk(node.children);
            }
          };
          walk(tree);
          return next;
        });
        setTargetScope(path);
        setTargetDepth(clamped);
      },
      depth: currentDepth,
      maxDepth: grouping.length,
      canExpand: grouping.length > 0,
      isLoading,
      levels: grouping,
    }),
    [expandedKeys, toggle, tree, grouping, currentDepth, isLoading, setBaseDepth],
  );

  const items = useMemo(
    () => (enabled ? flattenGroups(tree, { expanded: expandedKeys }) : []),
    [enabled, tree, expandedKeys],
  );

  const { rows, staleRows } = useMemo(() => {
    const collected: T[] = [];
    const stale = new Set<T>();
    // 트리에 있는 그룹의 것만 — 받는 사이에 사라진 그룹의 행이 남으면 모두 고르기에 들어간다
    // `tree` 는 이름표까지 담아 `columns` 를 렌더마다 새로 만드는 앱에서 늘 새것이다. 거기에 기대면 `table.rows` 를 보는 effect 가 렌더마다 돈다
    const shown = new Set<string>();
    const walk = (paths: GroupPath[]) => {
      for (const key of paths.map(pathKey)) {
        shown.add(key);
        walk((levels[key]?.nodes ?? []).map((node) => node.path));
      }
    };
    if (enabled) walk((headers?.nodes ?? []).map((node) => [rootStep(node, grouping)]));
    for (const [key, level] of Object.entries(levels)) {
      if (!level.rows || !shown.has(key)) continue;
      collected.push(...level.rows);
      if (level.stale && !rootsPending) for (const row of level.rows) stale.add(row);
    }
    return { rows: collected, staleRows: stale };
  }, [enabled, headers, grouping, levels, rootsPending]);

  return { tree, items, rows, staleRows, expand, loadMore, isGroupFailed, getGroupError, retry, enabled };
}
