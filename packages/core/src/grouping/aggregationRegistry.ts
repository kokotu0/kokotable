import { createContext, useContext } from "react";
import type { AggregationDef } from "./aggregate";
import type { Registry } from "../registry";

/**
 * 렌더러의 Provider 가 등록한 집계(`p90` 같은 것)를 코어 훅에 건네는 문맥.
 *
 * 코어는 렌더러 Provider 를 볼 수 없어, 이 자리가 없으면 Provider 에만 등록한 집계가 칩에는 보여도
 * 클라이언트 모드 그룹 행의 계산에는 전역 레지스트리만 쓰여 빈 값이 된다. 렌더러 Provider 가 채우고
 * `useClientTable` 이 읽는다. 비어 있으면 전역 `aggregations` 그대로다.
 */
export const AggregationRegistryContext = createContext<Registry<AggregationDef> | undefined>(undefined);

/** 가장 가까운 렌더러 Provider 의 집계 레지스트리 — 없으면 undefined(전역 `aggregations` 를 쓴다) */
export function useAggregationRegistry(): Registry<AggregationDef> | undefined {
  return useContext(AggregationRegistryContext);
}
