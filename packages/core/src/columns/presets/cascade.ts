/**
 * 단계 선택지 슬라이스 — `CascadeMeta { cascadeFilterLevels }`.
 *
 * `options: cascade({ levels, items })` 가 쓴다: 한 열이 보이고, 단계 필드마다(`levels`) 필터가 걸린다. 단계 열을 따로
 * 만들지 않는 까닭은 머리글 없는 고스트 열이 생기고 사용자 토글로 되살아나기 때문이다.
 *
 * 읽는 곳: core `columnFilters/deriveOperators.ts`(단계별 연산자) · `contracts/aiColumnMeta.ts` · `contracts/describeColumns.ts` ·
 * `state/sanitizeSearchState.ts`.
 */
import type { ColumnMetaSource } from "../read";

/** 통합 열이 실제로 필터를 거는 단계 필드 */
export interface CascadeFilterLevel {
  /** 단계에 해당하는 필터 열 키. */
  key: string;
  /** 이 단계의 기본 연산자. */
  operator: string;
  /** 이 단계에서 고를 수 있는 연산자 목록. */
  operatorOptions: string[];
}

/** 열 meta 의 단계 선택지 슬라이스 — 한 열이 필터를 거는 단계 필드(`cascadeFilterLevels`)를 담는다. 읽기는 `cascadeLevelsOf`. */
export interface CascadeMeta {
  /** 계층 필터의 단계별 키와 연산자 설정. */
  cascadeFilterLevels?: CascadeFilterLevel[];
}

/** 단계 필드 읽기 — 없으면 `undefined` */
export function cascadeLevelsOf(column: ColumnMetaSource): CascadeFilterLevel[] | undefined {
  return (column?.meta as CascadeMeta | undefined)?.cascadeFilterLevels;
}
