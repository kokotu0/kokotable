/**
 * 선형결합(수량 조건) 열 — `type: "linear"`. 슬라이스 `LinearMeta { linearConfig, linearEditor }`.
 * 읽는 곳: mui `filter/inputs/LinearFilterInput.tsx`(값 초기 구성 · 대상 검색).
 *
 * `linearConfig` 는 **값에 실려 wire 로 나가는 것**(relation·target_fk·quantity_field),
 * `linearEditor` 는 **편집기 재료**(대상 검색 함수·후보·수량 사용 여부)다. 섞이면 UI 재료가 요청에 실린다.
 */
import type { LinearFilterValue } from "../../filters/linear";
import type { ColumnMetaSource } from "../read";

/** 선형결합 대상 후보 한 건 — 화면에는 `[코드] 이름`, 값에는 `idx` 가 실린다 */
export interface LinearTargetOption {
  /** 대상 항목의 숫자 ID. */
  idx: number;
  /** 대상 항목의 표시 이름. */
  name: string;
  /** 대상 항목의 코드. */
  code?: string;
}

/**
 * 선형결합 편집기 재료 — **값이 아니다**. 요청에는 실리지 않는다.
 *
 * `searchFn` 이 있으면 대상 칸이 검색 Autocomplete 가 된다(DB PK 를 화면에 노출하지 않는다).
 * 없으면 `options` 고정 목록, 둘 다 없을 때만 마지막 수단으로 idx 숫자 입력이다.
 */
export interface LinearEditorMeta {
  /** 대상 칸 라벨 (기본 "대상") */
  label?: string;
  /** 수량 비교 칸을 쓸지 (기본 true) */
  enableQuantity?: boolean;
  /** 키워드로 대상을 찾는다 — 입력할 때마다 불린다 */
  searchFn?: (keyword: string) => Promise<LinearTargetOption[]>;
  /** 고정 후보 목록 — `searchFn` 이 없을 때 */
  options?: LinearTargetOption[];
}

/** 열 meta 의 선형결합 슬라이스 — 값에 실리는 기본 설정(`linearConfig`)과 화면 전용 편집기 재료(`linearEditor`)를 담는다. */
export interface LinearMeta {
  /** 선형결합 필터 기본 설정 — 값에 실려 wire 로 나간다 */
  linearConfig?: Partial<LinearFilterValue>;
  /** 편집기 재료 — 화면에서만 쓴다 */
  linearEditor?: LinearEditorMeta;
}

/** 선형결합 기본 설정 읽기 — 없으면 `undefined` */
export function linearConfigOf(column: ColumnMetaSource): Partial<LinearFilterValue> | undefined {
  return (column?.meta as LinearMeta | undefined)?.linearConfig;
}

/** 선형결합 편집기 재료 읽기 — 없으면 `undefined` */
export function linearEditorOf(column: ColumnMetaSource): LinearEditorMeta | undefined {
  return (column?.meta as LinearMeta | undefined)?.linearEditor;
}
