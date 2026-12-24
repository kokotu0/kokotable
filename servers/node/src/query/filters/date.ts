import { sql, type RawBuilder, type SqlBool } from "kysely";
import type { Dialect } from "../../dialect.js";
import { badRequest, pyRepr, pyStr, pyTypeName } from "../../errors.js";
import type { ColumnType } from "../../table.js";
import type { Scope } from "../scope.js";
import { DATE_OPERATORS, TRUE, includes, and } from "./common.js";

/**
 * 시각은 시간대 없는 벽시계 값이다(tests/conformance/README.md '씨앗') — 넣을 때도 견줄 때도 시간대를 옮기지 않는다.
 * 그래서 JS Date(프로세스 시간대에 매임)를 거치지 않고 글자 마디로 다룬다.
 */
export interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  microsecond: number;
}

/** 시각 표기가 없으면 '그 날 전체' 를 뜻한다 — Python `_TIME_MARKS` 와 같은 판정. */
const TIME_MARKS = ["T", " ", ":"];

const ISO =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2})(?::?(\d{2})(?::?(\d{2})(?:[.,](\d{1,6})\d*)?)?)?(?:Z|[+-](\d{2})(?::?\d{2}(?::?\d{2}(?:\.\d{1,6})?)?)?)?)?$/;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 파이썬 `ValueError` 와 같은 문구를 싣는 해석 실패. */
export class DateParseError extends Error {}

/**
 * ISO 글자 → 벽시계 값과 '날짜만인가'. 파이썬 `datetime.fromisoformat` 이 받는 꼴(날짜 · 'T' 나 공백 · 시 · 분 · 초 · 소수 초)을 받는다.
 * 시간대 표기(`Z`, `+09:00`)는 떼고 벽시계 값으로 본다 — 저장된 값에 시간대가 없기 때문이다.
 */
export function parseIsoWall(text: string): { wall: WallClock; dateOnly: boolean } {
  const match = ISO.exec(text);
  if (!match) throw new DateParseError(`Invalid isoformat string: ${pyRepr(text)}`);
  const [, y, mo, d, h, mi, s, frac, offsetHour] = match;
  const wall: WallClock = {
    year: Number(y),
    month: Number(mo),
    day: Number(d),
    hour: h ? Number(h) : 0,
    minute: mi ? Number(mi) : 0,
    second: s ? Number(s) : 0,
    microsecond: frac ? Number(frac.padEnd(6, "0")) : 0,
  };
  if (wall.year < 1) throw new DateParseError("year 0 is out of range");
  if (wall.month < 1 || wall.month > 12) throw new DateParseError("month must be in 1..12");
  if (wall.day < 1 || wall.day > daysInMonth(wall.year, wall.month)) throw new DateParseError("day is out of range for month");
  if (wall.hour > 23) throw new DateParseError("hour must be in 0..23");
  if (wall.minute > 59) throw new DateParseError("minute must be in 0..59");
  if (wall.second > 59) throw new DateParseError("second must be in 0..59");
  // 시차는 떼고 쓰지만, 없는 시차('+25:00')는 잘못 적은 값이다
  if (Number(offsetHour ?? 0) > 23) throw new DateParseError(`Invalid isoformat string: ${pyRepr(text)}`);
  return { wall, dateOnly: !TIME_MARKS.some((mark) => text.includes(mark)) };
}

const pad = (value: number, width = 2) => String(value).padStart(width, "0");

export function isMidnight(wall: WallClock): boolean {
  return wall.hour === 0 && wall.minute === 0 && wall.second === 0 && wall.microsecond === 0;
}

/** 'YYYY-MM-DD' */
export function formatDate(wall: WallClock): string {
  return `${pad(wall.year, 4)}-${pad(wall.month)}-${pad(wall.day)}`;
}

/** 'YYYY-MM-DD HH:MM:SS' — 씨앗이 SQLite 에 넣는 꼴. 소수 초가 있을 때만 붙인다(없는 값과 글자 비교가 어긋나지 않게). */
export function formatDateTime(wall: WallClock): string {
  const base = `${formatDate(wall)} ${pad(wall.hour)}:${pad(wall.minute)}:${pad(wall.second)}`;
  return wall.microsecond ? `${base}.${pad(wall.microsecond, 6)}` : base;
}

/** 그 날 00:00 — 넘치는 월 · 일은 이어지는 날로 읽는다(13월은 다음 해 1월, 0일은 앞 달의 마지막 날). */
function midnight(year: number, month: number, day: number): WallClock {
  const date = new Date(Date.UTC(year, month - 1, day));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), hour: 0, minute: 0, second: 0, microsecond: 0 };
}

/** 그 날 00:00 의 다음 날 00:00. */
export function dayAfter(wall: WallClock): WallClock {
  return midnight(wall.year, wall.month, wall.day + 1);
}

/** 상대 기간의 구간 [시작, 끝) — 끝은 들지 않는다. 한 주는 월요일에 시작한다. 모르는 이름이면 `null`. */
function resolvePeriod(token: string, { year, month, day }: WallClock): [WallClock, WallClock] | null {
  const monday = day - ((new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7);
  const quarter = month - ((month - 1) % 3);
  const days = (from: number, to: number): [WallClock, WallClock] => [midnight(year, month, from), midnight(year, month, to)];
  const months = (from: number, to: number): [WallClock, WallClock] => [midnight(year, from, 1), midnight(year, to, 1)];
  switch (token) {
    case "today": return days(day, day + 1);
    case "yesterday": return days(day - 1, day);
    case "thisWeek": return days(monday, monday + 7);
    case "lastWeek": return days(monday - 7, monday);
    case "last7days": return days(day - 6, day + 1);
    case "last30days": return days(day - 29, day + 1);
    case "last90days": return days(day - 89, day + 1);
    case "thisMonth": return months(month, month + 1);
    case "lastMonth": return months(month - 1, month);
    case "last12months": return months(month - 11, month + 1);
    case "thisQuarter": return months(quarter, quarter + 3);
    case "lastQuarter": return months(quarter - 3, quarter);
    case "thisYear": return months(1, 13);
    case "lastYear": return months(-11, 1);
    default: return null;
  }
}

/** 로컬 Date 의 벽시계 값. */
export function wallFromLocalDate(date: Date): WallClock {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    second: date.getSeconds(),
    microsecond: date.getMilliseconds() * 1000,
  };
}

/** 날짜 필터 해석 실패 — 조용히 버리지 않고 곧바로 400(Python `DateFilter.apply`). */
function dateError(message: string) {
  return badRequest(`날짜 필터 값을 해석할 수 없습니다: ${message}`);
}

export function parseDateBound(value: unknown): { wall: WallClock; dateOnly: boolean } {
  if (typeof value !== "string") throw dateError(`'${pyTypeName(value)}' object has no attribute 'replace'`);
  try {
    return parseIsoWall(value);
  } catch (error) {
    if (error instanceof DateParseError) throw dateError(error.message);
    throw error;
  }
}

/** 그 시각의 저장 꼴들, 작은 것부터 — 날짜(DATE) 열의 자정은 날짜로 묶는다(SQLite 가 'YYYY-MM-DD' 와 시각 글자를 견주면 그 날이 빠진다). */
export function storedMoments(dialect: Dialect, type: ColumnType, wall: WallClock): RawBuilder<unknown>[] {
  if (type === "date" && isMidnight(wall)) return [dialect.date(formatDate(wall))];
  return dialect.sameTimestamp(formatDateTime(wall));
}

export function dateCondition(scope: Scope, expr: RawBuilder<unknown>, type: ColumnType, operator: string, value: unknown): RawBuilder<SqlBool> {
  const dialect = scope.dialect;
  const op = includes(DATE_OPERATORS, operator) ? operator : "equals";
  // 같은 시각의 저장 꼴이 둘일 수 있다 — `>=` · `<` 는 작은 꼴, `>` · `<=` 는 큰 꼴과 견줘야 그 시각이 한쪽에만 든다
  const bound = (wall: WallClock) => storedMoments(dialect, type, wall)[0]!;
  const upper = (wall: WallClock) => storedMoments(dialect, type, wall).at(-1)!;
  // '다음 날 미만' — 9999-12-31 의 다음 날(10000년)은 쓸 수 없고 SQLite 는 글자로 견줘 어긋난다. 그날 뒤는 없으니 값이 있으면 참
  const beforeNextDay = (wall: WallClock) => (dayAfter(wall).year > 9999 ? sql<SqlBool>`${expr} IS NOT NULL` : sql<SqlBool>`${expr} < ${bound(dayAfter(wall))}`);
  const fromNextDay = (wall: WallClock) => (dayAfter(wall).year > 9999 ? sql<SqlBool>`(1 = 0)` : sql<SqlBool>`${expr} >= ${bound(dayAfter(wall))}`);
  if (op === "inPeriod") {
    const token = pyStr(value);
    const range = resolvePeriod(token, wallFromLocalDate(scope.options.now?.() ?? new Date()));
    if (range === null) throw dateError(`알 수 없는 기간 토큰: ${pyRepr(token)}`);
    const [start, end] = range;
    return sql<SqlBool>`(${expr} >= ${bound(start)} AND ${expr} < ${bound(end)})`;
  }
  if (op === "between" || op === "betweenInclusive" || op === "dateBetween") {
    if (!Array.isArray(value) || value.length !== 2) {
      const detail = Array.isArray(value) ? `list, 길이 ${value.length}` : pyTypeName(value);
      throw dateError(`${op} 는 2원소 배열이 필요합니다 (받은 값: ${detail})`);
    }
    // 빈 글자 경계는 그쪽이 열린 것 — 클라이언트 모드(isEmptyBound)와 같은 읽기
    const lo = value[0] === null || value[0] === "" ? null : parseDateBound(value[0]);
    const hi = value[1] === null || value[1] === "" ? null : parseDateBound(value[1]);
    if (lo === null && hi === null) return TRUE;
    const open = op === "between";
    const conditions: RawBuilder<SqlBool>[] = [];
    // 끝값이 날짜만이면 경계가 하루 단위로 움직인다 — 하한과 상한이 대칭이다
    if (lo !== null) {
      if (!open) conditions.push(sql<SqlBool>`${expr} >= ${bound(lo.wall)}`);
      else conditions.push(lo.dateOnly ? fromNextDay(lo.wall) : sql<SqlBool>`${expr} > ${upper(lo.wall)}`);
    }
    if (hi !== null) {
      if (!open) conditions.push(hi.dateOnly ? beforeNextDay(hi.wall) : sql<SqlBool>`${expr} <= ${upper(hi.wall)}`);
      else conditions.push(sql<SqlBool>`${expr} < ${bound(hi.wall)}`);
    }
    return and(conditions);
  }
  const { wall, dateOnly } = parseDateBound(value);
  const dt = bound(wall);
  const same = sql`(${sql.join(storedMoments(dialect, type, wall))})`;
  // 날짜만이면 그 날은 [dt, 다음 날) 이다
  switch (op) {
    case "notEquals":
      return dateOnly ? sql<SqlBool>`(${expr} < ${dt} OR ${fromNextDay(wall)})` : sql<SqlBool>`${expr} NOT IN ${same}`;
    case "lessThan":
      return sql<SqlBool>`${expr} < ${dt}`;
    case "lessThanOrEqualTo":
      return dateOnly ? beforeNextDay(wall) : sql<SqlBool>`${expr} <= ${upper(wall)}`;
    case "greaterThan":
      return dateOnly ? fromNextDay(wall) : sql<SqlBool>`${expr} > ${upper(wall)}`;
    case "greaterThanOrEqualTo":
      return sql<SqlBool>`${expr} >= ${dt}`;
    default:
      return dateOnly ? sql<SqlBool>`(${expr} >= ${dt} AND ${beforeNextDay(wall)})` : sql<SqlBool>`${expr} IN ${same}`;
  }
}
