/**
 * 정렬 슬라이스 — `sortExpandsTo`.
 *
 * 쓰는 곳: `ColumnBuilder.setSort({ expandsTo })` · 단계 선택지(`options: cascade({ levels })`).
 * 읽는 곳: core `sorting/expandSorting.ts`(요청 `sorting[].key` 펼침 ← `state/useTableSearch.ts`) · `contracts/describeColumns.ts`.
 */
import type { ColumnMetaSource } from "../columns/read";

/** 열 meta 의 정렬 슬라이스 — `sortExpandsTo`(정렬할 때 서버에 대신 보낼 필드)를 담는다. 읽기는 `sortExpandsToOf`. */
export interface SortMeta {
  /** 이 컬럼으로 정렬할 때 서버에 대신 보낼 실제 필드 (상위 → 하위) */
  sortExpandsTo?: string[];
}

/** 정렬 대체 필드 읽기 — 없으면 `undefined` */
export function sortExpandsToOf(column: ColumnMetaSource): string[] | undefined {
  return (column?.meta as SortMeta | undefined)?.sortExpandsTo;
}
