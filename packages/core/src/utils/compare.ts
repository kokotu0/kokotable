import { parseDateValue } from "../filters/date";

/** between 경계가 비어 있는가 — 비어 있으면 그쪽은 무한대로 본다
 * @param value - 범위의 빈 경계인지 확인할 값.
 */
export function isEmptyBound(value: unknown): boolean {
  return value === null || value === undefined || value === "";
}

/**
 * Date 인스턴스와 섞인 비교에서 상대편을 시각으로 읽는다.
 * `Date` 그대로, ISO 문자열은 `parseDateValue`, 숫자는 epoch ms. 읽을 수 없으면 null.
 */
export function timeIfDateLike(value: unknown): number | null {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isNaN(time) ? null : time;
  }
  if (typeof value === "number") return Number.isNaN(value) ? null : value;
  if (typeof value === "string" && value !== "") {
    const parsed = parseDateValue(value);
    return parsed === null ? null : parsed.date.getTime();
  }
  return null;
}

export const numericKey = (value: unknown) => value === "" ? NaN : Number(value);
export const textKey = (value: unknown) => String(value ?? "").toLowerCase().trim();
export const compareText = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/**
 * 두 값 비교 — 양쪽이 숫자로 읽히면 숫자로, 아니면 소문자 trim 문자열로.
 *
 *
 * 한쪽이 `Date` 인스턴스면 **시각**으로 비교한다 — `String(Date)` 는
 * `"Sat Mar 01 2025 …"` 라 ISO 문자열 셀과 섞이면 문자열 순서로 밀려났다.
 * 상대편을 날짜로 읽을 수 없을 때만 문자열 비교로 떨어진다.
 *
 * @param a - 비교할 왼쪽 값.
 * @param b - 비교할 오른쪽 값.
 */
export function compareValues(a: unknown, b: unknown): number {
  if (a instanceof Date || b instanceof Date) {
    const at = timeIfDateLike(a);
    const bt = timeIfDateLike(b);
    if (at !== null && bt !== null) return at - bt;
  }
  const an = numericKey(a);
  const bn = numericKey(b);
  if (!Number.isNaN(an) && !Number.isNaN(bn)) return an - bn;
  return compareText(textKey(a), textKey(b));
}

/** 검색 정규화 — 공백 전부 제거 + 소문자. 백엔드 `normalize_search_text` 와 같다
 * @param text - 모든 공백을 제거하고 소문자로 바꿀 검색 문자열.
 */
export function normalizeSearchText(text: string): string {
  return text.replace(/\s+/g, "").toLowerCase();
}
