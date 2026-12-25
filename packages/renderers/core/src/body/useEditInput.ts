'use client';
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject, type SyntheticEvent } from "react";
import type { EditKind, EditSpec, SelectOption } from "../../../../core/src/types/column";

const pad2 = (n: number) => String(n).padStart(2, "0");
const toDateText = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const PLAIN_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** 시간대가 붙은 글자(`…Z`, `…+09:00`, `…:45+09`, `… GMT`, `… UTC`) — 되쓸 때도 시간대를 지켜 ISO 로 쓴다 */
const ZONED = /(?:Z|GMT|UTC|[+-]\d{2}:?\d{2}|:\d{2}(?:\.\d+)?[+-]\d{2})$/i;
/** 짧게 적은 시간대(`…:45+09`) — `T` 로 나눈 글자면 `Date` 가 읽지 못해 `+09:00` 으로 늘린다 */
const SHORT_ZONE = /:\d{2}(?:\.\d+)?[+-]\d{2}$/;
/** 시간대 없는 글자에 적힌 날짜와 시각 */
const WRITTEN = /^(\d{4}-\d{2}-\d{2})[T ]((?:[01]\d|2[0-3]):\d{2})/;
/** 글자에 적힌 시각 — 초(`:45.123`)와 그 소수(`.123`)를 떼어 낸다 */
const CLOCK = /\d:\d{2}(:\d{2}(\.\d+)?)?/;

const readDate = (value: unknown): Date => new Date(typeof value === "string" ? value.replace(SHORT_ZONE, "$&:00") : value as Date | number);

/**
 * 칸 값 → 날짜 칸의 `YYYY-MM-DD` 와 시각 `HH:mm`. 칸의 표시(`formatByDataType`)와 같이 그 지역 시각으로 읽는다.
 * @param value - 칸 값(`Date` · epoch ms · 글자).
 */
export function splitDateValue(value: unknown): { date: string; time: string } {
  if (typeof value === "string" && PLAIN_DATE.test(value)) return { date: value, time: "" };
  if (value === null || value === undefined || value === "") return { date: "", time: "" };
  const date = readDate(value);
  if (Number.isNaN(date.getTime())) return { date: "", time: "" };
  // 적힌 그대로 쓴다 — 서머타임이 시작되는 날의 02:30 처럼 이 지역에 없는 시각은 Date 가 한 시간 민다
  const written = typeof value === "string" && !ZONED.test(value) ? WRITTEN.exec(value) : null;
  if (written) return { date: written[1]!, time: written[2]! };
  return { date: toDateText(date), time: `${pad2(date.getHours())}:${pad2(date.getMinutes())}` };
}

/**
 * 날짜 칸의 글 → 확정할 값. 원래 값의 꼴을 지킨다: `Date` 는 `Date`, 숫자는 epoch ms, 시간대가 붙은 글자는 ISO, 그 밖은 같은 꼴의 글자.
 * 입력칸이 보여 주지 않는 시각 · 초는 원래 값에서 잇는다. 시각을 비웠으면 자정이다.
 * @param original - 편집 전 칸 값.
 * @param date - `YYYY-MM-DD` (빈 글자면 `null`).
 * @param time - `HH:mm`.
 * @param withTime - 시각까지 쓰는 칸인가.
 */
export function joinDateValue(original: unknown, date: string, time: string, withTime: boolean): unknown {
  if (date === "") return null;
  const shown = splitDateValue(original).time;
  const clock = (withTime ? time : shown) || "00:00";
  // 시각을 비웠거나 초까지 적어 넘겼으면 원래 초를 잇지 않는다
  const kept = shown !== "" && (!withTime || time.length === shown.length) ? original as Date | number | string : null;
  const before = kept === null ? null : readDate(kept);
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const [hh, mm] = clock.split(":").map(Number) as [number, number];
  const local = new Date(y, m - 1, d, hh, mm, before?.getSeconds() ?? 0, before?.getMilliseconds() ?? 0);
  if (original instanceof Date) return local;
  if (typeof original === "number") return local.getTime();
  const written = typeof kept === "string" ? CLOCK.exec(kept) : null;
  const [, seconds = "", fraction] = written ?? [];
  if (typeof original === "string" && shown !== "" && ZONED.test(original)) {
    const iso = local.toISOString();
    // Date 는 밀리초까지만 담는다 — 마이크로초는 적힌 글자로 되돌린다
    return fraction ? iso.replace(/\.\d+/, fraction) : iso;
  }
  if (!withTime && !written) return date;
  const separator = typeof original === "string" && original.charAt(10) === " " ? " " : "T";
  return `${date}${separator}${clock}${seconds}`;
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

/** 값 → 입력에 놓이는 글. 날짜 칸은 날짜와 시각을 `\u0000` 으로 잇는다 */
export function editTextOf(kind: EditKind | undefined, value: unknown): string {
  if (kind !== "date" && kind !== "datetime") return value === null || value === undefined ? "" : String(value);
  const { date, time } = splitDateValue(value);
  return `${date}\u0000${time}`;
}

/** 확정하지 않은 채 치던 글 */
export interface EditDraft {
  /** 치기 시작할 때의 값(글자) — 그사이 값이 바뀌었으면 이어 쓰지 않는다. */
  from: string;
  /** 치던 글. */
  text: string;
  /** 칸을 벗어난 것과 같이 이 글을 확정한다. */
  commit: () => void;
}

/** 치던 글을 입력 밖에 두는 자리 — 가상화로 칸이 사라졌다 다시 그려져도 글이 남게 표가 든다. */
export interface EditDraftSlot {
  /** 남아 있는 글. */
  read: () => EditDraft | undefined;
  /** 글을 둔다(`undefined` 면 지운다). */
  write: (next: EditDraft | undefined) => void;
  /** 이 칸의 앞 확정이 아직 끝나지 않았나 — 끝나며 바뀐 값은 그사이 친 글을 덮지 않는다. */
  saving?: boolean;
}

/** 입력이 시작할 글 — 값이 그대로일 때만 치던 글을 잇고, 밖에서 바뀌었으면 그 값을 따른다 */
function startText(draft: EditDraftSlot | undefined, initial: string): string {
  const kept = draft?.read();
  return kept?.from === initial ? kept.text : initial;
}

/**
 * 치던 글을 자리에 두는 함수와, 둔 글을 표가 버렸는지 보는 함수 — 행 id 가 순번인 표는 그 자리에 다른 기록이 오면 버린다.
 * @param slot - 치던 글을 둘 자리.
 */
function useKeptDraft(slot: EditDraftSlot | undefined) {
  const kept = useRef(false);
  return {
    keep: (next: EditDraft | undefined) => {
      kept.current = !!next;
      slot?.write(next);
    },
    /** 버렸으면 한 번만 참 */
    wasDropped: () => {
      if (!slot || !kept.current || slot.read()) return false;
      kept.current = false;
      return true;
    },
  };
}

/** 기다리던 확정이 이번 렌더에 끝났나 */
function useSettled(saving: boolean): boolean {
  const [was, setWas] = useState(saving);
  if (was !== saving) setWas(saving);
  return was && !saving;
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
  /** 치던 글을 둘 자리(`CellEditorProps.draft`) — 없으면 입력이 사라질 때 치던 글도 사라진다. */
  draft?: EditDraftSlot;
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
   * 그 글은 고치게 남겨 두고, 늘 떠 있는 입력(`persistent`)을 벗어났을 때만 마지막에 확정한 값으로 되돌린다.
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
  spec, value, row, onCommit, onCancel, persistent = false, cancelOnClickAway = false, draft: slot,
}: UseEditInputOptions<T>): UseEditInputReturn {
  const initial = editTextOf("text", value);
  // 날짜 칸의 글은 useDateEditInput 이 다룬다
  const draft = spec.kind === "date" || spec.kind === "datetime" ? undefined : slot;
  const { keep, wasDropped } = useKeptDraft(draft);
  const [local, setLocal] = useState(() => startText(draft, initial));
  // 값이 밖에서 바뀌면 따라간다 — 렌더 중에 맞춘다. effect 로 하면 늦게 돈 effect 가 그 사이 친 글자를 옛 값으로 덮는다
  const [seen, setSeen] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  /** 마지막으로 확정한 글 — 값을 모으기만 하고 되돌려 주지 않는 앱에는 원래 값으로 되돌린 것도 알려야 한다 */
  const committed = useRef(initial);
  const isNumber = spec.kind === "number";
  /** 글을 치고 있는 입력 — `commit()` 을 이벤트 없이 부르는 편집기에서도 읽지 못한 글을 가린다 */
  const typing = useRef<EventTarget>(undefined);
  /** 값을 따라 글을 바꾼 횟수 */
  const [resets, setResets] = useState(0);
  const settled = useSettled(!!draft?.saving);
  const dropped = wasDropped();
  if (dropped || seen !== initial) {
    setSeen(initial);
    committed.current = initial;
    // 확정이 끝나며 바뀐 값은 그사이 친 글을 덮지 않는다 — 기다리는 동안 seen 은 확정한 글이다
    if (dropped || !settled || (local === seen && !isUnreadable(typing.current))) {
      setLocal(initial);
      setInvalid(false);
      setResets((count) => count + 1);
    }
  }

  // 읽지 못한 글은 local 이 빈 글자라, 새 값도 비었으면 다시 그려도 화면에 남는다
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (isUnreadable(typing.current)) typing.current.value = initial; }, [resets]);

  const finish = (text: string) => {
    keep(undefined);
    committed.current = text;
    if (isNumber) {
      if (text.trim() === "") return onCommit(null);
      const parsed = Number(text);
      return onCommit(Number.isNaN(parsed) ? value : parsed);
    }
    onCommit(text);
  };
  // 입력이 사라져도 남게 치던 글을 밖에 둔다
  useEffect(() => {
    keep(local === committed.current || isUnreadable(typing.current)
      ? undefined : { from: initial, text: local, commit: () => finish(local) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local, initial]);
  const commit = (event?: SyntheticEvent) => {
    // 지운 것으로 보고 null 을 저장하면 원래 값이 사라진다 — 친 글을 남겨 두고 고치게 한다
    const target = event?.target ?? typing.current;
    if (isUnreadable(target)) {
      // 늘 떠 있는 입력은 닫히지 않아, 남겨 두면 화면의 글과 저장되는 값이 갈린다
      const revert = persistent && !target.matches(":focus");
      if (revert) { target.value = committed.current; setLocal(committed.current); }
      return setInvalid(!revert);
    }
    setInvalid(false);
    // 칸을 열었다 그냥 나가면 고친 것이 없다 — 확정하면 빈 칸(null)이 "" 로 바뀌고 저장 요청이 나간다
    if (local === committed.current) {
      if (local === initial && cancelOnClickAway && !persistent) onCancel?.();
      return;
    }
    finish(local);
  };
  const select = (next: string) => {
    setLocal(next);
    committed.current = next;
    onCommit(next);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    typing.current = event.target;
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
      keep(undefined);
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
  /** 치던 글을 둘 자리(`CellEditorProps.draft`) — 없으면 입력이 사라질 때 치던 글도 사라진다. */
  draft?: EditDraftSlot;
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
  /** 확정 — 바뀌지 않았으면 (늘 입력이 아닐 때) 취소, 같은 글을 두 번 확정하지 않는다. 덜 채운 날짜 · 시각이 남았으면 하지 않고, 늘 떠 있는 입력을 벗어났으면 확정한 값으로 되돌린다. */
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
  value, withTime, onCommit, onCancel, autoFocus, persistent, cancelUnchanged = true, draft,
}: UseDateEditInputOptions): UseDateEditInputReturn {
  const initial = splitDateValue(value);
  const initialKey = editTextOf("date", value);
  const { keep, wasDropped } = useKeptDraft(draft);
  const [date, setDate] = useState(() => startText(draft, initialKey).split("\u0000")[0]!);
  const [time, setTime] = useState(() => startText(draft, initialKey).split("\u0000")[1]!);
  const boxRef = useRef<HTMLDivElement>(null);
  /** 꼴과 시각을 이을 원래 값 — 날짜를 비워 확정하면 `value` 는 빈 값으로 오지만, 이어서 다시 넣은 날짜는 비우기 전의 값에 잇는다 */
  const source = useRef(value);
  const cleared = useRef(false);
  if (!cleared.current || splitDateValue(value).date !== "") source.current = value;
  /** 마지막으로 확정한 글 — 고르는 순간 확정한 뒤 포커스 이탈이 같은 값을 또 확정하지 않게 */
  const committed = useRef<string | null>(null);
  // 값이 밖에서 바뀌면 따라간다 — 렌더 중에 맞춘다(위 useEditInput 과 같은 까닭)
  const [seen, setSeen] = useState(initialKey);
  const [invalid, setInvalid] = useState({ date: false, time: false });
  const unreadable = () => Array.from(boxRef.current?.querySelectorAll("input") ?? []).filter(isUnreadable);
  /** 읽지 못한 입력의 글을 화면에서 바꾼다 — 글 상태가 이미 빈 글자라 다시 그려도 남는 것이 있다 */
  const rewrite = (day: string, clock: string) => {
    for (const input of unreadable()) input.value = input.type === "time" ? clock : day;
  };
  const [resets, setResets] = useState(0);
  const settled = useSettled(!!draft?.saving);
  const dropped = wasDropped();
  if (dropped || seen !== initialKey) {
    setSeen(initialKey);
    committed.current = null;
    // 확정이 끝나며 바뀐 값은 그사이 친 쪽(날짜 · 시각)을 덮지 않는다
    const follow = dropped || !settled;
    const [seenDate, seenTime] = seen.split("\u0000");
    const typing = follow ? [] : unreadable();
    if (follow || (date === seenDate && !typing.some((input) => input.type !== "time"))) setDate(initial.date);
    if (follow || (time === seenTime && !typing.some((input) => input.type === "time"))) setTime(initial.time);
    if (follow) { setInvalid({ date: false, time: false }); setResets((count) => count + 1); }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => rewrite(initial.date, initial.time), [resets]);
  useEffect(() => {
    // 치던 입력(시각)의 초점을 첫 입력이 빼앗지 않는다
    if (!autoFocus || boxRef.current?.contains(document.activeElement)) return;
    // 창 안으로 돌아온 칸은 보이는 자리 밖일 수 있다 — 초점이 화면을 끌고 가지 않게
    boxRef.current?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: !!draft?.read() });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);

  const commit = (nextDate = date, nextTime = time) => {
    // 덜 채운 날짜를 지운 것으로 보지 않는다(위 useEditInput 과 같은 까닭)
    const incomplete = unreadable();
    const bad = { date: incomplete.some((input) => input.type !== "time"), time: incomplete.some((input) => input.type === "time") };
    if (incomplete.length > 0 && persistent && !boxRef.current!.querySelector(":focus")) {
      // 읽지 못한 쪽만 되돌리고, 온전히 친 쪽은 확정한다. 날짜가 비면 시각만 남을 수 없어 함께 되돌린다
      const [day = "", clock = ""] = committed.current?.split(" ") ?? [initial.date, initial.time];
      rewrite(day, clock);
      if (bad.date) nextDate = day;
      if (bad.time || nextDate === "") nextTime = clock;
      setDate(nextDate); setTime(nextTime); setInvalid({ date: false, time: false });
    } else {
      setInvalid(bad);
      if (incomplete.length > 0) return;
    }
    const stamp = `${nextDate} ${withTime ? nextTime : ""}`;
    const original = nextDate === initial.date && (!withTime || nextTime === initial.time);
    const unchanged = original && committed.current === null;
    keep(undefined);
    if (unchanged || committed.current === stamp) {
      if (!persistent && cancelUnchanged && unchanged) onCancel?.();
      return;
    }
    committed.current = stamp;
    cleared.current = nextDate === "" && !persistent;
    onCommit(original ? value : joinDateValue(source.current, nextDate, nextTime, withTime));
  };

  // 입력이 사라져도 남게 치던 글을 밖에 둔다(위 useEditInput 과 같다)
  useEffect(() => {
    const text = `${date}\u0000${time}`;
    keep(text === initialKey || unreadable().length > 0 ? undefined : { from: initialKey, text, commit: () => commit() });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, time, initialKey]);

  return {
    boxRef,
    date,
    time,
    setDate,
    setTime,
    commit,
    invalidDate: invalid.date && date === "",
    invalidTime: invalid.time && time === "",
    // 고르는 순간 확정하지 않는다 — 날짜 칸에 연도를 치면 글자마다 온전한 날짜(0002-…)가 와서 매번 저장됐다.
    // 확정은 Enter · 포커스 이탈(달력을 닫고 나갈 때)에서
    onDateChange: setDate,
    onKeyDown: (event) => {
      event.stopPropagation();
      if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
      if (event.key === "Enter") { event.preventDefault(); commit(); unreadable()[0]?.reportValidity(); }
      else if (event.key === "Escape") {
        event.preventDefault();
        setDate(initial.date); setTime(initial.time); keep(undefined); setInvalid({ date: false, time: false });
        rewrite("", "");
        onCancel?.();
      }
    },
  };
}
