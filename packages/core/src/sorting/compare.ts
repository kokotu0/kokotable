import { compareText, numericKey, textKey, timeIfDateLike } from "../utils/compare";

/**
 * 정렬 키 — 값 하나에서 `compareValues` 가 쓰는 것(시각 · 숫자 · 소문자 글자)을 한 번만 뽑아 둔다.
 * 행을 N log N 번 비교하는 동안 같은 값을 다시 변환하지 않는다.
 */
export interface SortKey {
  /** 빈 값(null · undefined) — 방향과 상관없이 맨 뒤 */
  empty: boolean;
  /** `Date` 인스턴스인가 — 한쪽이라도 Date 면 시각으로 비교한다 */
  isDate: boolean;
  /** 시각으로 읽은 값(읽을 수 없으면 null) */
  time: number | null;
  number: number;
  /** 글자 키는 숫자로 못 읽을 때만 쓰므로 그때 만든다 */
  text: string | undefined;
  value: unknown;
}

export function sortKeyOf(value: unknown): SortKey {
  const empty = value === null || value === undefined;
  const isDate = value instanceof Date;
  return {
    empty,
    isDate,
    time: isDate ? timeIfDateLike(value) : null,
    number: typeof value === "number" ? value : numericKey(value),
    text: undefined,
    value,
  };
}

const textOf = (key: SortKey) => (key.text ??= textKey(key.value));

/** `compareValues` 와 같은 규칙 — 미리 뽑은 키로 비교한다 */
export function compareSortKeys(a: SortKey, b: SortKey): number {
  if (a.isDate || b.isDate) {
    const at = a.isDate ? a.time : timeIfDateLike(a.value);
    const bt = b.isDate ? b.time : timeIfDateLike(b.value);
    if (at !== null && bt !== null) return at - bt;
  }
  if (!Number.isNaN(a.number) && !Number.isNaN(b.number)) return a.number - b.number;
  return compareText(textOf(a), textOf(b));
}
