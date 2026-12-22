/**
 * 날짜 문자열 정규화 — codec(URL·프리셋)과 describe 가 같은 규칙을 쓴다.
 *
 * ISO **시각** 문자열은 **실행 환경의 로컬 달력일**로 읽는다 — 구 SearchConfig 가
 * `new Date(2026, 6, 1).toISOString()`(→ `2026-06-30T15:00:00.000Z`) 처럼 사용자 시간대에서
 * 만든 값을 실어 왔기 때문에, 같은 시간대에서 다시 읽어야 그 날짜가 나온다.
 * 그래서 이 함수들의 결과는 시간대에 따라 하루가 달라진다 — 테스트는 `vitest.config.ts` 에서
 * TZ 를 못 박아 돌린다(CI 는 UTC 라 안 박으면 하루가 밀린다).
 */

/** `2026-06-30T15:00:00.000Z` / `2026-06-30T15:00:00+09:00` 같은 ISO 시각 문자열 */
export const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

const pad = (n: number) => String(n).padStart(2, "0");

/** 로컬 `YYYY-MM-DD`. 유효하지 않은 Date 면 undefined
 * @param date - 계산에 사용할 날짜.
 */
export function formatLocalDate(date: Date): string | undefined {
  if (Number.isNaN(date.getTime())) return undefined;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** ISO 시각 문자열 → 로컬 `YYYY-MM-DD`. 패턴이 아니거나 파싱 실패면 원값 */
export function isoToLocalDate(value: unknown): unknown {
  if (typeof value !== "string" || !ISO_DATETIME.test(value)) return value;
  const date = new Date(value);
  return formatLocalDate(date) ?? value;
}

/**
 * `Date` 인스턴스·ISO 시각 문자열을 `YYYY-MM-DD` 로. 그 외는 원값 (배열은 원소별).
 * 바뀐 원소가 없으면 **같은 배열 참조**를 돌려준다 — codec 이 "변경 없음" 을 참조로 판단한다.
 *
 * @param value - 날짜만 남길 원본 날짜 값.
 */
export function toDateOnly(value: unknown): unknown {
  if (Array.isArray(value)) {
    const next = value.map(toDateOnly);
    return next.every((v, i) => v === value[i]) ? value : next;
  }
  if (value instanceof Date) return formatLocalDate(value) ?? value;
  return isoToLocalDate(value);
}
