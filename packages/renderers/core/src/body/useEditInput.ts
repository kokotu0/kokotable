'use client';
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject, type SyntheticEvent } from "react";
import type { EditKind, EditSpec, SelectOption } from "../../../../core/src/types/column";

const pad2 = (n: number) => String(n).padStart(2, "0");
const toDateText = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const PLAIN_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** 시간대가 붙은 글자(`…Z`, `…+09:00`) — 되쓸 때도 시간대를 지켜 ISO 로 쓴다 */
const ZONED = /(?:Z|[+-]\d{2}:?\d{2})$/;

/**
 * 칸 값 → 날짜 칸의 `YYYY-MM-DD` 와 시각 `HH:mm`. 칸의 표시(`formatByDataType`)와 같이 그 지역 시각으로 읽는다.
 * @param value - 칸 값(`Date` · epoch ms · 글자).
 */
export function splitDateValue(value: unknown): { date: string; time: string } {
  if (typeof value === "string" && PLAIN_DATE.test(value)) return { date: value, time: "" };
  if (value === null || value === undefined || value === "") return { date: "", time: "" };
  const date = value instanceof Date ? value : new Date(typeof value === "number" ? value : String(value));
  if (Number.isNaN(date.getTime())) return { date: "", time: "" };
  return { date: toDateText(date), time: `${pad2(date.getHours())}:${pad2(date.getMinutes())}` };
}

/**
 * 날짜 칸의 글 → 확정할 값. 원래 값의 꼴을 지킨다: `Date` 는 `Date`, 숫자는 epoch ms, 시간대가 붙은 글자는 ISO, 그 밖은 같은 꼴의 글자.
 * @param original - 편집 전 칸 값.
 * @param date - `YYYY-MM-DD` (빈 글자면 `null`).
 * @param time - `HH:mm`.
 * @param withTime - 시각까지 쓰는 칸인가.
 */
export function joinDateValue(original: unknown, date: string, time: string, withTime: boolean): unknown {
  if (date === "") return null;
  const clock = withTime ? (time || "00:00") : "";
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const [hh, mm] = clock ? clock.split(":").map(Number) as [number, number] : [0, 0];
  const local = new Date(y, m - 1, d, hh, mm);
  if (original instanceof Date) return local;
  if (typeof original === "number") return local.getTime();
  if (typeof original === "string" && ZONED.test(original)) return local.toISOString();
  if (!withTime) return date;
  const separator = typeof original === "string" && original.charAt(10) === " " ? " " : "T";
  return `${date}${separator}${clock}`;
}

/** 브라우저가 읽지 못한 글(숫자 칸의 `1-2`, 덜 채운 날짜)이 남은 입력인가 — 값은 빈 글자로 오지만 지운 것이 아니다 */
const isUnreadable = (target: EventTarget | undefined): target is HTMLInputElement => {
  const input = target as HTMLInputElement | undefined;
  return input?.value === "" && !!input.validity?.badInput;
};

/** 참거짓 칸의 값 → 켜짐 */
const isOn = (value: unknown): boolean => value === true || value === "true";

/** 본문 칸은 열의 선택지로 푼 목록(`editOptionsOf`)을 배열로 넘긴다. 함수가 그대로 오면(직접 그리는 자리) 빈 목록에서 좁힌다 */
function resolveOptions<T>(spec: EditSpec<T>, row: T): SelectOption[] {
  const options = spec.options;
  if (!options) return [];
  return typeof options === "function" ? options(row, []) : options;
}

/** `useEditInput` 의 입력 — 편집기(`EditCell`)가 받는 것과 같다. */
export interface UseEditInputOptions<T> {
  /** 이 칸의 편집 명세(종류 · 선택지). */
  spec: EditSpec<T>;
  /** 편집할 값. */
  value: unknown;
  /** 원본 행 — 함수 꼴 선택지를 좁힐 때 쓴다. */
  row: T;
  /** 값 확정. */
  onCommit: (value: unknown) => void;
  /** 편집 취소(Escape). */
  onCancel?: () => void;
  /** 늘 떠 있는 입력 — 값이 그대로면 취소하지 않는다. */
  persistent?: boolean;
  /**
   * 칸 편집(`CellEditorProps.cancelOnClickAway`) — 바뀌지 않은 채 확정(포커스 이탈·Enter)하면 취소해 칸을 닫는다.
   * 줄 편집은 끈다 — 칸 사이로 초점이 옮겨 갈 때 줄이 닫히면 안 된다.
   */
  cancelOnClickAway?: boolean;
}

/** `useEditInput` 이 돌려주는 것 — 글자 · 숫자 · 고르기 · 참거짓 입력의 상태와 동작. */
export interface UseEditInputReturn {
  /** 입력 종류 — 명세의 `kind`, 없으면 `"text"`. */
  kind: EditKind | "text";
  /** 입력의 지금 글자. */
  local: string;
  /** 입력 글자를 바꾼다(확정은 하지 않는다). */
  setLocal: (next: string) => void;
  /** 편집 전 값의 글자. */
  initial: string;
  /** `<input type>` — 숫자 칸이면 `"number"`. */
  inputType: "number" | "text";
  /** 고르기 목록 — 고르기 칸에서만 채워진다. */
  options: SelectOption[];
  /** 참거짓 칸이 켜져 있나. */
  checked: boolean;
  /**
   * 글자 · 숫자 확정 — 숫자 칸은 빈 글자면 `null`, 숫자가 아니면 원래 값. 고친 것이 없으면 하지 않는다.
   * 입력의 `onBlur` 에 그대로 단다 — 브라우저가 숫자로 읽지 못한 글(`1-2`)은 값이 빈 글자로 오므로, 이벤트의 입력을 보고 가려 확정하지 않는다.
   */
  commit: (event?: SyntheticEvent) => void;
  /** 브라우저가 읽지 못한 글이 남아 확정하지 않았나 — 입력의 `aria-invalid` 에 단다. */
  invalid: boolean;
  /** 고르기 — 고른 값을 보이고 바로 확정한다. */
  select: (next: string) => void;
  /** 참거짓 바꾸기 — 원래 값이 글자면 글자(`"true"`)로 확정한다. */
  toggle: (next: boolean) => void;
  /** 글자 입력의 키 — Enter 확정, Escape 되돌리고 취소. 위(헤더 정렬 등)로 번지지 않게 막는다. */
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  /** 고르기 · 스위치의 키 — Escape 면 취소. */
  onCancelKey: (event: KeyboardEvent<HTMLElement>) => void;
}

/**
 * 인라인 편집 입력 하나의 상태 — 입력 글자를 들고 Enter/blur 확정 · Escape 취소 · 고르기 즉시 확정 · 스위치를 다룬다.
 * 날짜 칸은 `useDateEditInput` 을 쓴다.
 *
 * @param options - 편집 명세 · 값 · 행 · 확정/취소.
 */
export function useEditInput<T>({
  spec, value, row, onCommit, onCancel, persistent = false, cancelOnClickAway = false,
}: UseEditInputOptions<T>): UseEditInputReturn {
  const initial = value === null || value === undefined ? "" : String(value);
  const [local, setLocal] = useState(initial);
  // 값이 밖에서 바뀌면 따라간다 — 렌더 중에 맞춘다. effect 로 하면 늦게 돈 effect 가 그 사이 친 글자를 옛 값으로 덮는다
  const [seen, setSeen] = useState(initial);
  /** 마지막으로 확정한 글 — 값을 모으기만 하고 되돌려 주지 않는 앱에는 원래 값으로 되돌린 것도 알려야 한다 */
  const committed = useRef(initial);
  if (seen !== initial) {
    setSeen(initial);
    setLocal(initial);
    committed.current = initial;
  }
  const isNumber = spec.kind === "number";
  const [invalid, setInvalid] = useState(false);

  const commit = (event?: SyntheticEvent) => {
    // 지운 것으로 보고 null 을 저장하면 원래 값이 사라진다 — 친 글을 남겨 두고 고치게 한다
    const unreadable = isUnreadable(event?.target);
    setInvalid(unreadable);
    if (unreadable) return;
    // 칸을 열었다 그냥 나가면 고친 것이 없다 — 확정하면 빈 칸(null)이 "" 로 바뀌고 저장 요청이 나간다
    if (local === initial && committed.current === initial) {
      if (cancelOnClickAway && !persistent) onCancel?.();
      return;
    }
    committed.current = local;
    if (isNumber) {
      if (local.trim() === "") return onCommit(null);
      const parsed = Number(local);
      return onCommit(Number.isNaN(parsed) ? value : parsed);
    }
    onCommit(local);
  };
  const select = (next: string) => {
    setLocal(next);
    onCommit(next);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // 헤더 정렬 등 상위 단축키로 번지지 않게 한다
    event.stopPropagation();
    if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") {
      event.preventDefault();
      commit(event);
      if (isUnreadable(event.target)) event.target.reportValidity();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setLocal(initial);
      setInvalid(false);
      // 원래 빈 칸이면 local 이 그대로라 남은 글이 화면에서 지워지지 않는다
      if (isUnreadable(event.target)) event.target.value = "";
      onCancel?.();
    }
  };

  return {
    kind: spec.kind ?? "text",
    local,
    setLocal,
    initial,
    inputType: isNumber ? "number" : "text",
    options: spec.kind === "select" ? resolveOptions(spec, row) : [],
    checked: isOn(value),
    commit,
    // 읽을 수 있는 글로 고치면 local 이 찬다
    invalid: invalid && local === "",
    select,
    toggle: (next) => onCommit(typeof value === "string" ? String(next) : next),
    onKeyDown,
    onCancelKey: (event) => { if (event.key === "Escape") onCancel?.(); },
  };
}

/** `useDateEditInput` 의 입력. */
export interface UseDateEditInputOptions {
  /** 편집할 값. */
  value: unknown;
  /** 시각까지 고치는 칸(`datetime`)인가. */
  withTime: boolean;
  /** 값 확정. */
  onCommit: (value: unknown) => void;
  /** 편집 취소. */
  onCancel?: () => void;
  /** 열릴 때 첫 입력에 초점을 맞출지. */
  autoFocus: boolean;
  /** 늘 떠 있는 입력 — 값이 그대로면 취소하지 않는다. */
  persistent: boolean;
  /**
   * 바뀌지 않은 채 확정(포커스 이탈)하면 편집을 취소할지. 기본 `true`(칸 편집).
   * 줄 편집은 `false` — 칸 사이로 초점이 옮겨 갈 때마다 줄 전체가 닫히면 안 된다.
   */
  cancelUnchanged?: boolean;
}

/** `useDateEditInput` 이 돌려주는 것 — 날짜 · 시각 글과 확정 · 키 처리. */
export interface UseDateEditInputReturn {
  /** 감싸는 요소에 달 ref — 열릴 때 그 안의 첫 `input` 에 초점을 맞춘다. */
  boxRef: RefObject<HTMLDivElement | null>;
  /** 날짜 `YYYY-MM-DD`. */
  date: string;
  /** 시각 `HH:mm`. */
  time: string;
  /** 날짜 글을 바꾼다. */
  setDate: (next: string) => void;
  /** 시각 글을 바꾼다. */
  setTime: (next: string) => void;
  /** 확정 — 바뀌지 않았으면 (늘 입력이 아닐 때) 취소, 같은 글을 두 번 확정하지 않는다. 덜 채운 날짜 · 시각이 남았으면 하지 않는다. */
  commit: (nextDate?: string, nextTime?: string) => void;
  /** 날짜를 덜 채워 확정하지 않았나 — 날짜 입력의 `aria-invalid` 에 단다. */
  invalidDate: boolean;
  /** 시각을 덜 채워 확정하지 않았나 — 시각 입력의 `aria-invalid` 에 단다. */
  invalidTime: boolean;
  /** 날짜 입력이 바뀜 — 글만 바꾸고 확정은 Enter · 포커스 이탈에서 한다. */
  onDateChange: (next: string) => void;
  /** 감싸는 요소의 키 — Enter 확정, Escape 되돌리고 취소. 위로 번지지 않게 막는다. */
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/**
 * 날짜 · 날짜시각 편집 입력의 상태 — 값을 날짜와 시각 글로 나눠 들고, 확정할 때 원래 값의 꼴(`Date` · ms · ISO · 글자)로 되돌린다.
 * 포커스 이탈 확정(`commit()`)은 키트가 자기 달력 팝오버로 가는 포커스를 걸러 부른다.
 *
 * @param options - 값 · 시각 여부 · 확정/취소.
 */
export function useDateEditInput({
  value, withTime, onCommit, onCancel, autoFocus, persistent, cancelUnchanged = true,
}: UseDateEditInputOptions): UseDateEditInputReturn {
  const initial = splitDateValue(value);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const boxRef = useRef<HTMLDivElement>(null);
  /** 마지막으로 확정한 글 — 고르는 순간 확정한 뒤 포커스 이탈이 같은 값을 또 확정하지 않게 */
  const committed = useRef<string | null>(null);
  // 값이 밖에서 바뀌면 따라간다 — 렌더 중에 맞춘다(위 useEditInput 과 같은 까닭)
  const initialKey = `${initial.date}\u0000${initial.time}`;
  const [seen, setSeen] = useState(initialKey);
  if (seen !== initialKey) {
    setSeen(initialKey);
    setDate(initial.date); setTime(initial.time); committed.current = null;
  }
  useEffect(() => {
    if (autoFocus) boxRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [autoFocus]);

  const [invalid, setInvalid] = useState(false);
  const unreadable = () => Array.from(boxRef.current?.querySelectorAll("input") ?? []).filter(isUnreadable);

  const commit = (nextDate = date, nextTime = time) => {
    // 덜 채운 날짜를 지운 것으로 보지 않는다(위 useEditInput 과 같은 까닭)
    const incomplete = unreadable().length > 0;
    setInvalid(incomplete);
    if (incomplete) return;
    const stamp = `${nextDate} ${withTime ? nextTime : ""}`;
    const unchanged = nextDate === initial.date && (!withTime || nextTime === initial.time);
    if (unchanged || committed.current === stamp) {
      if (!persistent && cancelUnchanged && unchanged) onCancel?.();
      return;
    }
    committed.current = stamp;
    onCommit(joinDateValue(value, nextDate, nextTime, withTime));
  };

  return {
    boxRef,
    date,
    time,
    setDate,
    setTime,
    commit,
    invalidDate: invalid && date === "",
    invalidTime: invalid && time === "",
    // 고르는 순간 확정하지 않는다 — 날짜 칸에 연도를 치면 글자마다 온전한 날짜(0002-…)가 와서 매번 저장됐다.
    // 확정은 Enter · 포커스 이탈(달력을 닫고 나갈 때)에서
    onDateChange: setDate,
    onKeyDown: (event) => {
      event.stopPropagation();
      if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
      if (event.key === "Enter") { event.preventDefault(); commit(); unreadable()[0]?.reportValidity(); }
      else if (event.key === "Escape") {
        event.preventDefault();
        setDate(initial.date); setTime(initial.time); setInvalid(false);
        for (const input of unreadable()) input.value = "";
        onCancel?.();
      }
    },
  };
}
