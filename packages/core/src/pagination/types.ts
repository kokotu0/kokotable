/** 요청의 페이지 — 0부터 세는 `pageIndex` 와 쪽당 행 수 `pageSize`(TanStack `PaginationState` 와 같은 모양)다. */
export interface Pagination {
  /** 0부터 시작하는 쪽 번호. */
  pageIndex: number;
  /** 쪽당 행 수. PAGE_SIZE_ALL이면 전체 행을 표시한다. */
  pageSize: number;
}
