import type { RefetchReason } from "./data";
import type { FilterField } from "../columnFilters/filter";

/**
 * 화면은 세 구역으로 나뉜다 — **필터 / 콘텐츠 / 페이지네이션**.
 *
 * 각 구역은 테이블 인스턴스가 아니라 **자기가 필요한 최소 계약**에만 의존한다.
 * 테이블은 그 계약의 구현 하나일 뿐이라(`*FromTable` 어댑터), 세 구역 모두
 * `table` 을 받을 수도 있고 `search`/`data` 를 받을 수도 있다.
 *
 * 그래서 이런 조합이 전부 성립한다:
 *
 * - 필터 + 테이블 본문 + 페이지네이션 (기존 화면)
 * - 필터 + **카드 그리드** + 페이지네이션 (테이블 인스턴스 없음)
 * - 필터만, 콘텐츠만, 페이지네이션만
 *
 * 세 계약 모두 값이 아니라 **메서드**를 노출한다. 테이블 인스턴스는 in-place 로
 * 변이되므로 스냅샷을 들고 있으면 갱신을 놓치기 때문이다.
 */

/** 필터 구역 */
export interface FilterSource {
  /** 입력에 표시할 필터 필드 목록을 반환한다. */
  getFilterFields(): FilterField[];
}

/** 콘텐츠 구역 — 테이블 본문이든 카드 그리드든 차트든 이것만 있으면 그린다 */
export interface ContentSource<T> {
  /** 현재 화면에 표시할 원본 행 목록을 반환한다. */
  getRows(): T[];
  /** 조회·오류·빈 결과 상태를 반환한다. */
  getStatus(): ContentStatus;
  /** 현재 조건으로 데이터를 다시 불러온다. */
  refetch(): void;
}

/** 콘텐츠 구역의 상태 — 불러오는 중 · 첫 로드 · 오류 · 0건 여부와 재조회 이유를 담는다. */
export interface ContentStatus {
  /** 조회가 진행 중인지 여부. */
  isLoading: boolean;
  /** 첫 로드인가 — 이후 refetch 는 기존 행을 유지한 채 갱신된다 */
  isInitialLoading: boolean;
  /** 재조회 이유(`TableData.refetchReason`) — 없으면 콘텐츠 구역은 조건 변경 재조회로 본다 */
  refetchReason?: RefetchReason;
  /** 조회가 실패했는지 여부. */
  isError: boolean;
  /** 실패 원인을 담은 오류. */
  error?: Error;
  /** 필터를 걸어 0건인가, 애초에 데이터가 없는가 */
  isEmpty: boolean;
}

export type { SortSource, ToggleSortOptions, ColumnSortState } from "../sorting/types";

/** 페이지네이션 구역 */
export interface PaginationSource {
  /** 현재 쪽과 전체 행 수를 반환한다. */
  getPagination(): PaginationInfo;
  /** 0부터 시작하는 쪽 번호를 바꾼다. */
  setPageIndex(pageIndex: number): void;
  /** 쪽당 행 수를 바꾼다. */
  setPageSize(pageSize: number): void;
}

/** 페이지 구역이 읽는 페이지 상태 — 지금 쪽(`pageIndex`, 0부터), 쪽당 행 수, 전체 건수, 전체 쪽 수다. */
export interface PaginationInfo {
  /** 0부터 시작하는 쪽 번호. */
  pageIndex: number;
  /** 쪽당 행 수. PAGE_SIZE_ALL이면 전체 행을 표시한다. */
  pageSize: number;
  /** 전체 행 수. */
  total: number;
  /** 전체 쪽 수. */
  pageCount: number;
}

/** 선택 액션바 — 콘텐츠 구역에 얹히는 부가 계약 */
export interface SelectionSource<T> {
  /** 고른 행 — 표가 고를 때 본 행을 기억하면 다른 쪽에서 고른 행도 든다 */
  getSelectedRows(): T[];
  /** 고른 행 가운데 지금 쪽에 없는 것의 수. 모르면 없다 */
  countElsewhere?(): number;
  /** 전체 선택을 실행한다. */
  selectAll(): void;
  /** 모든 선택을 해제한다. */
  deselectAll(): void;
  /** 전체 선택 상태인지 확인한다. */
  isAllSelected(): boolean;
  /** 일부 행만 선택되어 있는지 확인한다. */
  isSomeSelected(): boolean;
}
