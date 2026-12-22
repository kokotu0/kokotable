'use client';
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import type { RowData } from "@tanstack/react-table";
import type { TableSearch } from "../../../../core/src/state/search";
import type { KokoTableInstance } from "../../../../core/src/options/types";
import { bundleOf } from "../../../../core/src/options/instance";
import { useKokoHeadlessConfig } from "../provider";
import { slotClass } from "../slots";

/** 전역 검색이 읽고 부르는 검색 상태의 부분 — `useTableSearch` 결과를 그대로 넘기면 된다. */
export type GlobalSearchSource<T extends RowData> =
  Pick<TableSearch<T>, "draft" | "setGlobalFilter" | "apply"> & Partial<Pick<TableSearch<T>, "pendingApply" | "searchMode">>;

/** `useGlobalSearch` 가 받는 것. */
export interface UseGlobalSearchOptions<T extends RowData> {
  /** `useKokoTable` 이 준 표 — 그 표의 위쪽 검색창 값을 읽고 쓴다. */
  table?: KokoTableInstance<T>;
  /** @internal 검색 상태 — 키트가 이미 꺼낸 것을 넘긴다. `table` 과 둘 중 하나 */
  search?: GlobalSearchSource<T>;
  /** Enter 로 바로 조회한다. 끄면 Enter · blur 는 draft 만 바꾸고 검색 단추가 적용한다. 기본 true. */
  applyOnEnter?: boolean;
  /** 타이핑만으로 조회한다 — 마지막 입력 뒤 `debounceMs` 가 지나면 적용. 기본은 검색 상태가 `auto` 모드인지. */
  applyOnChange?: boolean;
  /** `applyOnChange` 의 지연(ms) — 없으면 Provider `defaults.debounceMs`. */
  debounceMs?: number;
  /** 입력 이름표 — 없으면 `labels.ui.globalFilterLabel`. */
  label?: string;
  /** 자리표시 — 없으면 `labels.ui.globalFilterPlaceholder`. */
  placeholder?: string;
}

/** `useGlobalSearch` 의 결과 — 칸의 글자, 이벤트에 걸 동작, 대기 표시. */
export interface UseGlobalSearchReturn {
  /** 칸의 글자 — 치는 동안은 검색 상태와 따로 둔다(글자마다 검색 상태를 흔들지 않는다). */
  value: string;
  /** 글자가 바뀔 때 — `applyOnChange` 면 debounce 뒤 적용, 검색 상태가 `auto` 면 그쪽에 맡긴다. */
  setValue: (value: string) => void;
  /** 조합 중인 한글은 글자가 확정될 때까지 조회하지 않는다. */
  onCompositionStart: () => void;
  /** 조합을 마친 문자열을 검색 방식에 따라 반영한다. */
  onCompositionEnd: (event: React.CompositionEvent<HTMLInputElement>) => void;
  /** 칸을 벗어날 때 — 대기 중이 아니면 draft 에만 반영한다. */
  onBlur: () => void;
  /** 키 입력 — 표 단축키로 새지 않게 막고, Enter 면 `commit`. */
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  /** 대기를 건너뛰고 지금 글자로 확정한다(Enter 와 같다). */
  commit: () => void;
  /** 글자를 비우고 확정한다. */
  clear: () => void;
  /** 조회 대기 중인가 — 칸 끝에 스피너를 그린다. */
  pending: boolean;
  /** 스피너의 접근성 이름. */
  pendingLabel: string;
  /** 이름표. */
  label: string;
  /** 자리표시. */
  placeholder: string;
  /** 입력 요소에 거는 ref — Enter 뒤 초점을 되돌린다. */
  inputRef: RefObject<HTMLInputElement | null>;
  /** 자리 class (`koko-global-search`). */
  className: string;
}

/**
 * 전역 검색 입력의 상태 — 로컬 글자, debounce 적용(Provider `defaults.debounceMs`), Enter 즉시 적용, 대기 표시.
 * 검색 상태가 `auto` 모드면 그쪽이 debounce 하므로 칸의 타이머를 겹치지 않는다.
 *
 * @param options - 검색 상태와 적용 시점.
 */
export function useGlobalSearch<T extends RowData>({
  table, search: searchProp, applyOnEnter = true, applyOnChange: applyOnChangeProp, debounceMs: debounceProp,
  label: labelProp, placeholder: placeholderProp,
}: UseGlobalSearchOptions<T>): UseGlobalSearchReturn {
  const { labels, defaults } = useKokoHeadlessConfig();
  const search: GlobalSearchSource<T> = searchProp ?? bundleOf(table!).search;
  const draftValue = search.draft.globalFilter ?? "";
  const [local, setLocal] = useState(draftValue);
  const inputRef = useRef<HTMLInputElement>(null);
  const composing = useRef(false);

  // 칸 자체 debounce — 코어의 pendingApply 와 합쳐 스피너를 그린다
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [localPending, setLocalPending] = useState(false);
  const searchRef = useRef(search);
  searchRef.current = search;

  const cancelTimer = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setLocalPending(false);
  };

  useEffect(() => () => { if (timerRef.current !== null) clearTimeout(timerRef.current); }, []);

  // 초기화 단추 등으로 밖에서 바뀌면 따라간다 — effect 로 하면 늦게 돈 effect 가 그 사이 친 글자를 옛 값으로 덮는다
  const [seenDraft, setSeenDraft] = useState(draftValue);
  if (seenDraft !== draftValue) {
    setSeenDraft(draftValue);
    setLocal(draftValue);
  }

  const applyValue = (value: string) => {
    // setGlobalFilter 가 draftRef 를 즉시 갱신하므로 같은 핸들러에서 apply 해도 최신 값을 본다
    searchRef.current.setGlobalFilter(value);
    searchRef.current.apply();
  };

  const debounceMs = debounceProp ?? defaults.debounceMs;
  // 코어가 auto 모드면 setGlobalFilter 자체가 debounce 뒤 조회한다 — 칸 타이머를 겹치지 않는다
  const coreAuto = search.searchMode === "auto";
  const applyOnChange = applyOnChangeProp ?? coreAuto;
  const setValue = (value: string) => {
    setLocal(value);
    if (composing.current) return;
    if (coreAuto) { searchRef.current.setGlobalFilter(value); return; }
    if (!applyOnChange) return;
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    if (!(debounceMs > 0)) {
      applyValue(value);
      return;
    }
    setLocalPending(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setLocalPending(false);
      applyValue(value);
    }, debounceMs);
  };

  const onBlur = () => {
    // 대기 중이면 타이머가 처리한다 — blur 로 draft 만 바꾸면 조회 없이 isDirty 만 오른다
    if (localPending) return;
    if (local !== draftValue) search.setGlobalFilter(local);
  };

  const commitText = (text: string) => {
    cancelTimer();
    if (text !== draftValue) search.setGlobalFilter(text);
    if (applyOnEnter || applyOnChange) search.apply();
  };
  const commit = () => {
    commitText(local);
    inputRef.current?.focus();
  };

  return {
    value: local,
    setValue,
    onBlur,
    onCompositionStart: () => { composing.current = true; cancelTimer(); },
    onCompositionEnd: (event) => {
      composing.current = false;
      setValue(event.currentTarget.value);
    },
    onKeyDown: (event) => {
      event.stopPropagation();
      if (event.key !== "Enter" || composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      if (!event.repeat) commit();
    },
    commit,
    clear: () => {
      setLocal("");
      commitText("");
    },
    pending: localPending || search.pendingApply === true,
    pendingLabel: labels.ui.searchPending,
    label: labelProp ?? labels.ui.globalFilterLabel,
    placeholder: placeholderProp ?? labels.ui.globalFilterPlaceholder,
    inputRef,
    className: slotClass("globalSearch"),
  };
}
