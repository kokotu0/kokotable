import { useCallback, useMemo, useState } from "react";
import type { GroupingTransforms } from "./transforms";
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../types/column";
import type { ExpandState, FlatItem, GroupTreeNode, GroupPath } from "./grouping";
import { isPathWithin, pathKey } from "./grouping";
import type { AggregationDef, AggregationSpec } from "./aggregate";
import type { Registry } from "../registry";
import type { SortEntry } from "../contract";
import {
  allGroupPaths, flattenGroups, groupDepth, groupRows, pathsToDepth,
} from "./groupRows";

/** `useGrouping` 의 옵션이다 — 묶을 행·그룹 컬럼·집계 명세·정렬과 처음 펼침 여부를 정한다. */
export interface UseGroupingOptions<T extends RowData> {
  /** 처리할 원본 행 목록. */
  rows: T[];
  /** 표의 열 정의 목록. */
  columns?: TableColumnDefs<T>;
  /** 상위 → 하위 순서의 그룹 컬럼. 비어 있으면 그룹핑을 하지 않는다 */
  grouping: string[];
  /** 열 ID별 집계 함수 명세. */
  aggregation?: AggregationSpec;
  /** 집계 레지스트리 — 미지정 시 전역 `aggregations`. mui 는 `useAggregations()`(Provider) 결과를 넘긴다 */
  aggregations?: Registry<AggregationDef>;
  /** 그룹 열 ID와 값으로 표시 이름을 구한다. */
  labelOf?: (columnId: string, value: unknown) => string | undefined;
  /** 요청의 정렬 — 그룹 열을 내림차순 정렬하면 그 레벨의 그룹도 내림차순 */
  sorting?: SortEntry[];
  /** 점유율 집계의 분모 — 쪽으로 자른 행을 묶을 때 거른 전체 건수. 미지정 시 `rows.length` */
  totalCount?: number;
  /** 열 id → 묶는 단위 (요청 `groupingTransforms`) */
  transforms?: GroupingTransforms;
  /** 마운트 시 전부 펼침 */
  initialExpanded?: boolean;
  /** 마운트 시 이 깊이까지 펼침(1 = 맨 위 묶음만) — 주면 `initialExpanded` 보다 우선한다. 서버 묶기와 같은 뜻 */
  initialExpandDepth?: number;
  /** 평탄화 결과에 말단 데이터 행을 포함할지 여부.
   * @default true
   */
  includeLeaves?: boolean;
  /**
   * 펼친 그룹에 한 번에 보일 하위(하위 그룹이나 행) 수 — 넘으면 "더 보기"로 이만큼씩 더 보인다.
   * 서버 그룹핑의 배치와 같은 뜻이다. 미지정이면 모두 보인다
   */
  batchSize?: number;
}

/** `useGrouping` 이 돌려주는 클라이언트 그룹핑 결과다 — 그룹 트리, 화면 순서로 편 항목, 펼침 상태를 담는다. */
export interface GroupingResult<T extends RowData> {
  /** 그룹 트리 — 그룹핑이 꺼져 있으면 빈 배열 */
  tree: Array<GroupTreeNode<T>>;
  /** 화면 순서대로 평탄화된 항목 */
  items: Array<FlatItem<T>>;
  /** 그룹 펼침 상태와 단계별 펼침 API. */
  expand: ExpandState;
  /** 기능을 사용할지 여부. */
  readonly enabled: boolean;
  /** "더 보기" — 그 그룹에 `batchSize` 만큼 더 보인다 */
  loadMore: (path: GroupPath) => void;
}

/**
 * 클라이언트 그룹핑 — 이미 필터·정렬이 끝난 행을 트리로 묶는다.
 *
 * 서버 그룹핑(`groupExpansion` — 최상위 `path: []` / 경로 확장)과 결과 모양을 맞춰 두었기
 * 때문에, 나중에 서버 모드를 붙여도 렌더러는 그대로 쓸 수 있다.
 */
export function useGrouping<T extends RowData>(
  options: UseGroupingOptions<T>,
): GroupingResult<T> {
  const {
    rows, columns, grouping, aggregation, aggregations, labelOf, sorting, totalCount, transforms,
    initialExpanded = false, initialExpandDepth, includeLeaves = true, batchSize,
  } = options;

  const enabled = grouping.length > 0;

  const tree = useMemo(
    () => (enabled ? groupRows(rows, { grouping, columns, aggregation, aggregations, labelOf, sorting, totalCount, transforms }) : []),
    [enabled, rows, grouping, columns, aggregation, aggregations, labelOf, sorting, totalCount, transforms],
  );

  const maxDepth = useMemo(() => groupDepth(tree), [tree]);

  // 초기 펼침은 트리가 처음 생길 때 한 번만 반영한다 — 매 렌더 계산하면
  // 사용자가 접은 그룹이 데이터 갱신마다 다시 펼쳐진다.
  const [expandedKeys, setExpandedKeys] = useState<Set<string> | null>(null);
  const resolvedExpanded = useMemo(() => {
    if (expandedKeys !== null) return expandedKeys;
    if (initialExpandDepth !== undefined) return new Set(pathsToDepth(tree, initialExpandDepth));
    return initialExpanded ? new Set(allGroupPaths(tree)) : new Set<string>();
  }, [expandedKeys, initialExpanded, initialExpandDepth, tree]);

  const currentDepth = useMemo(() => {
    if (resolvedExpanded.size === 0) return 0;
    for (let depth = maxDepth; depth >= 1; depth -= 1) {
      const needed = pathsToDepth(tree, depth);
      if (needed.every((key) => resolvedExpanded.has(key))) return depth;
    }
    return 0;
  }, [resolvedExpanded, tree, maxDepth]);

  const toggle = useCallback((path: GroupPath) => {
    const key = pathKey(path);
    setExpandedKeys((prev) => {
      // 아직 누른 적 없으면 처음 상태(모두 펼침일 수 있음)에서 시작한다 — 빈 목록에서 시작하면 누른 하나만 남고 다 접힌다
      const next = new Set(prev ?? resolvedExpanded);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, [resolvedExpanded]);

  const expandToDepth = useCallback(
    (depth: number) => setExpandedKeys(new Set(pathsToDepth(tree, depth))),
    [tree],
  );

  const expandNodeToDepth = useCallback(
    (path: GroupPath, depth: number) => setExpandedKeys((prev) => {
      const current = prev ?? resolvedExpanded;
      const next = new Set<string>();
      // 범위 밖은 그대로, 범위 안은 목표 깊이까지만 다시 깐다
      for (const key of current) next.add(key);
      const walk = (nodes: Array<GroupTreeNode<T>>) => {
        for (const node of nodes) {
          const within = isPathWithin(node.path, path);
          if (!within && !isPathWithin(path, node.path)) continue;
          if (within) {
            const key = pathKey(node.path);
            if (node.depth < depth) next.add(key);
            else next.delete(key);
          }
          if (node.children) walk(node.children);
        }
      };
      walk(tree);
      return next;
    }),
    [tree, resolvedExpanded],
  );

  const expand = useMemo(
    (): ExpandState => ({
      isExpanded: (path) => resolvedExpanded.has(pathKey(path)),
      toggle,
      expandAll: () => setExpandedKeys(new Set(allGroupPaths(tree))),
      collapseAll: () => setExpandedKeys(new Set()),
      expandToDepth,
      expandNodeToDepth,
      depth: currentDepth,
      maxDepth,
      canExpand: maxDepth > 0,
      levels: grouping,
    }),
    [resolvedExpanded, toggle, tree, expandToDepth, expandNodeToDepth, currentDepth, maxDepth, grouping],
  );

  // 그룹마다 "더 보기"로 늘린 수 — 배치 크기가 바뀌면 처음 한 배치로 돌아간다(서버 그룹핑과 같다)
  const [more, setMore] = useState<{ size?: number; shown: Record<string, number> }>({ size: batchSize, shown: {} });
  const shown = more.size === batchSize ? more.shown : {};
  const loadMore = useCallback((path: GroupPath) => {
    if (!batchSize) return;
    const key = pathKey(path);
    setMore((prev) => {
      const base = prev.size === batchSize ? prev.shown : {};
      return { size: batchSize, shown: { ...base, [key]: (base[key] ?? batchSize) + batchSize } };
    });
  }, [batchSize]);

  const items = useMemo(
    () => (enabled ? flattenGroups(tree, {
      expanded: resolvedExpanded, includeLeaves,
      limitOf: batchSize ? (key) => shown[key] ?? batchSize : undefined,
    }) : []),
    [enabled, tree, resolvedExpanded, includeLeaves, batchSize, shown],
  );

  return { tree, items, expand, enabled, loadMore };
}
