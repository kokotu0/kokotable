'use client';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type RefObject, type UIEvent } from "react";
import { useAppDefaults as useAppTableDefaults } from "../../../../core/src/options/appDefaults";
import { useTableLabels } from "../provider";
import { quickRanges, toDateString, weekdayLabels } from "./date";

/**
 * 범위 달력의 상태 — 날짜 · 월 · 연 **세 단위가 같은 규칙**으로 움직인다.
 *
 * - 한 번은 시작, 두 번째가 끝. 날짜든 월이든 연이든 같다(3월과 7월을 누르면 3/1~7/31).
 * - 셋 다 블록(달 · 해 · 연대)을 이어 붙여 흐르고, 스크롤이 끝에 닿으면 더 붙는다.
 * - 고르는 것과 보는 자리는 남이다 — 칸을 눌러도 목록이 다시 깔리지 않고, 자리를 옮기는 것은 길잡이뿐이다.
 */

/** 한 번에 이어 붙이는 블록 수 */
const CHUNK = 6;
/** 스크롤이 끝에서 이만큼 안쪽에 들어오면 더 붙인다 (px) */
const EDGE = 200;

/** 범위 달력의 보기 단위. */
export type RangeUnit = "days" | "months" | "years";

interface YM { y: number; m: number }

const pad2 = (n: number) => String(n).padStart(2, "0");
const isoOf = (y: number, m: number, d: number) => `${y}-${pad2(m + 1)}-${pad2(d)}`;
const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const ymOf = (s: string): YM => ({ y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)) - 1 });
const shiftMonth = (b: YM, n: number) => {
  const d = new Date(b.y, b.m + n, 1);
  return { y: d.getFullYear(), m: d.getMonth() };
};
/** 지금 보기에서 초점이 속한 블록의 열쇠 — 스크롤이 찾아갈 이름 */
const blockKeyOf = (view: RangeUnit, f: YM) =>
  (view === "days" ? `${f.y}-${f.m}` : view === "months" ? `y${f.y}` : `d${Math.floor(f.y / 10) * 10}`);

/** 날짜 보기의 한 칸 — 칸 격자에 선으로 범위를 두른다. */
export interface RangeDayCell {
  /** `YYYY-MM-DD` — 칸 단추의 접근성 이름. */
  iso: string;
  /** 일(1–31). */
  day: number;
  /** 시작 또는 끝 — 동그라미로 채운다. */
  edge: boolean;
  /** 오늘인가. */
  isToday: boolean;
  /** 범위 띠를 칠할 것인가(사이 또는 다른 날에 걸친 끝점). */
  banded: boolean;
  /** 위아래 선을 그을 것인가 — 띠이거나 열린 범위의 끝점. */
  outlined: boolean;
  /** 왼쪽 변을 막고 둥글게 — 시작 또는 열린 범위의 시작. */
  capL: boolean;
  /** 오른쪽 변을 막고 둥글게 — 끝 또는 열린 범위의 끝. */
  capR: boolean;
  /** 이 날을 누른다. */
  pick: () => void;
}

/** 월 · 연 보기의 한 칸 — 범위에 꼭 맞으면 채우고, 걸치기만 하면 옅게. */
export interface RangePeriodCell {
  /** 열쇠. */
  key: number;
  /** 보이는 글자(짧다). */
  label: string;
  /** 접근성 이름 — "2026년 3월" 처럼 어느 해인지까지. */
  ariaLabel: string;
  /** 칸 높이(px) — 월 40, 연 38. */
  height: number;
  /** 칸 전체가 닫힌 범위 안인가. */
  covered: boolean;
  /** 닫힌 범위에 걸치는가. */
  touches: boolean;
  /** 채울 것인가 — 범위 안이거나 열린 범위의 끝점이 든 칸. */
  on: boolean;
  /** 오늘이 든 칸인가. */
  hasToday: boolean;
  /** 이 칸을 누른다. */
  pick: () => void;
}

/** 이어 붙인 블록 하나 — 날짜 보기면 한 달, 월 보기면 한 해, 연 보기면 한 연대. */
export type RangeCalendarBlock =
  | { kind: "days"; key: string; label: string; /** 1일 앞의 빈 칸 수(일요일 0). */ lead: number; cells: RangeDayCell[] }
  | { kind: "months" | "years"; key: string; label: string; cells: RangePeriodCell[] };

/** 요약 띠의 한쪽(시작 · 끝) 단추. */
export interface RangeEndChip {
  /** 보이는 글자 — 날짜, 또는 비었을 때의 문구. */
  text: string;
  /** 모양 — 이쪽을 고르는 중 · 정해짐 · 비어 있음. */
  state: "editing" | "firm" | "soft";
  /** 접근성 이름. */
  ariaLabel: string;
  /** 누른다 — 고르는 중이면 그만두고, 정해졌으면 그 자리로 가서 이쪽만 다시 고르고, 비었으면 이쪽을 고를 차례가 된다. */
  onClick: () => void;
  /** 이쪽을 비우는 단추를 그릴 것인가. */
  canDrop: boolean;
  /** 비우기 단추의 접근성 이름. */
  dropAriaLabel: string;
  /** 이쪽을 비운다. */
  drop: () => void;
  /** 이쪽만 정해진 열린 범위인가 — 묶음 바탕을 옅게 칠한다. */
  highlighted: boolean;
}

/** 길잡이 단추 — 위(올라감) 또는 아래(내려감). */
export interface RangeNavButton {
  /** 갈 단위. */
  unit: RangeUnit;
  /** 문구. */
  label: string;
  /** 간다. */
  go: () => void;
}

/** 지름길(빠른 기간) 칩. */
export interface RangeQuickChip {
  /** 기간 토큰. */
  id: string;
  /** 문구. */
  label: string;
  /** 지금 범위와 같은가. */
  active: boolean;
  /** 고른다. */
  pick: () => void;
}

/** `useRangeCalendar` 가 받는 것. */
export interface UseRangeCalendarOptions {
  /** `YYYY-MM-DD` 또는 빈 문자열. */
  from: string;
  /** `YYYY-MM-DD` 또는 빈 문자열. */
  to: string;
  /** 바뀐 범위를 받는다 — 한쪽이 빈 열린 범위도 온다. */
  onChange: (from: string, to: string) => void;
  /** 범위를 다 고쳤을 때 — 닫을지는 `closeOnSelect` 가 정한다. */
  onDone?: () => void;
  /** 다 고르면 닫을 것인가 — 미지정이면 앱 기본값(`dateCloseOnSelect`), 그것도 없으면 false. */
  closeOnSelect?: boolean;
}

/** `useRangeCalendar` 의 결과 — 요약 · 길잡이 · 요일 · 블록 · 지름길의 데이터와 스크롤 연결. */
export interface UseRangeCalendarReturn {
  /** 범위 시작(없으면 null). */
  start: string | null;
  /** 범위 끝(없으면 null). */
  end: string | null;
  /** 보기 단위. */
  view: RangeUnit;
  /** 요약 띠의 시작 단추. */
  startChip: RangeEndChip;
  /** 요약 띠의 끝 단추. */
  endChip: RangeEndChip;
  /** 위로 가는 길잡이(왼쪽) — 차례대로. */
  navUp: RangeNavButton[];
  /** 아래로 가는 길잡이(오른쪽) — 차례대로. */
  navDown: RangeNavButton[];
  /** 요일 머리 — 날짜 보기에서만 그린다. */
  weekdays: string[];
  /** 이어 붙인 블록 — 렌더러는 블록마다 `data-block={key}` 를 달아야 스크롤이 찾아간다. */
  blocks: RangeCalendarBlock[];
  /** 블록 목록을 담는 스크롤 영역에 거는 ref — 영역은 `position: relative` 여야 한다. */
  scrollerRef: RefObject<HTMLDivElement | null>;
  /** 스크롤 영역의 onScroll — 끝에 닿으면 블록을 더 붙인다. */
  onScroll: (event?: UIEvent<HTMLElement>) => void;
  /** 지름길 칩. */
  quick: RangeQuickChip[];
  /** 지름길 줄에 거는 ref — 오른쪽에 더 남았는지 잰다. */
  quickBarRef: RefObject<HTMLDivElement | null>;
  /** 지름길 줄이 오른쪽으로 더 남았는가 — 끝을 흐리게 한다. */
  quickMore: boolean;
  /** 지름길 줄의 onScroll. */
  onQuickScroll: (event?: UIEvent<HTMLElement>) => void;
}

/**
 * 월 · 연 칸의 칠하기 — 범위에 꼭 맞으면 채우고, 걸치기만 하면 옅게, 열린 범위의 끝점이 든 칸도 채운다.
 * @param cell - 칸의 기간과 지금 범위 · 오늘.
 */
export function rangePeriodCellState({ from, to, start, end, today }: {
  from: string; to: string; start: string | null; end: string | null; today: string;
}): Pick<RangePeriodCell, "covered" | "touches" | "on" | "hasToday"> {
  const closed = !!start && !!end;
  const covered = closed && from >= start! && to <= end!;
  const touches = closed && from <= end! && to >= start!;
  const openMark = !closed
    && ((!!start && from <= start && to >= start) || (!!end && from <= end && to >= end));
  const hasToday = from <= today && to >= today;
  return { covered, touches, on: covered || openMark, hasToday };
}

/**
 * 범위 달력(`RangeCalendar`)의 상태 — 두 번 눌러 범위 · 한쪽만 다시 잡기 · 열린 범위 · 끝없는 스크롤 · 지름길.
 * 렌더러는 데이터를 그리기만 하고, 스크롤 영역에 `scrollerRef` · `onScroll`, 블록마다 `data-block` 을 단다.
 *
 * @param options - 지금 범위 · 바꾸는 함수 · 닫기.
 */
export function useRangeCalendar({ from, to, onChange, onDone, closeOnSelect }: UseRangeCalendarOptions): UseRangeCalendarReturn {
  const { ui } = useTableLabels();
  const start = from || null;
  const end = to || null;
  const closed = !!start && !!end;

  const [view, setView] = useState<RangeUnit>("days");
  /** 보고 있는 자리 — **고르는 것으로는 안 바뀐다** */
  const [focus, setFocus] = useState<YM>(() => (start ? ymOf(start) : ymOf(toDateString(new Date()))));
  /** 마지막으로 누른 칸 — 내려가는 길잡이가 어디로 갈지에만 쓴다 */
  const cursor = useRef<YM>(focus);
  const anchor = useRef<{ from: string; to: string } | null>(closed ? { from: start!, to: end! } : null);
  /**
   * 다음 클릭이 범위를 **넓히는가** — 날짜를 한 번 찍으면 켜진다.
   * 한 번만 찍은 것은 "시작일만 정해진 열린 범위" 라는 쓸 수 있는 값이라 화면에는 안 나온다.
   */
  const [armed, setArmed] = useState(false);
  /** 한쪽만 다시 잡는 중인가 — 다음 한 번의 클릭이 그 끝만 옮기고 반대쪽은 그대로 둔다 */
  const [editing, setEditing] = useState<"start" | "end" | null>(null);
  /** 스크롤해 달라는 요청. 이 숫자가 올라갈 때만 옮긴다 */
  const [jump, setJump] = useState(0);
  const [span, setSpan] = useState({ lo: -CHUNK * 2, hi: CHUNK * 2 });

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const grewFrom = useRef<number | null>(null);

  const appCloseOnSelect = useAppTableDefaults().dateCloseOnSelect;
  const closeAfter = closeOnSelect ?? appCloseOnSelect ?? false;
  const done = useCallback(() => { if (closeAfter) onDone?.(); }, [closeAfter, onDone]);

  const today = toDateString(new Date());
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 날이 바뀌면 다시 센다
  const quickList = useMemo(() => quickRanges(new Date(), ui), [ui, today]);
  const activeQuick = quickList.find((q) => toDateString(q.range[0]) === start && toDateString(q.range[1]) === end)?.id;

  // 지름길 줄이 오른쪽으로 더 남았는지 — 흐림을 켜고 끄는 데만 쓴다
  const quickBarRef = useRef<HTMLDivElement | null>(null);
  const [quickMore, setQuickMore] = useState(false);
  const measureQuick = useCallback(() => {
    const el = quickBarRef.current;
    if (el) setQuickMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 1);
  }, []);
  useLayoutEffect(measureQuick, [measureQuick, quickList.length]);

  const goTo = useCallback((next: YM, unit?: RangeUnit, edit: "start" | "end" | null = null) => {
    setFocus(next);
    setArmed(false);
    setEditing(edit);
    if (unit) setView(unit);
    setSpan({ lo: -CHUNK * 2, hi: CHUNK * 2 });
    setJump((n) => n + 1);
  }, []);

  // 한쪽만 고를 차례로 — 두 번 클릭이 진행 중이었다면 끝난 것으로 본다(같은 상황을 두 상태가 말하지 않게)
  const pickSide = useCallback((side: "start" | "end") => { setArmed(false); setEditing(side); }, []);

  /** 단위 하나를 누른다 — 한 번은 시작, 두 번째가 끝 (앞뒤 순서는 알아서 맞춘다) */
  const tap = useCallback((a: string, b: string, cur: YM) => {
    cursor.current = cur;
    // 한쪽만 다시 잡는 중이면 그 끝만 옮긴다. 뒤집히면 둘을 맞바꾼다
    if (editing) {
      // 반대쪽이 비어 있으면 **비운 채로** 둔다 — 그래야 "시작만" 또는 "끝만" 을 바로 줄 수 있다
      let nextFrom = editing === "start" ? a : (start ?? "");
      let nextTo = editing === "end" ? b : (end ?? "");
      // 뒤집히면 누른 단위가 반대쪽 끝이 된다 — 그 단위의 맞는 경계(시작이면 a, 끝이면 b)를 써야 단위가 통째로 든다.
      // 그대로 맞바꾸면 끝 자리에 단위의 첫날이 가서 고른 달이 하루로 줄었다
      if (nextFrom && nextTo && nextFrom > nextTo) [nextFrom, nextTo] = editing === "start" ? [nextTo, b] : [a, nextFrom];
      setEditing(null);
      setArmed(false);
      anchor.current = { from: nextFrom || a, to: nextTo || b };
      onChange(nextFrom, nextTo);
      if (nextFrom && nextTo) done();
      return;
    }
    if (!armed || !anchor.current) {
      anchor.current = { from: a, to: b };
      setArmed(true);
      onChange(a, "");
      return;
    }
    const prev = anchor.current;
    anchor.current = { from: a, to: b };
    setArmed(false);
    onChange(a < prev.from ? a : prev.from, b > prev.to ? b : prev.to);
    done();
  }, [armed, editing, start, end, onChange, done]);

  /**
   * 요청이 올 때마다 그 블록을 **맨 위**로 올린다 — 어느 자리에 있다가 눌러도 늘 같은 위치가 된다.
   * `offsetTop` 은 스크롤 영역이 `offsetParent` 라야 맞다. 팝오버가 전환 중이면 첫 측정이 제자리가 아니라 다음 프레임에 한 번 더 맞춘다.
   */
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return undefined;
    const key = blockKeyOf(view, focus);
    const put = () => {
      const node = el.querySelector<HTMLElement>(`[data-block="${key}"]`);
      if (node) el.scrollTop = node.offsetTop;
    };
    put();
    const raf = requestAnimationFrame(put);
    return () => cancelAnimationFrame(raf);
  }, [jump, view, focus.y, focus.m]);

  /** 위로 붙인 직후 보던 자리를 지킨다 — 안 하면 화면이 아래로 튄다 */
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el || grewFrom.current == null) return;
    el.scrollTop += el.scrollHeight - grewFrom.current;
    grewFrom.current = null;
  }, [span]);

  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    if (el.scrollTop < EDGE) {
      grewFrom.current = el.scrollHeight;
      setSpan((s) => ({ ...s, lo: s.lo - CHUNK }));
    } else if (el.scrollTop + el.clientHeight > el.scrollHeight - EDGE) {
      setSpan((s) => ({ ...s, hi: s.hi + CHUNK }));
    }
  };

  const blocks = useMemo(() => {
    const out: RangeCalendarBlock[] = [];
    for (let k = span.lo; k <= span.hi; k += 1) {
      if (view === "days") {
        const b = shiftMonth(focus, k);
        const n = lastDay(b.y, b.m);
        const cells: RangeDayCell[] = [];
        for (let d = 1; d <= n; d += 1) {
          const day = isoOf(b.y, b.m, d);
          const isStart = day === start;
          const isEnd = day === end;
          const edge = isStart || isEnd;
          const inside = closed && day > start! && day < end!;
          const spanning = closed && start !== end;
          // 한쪽만 정해진 것도 그 자체로 값이다 — 끝을 기다리는 중이라고 표시를 숨기지 않는다
          const openR = !closed && isStart;
          const openL = !closed && isEnd;
          const banded = inside || (edge && spanning);
          cells.push({
            iso: day,
            day: d,
            edge,
            isToday: day === today,
            banded,
            outlined: banded || openR || openL,
            capL: (isStart && spanning) || openR,
            capR: (isEnd && spanning) || openL,
            pick: () => tap(day, day, { y: b.y, m: b.m }),
          });
        }
        out.push({
          kind: "days",
          key: `${b.y}-${b.m}`,
          label: `${b.m === 0 ? `${b.y}${ui.dateYearSuffix} ` : ""}${ui.dateMonthName(b.m + 1)}`,
          lead: new Date(b.y, b.m, 1).getDay(),
          cells,
        });
      } else if (view === "months") {
        const yy = focus.y + k;
        out.push({
          kind: "months",
          key: `y${yy}`,
          label: `${yy}${ui.dateYearSuffix}`,
          cells: Array.from({ length: 12 }, (_, i) => {
            const a = isoOf(yy, i, 1);
            const b2 = isoOf(yy, i, lastDay(yy, i));
            return {
              key: i,
              label: ui.dateMonthName(i + 1),
              ariaLabel: ui.dateMonthTitle(yy, i + 1),
              height: 40,
              ...rangePeriodCellState({ from: a, to: b2, start, end, today }),
              pick: () => tap(a, b2, { y: yy, m: i }),
            };
          }),
        });
      } else {
        const d0 = Math.floor(focus.y / 10) * 10 + k * 10;
        out.push({
          kind: "years",
          key: `d${d0}`,
          label: `${d0}${ui.dateDecadeSuffix}`,
          cells: Array.from({ length: 10 }, (_, i) => {
            const yy = d0 + i;
            const a = isoOf(yy, 0, 1);
            const b2 = isoOf(yy, 11, 31);
            return {
              key: yy,
              label: String(yy),
              ariaLabel: `${yy}${ui.dateYearSuffix}`,
              height: 38,
              ...rangePeriodCellState({ from: a, to: b2, start, end, today }),
              pick: () => tap(a, b2, { y: yy, m: cursor.current.m }),
            };
          }),
        });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, focus.y, focus.m, span, start, end, closed, today, tap, ui]);

  const chip = (side: "start" | "end"): RangeEndChip => {
    const value = side === "start" ? start : end;
    const other = side === "start" ? end : start;
    return {
      text: value ?? (editing === side
        ? (side === "start" ? ui.dateFrom : ui.dateTo)
        : (side === "start" ? ui.dateOpenStart : ui.dateOpenEnd)),
      state: editing === side ? "editing" : value ? "firm" : "soft",
      ariaLabel: side === "start" ? ui.dateGoToStart : ui.dateGoToEnd,
      // 고르는 중에 다시 누르면 그만둔다 — 값을 안 건드리고 빠지는 길이 있어야 한다
      onClick: () => (editing === side ? setEditing(null) : value ? goTo(ymOf(value), undefined, side) : pickSide(side)),
      canDrop: !!value,
      dropAriaLabel: side === "start" ? ui.dateDropStart : ui.dateDropEnd,
      drop: () => (side === "start" ? onChange("", to) : onChange(from, "")),
      highlighted: !!value && !other,
    };
  };

  const navUp: RangeNavButton[] = [];
  if (view !== "years") navUp.push({ unit: "years", label: ui.dateUnitYear, go: () => { setView("years"); setArmed(false); setJump((n) => n + 1); } });
  if (view === "days") navUp.push({ unit: "months", label: ui.dateUnitMonth, go: () => { setView("months"); setArmed(false); setJump((n) => n + 1); } });
  const navDown: RangeNavButton[] = [];
  if (view === "years") navDown.push({ unit: "months", label: ui.dateUnitMonth, go: () => goTo({ y: cursor.current.y, m: focus.m }, "months") });
  if (view !== "days") {
    navDown.push({
      unit: "days", label: ui.dateUnitDay,
      go: () => goTo(view === "years" ? { ...cursor.current } : { y: focus.y, m: cursor.current.m }, "days"),
    });
  }

  return {
    start,
    end,
    view,
    startChip: chip("start"),
    endChip: chip("end"),
    navUp,
    navDown,
    weekdays: weekdayLabels(ui),
    blocks,
    scrollerRef,
    onScroll,
    quick: quickList.map((q) => ({
      id: q.id,
      label: q.label,
      active: activeQuick === q.id,
      pick: () => {
        // 달력을 열어 둔 채 자정을 넘길 수 있다 — 누른 날로 센다
        const [from, to] = quickRanges(new Date(), ui).find((now) => now.id === q.id)!.range.map(toDateString) as [string, string];
        anchor.current = { from, to };
        setArmed(false);
        onChange(from, to);
        done();
      },
    })),
    quickBarRef,
    quickMore,
    onQuickScroll: measureQuick,
  };
}
