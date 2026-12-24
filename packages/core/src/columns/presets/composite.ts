/**
 * 합성 집계 열 — `type: "composite"`. 슬라이스 `AggRenderMeta { aggRender }`.
 * 읽는 곳: mui `grouping/groupRow.tsx`(그룹 행 집계 셀 — 있으면 칩 대신 이 렌더러를 부른다).
 */
import type { AggRenderFn } from "../../types/column";
import type { ColumnMetaSource } from "../read";

/** 합성 열의 부품 하나 — 서버가 집계할 열 `key` 와 집계 함수 `agg`. 부품마다 숨김 집계 열이 딸려 나온다 */
export interface CompositeComponent {
  /** 복합 열을 구성하는 원본 필드 경로. */
  key: string;
  /** 서버 집계 함수 — `sum` / `avg` / `min` / `max` / `count_distinct` */
  agg: string;
}

/** 열 meta 의 합성 집계 슬라이스 — 그룹 행 집계 셀을 그리는 `aggRender` 를 담는다. 읽기는 `aggRenderOf`. */
export interface AggRenderMeta {
  /** 합성 집계 행 렌더러 — `({ value, columnId, allAggregates }, column)` 로 불린다 */
  aggRender?: AggRenderFn;
}

/** 합성 집계 렌더러 읽기 — 없으면 `undefined` */
export function aggRenderOf(column: ColumnMetaSource): AggRenderFn | undefined {
  return (column?.meta as AggRenderMeta | undefined)?.aggRender;
}
