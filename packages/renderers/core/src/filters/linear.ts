'use client';
import { useEffect, useRef, useState } from "react";
import {
  linearConfigOf,
  linearEditorOf,
  type LinearEditorMeta,
  type LinearTargetOption,
} from "../../../../core/src/columns/presets/linear";
import type { LinearFilterTerm, LinearFilterValue, LinearQuantityOp } from "../../../../core/src/filters/linear";
import type { FilterField } from "../../../../core/src/columnFilters/filter";
import { useTableDefaults, useTableLabels } from "../provider";
import { slotClass } from "../slots";
import { filterFieldName } from "./filterInput";

/** 수량 비교 선택지 — 차례대로. */
export const LINEAR_QUANTITY_OPS: ReadonlyArray<{ value: LinearQuantityOp; label: string }> = [
  { value: "gte", label: "≥" },
  { value: "gt", label: ">" },
  { value: "eq", label: "=" },
  { value: "lte", label: "≤" },
  { value: "lt", label: "<" },
];

const QUANTITY_SYMBOL: Record<LinearQuantityOp, string> = { gte: "≥", gt: ">", eq: "=", lte: "≤", lt: "<" };

/**
 * 대상 키를 아무도 주지 않을 때 — core `matchLinear` 의 기본값과 같아야 한다.
 * 빈 키를 그대로 보내면 서버가 자기 기본값으로 메워 클라이언트와 다른 컬럼을 볼 수 있다.
 */
export const LINEAR_DEFAULT_TARGET_FK = "idx";

/** 대상 한 건의 표시 문구 — `[코드] 이름`, 이름이 없으면 `#idx` (idx 는 마지막 수단이다)
 * @param target - 대상(idx · 이름 · 코드).
 */
export function linearTargetLabel(target: { idx?: number; name?: string; code?: string }): string {
  const name = target.name?.trim();
  if (target.code) return name ? `[${target.code}] ${name}` : `[${target.code}]`;
  if (name) return name;
  return target.idx ? `#${target.idx}` : "";
}

/** 항목 한 줄 요약 — "[BK001] 철제 책장 ≥ 2"
 * @param term - 항목.
 * @param showQuantity - 수량 조건을 붙일지.
 */
export function describeLinearTerm(term: LinearFilterTerm, showQuantity: boolean): string {
  const head = linearTargetLabel({ idx: term.target_idx, name: term.target_name, code: term.target_code });
  if (!showQuantity || term.quantity === undefined) return head;
  return `${head} ${QUANTITY_SYMBOL[term.quantity_op ?? "gte"]} ${term.quantity}`;
}

/** `useLinearFilter` 의 결과 — 요약 한 줄 + 팝오버 편집기(항목 목록)의 상태와 동작. */
export interface UseLinearFilterReturn {
  /** 대상 고르기 설정(검색 함수 · 고정 목록 · 수량 칸 여부 · 이름표). */
  editor: LinearEditorMeta;
  /** 수량 칸을 그릴 것인가. */
  enableQuantity: boolean;
  /** 수량을 무시하는 연산자(`linearExists`)인가 — 수량 칸을 막는다. */
  ignoresQuantity: boolean;
  /** 요약에 수량을 붙일 것인가. */
  showQuantity: boolean;
  /** 대상 칸의 이름표. */
  targetLabel: string;
  /** 화면에 그릴 값 — 편집 중이면 편집 상태(대상 없는 줄 포함), 아니면 커밋된 값. */
  value: LinearFilterValue;
  /** 실제로 걸린(완성된) 항목. */
  terms: LinearFilterTerm[];
  /** 요약 한 줄 — 첫 항목 + "외 N개". */
  summary: string;
  /** 요약 칸 자리표시. */
  placeholder: string;
  /** 요약 칸 · 편집 단추의 접근성 이름. */
  editLabel: string;
  /** 지우기 단추의 접근성 이름. */
  clearLabel: string;
  /** "모두 만족" 스위치 문구 — 지금 상태에 따라 모두 · 하나라도. */
  matchLabel: string;
  /** "모두 만족" 스위치의 접근성 이름. */
  matchAllAriaLabel: string;
  /** 수량 무시 안내 — 수량 칸이 있고 무시하는 연산자이고 항목이 있을 때만. */
  ignoresQuantityHint: string | undefined;
  /** 수량 비교 선택지. */
  quantityOps: ReadonlyArray<{ value: LinearQuantityOp; label: string }>;
  /** 편집기 안 문구 — 수량 칸 · 비교 칸 · 줄 빼기 · 줄 더하기 · 완료. */
  texts: { quantity: string; quantityOp: string; removeTerm: string; addTerm: string; done: string };
  /** 편집기 팝오버의 기준 요소 — 닫혀 있으면 null. */
  anchor: HTMLElement | null;
  /** 편집기가 열려 있는가. */
  isOpen: boolean;
  /** 편집기를 연다. */
  openEditor: (anchor: HTMLElement | null) => void;
  /** 편집기를 닫는다 — 편집 상태를 버린다. */
  closeEditor: () => void;
  /** 항목을 모두 지우고 바로 조회한다. */
  clear: () => void;
  /** 편집 상태를 바꾸고 완성된 줄만 값으로 넘긴다. */
  commit: (next: LinearFilterValue) => void;
  /** 항목 하나를 고친다. */
  patchTerm: (index: number, patch: Partial<LinearFilterTerm>) => void;
  /** 대상을 고른다. */
  pickTarget: (index: number, target: LinearTargetOption) => void;
  /** 항목을 뺀다. */
  removeTerm: (index: number) => void;
  /** 대상 없는 새 항목을 더한다(값에는 대상을 고른 뒤에 실린다). */
  addTerm: () => void;
  /** 모두 만족(AND) · 하나라도(OR)를 바꾼다. */
  setMatchAll: (matchAll: boolean) => void;
  /** 입력 자리 class (`koko-filter-input`). */
  className: string;
  /** 편집기 팝오버 자리 class (`koko-filter-popover`). */
  popoverClassName: string;
}

/**
 * 선형결합 필터("무엇을 몇 개 이상")의 상태.
 * 편집 상태와 값을 가른다 — "항목 추가" 로 막 만든 줄은 대상이 없는 중간 상태라 값에 실리면 표가 통째로 빈다.
 *
 * @param field - 필터 필드.
 */
export function useLinearFilter(field: FilterField): UseLinearFilterReturn {
  const labels = useTableLabels();
  const config = linearConfigOf(field) ?? {};
  const editor = linearEditorOf(field) ?? {};
  const enableQuantity = editor.enableQuantity ?? true;
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  const targetFk = config.target_fk || LINEAR_DEFAULT_TARGET_FK;
  const committed = (field.value as LinearFilterValue | undefined) ?? {
    relation: config.relation ?? field.id,
    mode: "contains",
    terms: [],
    match_all: true,
    target_fk: targetFk,
    quantity_field: config.quantity_field,
  };
  const [editing, setEditing] = useState<LinearFilterValue | null>(null);
  const value = editing ?? committed;
  const ignoresQuantity = field.operator === "linearExists";
  const showQuantity = enableQuantity && !ignoresQuantity;
  // 요약은 실제로 걸린 값(완성된 줄)을 보여 준다
  const terms = committed.terms ?? [];

  const commit = (next: LinearFilterValue) => {
    setEditing(next);
    const complete = next.terms.filter((term) => term.target_idx > 0);
    const nextValue = complete.length === 0
      ? undefined
      : { ...next, target_fk: next.target_fk || targetFk, terms: complete };
    // 빈 줄만 늘어난 편집은 값이 그대로다 — 다시 넘기면 자동 조회가 페이지를 1 로 되돌린다
    if (JSON.stringify(nextValue) === JSON.stringify(field.value)) return;
    field.onChange(nextValue);
  };
  const patchTerm = (index: number, patch: Partial<LinearFilterTerm>) =>
    commit({ ...value, terms: value.terms.map((term, i) => (i === index ? { ...term, ...patch } : term)) });

  return {
    editor,
    enableQuantity,
    ignoresQuantity,
    showQuantity,
    targetLabel: editor.label ?? labels.ui.linearTarget,
    value,
    terms,
    summary: terms.length === 0
      ? ""
      : describeLinearTerm(terms[0]!, showQuantity)
        + (terms.length > 1 ? ` ${labels.ui.summaryMore(terms.length - 1)}` : ""),
    placeholder: labels.ui.noCondition,
    editLabel: `${filterFieldName(field)} ${labels.ui.compactFilterEdit}`,
    clearLabel: `${filterFieldName(field)} ${labels.ui.compactFilterClear}`,
    matchLabel: value.match_all ? labels.ui.linearMatchAll : labels.ui.matchAny,
    matchAllAriaLabel: labels.ui.linearMatchAll,
    ignoresQuantityHint: ignoresQuantity && enableQuantity && value.terms.length > 0
      ? labels.ui.linearIgnoresQuantity(labels.operators.linearExists ?? "linearExists")
      : undefined,
    quantityOps: LINEAR_QUANTITY_OPS,
    texts: {
      quantity: labels.ui.linearQuantity,
      quantityOp: labels.ui.linearQuantityOp,
      removeTerm: labels.ui.linearRemoveTerm,
      addTerm: labels.ui.linearAddTerm,
      done: labels.ui.compactFilterDone,
    },
    anchor,
    isOpen: !!anchor,
    openEditor: setAnchor,
    closeEditor: () => { setAnchor(null); setEditing(null); },
    clear: () => { setEditing(null); field.onChange(undefined); field.apply?.(); },
    commit,
    patchTerm,
    pickTarget: (index, target) => patchTerm(index, { target_idx: target.idx, target_name: target.name, target_code: target.code }),
    removeTerm: (index) => commit({ ...value, terms: value.terms.filter((_, i) => i !== index) }),
    addTerm: () => commit({ ...value, terms: [...value.terms, { target_idx: 0, quantity_op: "gte" }] }),
    setMatchAll: (matchAll) => commit({ ...value, match_all: matchAll }),
    className: slotClass("filterInput"),
    popoverClassName: slotClass("filterPopover"),
  };
}

/** `useLinearTargetPicker` 가 받는 것. */
export interface UseLinearTargetPickerOptions {
  /** 고르는 항목. */
  term: LinearFilterTerm;
  /** 대상 고르기 설정. */
  editor: LinearEditorMeta;
}

/** `useLinearTargetPicker` 의 결과 — 검색 · 목록 · 고른 대상. */
export interface UseLinearTargetPickerReturn {
  /** 고르는 방법 — `search`(키워드 검색) · `list`(고정 목록) · `idx`(재료가 없어 번호를 친다, 마지막 수단). */
  mode: "search" | "list" | "idx";
  /** 목록이 열려 있는가. */
  open: boolean;
  /** 목록을 열고 닫는다. */
  setOpen: (open: boolean) => void;
  /** 검색어. */
  keyword: string;
  /** 사용자가 친 검색어를 받는다. */
  setKeyword: (keyword: string) => void;
  /** 고를 대상 — 검색 결과 또는 고정 목록. */
  options: LinearTargetOption[];
  /** 검색 중인가. */
  loading: boolean;
  /** 고른 대상 — 없으면 null. */
  selected: LinearTargetOption | null;
  /** 칸에 보일 글자 — 열려 있으면 검색어, 닫혀 있으면 고른 대상의 문구. */
  inputValue: string;
  /** 결과가 없을 때 문구 — 검색 중이면 그 문구. */
  noOptionsText: string;
  /** 번호 칸(`idx` 모드)의 글자와 자리표시. */
  idxText: string;
  /** 번호 칸 자리표시. */
  idxPlaceholder: string;
  /** 대상 문구. */
  labelOf: (target: LinearTargetOption) => string;
}

/**
 * 선형결합 항목의 대상 고르기 — `searchFn` 이 있으면 입력이 멎은 뒤(`defaults.debounceMs`) 키워드 검색, 없으면 `options` 고정 목록.
 * 둘 다 없을 때만 idx 숫자 칸으로 떨어진다(화면에 PK 를 보이지 않는 것이 원칙이라 마지막 수단이다).
 *
 * @param options - 항목과 대상 고르기 설정.
 */
export function useLinearTargetPicker({ term, editor }: UseLinearTargetPickerOptions): UseLinearTargetPickerReturn {
  const defaults = useTableDefaults();
  const labels = useTableLabels();
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [found, setFound] = useState<LinearTargetOption[]>([]);
  const [loading, setLoading] = useState(false);
  const ticketRef = useRef(0);
  const search = editor.searchFn;

  // 검색은 입력이 멎은 뒤에 한 번 — 표 전체가 쓰는 debounce 를 그대로 쓴다
  useEffect(() => {
    if (!search || !open) return;
    const ticket = ++ticketRef.current;
    setLoading(true);
    const timer = setTimeout(() => {
      search(keyword.trim())
        .then((list) => { if (ticket === ticketRef.current) setFound(list); })
        .catch(() => { if (ticket === ticketRef.current) setFound([]); })
        .finally(() => { if (ticket === ticketRef.current) setLoading(false); });
    }, defaults.debounceMs);
    // 닫거나 다시 칠 때 — 나가지 않은 검색의 "불러오는 중" 을 남기지 않는다(닫힌 뒤 다시 열면 돌던 채로 보였다)
    return () => { clearTimeout(timer); ticketRef.current++; setLoading(false); };
  }, [search, open, keyword, defaults.debounceMs]);

  const selected = term.target_idx
    ? { idx: term.target_idx, name: term.target_name ?? "", code: term.target_code }
    : null;

  return {
    mode: search ? "search" : editor.options ? "list" : "idx",
    open,
    setOpen,
    keyword,
    setKeyword,
    options: search ? found : (editor.options ?? []),
    loading,
    selected,
    inputValue: open ? keyword : (selected ? linearTargetLabel(selected) : ""),
    noOptionsText: loading ? labels.ui.linearSearching : labels.ui.linearNoResults,
    idxText: term.target_idx ? String(term.target_idx) : "",
    idxPlaceholder: labels.ui.linearTargetIdx,
    labelOf: linearTargetLabel,
  };
}
