import type { AggregateResult } from "./aggregate";
import type { GroupingTransform } from "./transforms";

/** 그룹 경로 — `[{ key: "department", value: "영업부" }, ...]` */
export type GroupPath = Array<{ key: string; value: unknown }>;

/**
 * 그룹 트리 노드 — **클라이언트 트리**다.
 * 서버 응답의 `GroupNode`(`grouping/contract.ts`)는 평평한 한 레벨 요약이라 다른 타입이다.
 */
export interface GroupTreeNode<T> {
  /** 이 노드를 만든 컬럼 */
  groupKey: string;
  /** 이 그룹을 구분하는 원본 값. */
  groupValue: unknown;
  /** 표시용 라벨 (선택지가 있는 컬럼) */
  label?: string;
  /** 이 단계의 묶는 단위 — 화면이 구간 이름("2026년 11월")을 고른 언어로 바꿀 때 읽는다 */
  transform?: GroupingTransform;
  /** 하위 말단 행 총 개수 */
  count: number;
  /** 이 그룹의 열별 집계 결과. */
  aggregates?: AggregateResult;
  /** 하위 그룹 (마지막 레벨이면 없음) */
  children?: Array<GroupTreeNode<T>>;
  /** 마지막 레벨의 말단 행 */
  rows?: T[];
  /** 루트부터 이 노드까지의 경로 */
  path: GroupPath;
  /** 0부터 시작하는 그룹 깊이. */
  depth: number;

  // ── 서버 그룹핑 전용 ──
  /** 하위를 더 받을 수 있는가. 클라이언트 그룹핑에서는 항상 undefined */
  hasMore?: boolean;
  /** 지금까지 받은 하위 개수 */
  loadedCount?: number;
  /** 하위 전체 개수 (서버 meta.total_count) */
  totalCount?: number;
  /** 이 경로의 하위를 받는 중인가 — 행 단위 로딩 표시 */
  isPending?: boolean;
  /** 이 경로의 하위를 받다가 실패했는가 — 펼쳤으면 그룹 아래에 오류 줄과 다시 시도가 나온다 */
  isFailed?: boolean;
}

/**
 * 가상화용 평탄화 항목.
 *
 * `parentIndex` 는 직전 조상 그룹의 평탄 인덱스다 — sticky 헤더가 조상을
 * 역추적할 때 O(depth) 로 끝내기 위해 평탄화 시점에 기록한다.
 */
export type FlatItem<T> =
  | { type: "group"; node: GroupTreeNode<T>; depth: number; index: number; parentIndex?: number }
  | { type: "leaf"; row: T; depth: number; index: number; parentIndex?: number; leafIndex: number }
  /** 서버 그룹핑의 "더 보기" 행 — 하위를 페이지 단위로 받아 온다 */
  | {
      type: "loadMore"; path: GroupPath; depth: number; index: number;
      parentIndex?: number; loaded: number; total?: number; isPending?: boolean;
    }
  /** 펼쳤는데 하위를 아직 받아 오는 중 — 렌더러가 스켈레톤 행을 그린다 */
  | { type: "pending"; path: GroupPath; depth: number; index: number; parentIndex?: number; count: number }
  /** 서버 그룹핑에서 하위를 받지 못함 — 렌더러가 오류 문구와 '다시 시도'(`TableBundleGrouping.retry`)를 그린다 */
  | { type: "failed"; path: GroupPath; depth: number; index: number; parentIndex?: number };

/** 경로 값 하나의 글자 — 값 안의 `/` · `\` 와 글자 "null" 에는 앞에 `\` 를 붙여, 단계 구분이나 빈 값과 겹치지 않게 한다 */
export function pathValueText(value: unknown): string {
  if (value === null || value === undefined) return "null";
  const text = String(value).replace(/[\\/]/g, "\\$&");
  return text === "null" ? "\\null" : text;
}

/** 경로를 문자열 키로 — 확장 상태의 Set 키. 열 id 안의 `=` 도 가려, 묶는 열을 바꿔도 다른 그룹의 키와 겹치지 않는다 */
export function pathKey(path: GroupPath): string {
  return path.map((step) => `${step.key.replace(/[\\/=]/g, "\\$&")}=${pathValueText(step.value)}`).join("/");
}

/**
 * `path` 가 `scope` 노드 자신이거나 그 아래인가 — 노드 범위 단계 펼치기(`expandNodeToDepth`)가 쓴다.
 * 비교는 `pathKey` 와 같은 규칙이다.
 */
export function isPathWithin(path: GroupPath, scope: GroupPath): boolean {
  if (path.length < scope.length) return false;
  return scope.every((step, index) =>
    step.key === path[index]!.key && pathValueText(step.value) === pathValueText(path[index]!.value));
}

/**
 * 그룹 펼침 상태와 조작 — 경로별 펼침 여부, 토글, 모두 펼치기 · 접기, 깊이까지 펼치기를 준다.
 * `useGrouping` · `useServerGrouping` 의 `expand` 이며, 렌더러가 그룹 줄과 단계 펼치기 버튼에서 쓴다.
 */
export interface ExpandState {
  /** 경로에 해당하는 그룹이 펼쳐졌는지 확인한다. */
  isExpanded(path: GroupPath): boolean;
  /** 해당 그룹의 펼침 상태를 반전한다. */
  toggle(path: GroupPath): void;
  /** 모든 그룹을 펼친다. */
  expandAll(): void;
  /** 모든 그룹을 접는다. */
  collapseAll(): void;
  /** 지정 깊이까지만 펼친다 (0 = 전부 접기) */
  expandToDepth(depth: number): void;
  /**
   * **그 노드 아래만** 지정 깊이까지 펼친다 — 그룹 줄 행 메뉴 "N단계까지 펼치기 / 하위 펼치기".
   * `depth` 는 `expandToDepth` 와 같은 절대 깊이다: 노드 자신과 그 아래에서 `node.depth < depth` 인 그룹은 펼치고,
   * 그 아래 더 깊은 것은 접는다. 범위 밖 그룹의 펼침은 건드리지 않는다.
   * 선택 항목이라 직접 만든 `ExpandState` 는 없어도 된다 — 없으면 행 메뉴에 그 항목이 안 나온다.
   */
  expandNodeToDepth?(path: GroupPath, depth: number): void;
  /** 현재 펼침 깊이 — 단계 펼치기 버튼이 다음 단계를 계산할 때 쓴다 */
  readonly depth: number;
  /** 그룹을 펼칠 수 있는 최대 단계 수. */
  readonly maxDepth: number;
  /**
   * 단계마다 묶는 키(상위 → 하위) — 통합 열(`cascade`)을 단계별로 묶으면 단계 필드로 편 키라 화면의 그룹 기준보다 길다.
   * 행 메뉴 "N단계까지 펼치기" 와 단계 펼치기 메뉴가 이 길이로 단계를 센다. 없으면 화면의 그룹 기준으로 센다.
   */
  readonly levels?: readonly string[];
  /** 그룹 펼침 조작을 사용할 수 있는지 여부. */
  readonly canExpand: boolean;
  /** 하위를 받아 오는 중인 경로가 있는가 (서버 그룹핑) — 단계 펼치기 아이콘이 스피너를 보인다 */
  readonly isLoading?: boolean;
}
