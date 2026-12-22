'use client';
import { useEffect, useState } from "react";
import type { FilterField } from "../../../../core/src/columnFilters/filter";
import { isValuelessOperator } from "../../../../core/src/filters/operators";
import { useTableLabels } from "../provider";
import { slotClass } from "../slots";

const RANGE_OPERATORS = new Set(["between", "betweenInclusive", "outsideRange"]);
/** 값이 목록인 연산자 — 번호 여러 개를 **쉼표**로 구분해 넣는다 (스프레드시트 붙여넣기의 줄바꿈도 허용) */
const LIST_OPERATORS = new Set(["inArray", "notInArray", "in", "notIn"]);
const SEPARATOR = /[,\n\r]+/;

const toDisplay = (value: unknown): string =>
  value === null || value === undefined ? "" : String(value);

/**
 * 입력칸 글자 → 수. 천 단위 쉼표는 지우고, 비었거나 수가 아니면 null.
 * @param text - 입력칸 글자.
 */
export function parseNumberText(text: string): number | null {
  const trimmed = text.replace(/,/g, "").trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

const matchesValue = (text: string, value: unknown) =>
  parseNumberText(text) === (value == null ? null : Number(value));

/** "1, 2,3\n4" → [1, 2, 3, 4] (숫자가 아닌 토큰은 버린다)
 * @param text - 쉼표 · 줄바꿈으로 나뉜 숫자 목록.
 */
export function parseNumberList(text: string): number[] {
  const out: number[] = [];
  for (const token of text.split(SEPARATOR)) {
    const n = parseNumberText(token);
    if (n !== null && !out.includes(n)) out.push(n);
  }
  return out;
}

/** 숫자 필터의 입력 모양 — 목록(여러 번호) · 값 없음 · 범위 두 칸 · 한 칸 */
export type NumberFilterMode = "list" | "valueless" | "range" | "single";

/**
 * 연산자가 정하는 숫자 입력 모양.
 * @param operator - 필드의 지금 연산자.
 */
export function numberFilterMode(operator: FilterField["operator"]): NumberFilterMode {
  if (LIST_OPERATORS.has(operator)) return "list";
  if (isValuelessOperator(operator)) return "valueless";
  return RANGE_OPERATORS.has(operator) ? "range" : "single";
}

/** `useNumberFilter` 의 결과 — 한 칸 · 범위 두 칸의 글자와 확정 동작. */
export interface UseNumberFilterReturn {
  /** 입력 모양 — `list` 면 `useNumberListFilter` 를 쓴다. */
  mode: NumberFilterMode;
  /** 범위(두 칸)인가. */
  isRange: boolean;
  /** 값 없는 연산자일 때 띄울 안내 — '비어 있지 않음' 과 '비어 있음' 이 다르다. */
  valuelessHint: string;
  /** 한 칸 자리표시. */
  placeholder: string;
  /** 범위 앞 칸 자리표시. */
  minPlaceholder: string;
  /** 범위 뒤 칸 자리표시. */
  maxPlaceholder: string;
  /** 한 칸의 글자. */
  single: string;
  /** 범위 앞 칸의 글자. */
  lo: string;
  /** 범위 뒤 칸의 글자. */
  hi: string;
  /** 한 칸을 칠 때 — 글자를 두고 수를 값으로 넘긴다. */
  changeSingle: (text: string) => void;
  /** 한 칸을 확정한다(칸 벗어남). */
  commitSingle: () => void;
  /** 범위 앞 칸을 칠 때. */
  changeLo: (text: string) => void;
  /** 범위 뒤 칸을 칠 때. */
  changeHi: (text: string) => void;
  /** 범위를 확정한다(칸 벗어남). */
  commitRange: () => void;
  /** Enter — 지금 모양대로 확정하고 바로 조회한다. */
  onEnter: () => void;
  /** 입력 자리 class (`koko-filter-input`). */
  className: string;
}

/**
 * 숫자 필터(한 칸 · 범위 · 값 없음)의 상태. 목록 연산자는 `useNumberListFilter` 를 쓴다.
 * 바깥 값이 바뀌면(초기화 · 프리셋 · URL 복원) 칸을 다시 맞추되, 치는 중인 `1.` · `-` 은 지우지 않는다.
 *
 * @param field - 필터 필드.
 */
export function useNumberFilter(field: FilterField): UseNumberFilterReturn {
  const labels = useTableLabels();
  const mode = numberFilterMode(field.operator);
  const isRange = RANGE_OPERATORS.has(field.operator);

  const current = Array.isArray(field.value) ? field.value : [undefined, undefined];

  const [lo, setLo] = useState(toDisplay(current[0]));
  const [hi, setHi] = useState(toDisplay(current[1]));
  const [single, setSingle] = useState(toDisplay(Array.isArray(field.value) ? undefined : field.value));

  // 바깥 값이 바뀌면(초기화·프리셋·URL 복원) 세 칸을 모두 다시 맞춘다 — 값이 비면 범위 칸도 비워야 한다.
  // 치는 동안 넘긴 값이 돌아온 것이면(칸의 글자가 이미 그 수를 뜻하면) 그대로 둔다 — '1.' · '-' 를 치는 중에 지우지 않게
  useEffect(() => {
    const range = Array.isArray(field.value) ? field.value : undefined;
    const keep = (target: unknown) => (prev: string) =>
      matchesValue(prev, target) ? prev : toDisplay(target);
    setLo(keep(range?.[0]));
    setHi(keep(range?.[1]));
    setSingle(range ? "" : keep(field.value));
  }, [field.value]);

  const clearInvalid = () => {
    if (parseNumberText(lo) === null) setLo("");
    if (parseNumberText(hi) === null) setHi("");
    if (parseNumberText(single) === null) setSingle("");
  };

  const commitRange = (nextLo: string, nextHi: string) => {
    const low = parseNumberText(nextLo);
    const high = parseNumberText(nextHi);
    // 양쪽이 다 비면 필터를 지운다 — [null, null] 을 남기면 "조건 있음"으로 보인다
    field.onChange(low === null && high === null ? undefined : [low, high]);
  };

  return {
    mode,
    isRange,
    valuelessHint: field.operator === "notEmpty" ? labels.ui.valuelessHint : labels.ui.emptyOnlyHint,
    placeholder: labels.ui.numberPlaceholder,
    minPlaceholder: labels.ui.rangeMin,
    maxPlaceholder: labels.ui.rangeMax,
    single,
    lo,
    hi,
    changeSingle: (text) => {
      setSingle(text);
      // 치는 동안 값을 넘긴다 — 조회는 코어가 '치기를 멈춘 뒤' `debounceMs` 에 낸다
      field.onChange(parseNumberText(text) ?? undefined);
    },
    commitSingle: () => {
      clearInvalid();
      if (!matchesValue(single, field.value)) field.onChange(parseNumberText(single) ?? undefined);
    },
    changeLo: (text) => { setLo(text); commitRange(text, hi); },
    changeHi: (text) => { setHi(text); commitRange(lo, text); },
    commitRange: () => {
      clearInvalid();
      if (!matchesValue(lo, current[0]) || !matchesValue(hi, current[1])) commitRange(lo, hi);
    },
    onEnter: () => {
      clearInvalid();
      // 매 입력마다 이미 전달한 값을 다시 쓰면 지연이 0인 표는 두 번 조회한다.
      (field.applyOnEnter ?? field.apply)?.();
    },
    className: slotClass("filterInput"),
  };
}

/** `useNumberListFilter` 의 결과 — 고른 번호 칩과 치는 중인 글자. */
export interface UseNumberListFilterReturn {
  /** 고른 번호. */
  selected: number[];
  /** 아직 칩이 되지 않은 글자. */
  text: string;
  /** 자리표시 — 고른 것이 있으면 빈 글자. */
  placeholder: string;
  /**
   * 글자가 바뀔 때. 사용자가 친 글자(`typed`)에 쉼표 · 줄바꿈이 들어오면 그 자리에서 칩으로 바꾼다.
   * 라이브러리가 되돌려 쓴 글자(선택 뒤 비우기 등)는 `typed: false` 로 넘긴다.
   */
  changeText: (text: string, typed?: boolean) => void;
  /** 글자를 쪼개 칩으로 더한다. */
  addFromText: (raw: string) => void;
  /** 칩 목록을 통째로 바꾼다 — 글자 항목은 쪼개 수로 바꾼다. */
  setSelected: (values: ReadonlyArray<number | string>) => void;
  /** 번호 하나를 뺀다. */
  remove: (value: number) => void;
  /** 칸을 벗어날 때 — 남은 글자를 칩으로. */
  onBlur: () => void;
  /** Enter — 남은 글자를 칩으로 하고 바로 조회한다. */
  onEnter: () => void;
  /** 입력 자리 class (`koko-filter-input`). */
  className: string;
}

/**
 * 여러 번호 필터(`inArray` · `notInArray` …)의 상태 — 붙여 넣은 목록은 쉼표 · 줄바꿈으로 쪼개 칩으로 만든다.
 * @param field - 필터 필드.
 */
export function useNumberListFilter(field: FilterField): UseNumberListFilterReturn {
  const labels = useTableLabels();
  const selected = Array.isArray(field.value) ? field.value.map(Number).filter((n) => !Number.isNaN(n)) : [];
  const [text, setText] = useState("");
  const commit = (next: number[]) => field.onChange(next.length === 0 ? undefined : next);
  const addFromText = (raw: string) => {
    const parsed = parseNumberList(raw);
    if (parsed.length === 0) { setText(""); return; }
    commit([...selected, ...parsed.filter((n) => !selected.includes(n))]);
    setText("");
  };
  return {
    selected,
    text,
    placeholder: selected.length ? "" : labels.ui.numberListPlaceholder,
    changeText: (next, typed = true) => {
      // 쉼표(또는 붙여넣은 줄바꿈)가 들어오면 그 자리에서 칩으로 바꾼다
      if (typed && SEPARATOR.test(next) && next.trim() !== "") addFromText(next);
      else setText(next);
    },
    addFromText,
    setSelected: (values) => {
      const numbers = values.flatMap((v) => (typeof v === "number" ? [v] : parseNumberList(String(v))));
      commit([...new Set(numbers)]);
    },
    remove: (value) => commit(selected.filter((n) => n !== value)),
    onBlur: () => addFromText(text),
    onEnter: () => {
      addFromText(text);
      (field.applyOnEnter ?? field.apply)?.();
    },
    className: slotClass("filterInput"),
  };
}
