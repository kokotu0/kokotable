'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type CompositionEvent, type KeyboardEvent } from "react";
import type { FilterField } from "../../../../core/src/columnFilters/filter";
import { OP_SYMBOLS, textLogicError } from "../../../../core/src/filters/text";
import { isValuelessOperator } from "../../../../core/src/filters/operators";
import { useTableLabels } from "../provider";
import type { RendererTextInputProps } from "../renderer";
import { filterFieldName } from "./filterInput";
import { slotClass } from "../slots";

/** 텍스트 논리식의 결합 — 또는 · 그리고 · 제외 */
export type TextLogicOp = "or" | "and" | "not";

/** 결합 메뉴의 차례와 문구 키 — 문구는 Provider `labels.ui` 에서 읽는다 */
const OP_LABEL_KEYS = { or: "textLogicOr", and: "textLogicAnd", not: "textLogicNot" } as const;

/** 타이핑 단축 — `||` `&&` `~~` 를 글리프로 승격한다. */
export const TEXT_LOGIC_SHORTCUTS: Readonly<Record<string, TextLogicOp>> = { "||": "or", "&&": "and", "~~": "not" };

/**
 * 친 글자 끝의 타이핑 단축(`||` `&&` `~~`)을 글리프(`∨` `∧` `¬`)로 바꾼다.
 * @param text - 입력칸의 새 글자.
 */
export function applyTextLogicShortcuts(text: string): string {
  let next = text;
  for (const [sequence, op] of Object.entries(TEXT_LOGIC_SHORTCUTS)) {
    if (next.endsWith(sequence)) {
      next = `${next.slice(0, -sequence.length)}${op === "not" ? "" : " "}${OP_SYMBOLS[op]}${op === "not" ? "" : " "}`;
    }
  }
  return next;
}

/**
 * 결합 글리프를 지금 글자 끝에 붙인 결과 — 제외(`¬`)는 다음 항 앞에 바로, 또는·그리고는 양옆에 빈칸.
 * @param draft - 지금 입력칸 글자.
 * @param op - 붙일 결합.
 */
export function insertTextLogicOp(draft: string, op: TextLogicOp): string {
  const glyph = OP_SYMBOLS[op];
  return op === "not" ? `${draft}${draft && !draft.endsWith(" ") ? " " : ""}${glyph}` : `${draft} ${glyph} `;
}

/** 결합 메뉴의 한 줄. */
export interface TextLogicMenuItem {
  /** 결합. */
  op: TextLogicOp;
  /** 글리프(`∨` `∧` `¬`). */
  glyph: string;
  /** 표시 문구 — `"∨ 또는"`. */
  label: string;
  /** 같은 것을 치는 단축(`||` …). */
  hint: string | undefined;
}

/** `useTextFilter` 의 결과 — 입력칸 글자, 논리식 검사, 결합 메뉴, 입력 이벤트에 걸 동작. */
export interface UseTextFilterReturn {
  /** 입력칸의 글자 — 값과 따로 둔다(덜 친 논리식은 값으로 넘기지 않는다). */
  draft: string;
  /** 값을 쓰지 않는 연산자인가 — 입력칸 대신 `valuelessHint` 를 그린다. */
  valueless: boolean;
  /** 값 없는 연산자일 때 띄울 안내. */
  valuelessHint: string;
  /** 입력칸 자리표시. */
  placeholder: string;
  /** 논리식 문법 오류 사유(코어 파서 · 서버와 같은 문법) — 없으면 undefined. */
  logicError: string | undefined;
  /** `∨` 와 `∧` 를 섞었는가. */
  mixedChain: boolean;
  /** 오류 표시를 할 것인가. */
  invalid: boolean;
  /** 입력칸 아래 도움 글 — 섞인 체인 · 문법 오류 문구, 없으면 undefined. */
  helperText: string | undefined;
  /** 결합 추가 단추의 도움말 (`labels.ui.textLogicAdd`). */
  addLabel: string;
  /** 결합 추가 단추의 접근성 이름 — `"<머리글> 결합 추가"`. */
  addAriaLabel: string;
  /** 결합 메뉴의 줄. */
  logicItems: TextLogicMenuItem[];
  /** 결합 메뉴의 기준 요소 — 닫혀 있으면 null. */
  menuAnchor: HTMLElement | null;
  /** 결합 메뉴가 열려 있는가. */
  menuOpen: boolean;
  /** 결합 메뉴를 연다. */
  openMenu: (anchor: HTMLElement) => void;
  /** 결합 메뉴를 닫는다. */
  closeMenu: () => void;
  /** 결합을 끝에 붙여 값으로 넘기고 메뉴를 닫는다. */
  insert: (op: TextLogicOp) => void;
  /** 입력칸 글자가 바뀔 때 — 타이핑 단축을 글리프로 바꾸고, 다 친 식이면 값으로 넘긴다. */
  onInputChange: (text: string) => void;
  /** 칸을 벗어날 때 — 지금 글자를 값으로 확정한다. 덜 친 논리식은 앞의 값으로 되돌린다. */
  onBlur: () => void;
  /** Enter — 확정하고 바로 조회한다. 덜 친 논리식이면 아무것도 하지 않는다. */
  onEnter: () => void;
  /** 한글 조합 중인 값은 입력창에만 보인다. */
  onCompositionStart: () => void;
  /** 조합이 끝난 값을 필터에 반영한다. */
  onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => void;
  /** 조합을 끝내는 Enter와 검색을 확정하는 Enter를 구분한다. */
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  /** 입력 자리 class (`koko-filter-input`). */
  className: string;
}

/**
 * 텍스트 필터의 상태 — 논리식(`배추 ∨ ¬김치`) 입력 · 검사 · 결합 메뉴.
 *
 * 치는 동안 값을 넘기되(조회는 검색 상태의 debounce), 덜 친 논리식(끝에 `∨` 하나 등)은 서버가 400 을 내므로
 * 넘기지 않는다. Enter 를 눌러도 조회하지 않고, 칸을 벗어나면 앞의 조건으로 되돌린다(날짜 칸과 같다).
 *
 * @param field - 필터 필드.
 */
export function useTextFilter(field: FilterField): UseTextFilterReturn {
  const labels = useTableLabels();
  const value = typeof field.value === "string" ? field.value : field.value == null ? "" : String(field.value);
  const [draft, setDraft] = useState(value);
  const composing = useRef(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  // 값이 밖에서 바뀌면 따라간다 — 렌더 중에 맞춘다. effect 로 하면 늦게 돈 effect 가 바로 뒤에 친 글자를 지운다
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }

  // 필터 판정과 같은 파서 — 여기서 빨간 글이면 조회도 같은 사유로 400(서버) · 오류 상태(클라이언트)다
  const logicError = useMemo(() => textLogicError(draft), [draft]);
  const mixedChain = draft.includes(OP_SYMBOLS.or) && draft.includes(OP_SYMBOLS.and);
  const invalid = logicError !== undefined;

  // 덜 친 식(끝에 `∨` 하나 등)은 칸에만 두고 넘기지 않는다 — 넘기면 서버가 400 을 내 표가 통째로 오류 화면이 된다
  const offer = (next: string) => {
    setDraft(next);
    if (textLogicError(next) === undefined) field.onChange(next === "" ? undefined : next);
  };
  const onInputChange = (text: string) => {
    if (composing.current) {
      setDraft(text);
      return;
    }
    offer(applyTextLogicShortcuts(text));
  };
  const onEnter = () => {
    if (composing.current || invalid) return;
    if (draft !== value) offer(draft);
    (field.applyOnEnter ?? field.apply)?.();
  };

  const closeMenu = useCallback(() => setMenuAnchor(null), []);
  const openMenu = useCallback((el: HTMLElement) => setMenuAnchor(el), []);

  return {
    draft,
    valueless: isValuelessOperator(field.operator),
    valuelessHint: field.operator === "notEmpty" ? labels.ui.valuelessHint : labels.ui.emptyOnlyHint,
    placeholder: labels.ui.textPlaceholder,
    logicError,
    mixedChain,
    invalid,
    helperText: mixedChain ? labels.ui.textLogicMixed : invalid ? labels.ui.textLogicInvalid(logicError) : undefined,
    addLabel: labels.ui.textLogicAdd,
    addAriaLabel: `${filterFieldName(field)} ${labels.ui.textLogicAdd}`,
    logicItems: (Object.keys(OP_LABEL_KEYS) as TextLogicOp[]).map((op) => ({
      op,
      glyph: OP_SYMBOLS[op],
      label: `${OP_SYMBOLS[op]} ${labels.ui[OP_LABEL_KEYS[op]]}`,
      hint: Object.keys(TEXT_LOGIC_SHORTCUTS).find((key) => TEXT_LOGIC_SHORTCUTS[key] === op),
    })),
    menuAnchor,
    menuOpen: !!menuAnchor,
    openMenu,
    closeMenu,
    insert: (op) => {
      // 메뉴로 넣은 결합자 뒤는 아직 빈 칸이다 — 치는 것과 같은 규칙으로 다 친 식만 넘긴다
      offer(insertTextLogicOp(draft, op));
      setMenuAnchor(null);
    },
    onInputChange,
    onBlur: () => {
      if (composing.current || draft === value) return;
      if (invalid) setDraft(value);
      else offer(draft);
    },
    onEnter,
    onCompositionStart: () => { composing.current = true; },
    onCompositionEnd: (event) => {
      composing.current = false;
      onInputChange(event.currentTarget.value);
    },
    onKeyDown: (event) => {
      if (event.key !== "Enter" || composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) onEnter();
    },
    className: slotClass("filterInput"),
  };
}

/** 교체 입력기도 기본 입력기와 같은 값·접근성 이름·한글 조합·확정 동작을 받는다. */
export function rendererTextInputProps(field: FilterField, text: UseTextFilterReturn): RendererTextInputProps {
  return {
    columnId: field.id, value: text.draft, placeholder: text.placeholder, disabled: field.disabled,
    "aria-label": filterFieldName(field), "aria-invalid": text.invalid || text.mixedChain,
    onValueChange: text.onInputChange, onBlur: text.onBlur, onKeyDown: text.onKeyDown,
    onCompositionStart: text.onCompositionStart, onCompositionEnd: text.onCompositionEnd,
  };
}
