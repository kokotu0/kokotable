'use client';
import { useCallback, useEffect, useState } from "react";
import type { FilterField } from "../../../../core/src/columnFilters/filter";
import { dateFilterModeOf } from "../../../../core/src/columns/dateMeta";
import { PERIOD_TOKENS } from "../../../../core/src/filters/date";
import { isValuelessOperator } from "../../../../core/src/filters/operators";
import { DEFAULT_UI_LABELS, periodLabel, type KokoUiLabels } from "../labels";
import { useTableLabels } from "../provider";
import { slotClass } from "../slots";
import { filterFieldName } from "./filterInput";

const pad2 = (n: number) => String(n).padStart(2, "0");
const asText = (value: unknown): string =>
  value === null || value === undefined ? "" : String(value);

// ── 날짜 글자 ──

/** Date 를 로컬 시간 기준 `YYYY-MM-DD` 문자열로 바꾼다 — `parseDateString` 의 반대다.
 * @param d - 로컬 연·월·일로 표시할 날짜.
 */
export const toDateString = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** `YYYY-MM-DD`(앞 10자) 를 로컬 Date 로. 달력에 없는 날(2026-13-40)은 null
 * @param value - 앞 10자를 YYYY-MM-DD로 파싱할 문자열.
 */
export function parseDateString(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return null;
  const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null;
}

/** 숫자만 남겨 `YYYY-MM-DD` 모양으로 — 입력 중간 상태도 `2026-0` 처럼 보여 준다
 * @param raw - 숫자만 추출해 날짜 형식으로 배치할 입력 문자열.
 */
export function formatDateDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length > 6) return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
  if (digits.length > 4) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return digits;
}

/** 그 날 0시 — 시각을 버린다
 * @param d - 날짜.
 */
export const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** n 일 뒤(음수면 앞)
 * @param d - 기준 날짜.
 * @param n - 더할 날 수.
 */
export const addDays = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** 같은 날인가 — 둘 중 하나라도 없으면 false
 * @param a - 날짜.
 * @param b - 날짜.
 */
export const sameDay = (a: Date | null, b: Date | null): boolean => !!a && !!b && a.getTime() === b.getTime();
/** 그 달 1일
 * @param d - 날짜.
 */
export const startOfMonth = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), 1);
/** n 달 뒤의 1일
 * @param d - 기준 날짜.
 * @param n - 더할 달 수.
 */
export const addMonths = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth() + n, 1);

/** 빠른 기간 — 범위 달력 위의 칩. 서버 토큰(inPeriod)이 아니라 구체 날짜를 채운다. `id` 는 같은 뜻의 기간 토큰이고 범위도 그것과 같다(이번 주는 월요일부터)
 * @param now - 상대 기간을 계산할 기준 시각.
 * @param ui - 칩 문구를 읽을 UI 라벨 (`period*`). 주지 않으면 기본 한국어.
 */
export function quickRanges(now = new Date(), ui: KokoUiLabels = DEFAULT_UI_LABELS): Array<{ id: string; label: string; range: [Date, Date] }> {
  const today = startOfDay(now);
  const weekStart = addDays(today, -((today.getDay() + 6) % 7));
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
  const ranges: Array<{ id: string; range: [Date, Date] }> = [
    { id: "today", range: [today, today] },
    { id: "yesterday", range: [addDays(today, -1), addDays(today, -1)] },
    { id: "thisWeek", range: [weekStart, addDays(weekStart, 6)] },
    { id: "thisMonth", range: [monthStart, monthEnd] },
    { id: "lastMonth", range: [lastMonthStart, lastMonthEnd] },
    { id: "last7days", range: [addDays(today, -6), today] },
    { id: "last30days", range: [addDays(today, -29), today] },
  ];
  return ranges.map((entry) => ({ ...entry, label: periodLabel(ui, entry.id) }));
}

/** 요일 머리 일곱 칸 — 일요일부터
 * @param ui - 요일 문구를 읽을 UI 라벨.
 */
export const weekdayLabels = (ui: KokoUiLabels): string[] => Array.from({ length: 7 }, (_, day) => ui.dateWeekday(day));

// ── 월 · 분기 · 연 기간 ──

/** 월/분기/년 선택 모드 — 컬럼 `meta.dateFilterMode`. */
export type PeriodMode = "month" | "quarter" | "year";
const PERIOD_MODES = new Set<string>(["month", "quarter", "year"]);

const lastDayOfMonth = (year: number, month: number) => new Date(year, month, 0).getDate();

/** 연/월(또는 분기) 선택 → `[start, end]` 날짜 문자열 (서버가 종료일을 그 날 전체로 해석하므로 날짜만)
 * @param mode - 월·분기·반기·연도 중 기간 단위.
 * @param year - 기간의 기준 연도.
 * @param unit - 월·분기·반기의 1부터 시작하는 번호.
 */
export function periodRange(mode: PeriodMode, year: number, unit: number): [string, string] {
  if (mode === "year") return [`${year}-01-01`, `${year}-12-31`];
  const startMonth = mode === "quarter" ? (unit - 1) * 3 + 1 : unit;
  const endMonth = mode === "quarter" ? startMonth + 2 : unit;
  return [`${year}-${pad2(startMonth)}-01`, `${year}-${pad2(endMonth)}-${pad2(lastDayOfMonth(year, endMonth))}`];
}

/** 지금 값(`[start, end]`)에서 연/단위를 되읽는다. 해석 불가면 null
 * @param mode - 기간 단위.
 * @param value - 필드 값.
 */
export function parsePeriodSelection(mode: PeriodMode, value: unknown): { year: number; unit: number } | null {
  const start = Array.isArray(value) ? asText(value[0]) : "";
  const match = /^(\d{4})-(\d{2})/.exec(start);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (mode === "year") return { year, unit: 1 };
  if (mode === "quarter") return { year, unit: Math.floor((month - 1) / 3) + 1 };
  return { year, unit: month };
}

/** 고를 수 있는 한 줄 — 값과 문구. */
export interface FilterChoice<V> {
  /** 값. */
  value: V;
  /** 문구. */
  label: string;
}

/** `usePeriodFilter` 의 결과 — 연도 · 월(분기) 두 선택. */
export interface UsePeriodFilterReturn {
  /** 기간 단위. */
  mode: PeriodMode;
  /** 고른 연도 — 없으면 빈 글자. */
  year: number | "";
  /** 고른 월 · 분기 — 없으면 빈 글자. */
  unit: number | "";
  /** 연도 선택지 — 내년부터 6년 전까지(고른 해가 밖이면 덧붙임). */
  years: FilterChoice<number>[];
  /** 월 · 분기 선택지 — 연 모드면 빈 배열. */
  units: FilterChoice<number>[];
  /** 연도 선택의 이름(비었을 때 문구 · 접근성 이름). */
  yearName: string;
  /** 월 · 분기 선택의 이름. */
  unitName: string;
  /** 월 · 분기 선택을 그릴 것인가(연 모드면 false). */
  showUnit: boolean;
  /** 연도가 없어 월 · 분기 선택을 막을 것인가. */
  unitDisabled: boolean;
  /** 연도를 고른다 — 빈 글자면 조건을 지운다. */
  setYear: (year: number | "") => void;
  /** 월 · 분기를 고른다. */
  setUnit: (unit: number | "") => void;
  /** 입력 자리 class (`koko-filter-input`). */
  className: string;
}

/**
 * 월/분기/년 선택 필터의 상태 — 고르면 그 기간의 `[start, end]` 를 값으로 넣는다.
 * @param field - 필터 필드.
 * @param mode - 기간 단위.
 */
export function usePeriodFilter(field: FilterField, mode: PeriodMode): UsePeriodFilterReturn {
  const { ui } = useTableLabels();
  const now = new Date();
  const selected = parsePeriodSelection(mode, field.value);
  const year = selected?.year ?? "";
  const unit = selected?.unit ?? "";

  const years: number[] = [];
  const base = now.getFullYear();
  for (let y = base + 1; y >= base - 6; y -= 1) years.push(y);
  if (selected && !years.includes(selected.year)) years.push(selected.year);

  const unitCount = mode === "quarter" ? 4 : 12;
  const unitLabel = (u: number) => (mode === "quarter" ? ui.dateQuarterLabel(u) : ui.dateMonthName(u));

  const commit = (nextYear: number | "", nextUnit: number | "") => {
    if (nextYear === "") return field.onChange(undefined);
    const resolvedUnit = mode === "year" ? 1 : nextUnit === "" ? 1 : nextUnit;
    field.onChange(periodRange(mode, nextYear, resolvedUnit));
  };

  return {
    mode,
    year,
    unit,
    years: years.map((y) => ({ value: y, label: `${y}${ui.dateYearSuffix}` })),
    units: mode === "year" ? [] : Array.from({ length: unitCount }, (_, i) => i + 1).map((u) => ({ value: u, label: unitLabel(u) })),
    yearName: ui.dateUnitYear,
    unitName: mode === "quarter" ? ui.dateUnitQuarter : ui.dateUnitMonth,
    showUnit: mode !== "year",
    unitDisabled: year === "",
    setYear: (next) => commit(next, unit),
    setUnit: (next) => commit(year, next),
    className: slotClass("filterInput"),
  };
}

// ── 날짜 필터 ──

const DATE_RANGE_OPERATORS = new Set(["between", "betweenInclusive", "dateBetween"]);

/** 날짜 범위 입력(시작 ~ 끝 + 달력)을 그리는 필드인가 — 격자에서 두 칸을 차지한다 */
export function isDateRangeField(field: FilterField): boolean {
  return (field.variant === "date" || field.variant === "datetime") && DATE_RANGE_OPERATORS.has(field.operator);
}

/** 날짜 필터의 입력 모양 — 월/분기/년 선택 · 상대 기간 토큰 · 날짜 한 칸 · 범위 두 칸 · 값 없음(비어 있음) */
export type DateFilterMode = "period" | "token" | "single" | "range" | "valueless";

/** `useDateFilter` 의 결과 — 모양과 칸마다의 글자 · 확정 동작. */
export interface UseDateFilterReturn {
  /** 입력 모양. `period` 면 `usePeriodFilter(field, periodMode)` 를 쓴다. */
  mode: DateFilterMode;
  /** 월/분기/년 모드 — `mode === "period"` 일 때만. */
  periodMode: PeriodMode | null;
  /** 값 없는 연산자(`mode === "valueless"`)일 때 칸 대신 띄울 안내. */
  valuelessHint: string;
  /** 날짜 한 칸의 글자(`YYYY-MM-DD` 또는 빈 글자). */
  single: string;
  /** 범위 시작 글자. */
  from: string;
  /** 범위 끝 글자. */
  to: string;
  /** 한 칸을 바꾼다 — 빈 글자면 조건을 지운다. */
  setSingle: (next: string) => void;
  /** 범위를 바꾼다 — 한쪽만 있으면 열린 범위(`[start, null]` = 이상). 둘 다 비면 지운다. */
  setRange: (from: string, to: string) => void;
  /** 상대 기간 토큰 선택지(`inPeriod`). */
  periodTokens: FilterChoice<string>[];
  /** 고른 토큰 — 알 수 없는 값이면 빈 글자. */
  periodToken: string;
  /** "전체" 문구 — 토큰 선택의 빈 줄. */
  periodAllLabel: string;
  /** 토큰을 고르고 바로 조회한다 — 빈 글자면 지운다. */
  selectPeriodToken: (token: string) => void;
  /** 날짜 칸의 접근성 이름 — 머리글이 글자면 그것, 아니면 컬럼 id. */
  ariaLabel: string;
  /** 입력 자리 class (`koko-filter-input`). */
  className: string;
}

/**
 * 날짜 필터의 상태 — 범위 두 칸 · 날짜 한 칸 · 상대 기간 토큰 · 월/분기/년 선택 가운데 연산자와 컬럼이 정한 모양.
 *
 * 값은 `"2025-01-31"` 처럼 **날짜만** 보낸다. 서버가 이를 그 날 전체(반열림)로 해석하므로,
 * 시각을 붙여 보내면 마지막 날이 통째로 빠진다.
 *
 * @param field - 필터 필드.
 */
export function useDateFilter(field: FilterField): UseDateFilterReturn {
  const { ui } = useTableLabels();
  const isPeriod = field.operator === "inPeriod";
  const isRange = DATE_RANGE_OPERATORS.has(field.operator);
  const columnMode = dateFilterModeOf(field);
  // 월/분기/년 모드는 범위 연산자에서만 의미가 있다 — equals 등으로 바꾸면 날짜 한 칸으로 떨어진다
  const periodMode = isRange && columnMode && PERIOD_MODES.has(columnMode) ? (columnMode as PeriodMode) : null;
  const current = Array.isArray(field.value) ? field.value : [undefined, undefined];

  const [from, setFrom] = useState(asText(current[0]));
  const [to, setTo] = useState(asText(current[1]));
  const [single, setSingleText] = useState(Array.isArray(field.value) ? "" : asText(field.value));

  // 바깥 값이 바뀌면(초기화·프리셋·URL 복원) 세 칸을 모두 다시 맞춘다 — 값이 비면 범위 칸도 비워야 한다
  useEffect(() => {
    const range = Array.isArray(field.value) ? field.value : undefined;
    setFrom(asText(range?.[0]));
    setTo(asText(range?.[1]));
    setSingleText(range ? "" : asText(field.value));
  }, [field.value]);

  const mode: DateFilterMode = isValuelessOperator(field.operator) ? "valueless"
    : periodMode ? "period" : isPeriod ? "token" : isRange ? "range" : "single";

  return {
    mode,
    periodMode,
    valuelessHint: ui.emptyOnlyHint,
    single,
    from,
    to,
    setSingle: (next) => { setSingleText(next); field.onChange(next || undefined); },
    setRange: (nextFrom, nextTo) => {
      setFrom(nextFrom);
      setTo(nextTo);
      field.onChange(!nextFrom && !nextTo ? undefined : [nextFrom || null, nextTo || null]);
    },
    periodTokens: PERIOD_TOKENS.map((token) => ({ value: token, label: periodLabel(ui, token) })),
    periodToken: PERIOD_TOKENS.includes(String(field.value)) ? String(field.value) : "",
    periodAllLabel: ui.periodAll,
    selectPeriodToken: (token) => {
      field.onChange(token || undefined);
      field.apply?.();
    },
    ariaLabel: filterFieldName(field),
    className: slotClass("filterInput"),
  };
}

// ── 날짜 글자 칸 ──

/** `useDateText` 가 받는 것. */
export interface UseDateTextOptions {
  /** 확정된 날짜(`YYYY-MM-DD` 또는 빈 글자). */
  value: string;
  /** 완성된 날짜(또는 지운 빈 글자)를 받는다. */
  onCommit: (next: string) => void;
}

/** `useDateText` 의 결과 — 칸의 글자와 오류 표시, 입력 이벤트에 걸 동작. */
export interface UseDateTextReturn {
  /** 칸의 글자 — 치는 중의 `2026-0` 같은 중간 상태도 담는다. */
  text: string;
  /** 초점이 칸에 있는가. */
  focused: boolean;
  /** 덜 쳤거나 달력에 없는 날인가. */
  invalid: boolean;
  /** 오류로 칠할 것인가 — 치는 동안은 칠하지 않는다. */
  error: boolean;
  /** 글자가 바뀔 때 — 숫자만 남겨 `YYYY-MM-DD` 로 맞추고, 8자리가 맞는 날이면 확정한다. 다 지우면 빈 값을 확정한다. */
  onChange: (raw: string) => void;
  /** 초점이 들어올 때. */
  onFocus: () => void;
  /** 초점이 나갈 때 — 틀린 글자는 확정된 값으로 되돌린다. */
  onBlur: () => void;
}

/**
 * 숫자 8자리 → `YYYY-MM-DD` 자동 포맷 날짜 칸의 상태. 완성된(달력에 있는) 날짜만 확정하고, 지우면 빈 글자를 확정한다.
 * @param options - 확정된 값과 확정 함수.
 */
export function useDateText({ value, onCommit }: UseDateTextOptions): UseDateTextReturn {
  const [text, setText] = useState(value);
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setText(value); }, [value, focused]);

  const digits = text.replace(/\D/g, "");
  const invalid = digits.length > 0 && (digits.length < 8 || !parseDateString(text));
  return {
    text,
    focused,
    invalid,
    error: invalid && !focused,
    onChange: (raw) => {
      const formatted = formatDateDigits(raw);
      setText(formatted);
      const nextDigits = formatted.replace(/\D/g, "");
      if (nextDigits.length === 0) onCommit("");
      else if (nextDigits.length === 8 && parseDateString(formatted)) onCommit(formatted);
    },
    onFocus: () => setFocused(true),
    onBlur: () => { setFocused(false); if (invalid) { setText(value); } },
  };
}

// ── 팝오버 기준점 ──

/** `usePopoverAnchor` 의 결과 — 팝오버 · 메뉴의 기준 요소. */
export interface UsePopoverAnchorReturn {
  /** 기준 요소 — 닫혀 있으면 null. */
  anchor: HTMLElement | null;
  /** 열려 있는가. */
  isOpen: boolean;
  /** 이 요소를 기준으로 연다. */
  open: (anchor: HTMLElement | null) => void;
  /** 닫는다. */
  close: () => void;
}

/** 팝오버 · 메뉴 하나의 열림 상태 — 기준 요소를 쥐고 있으면 열린 것이다. */
export function usePopoverAnchor(): UsePopoverAnchorReturn {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  return { anchor, isOpen: !!anchor, open: setAnchor, close };
}

/** `useDateField` 의 결과 — 날짜 한 칸 + 달력 팝오버. */
export interface UseDateFieldReturn extends UsePopoverAnchorReturn {
  /** 확정된 날짜(없으면 null). */
  selected: Date | null;
  /** 달력에 보이는 달(1일). */
  month: Date;
  /** 보이는 달을 바꾼다. */
  setMonth: (month: Date) => void;
  /** 달력 아이콘 — 확정된 날의 달(없으면 이번 달)로 맞추고 연다. */
  openCalendar: (anchor: HTMLElement) => void;
  /** 달력에서 날을 고른다 — 확정하고 닫는다. */
  pick: (date: Date) => void;
}

/**
 * 날짜 한 칸(`DateField`)의 달력 상태.
 * @param options - 확정된 값과 바꾸는 함수.
 */
export function useDateField({ value, onChange }: { value: string; onChange: (next: string) => void }): UseDateFieldReturn {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const selected = parseDateString(value);
  const [month, setMonth] = useState(() => startOfMonth(selected ?? new Date()));
  return {
    anchor,
    isOpen: !!anchor,
    open: setAnchor,
    close: () => setAnchor(null),
    selected,
    month,
    setMonth,
    openCalendar: (el) => { setMonth(startOfMonth(parseDateString(value) ?? new Date())); setAnchor(el); },
    pick: (d) => { onChange(toDateString(d)); setAnchor(null); },
  };
}
