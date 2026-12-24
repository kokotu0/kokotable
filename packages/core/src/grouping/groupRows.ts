import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../types/column";
import type { FlatItem, GroupTreeNode, GroupPath } from "./grouping";
import { pathKey } from "./grouping";
import { columnKey } from "../columnFilters/deriveOperators";
import { createLabelResolver, type LabelResolver } from "../columns/labels";
import { createRowValueReader, type RowValueReader } from "../client/rowValue";
import { aggregateRows, type AggregationDef, type AggregationSpec } from "./aggregate";
import type { Registry } from "../registry";
import { getValue } from "../utils/getValue";
import { compareValues } from "../utils/compare";
import type { Pagination, SortEntry } from "../contract";
import { paginateRows } from "../pagination/paginateRows";
import {
  applyGroupingTransform, isGroupingTransform, groupingTransformLabel, type GroupingTransforms,
} from "./transforms";

/** `groupRows` 의 인자 — 그룹 컬럼 순서 · 컬럼 정의 · 집계 명세 · 라벨 해석기 · 정렬 · 점유율 분모를 담는다. */
export interface GroupOptions<T extends RowData> {
  /** 상위 → 하위 순서의 그룹 컬럼 */
  grouping: string[];
  /** 표의 열 정의 목록. */
  columns?: TableColumnDefs<T>;
  /** 열 ID별 집계 함수 명세. */
  aggregation?: AggregationSpec;
  /** 그룹 값 → 라벨. 미지정 시 컬럼의 `selectOptions` 에서 찾는다 */
  labelOf?: LabelResolver;
  /** 집계 레지스트리 — 미지정 시 전역 `aggregations` (Provider 로 등록한 것은 여기로 넘긴다) */
  aggregations?: Registry<AggregationDef>;
  /** 요청의 정렬 — 그룹 열이 여기서 내림차순이면 그 레벨의 그룹도 내림차순이다 */
  sorting?: SortEntry[];
  /** 점유율 같은 집계의 분모 — 미지정 시 `rows.length`. 쪽으로 자른 행을 묶을 때 거른 전체 건수를 넘긴다 */
  totalCount?: number;
  /** 열 id → 묶는 단위. 그 열은 변환한 값으로 묶인다(요청 `groupingTransforms` 와 같다) */
  transforms?: GroupingTransforms;
}

/**
 * 묶는 단위를 씌운 값 읽기 — 단위가 없는 열은 원래 값 그대로다.
 */
function withTransforms(
  read: RowValueReader, transforms: GroupingTransforms | undefined,
): RowValueReader {
  if (!transforms || Object.keys(transforms).length === 0) return read;
  for (const transform of Object.values(transforms)) {
    if (!isGroupingTransform(transform)) throw new Error("지원하지 않는 그룹 단위입니다.");
  }
  return (row, key) => {
    const transform = transforms[key];
    return transform ? applyGroupingTransform(read(row, key), transform) : read(row, key);
  };
}

/** 그룹 열의 정렬 방향 — 서버 `_extract_group_sort_info` 와 같이 정렬 항목의 `id` 로 찾는다 */
function groupSortDesc(key: string, sorting: SortEntry[] | undefined): boolean {
  return sorting?.find((entry) => entry.id === key)?.desc === true;
}

/**
 * 그룹 노드 집계가 늘 건너뛰는 열 — 식별자·soft delete 플래그.
 * 서버 `AggMixin` 의 `AGGREGATION_SKIPPED_KEYS` 와 같은 목록이다.
 */
const AGGREGATION_SKIPPED_KEYS: ReadonlySet<string> = new Set(["idx", "deleted"]);

/**
 * 한 단계의 그룹 노드가 쓸 집계 명세 — **그 단계에서 묶은 열 자신**과 `idx`·`deleted` 를 뺀다.
 *
 * 묶은 열은 그룹 행에서 집계가 아니라 그룹 값을 보인다. 서버도 그 단계의 그룹 열만 빼고
 * (`_build_aggregate_expressions(subquery, {next_label})`) 윗 단계의 그룹 열은 집계한다 — 같이 둔다.
 */
function levelAggregation(spec: AggregationSpec, groupKey: string): AggregationSpec {
  const result: AggregationSpec = {};
  for (const [columnId, fns] of Object.entries(spec)) {
    if (columnId === groupKey || AGGREGATION_SKIPPED_KEYS.has(columnId)) continue;
    result[columnId] = fns;
  }
  return result;
}

/** 그룹 값 비교 — 빈 값은 방향과 상관없이 맨 뒤(행 정렬 `applySorting` 과 같은 규칙) */
function compareGroupValues(a: unknown, b: unknown, desc: boolean): number {
  const aNull = a === null || a === undefined;
  const bNull = b === null || b === undefined;
  if (aNull || bNull) return aNull && bNull ? 0 : aNull ? 1 : -1;
  const cmp = compareValues(a, b);
  return desc ? -cmp : cmp;
}

// 페이지와 트리는 같은 문자열 키로 묶고, 맨 처음 본 원래 값과 행 순서를 유지한다. 빈 값(null · undefined · "")은 null 하나로 모은다.
function groupBuckets<T>(rows: T[], key: string, read: RowValueReader) {
  const buckets = new Map<string | null, { value: unknown; rows: T[] }>();
  for (const row of rows) {
    const raw = read(row, key);
    const value = raw === undefined || raw === "" ? null : raw;
    const bucketKey = value === null ? null : String(value);
    const bucket = buckets.get(bucketKey);
    if (bucket) bucket.rows.push(row);
    else buckets.set(bucketKey, { value, rows: [row] });
  }
  return buckets.values();
}

/**
 * 행을 그룹 트리로 묶는다.
 *
 * 그룹 순서는 그 그룹 열의 정렬 방향을 따르고(정렬이 없으면 오름차순), NULL 은 늘 뒤로 간다 —
 * 서버 그룹 쿼리와 같은 규칙이라 두 모드가 같은 순서로 보인다.
 *
 * 노드의 `aggregates` 에는 그 단계에서 묶은 열과 `idx`·`deleted` 가 없다 — 그룹 행의 그 열 칸은
 * 집계가 아니라 그룹 값이다(서버 `AggMixin` 과 같은 규칙). 윗 단계에서 묶은 열은 하위 노드에서 집계된다.
 *
 * @param rows - 처리할 원본 행 목록.
 */
export function groupRows<T extends RowData>(
  rows: T[],
  options: GroupOptions<T>,
): Array<GroupTreeNode<T>> {
  const { grouping, aggregation, aggregations: registry, sorting } = options;
  if (grouping.length === 0) return [];
  const resolveLabel = createLabelResolver(options.columns, options.labelOf);
  // 계산 열(accessorFn)로 묶고 집계해도 셀과 같은 값을 쓴다
  const readValue = createRowValueReader(options.columns);
  // 그룹 키만 단위를 씌운다 — 집계는 원래 값으로 한다
  const read = withTransforms(readValue, options.transforms);
  const transforms = options.transforms;
  const totalCount = options.totalCount ?? rows.length;
  // 값이 "" 인 선택지("미지정" 등)의 이름은 빈 값 그룹의 이름이 된다
  const labelOf = (key: string, value: unknown) => resolveLabel(key, value) ?? (value === null ? resolveLabel(key, "") : undefined);

  const build = (subset: T[], depth: number, parentPath: GroupPath): Array<GroupTreeNode<T>> => {
    const key = grouping[depth]!;
    const spec = aggregation ? levelAggregation(aggregation, key) : undefined;
    const nodes: Array<GroupTreeNode<T>> = [];
    for (const bucket of groupBuckets(subset, key, read)) {
      const path: GroupPath = [...parentPath, { key, value: bucket.value }];
      const isLast = depth === grouping.length - 1;
      nodes.push({
        groupKey: key,
        groupValue: bucket.value,
        label: (transforms?.[key] && groupingTransformLabel(bucket.value, transforms[key]!)) || labelOf(key, bucket.value),
        transform: transforms?.[key],
        count: bucket.rows.length,
        aggregates: spec ? aggregateRows(bucket.rows, spec, { totalCount }, registry, readValue) : undefined,
        children: isLast ? undefined : build(bucket.rows, depth + 1, path),
        rows: isLast ? bucket.rows : undefined,
        path,
        depth,
      });
    }

    const desc = groupSortDesc(key, sorting);
    nodes.sort((a, b) => compareGroupValues(a.groupValue, b.groupValue, desc));
    return nodes;
  };

  return build(rows, 0, []);
}

export interface TopGroupPage<T> {
  /** 이 쪽에 든 맨 위 그룹들의 행 — 그룹마다 통째로 들어 있어 묶으면 건수·집계가 전체 기준이다 */
  rows: T[];
  /** 맨 위 그룹의 수 — 묶었을 때 쪽 바의 전체 수 */
  groupCount: number;
}

/**
 * 묶었을 때의 쪽 — 서버처럼 **맨 위 그룹**을 쪽 크기만큼 자른다.
 *
 * 행을 먼저 쪽으로 자르고 묶으면 그룹이 쪽 경계에서 갈라져, 쪽마다 그룹 수·집계가 달라진다.
 * 그룹 순서는 `groupRows` 와 같은 규칙이다.
 */
export function paginateTopGroups<T extends RowData>(
  rows: T[],
  key: string,
  options: {
    sorting?: SortEntry[]; pagination?: Pagination; read?: RowValueReader; transforms?: GroupingTransforms;
  } = {},
): TopGroupPage<T> {
  const read = withTransforms(options.read ?? getValue, options.transforms);
  const buckets = groupBuckets(rows, key, read);
  const desc = groupSortDesc(key, options.sorting);
  const ordered = [...buckets].sort((a, b) => compareGroupValues(a.value, b.value, desc));
  const page = paginateRows(ordered, options.pagination);
  return { rows: page.length === ordered.length ? rows : page.flatMap((bucket) => bucket.rows), groupCount: ordered.length };
}

/** 트리의 최대 깊이 (그룹 레벨 수)
 * @param nodes - 그룹 트리의 노드 목록.
 */
export function groupDepth<T>(nodes: Array<GroupTreeNode<T>>): number {
  let max = 0;
  const walk = (list: Array<GroupTreeNode<T>>, depth: number) => {
    if (list.length === 0) return;
    max = Math.max(max, depth + 1);
    for (const node of list) if (node.children) walk(node.children, depth + 1);
  };
  walk(nodes, 0);
  return max;
}

/** `flattenGroups` 의 인자 — 펼친 그룹 경로 키와 말단 행까지 그릴지(`includeLeaves`, 기본 true)를 정한다. */
export interface FlattenOptions {
  /** 펼쳐진 경로 키 집합 */
  expanded: Set<string>;
  /** 말단 행까지 그릴지 — 그룹 헤더만 필요한 화면은 false */
  includeLeaves?: boolean;
  /**
   * 클라이언트 그룹핑의 "더 보기" — 경로 키별로 보일 하위 수를 돌려준다. 그보다 많으면 잘라 내고 "더 보기" 행을 둔다.
   * 서버 그룹핑은 받은 만큼만 들고 있으므로 쓰지 않는다
   */
  limitOf?: (key: string) => number | undefined;
}

/**
 * 트리를 화면 순서대로 평탄화한다. 접힌 그룹의 하위는 건너뛴다.
 * 가상화 리스트가 그대로 소비할 수 있는 형태다.
 *
 * @param nodes - 그룹 트리의 노드 목록.
 */
export function flattenGroups<T extends RowData>(
  nodes: Array<GroupTreeNode<T>>,
  options: FlattenOptions,
): Array<FlatItem<T>> {
  const { expanded, includeLeaves = true, limitOf } = options;
  const items: Array<FlatItem<T>> = [];
  let leafIndex = 0;

  const walk = (list: Array<GroupTreeNode<T>>, depth: number, parentIndex?: number) => {
    for (const node of list) {
      const index = items.length;
      items.push({ type: "group", node, depth, index, parentIndex });
      if (!expanded.has(pathKey(node.path))) continue;

      if (node.isPending && !node.children && !node.rows) {
        // 받아 오는 중 — 스켈레톤 자리(예상 건수는 count 를 넘지 않게 3줄)
        items.push({ type: "pending", path: node.path, depth: depth + 1, index: items.length, parentIndex: index, count: Math.max(1, Math.min(3, node.count)) });
        continue;
      }
      const limit = limitOf?.(pathKey(node.path));
      const all = node.children?.length ?? node.rows?.length ?? 0;
      const shown = limit === undefined ? all : Math.min(limit, all);
      if (node.children) {
        walk(node.children.slice(0, shown), depth + 1, index);
      } else if (includeLeaves && node.rows) {
        for (const row of node.rows.slice(0, shown)) {
          items.push({
            type: "leaf",
            row,
            depth: depth + 1,
            index: items.length,
            parentIndex: index,
            leafIndex: leafIndex++,
          });
        }
      }

      // 서버 그룹핑: 받다가 실패했으면 '더 보기' 대신 오류 줄 — 빈 그룹으로 보이면 실패를 모른다
      if (node.isFailed && !node.isPending) {
        items.push({ type: "failed", path: node.path, depth: depth + 1, index: items.length, parentIndex: index });
        continue;
      }

      // 클라이언트 그룹핑: 잘라 낸 하위가 남았으면 "더 보기" 행을 둔다
      if (shown < all && (node.children || includeLeaves)) {
        items.push({ type: "loadMore", path: node.path, depth: depth + 1, index: items.length, parentIndex: index, loaded: shown, total: all, isPending: false });
        continue;
      }

      // 서버 그룹핑: 아직 못 받은 하위가 남아 있으면 "더 보기" 행을 둔다
      if (node.hasMore) {
        items.push({
          type: "loadMore",
          path: node.path,
          depth: depth + 1,
          index: items.length,
          parentIndex: index,
          loaded: node.loadedCount ?? (node.children?.length ?? node.rows?.length ?? 0),
          total: node.totalCount,
          isPending: node.isPending,
        });
      }
    }
  };

  walk(nodes, 0);
  return items;
}

/** 트리 전체의 경로 키 — expandAll 용
 * @param nodes - 그룹 트리의 노드 목록.
 */
export function allGroupPaths<T>(nodes: Array<GroupTreeNode<T>>): string[] {
  const keys: string[] = [];
  const walk = (list: Array<GroupTreeNode<T>>) => {
    for (const node of list) {
      keys.push(pathKey(node.path));
      if (node.children) walk(node.children);
    }
  };
  walk(nodes);
  return keys;
}

/** 특정 깊이까지의 경로 키 — 단계 펼치기 용
 * @param nodes - 그룹 트리의 노드 목록.
 * @param depth - 0부터 시작하는 그룹 깊이.
 */
export function pathsToDepth<T>(nodes: Array<GroupTreeNode<T>>, depth: number): string[] {
  const keys: string[] = [];
  const walk = (list: Array<GroupTreeNode<T>>, current: number) => {
    if (current >= depth) return;
    for (const node of list) {
      keys.push(pathKey(node.path));
      if (node.children) walk(node.children, current + 1);
    }
  };
  walk(nodes, 0);
  return keys;
}
