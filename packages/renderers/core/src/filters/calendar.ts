'use client';
import { useState } from "react";
import { useTableLabels } from "../provider";
import { addDays, addMonths, sameDay, startOfDay, toDateString, weekdayLabels } from "./date";

/** 머리를 누를 때마다 한 단계 위로 — 일 → 월 → 연 → (다시 일) */
export type CalendarView = "day" | "month" | "year";
const NEXT_CALENDAR_VIEW: Record<CalendarView, CalendarView> = { day: "month", month: "year", year: "day" };
/** 연 격자 한 판 — 12년씩 넘긴다 */
export const CALENDAR_YEARS_PER_PAGE = 12;
const yearPageStart = (year: number) => Math.floor(year / CALENDAR_YEARS_PER_PAGE) * CALENDAR_YEARS_PER_PAGE;

/** 한 달 격자의 한 칸. */
export interface MonthGridDay {
  /** 그 날 0시. */
  date: Date;
  /** 칸의 열쇠(`date.getTime()`). */
  key: number;
  /** `YYYY-MM-DD` — 칸 단추의 접근성 이름. */
  iso: string;
  /** 일(1–31). */
  day: number;
  /** 앞뒤 달의 날인가. */
  outside: boolean;
  /** 빈 칸으로 둘 것인가 — 이어 붙여 그릴 때 앞뒤 달의 날. */
  blank: boolean;
  /** 범위 시작일인가. */
  isStart: boolean;
  /** 범위 끝일(또는 미리 보는 끝)인가. */
  isEnd: boolean;
  /** 시작 또는 끝 — 동그라미로 채운다. */
  edge: boolean;
  /** 시작과 끝 사이인가. */
  between: boolean;
  /** 시작과 끝이 다른 날인가 — 끝점 칸의 띠를 칠할지. */
  spanning: boolean;
  /** 오늘인가. */
  isToday: boolean;
}

/** `monthGridDays` 가 받는 것. */
export interface MonthGridOptions {
  /** 그릴 달(1일). */
  month: Date;
  /** 범위 시작(단일 날짜면 고른 날). */
  start: Date | null;
  /** 범위 끝. */
  end: Date | null;
  /** 범위를 고르는 중 마우스가 올라간 날 — 끝으로 미리 칠한다. */
  hover?: Date | null;
  /** 앞뒤 달 날짜를 빈 칸으로 둘지 — 달을 이어 그릴 때는 켠다(같은 날이 두 번 나오지 않게). */
  blankOutside?: boolean;
  /** 오늘(기본: 지금). */
  today?: Date;
}

/**
 * 한 달 격자의 칸 목록 — 일요일부터. 이어 그리면 필요한 주만, 아니면 6주(42칸) 고정.
 * 시작만 고른 상태에서 `hover` 가 시작 뒤면 `[start, hover]` 를 미리 칠한다.
 *
 * @param options - 달 · 범위 · 미리 보기.
 */
export function monthGridDays({
  month, start, end, hover, blankOutside = false, today = startOfDay(new Date()),
}: MonthGridOptions): MonthGridDay[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const gridStart = addDays(first, -first.getDay());
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  // 이어 그릴 때는 필요한 주만 — 6주 고정이면 달 사이에 빈 줄이 생겨 흐름이 끊긴다
  const cells = blankOutside ? Math.ceil((first.getDay() + daysInMonth) / 7) * 7 : 42;
  // 시작만 고른 상태에서 hover 하면 [start, hover] 를 미리 보여 준다
  const previewEnd = end ?? (start && hover && hover.getTime() >= start.getTime() ? hover : null);
  const spanning = !!start && !!previewEnd && !sameDay(start, previewEnd);
  return Array.from({ length: cells }, (_, i) => {
    const d = addDays(gridStart, i);
    const outside = d.getMonth() !== month.getMonth();
    const isStart = sameDay(d, start);
    const isEnd = sameDay(d, previewEnd);
    return {
      date: d,
      key: d.getTime(),
      iso: toDateString(d),
      day: d.getDate(),
      outside,
      blank: outside && blankOutside,
      isStart,
      isEnd,
      edge: isStart || isEnd,
      between: !!start && !!previewEnd && d.getTime() > start.getTime() && d.getTime() < previewEnd.getTime(),
      spanning,
      isToday: sameDay(d, today),
    };
  });
}

/** 달력의 달 · 연 칸. */
export interface CalendarCell {
  /** 열쇠 — 달이면 0–11, 연이면 연도. */
  key: number;
  /** 보이는 글자. */
  label: string;
  /** 접근성 이름. */
  ariaLabel: string;
  /** 고른 값이 든 칸인가. */
  selected: boolean;
  /** 오늘이 든 칸인가. */
  isToday: boolean;
  /** 이 칸으로 내려간다(연 → 월, 월 → 일). */
  pick: () => void;
}

/** `useMonthCalendar` 가 받는 것. */
export interface UseMonthCalendarOptions {
  /** 보이는 달(1일). */
  month: Date;
  /** 보이는 달을 바꾼다. */
  onMonthChange: (next: Date) => void;
  /** 고른 날 — 칠하는 칸은 보고 있는 달이 아니라 이 값이다. */
  picked: Date | null;
}

/** `useMonthCalendar` 의 결과 — 한 장 달력의 보기 단계와 머리 · 화살표 · 칸. */
export interface UseMonthCalendarReturn {
  /** 보고 있는 단계. */
  view: CalendarView;
  /** 머리 글 — 일이면 `2026년 9월`, 월이면 `2026년`, 연이면 `2016 ~ 2027`. */
  title: string;
  /** 머리 단추의 접근성 이름 — 누르면 갈 단계를 말한다. */
  titleAriaLabel: string;
  /** 머리를 누른다 — 한 단계 위로(연 다음은 다시 일). */
  cycleView: () => void;
  /** 앞 화살표의 접근성 이름(보는 단계를 따라간다). */
  prevLabel: string;
  /** 뒤 화살표의 접근성 이름. */
  nextLabel: string;
  /** 화살표 — 일이면 한 달, 월이면 한 해, 연이면 12년. */
  shift: (dir: 1 | -1) => void;
  /** 연 보기의 칸(12개). */
  years: CalendarCell[];
  /** 월 보기의 칸(12개). */
  months: CalendarCell[];
  /** 요일 머리 일곱 칸 — 일요일부터. */
  weekdays: string[];
}

/**
 * 한 달 달력(앞뒤 화살표가 달린 한 장)의 상태 — 머리를 누르면 달 고르기, 한 번 더 누르면 연 고르기로 올라가고,
 * 고르면 그만큼 내려온다. 화살표는 보고 있는 단계를 따라간다.
 *
 * @param options - 보이는 달 · 바꾸는 함수 · 고른 날.
 */
export function useMonthCalendar({ month, onMonthChange, picked }: UseMonthCalendarOptions): UseMonthCalendarReturn {
  const { ui } = useTableLabels();
  const [view, setView] = useState<CalendarView>("day");
  const today = startOfDay(new Date());
  const isPickedMonth = (m: number) => !!picked && picked.getFullYear() === month.getFullYear() && picked.getMonth() === m;
  // 머리 글과 화살표는 보고 있는 단계를 따라간다
  const pageStart = yearPageStart(month.getFullYear());
  const title =
    view === "day" ? ui.dateMonthTitle(month.getFullYear(), month.getMonth() + 1)
    : view === "month" ? `${month.getFullYear()}${ui.dateYearSuffix}`
    : `${pageStart} ~ ${pageStart + CALENDAR_YEARS_PER_PAGE - 1}`;
  const navLabel =
    view === "day" ? { prev: ui.datePrevMonth, next: ui.dateNextMonth }
    : view === "month" ? { prev: ui.datePrevYear, next: ui.dateNextYear }
    : { prev: ui.datePrevYears(CALENDAR_YEARS_PER_PAGE), next: ui.dateNextYears(CALENDAR_YEARS_PER_PAGE) };
  return {
    view,
    title,
    titleAriaLabel: ui.dateHeaderSwitch(title, NEXT_CALENDAR_VIEW[view]),
    cycleView: () => setView(NEXT_CALENDAR_VIEW[view]),
    prevLabel: navLabel.prev,
    nextLabel: navLabel.next,
    shift: (dir) => {
      if (view === "day") onMonthChange(addMonths(month, dir));
      else if (view === "month") onMonthChange(new Date(month.getFullYear() + dir, month.getMonth(), 1));
      else onMonthChange(new Date(month.getFullYear() + dir * CALENDAR_YEARS_PER_PAGE, month.getMonth(), 1));
    },
    years: Array.from({ length: CALENDAR_YEARS_PER_PAGE }, (_, i) => pageStart + i).map((y) => ({
      key: y,
      label: String(y),
      ariaLabel: `${y}${ui.dateYearSuffix}`,
      selected: y === picked?.getFullYear(),
      isToday: y === today.getFullYear(),
      pick: () => { onMonthChange(new Date(y, month.getMonth(), 1)); setView("month"); },
    })),
    months: Array.from({ length: 12 }, (_, m) => ({
      key: m,
      label: ui.dateMonthName(m + 1),
      ariaLabel: ui.dateMonthTitle(month.getFullYear(), m + 1),
      selected: isPickedMonth(m),
      isToday: m === today.getMonth() && month.getFullYear() === today.getFullYear(),
      pick: () => { onMonthChange(new Date(month.getFullYear(), m, 1)); setView("day"); },
    })),
    weekdays: weekdayLabels(ui),
  };
}
