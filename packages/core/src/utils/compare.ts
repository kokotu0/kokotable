import { parseDateValue } from "../filters/date";
import { isBlank } from "./getValue";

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

const numericKey = (value: unknown) => value === "" ? NaN : Number(value);
const textKey = (value: unknown) => String(value ?? "").toLowerCase().trim();
const compareText = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/** 한쪽이 `Date` 인스턴스고 둘 다 시각으로 읽히면 시각의 차이, 아니면 null */
function compareTimes(a: unknown, b: unknown): number | null {
  if (!(a instanceof Date || b instanceof Date)) return null;
  const at = timeIfDateLike(a);
  const bt = timeIfDateLike(b);
  return at !== null && bt !== null ? at - bt : null;
}

/** 줄을 세울 때 견주는 것 — 갈래(`rank`) → 수 → 글자 차례다 */
export interface OrderKey {
  /** 0 빈 글자와 기호로 시작하는 글자("-") · 1 숫자 · 날짜와 숫자로 시작하는 글자("10A") · 2 그 밖의 글자 */
  rank: 0 | 1 | 2;
  /** `rank` 1 의 수 — 날짜는 시각(epoch ms). 2^53 을 넘는 번호는 number 로 읽으면 이웃한 번호와 같아져 bigint 로 둔다 */
  number: number | bigint;
  /** 숫자나 날짜뿐인 값은 빈 글자 — "10" 이 "10A" 앞에 선다 */
  text: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:$|[T ]\d{2}:)/;

export function orderKeyOf(value: unknown): OrderKey {
  const number = isBlank(value) ? NaN : Number(value);
  if (Math.abs(number) <= Number.MAX_SAFE_INTEGER) return { rank: 1, number, text: "" };
  const text = textKey(value);
  const digits = /^-?\d+(?:\.\d+)?/.exec(text)?.[0];
  const exact = digits !== undefined && /^-?\d{16,}$/.test(digits) ? BigInt(digits) : undefined;
  if (exact !== undefined && digits === text) return { rank: 1, number: exact, text: "" };
  if (!Number.isNaN(number)) return { rank: 1, number, text: "" };
  // 글자로 적은 날짜도 시각으로 — `Date` · epoch ms 와 섞여도 어느 짝이나 같은 잣대로 견준다. 밀리초보다 잔 자리는 글자로 가른다
  // shortcut: 서머타임이 건너뛴 한 시간의 시각은 다음 한 시간과 섞인다 — 그런 지역의 새벽 자료가 많으면 벽시계 차례로
  const time = typeof value === "string" && ISO_DATE.test(value) ? timeIfDateLike(value) : null;
  if (time !== null) return { rank: 1, number: time, text: /\.\d{3}(\d+)/.exec(text)?.[1] ?? "" };
  return digits ? { rank: 1, number: exact ?? Number(digits), text } : { rank: text < "0" ? 0 : 2, number: 0, text };
}

export function compareOrderKeys(a: OrderKey, b: OrderKey): number {
  if (a.rank !== b.rank) return a.rank - b.rank;
  return a.number < b.number ? -1 : a.number > b.number ? 1 : compareText(a.text, b.text);
}

/**
 * 두 값의 앞뒤 — 정렬 · 그룹 · 피벗 축의 순서다. 숫자는 크기로 견주고, 숫자로 시작하는 글자는 그 숫자로 먼저 견준다(9 · 10 · 10A · 11).
 * 그 밖의 글자는 소문자로 바꾸고 앞뒤 공백을 지워 견준다.
 *
 * `Date` 와 ISO 날짜 글자는 **시각**으로 비교한다 — `String(Date)` 는
 * `"Sat Mar 01 2025 …"` 라 ISO 문자열 셀과 섞이면 문자열 순서로 밀려났다.
 *
 * @param a - 비교할 왼쪽 값.
 * @param b - 비교할 오른쪽 값.
 */
export function compareValues(a: unknown, b: unknown): number {
  return compareOrderKeys(orderKeyOf(a), orderKeyOf(b));
}

/**
 * 숫자 · 범위 필터가 칸과 조건 값을 견주는 법 — 양쪽이 숫자로 읽히면 숫자로, 아니면 글자로(서버가 글자 열을 견주는 순서).
 * 짝마다 견주는 법이 달라 줄을 세우는 데는 못 쓴다 — 2 < 10 < 1a < 2 로 맴돈다. 정렬은 `compareValues`.
 */
export function compareBound(a: unknown, b: unknown): number {
  const times = compareTimes(a, b);
  if (times !== null) return times;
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
