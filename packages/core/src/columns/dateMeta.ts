/**
 * 날짜 필터 슬라이스 — `dateFilterMode`.
 *
 * 쓰는 곳: `ColumnBuilder.setFilter({ dateMode })`.
 * 읽는 곳: mui `filter/inputs/DateFilterInput.tsx`(월·분기·년 범위 입력).
 */
import type { DateFilterMode } from "../types/column";
import type { ColumnMetaSource } from "./read";

/** 열 meta 의 날짜 필터 슬라이스 — `dateFilterMode`(범위 입력 방식)를 담는다. 읽기는 `dateFilterModeOf`. */
export interface DateFilterMeta {
  /** 날짜 입력에서 고를 수 있는 기간 단위. */
  dateFilterMode?: DateFilterMode;
}

/** 날짜 범위 입력 방식 읽기 — 없으면 `undefined` */
export function dateFilterModeOf(column: ColumnMetaSource): DateFilterMode | undefined {
  return (column?.meta as DateFilterMeta | undefined)?.dateFilterMode;
}
