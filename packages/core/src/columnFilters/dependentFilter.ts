/**
 * 상위 열에 매인 선택지 슬라이스 — `DependentFilterSlice { dependentFilter }`.
 *
 * `options: cascade({ dependsOn, items })` 가 쓴다. 다른 열에서 고른 값의 자식만 선택지에 남기고, 상위가 바뀌면 무효해진
 * 하위 값을 지운다. 코어 `columnFilters/cascade.ts`(`resolveCascadeOptions` · `pruneCascadeValues`)가 읽는다.
 */
import type { CascadeItem, LoadedOptions } from "../columns/props";
import type { ColumnMetaSource } from "../columns/read";

/** 상위 열 값에 매인 선택지 — 항목의 `parent` 가 상위 열의 값이다 */
export interface DependentFilterMeta {
  /** 이 필터의 선택지를 제한하는 상위 필터의 열 ID. */
  dependsOn: string;
  /** 상위 값(parent) 연결을 포함한 선택지 또는 로더. */
  items: ReadonlyArray<CascadeItem<unknown, unknown>> | LoadedOptions<CascadeItem<unknown, unknown>>;
}

/** `ColumnMeta` 슬라이스 */
export interface DependentFilterSlice {
  /** 상위 필터 값에 따라 선택지를 제한하는 메타데이터. */
  dependentFilter?: DependentFilterMeta;
}

/** 상위 열에 매인 선택지 읽기 — 없으면 `undefined` */
export function dependentFilterOf(column: ColumnMetaSource): DependentFilterMeta | undefined {
  return (column?.meta as DependentFilterSlice | undefined)?.dependentFilter;
}
