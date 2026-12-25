/**
 * 날짜 필터 — 백엔드 `DateFilter` 의 **반열림 경계 규칙**을 그대로 옮긴다.
 *
 * `"2025-01-31"` 과 `"2025-01-31T00:00:00"` 은 다른 뜻이다. 전자는 "그 날",
 * 후자는 "그 날 자정". 프론트는 전자를 보낸다. 이 구분이 없으면
 * `<= 2025-01-31 00:00` 이 되어 **마지막 날이 통째로 빠진다**
 * (백엔드 주석의 실측: 6,963행 중 684행 = 9.8% 유실).
 *
 * 기존 클라이언트 `dateBetween` 은 닫힌 구간이라 서버와 결과가 달랐다.
 */

/** 시각 표기가 없으면 "날짜만" — 백엔드 `_TIME_MARKS` 와 같은 판정 */
const TIME_MARKS = ["T", " ", ":"];

/** `parseDateValue` 의 결과 — 읽은 시각과 시각 표기 없이 날짜만 적혔는지(`dateOnly`)를 담는다. */
export interface ParsedDate {
  /** 파싱한 로컬 날짜·시각. */
  date: Date;
  /** 시각 없이 날짜만 입력되었는지 여부. */
  dateOnly: boolean;
}

/**
 * 필터·셀 값(문자열 · Date · 숫자)을 날짜로 읽는다 — 못 읽으면 `null`.
 * 시각 표기(`T`·공백·`:`)가 없는 `YYYY-MM-DD` 는 로컬 자정으로 읽고 `dateOnly: true` 로 표시한다.
 *
 * @param value - 날짜·시각으로 파싱할 값.
 */
export function parseDateValue(value: unknown): ParsedDate | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : { date: value, dateOnly: false };
  }
  if (typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : { date: d, dateOnly: false };
  }
  if (typeof value !== "string" || value === "") return null;

  const dateOnly = !TIME_MARKS.some((mark) => value.includes(mark));
  // 날짜만인 값은 **로컬 자정**으로 읽는다. new Date("2025-01-31") 은 UTC 자정이라
  // KST 에서 하루 밀린다 — 백엔드 datetime.fromisoformat 은 로컬 naive 다.
  if (dateOnly) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (match) {
      const [, y, m, d] = match;
      return { date: new Date(Number(y), Number(m) - 1, Number(d)), dateOnly: true };
    }
  }
  const parsed = new Date(value.replace("Z", "+00:00"));
  return Number.isNaN(parsed.getTime()) ? null : { date: parsed, dateOnly };
}

/** 시각 뒤의 시간대 표기(`Z` · `+09:00` · `-0500`) */
const ZONE_SUFFIX = /(?<=\d:\d{2}(?::\d{2}(?:\.\d+)?)?)(?:Z|[+-]\d{2}:?\d{2})$/i;

/**
 * 조건 값은 시간대 표기를 버리고 벽시계 값으로 읽는다 — 서버가 시간대 없는 열과 견주며 표기를 버린다.
 * `Z` 를 UTC 로 읽으면 KST 에서 9시간 옮겨 다른 행을 고른다
 * @param value - 필터 조건의 날짜 · 시각 값.
 */
export function parseBound(value: unknown): ParsedDate | null {
  if (typeof value !== "string") return parseDateValue(value);
  // 같은 조건 값으로 모든 행을 견주므로 직전 결과를 다시 쓴다
  let parsed = BOUNDS.get(value);
  if (parsed === undefined) {
    parsed = parseDateValue(value.replace(ZONE_SUFFIX, ""));
    if (BOUNDS.size >= 64) BOUNDS.clear();
    BOUNDS.set(value, parsed);
  }
  return parsed;
}
const BOUNDS = new Map<string, ParsedDate | null>();

/** 그 날 00:00 의 다음 날 00:00
 * @param date - 계산에 사용할 날짜.
 */
export function dayAfter(date: Date): Date {
  return addDays(date, 1);
}

function cellDate(cellValue: unknown): Date | null {
  if (cellValue == null) return null;
  if (typeof cellValue !== "string") return parseDateValue(cellValue)?.date ?? null;
  // 날짜 열은 같은 날이 여러 행에 되풀이된다 — 한 번 읽은 문자열은 다시 읽지 않는다(돌려준 Date 는 읽기만 한다)
  let date = CELLS.get(cellValue);
  if (date === undefined) {
    date = parseDateValue(cellValue)?.date ?? null;
    // shortcut: 가득 차면 통째로 비운다 — 고유 시각이 아주 많은 열이면 LRU 로
    if (CELLS.size >= 8192) CELLS.clear();
    CELLS.set(cellValue, date);
  }
  return date;
}
const CELLS = new Map<string, Date | null>();

/** 단일 비교 — 백엔드 `DateFilter._single`
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 * @param operator - 필터 값을 비교할 연산자.
 */
export function matchDateSingle(cellValue: unknown, filterValue: unknown, operator: string): boolean {
  const bound = parseBound(filterValue);
  const cell = cellDate(cellValue);
  if (cell === null) return false;
  if (bound === null) return false;

  const dt = bound.date.getTime();
  const nxt = bound.dateOnly ? dayAfter(bound.date).getTime() : dt;
  const c = cell.getTime();

  switch (operator) {
    case "notEquals":
      return bound.dateOnly ? c < dt || c >= nxt : c !== dt;
    case "lessThan":
      return c < dt;
    case "lessThanOrEqualTo":
      // "1/31 까지" = 1/31 을 포함 = 2/1 미만
      return bound.dateOnly ? c < nxt : c <= dt;
    case "greaterThan":
      // "1/31 초과" = 1/31 을 제외 = 2/1 이상
      return bound.dateOnly ? c >= nxt : c > dt;
    case "greaterThanOrEqualTo":
      return c >= dt;
    case "equals":
    default:
      return bound.dateOnly ? c >= dt && c < nxt : c === dt;
  }
}

/**
 * 구간 비교 — 백엔드 `DateFilter._between`.
 * 끝값이 날짜만이면 경계가 하루 단위로 움직이고, 하한과 상한이 **대칭**으로 움직인다.
 *
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 * @param operator - 필터 값을 비교할 연산자.
 */
export function matchDateBetween(
  cellValue: unknown,
  filterValue: unknown,
  operator: "between" | "betweenInclusive" | "dateBetween",
): boolean {
  if (!Array.isArray(filterValue) || filterValue.length !== 2) return true;
  const [rawLo, rawHi] = filterValue as [unknown, unknown];
  const lo = rawLo == null || rawLo === "" ? null : parseBound(rawLo);
  const hi = rawHi == null || rawHi === "" ? null : parseBound(rawHi);
  if (lo === null && hi === null) return true;

  const cell = cellDate(cellValue);
  if (cell === null) return false;
  const c = cell.getTime();

  const open = operator === "between";

  if (lo !== null) {
    if (!open) {
      if (c < lo.date.getTime()) return false;
    } else if (lo.dateOnly) {
      if (c < dayAfter(lo.date).getTime()) return false;
    } else if (c <= lo.date.getTime()) {
      return false;
    }
  }

  if (hi !== null) {
    if (!open) {
      const limit = hi.dateOnly ? dayAfter(hi.date).getTime() : hi.date.getTime();
      if (hi.dateOnly ? c >= limit : c > limit) return false;
    } else if (c >= hi.date.getTime()) {
      return false;
    }
  }

  return true;
}

// ─────────────────────────────────────────────────────────────
// 상대 기간 토큰 — 백엔드 servers/python/src/kokotable_server/query/filters/date.py 와 1:1
// ─────────────────────────────────────────────────────────────

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const startOfQuarter = (d: Date) => new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1);
const startOfYear = (d: Date) => new Date(d.getFullYear(), 0, 1);
/** n 일 뒤의 시작 — 날짜로 새로 만든다. 서머타임이 자정에 시작해 01:00 에 열린 날의 시각을 다른 날로 옮기지 않게 */
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** ISO 주 시작(월요일) */
const startOfWeek = (d: Date) => {
  const day = startOfDay(d);
  const weekday = (day.getDay() + 6) % 7; // 월=0
  return addDays(day, -weekday);
};

const trailingDays = (n: number) => (now: Date): [Date, Date] =>
  [addDays(startOfDay(now), -(n - 1)), addDays(startOfDay(now), 1)];
const trailingMonths = (n: number) => (now: Date): [Date, Date] =>
  [addMonths(startOfMonth(now), -(n - 1)), addMonths(startOfMonth(now), 1)];

/** 상대 기간 토큰(`today`·`thisMonth`·`last30days` …) → 기준 시각에서 반열림 구간 `[start, end)` 을 내는 함수 — 백엔드 servers/python/src/kokotable_server/query/filters/date.py 와 같은 표다. */
export const PERIODS: Record<string, (now: Date) => [Date, Date]> = {
  today: (now) => [startOfDay(now), addDays(startOfDay(now), 1)],
  yesterday: (now) => [addDays(startOfDay(now), -1), startOfDay(now)],
  thisWeek: (now) => [startOfWeek(now), addDays(startOfWeek(now), 7)],
  lastWeek: (now) => [addDays(startOfWeek(now), -7), startOfWeek(now)],
  thisMonth: (now) => [startOfMonth(now), addMonths(startOfMonth(now), 1)],
  lastMonth: (now) => [addMonths(startOfMonth(now), -1), startOfMonth(now)],
  thisQuarter: (now) => [startOfQuarter(now), addMonths(startOfQuarter(now), 3)],
  lastQuarter: (now) => [addMonths(startOfQuarter(now), -3), startOfQuarter(now)],
  thisYear: (now) => [startOfYear(now), new Date(now.getFullYear() + 1, 0, 1)],
  lastYear: (now) => [new Date(now.getFullYear() - 1, 0, 1), startOfYear(now)],
  last7days: trailingDays(7),
  last30days: trailingDays(30),
  last90days: trailingDays(90),
  last12months: trailingMonths(12),
};

/** 필터 목록에 늘 나오는 상대 기간 토큰 — 라이브러리가 정한 것만 있다. 앱이 `PERIODS` 에 더한 기간은 들지 않는다. */
export const PERIOD_TOKENS = Object.keys(PERIODS);

/** 토큰 → 반열림 [start, end). 모르는 토큰이면 null
 * @param token - today·thisMonth 등 상대 기간 토큰.
 * @param now - 상대 기간을 계산할 기준 시각.
 */
export function resolvePeriod(token: string, now: Date = new Date()): [Date, Date] | null {
  return Object.hasOwn(PERIODS, token) ? PERIODS[token]!(now) : null;
}

/** 셀 날짜가 기간 토큰의 구간 `[start, end)` 안에 있는지 본다 — 모르는 토큰이면 필터를 무시해 true.
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 * @param now - 상대 기간을 계산할 기준 시각.
 */
export function matchInPeriod(cellValue: unknown, filterValue: unknown, now?: Date): boolean {
  const range = resolvePeriod(String(filterValue), now ?? new Date());
  if (range === null) return true; // 모르는 토큰은 서버가 400 — 클라이언트는 필터를 무시한다
  const cell = cellDate(cellValue);
  if (cell === null) return false;
  const c = cell.getTime();
  return c >= range[0].getTime() && c < range[1].getTime();
}

/**
 * 날짜가 비어 있는가 — 값이 `false` 면 방향이 뒤집힌다(숫자 `isEmpty` 와 같은 규약).
 * 날짜를 글자로 받는 행에는 빈 날짜가 `""` 로 오기도 해 함께 빈 것으로 본다. DB 의 날짜 열에는 빈 글자가 없어 서버와 답이 갈리지 않는다.
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 */
export function matchDateEmpty(cellValue: unknown, filterValue: unknown): boolean {
  const empty = cellValue === null || cellValue === undefined || cellValue === "";
  return filterValue === false ? !empty : empty;
}

/** 날짜 필터 하나를 셀 값에 적용한다 — `inPeriod` · 범위 연산자 · 단일 비교로 나눠 백엔드 `DateFilter` 와 같은 경계 규칙을 쓴다.
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 * @param operator - 필터 값을 비교할 연산자.
 * @param now - 상대 기간을 계산할 기준 시각.
 */
export function matchDate(
  cellValue: unknown,
  filterValue: unknown,
  operator: string,
  now?: Date,
): boolean {
  if (operator === "inPeriod") return matchInPeriod(cellValue, filterValue, now);
  if (operator === "between" || operator === "betweenInclusive" || operator === "dateBetween") {
    return matchDateBetween(cellValue, filterValue, operator);
  }
  return matchDateSingle(cellValue, filterValue, operator);
}
