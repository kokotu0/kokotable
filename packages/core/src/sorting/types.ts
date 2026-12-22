/** 정렬 항목 하나 — 열 id 와 방향(`desc`). 가상 · 통합 열은 `key` 에 실제 서버 필드를 싣는다 */
export interface SortEntry {
  /** 정렬 대상 열 ID. */
  id: string;
  /** 내림차순 여부. */
  desc: boolean;
  /** 가상/통합 컬럼이 실제로 정렬할 서버 필드 */
  key?: string;
}

/**
 * 정렬 — **구역이 아니라 계약이다.**
 *
 * 테이블에서는 정렬 UI 가 헤더에 붙으므로 콘텐츠 구역 안에 그려진다. 그렇다고
 * `ContentSource` 에 넣으면 안 된다. 두 축이 독립이기 때문이다:
 * 카드 그리드는 콘텐츠는 있는데 정렬 UI 가 없고, "정렬: 금액↓" 단독 드롭다운은
 * 정렬은 있는데 콘텐츠가 없다. 필터를 콘텐츠에서 뺀 것과 같은 이유다.
 */
export interface SortSource {
  /** 여러 열로 정렬할 수 있는지 여부. false 면 `toggleSort` 의 `multi` 를 무시한다. @default true */
  multi?: boolean;
  /** 현재 정렬 조건을 반환한다. */
  getSort(): SortEntry[];
  /** 이 컬럼의 정렬 상태. 정렬 중이 아니면 null */
  getColumnSort(columnId: string): ColumnSortState | null;
  /** 지정한 열의 정렬 방향을 순환한다. */
  toggleSort(columnId: string, options?: ToggleSortOptions): void;
  /** columnId 를 주면 그 컬럼만, 안 주면 전체 해제 */
  clearSort(columnId?: string): void;
}

/** 열 하나의 정렬 상태 — 방향(`desc`)과 다중 정렬에서의 순서(`index`)다. */
export interface ColumnSortState {
  /** true이면 내림차순, false이면 오름차순. */
  desc: boolean;
  /** 다중 정렬에서의 순서 (0부터) */
  index: number;
}

/** `SortSource.toggleSort` 의 옵션 — 방향 고정(`desc`)과 다중 정렬(`multi`)을 정한다. */
export interface ToggleSortOptions {
  /** 명시하면 그 방향으로 고정, 없으면 asc -> desc -> 해제 순환 */
  desc?: boolean;
  /** 기존 정렬을 유지한 채 추가한다. 이미 정렬 중인 열이면 순서를 지키고 방향만 바꾼다 */
  multi?: boolean;
}
