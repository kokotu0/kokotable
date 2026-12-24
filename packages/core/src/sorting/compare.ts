import { compareOrderKeys, orderKeyOf, type OrderKey } from "../utils/compare";

/**
 * 정렬 키 — 값 하나에서 `compareValues` 가 쓰는 것(시각 · 숫자 · 소문자 글자)을 한 번만 뽑아 둔다.
 * 행을 N log N 번 비교하는 동안 같은 값을 다시 변환하지 않는다.
 */
export interface SortKey extends OrderKey {
  /** 빈 값(null · undefined) — 방향과 상관없이 맨 뒤 */
  empty: boolean;
}

export function sortKeyOf(value: unknown): SortKey {
  const { rank, number, text } = orderKeyOf(value);
  return { rank, number, text, empty: value === null || value === undefined };
}

/** `compareValues` 와 같은 규칙 — 미리 뽑은 키로 비교한다 */
export const compareSortKeys: (a: SortKey, b: SortKey) => number = compareOrderKeys;
