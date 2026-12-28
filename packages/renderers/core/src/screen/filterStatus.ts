'use client';
import { useMemo, useState, type ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { FILTER_LABELS, groupedFilterLabels } from "../../../../core/src/columns/labels";
import type { TableColumnDefs } from "../../../../core/src/types/column";
import type { TableSearch } from "../../../../core/src/state/search";
import { useTableLabels } from "../provider";
import type { KokoUiLabels } from "../labels";
import {
  countActiveConditions, describeLabelsFromUi, summarizeLabeledSearch, type ConditionStatus, type SearchSummary,
} from "../searchSummary";

// ── 적용 조건 보기 ──

/** 모달·버튼·내용이 공통으로 요구하는 최소 검색 상태 */
export type FilterStatusSearch<T extends RowData> = Pick<
  TableSearch<T>, "columns" | "params" | "draft" | "operators" | "draftOperators" | "isDirty"
>;

/**
 * 미적용 상태의 문구 — "변경" · "추가" · "제거".
 * @param ui - Provider `labels.ui`.
 * @param status - 적용되지 않은 항목의 상태.
 */
export function filterStatusLabel(ui: KokoUiLabels, status: Exclude<ConditionStatus, "applied">): string {
  return status === "changed" ? ui.filterStatusChanged : status === "added" ? ui.filterStatusAdded : ui.filterStatusRemoved;
}

/** `summarizeSearch` 의 메모 버전 — 버튼 배지와 내용이 같은 요약을 본다
 * @param search - 적용된 조건과 초안을 제공하는 검색 상태.
 * @param columns - 헤더·선택지를 읽을 컬럼. 없으면 `search.columns`.
 * @param compareDraft - 적용된 조건과 초안을 비교해 변경 상태를 표시할지 여부.
 */
export function useFilterStatusSummary<T extends RowData>(
  search: FilterStatusSearch<T>,
  columns?: TableColumnDefs<T>,
  compareDraft = true,
): SearchSummary {
  const resolved = columns ?? search.columns;
  // 열을 따로 주지 않으면 필터 칸과 같은 이름표 — 평탄한 열에 묶음 머리만 얹은 표도 묶음 이름부터 적는다
  const given = columns ? undefined : (search as { [FILTER_LABELS]?: ReadonlyMap<string, ReactNode> })[FILTER_LABELS];
  const filterLabels = useMemo(() => given ?? groupedFilterLabels(resolved), [given, resolved]);
  // Provider 의 연산자 라벨·값 문구를 kind describe 에도 흘린다 (다국어 통로 하나)
  const providerLabels = useTableLabels();
  const labels = useMemo(
    () => describeLabelsFromUi(providerLabels.ui, providerLabels.operators),
    [providerLabels.ui, providerLabels.operators],
  );
  return useMemo(
    () => summarizeLabeledSearch({
      columns: resolved,
      params: search.params,
      draft: compareDraft ? search.draft : undefined,
      operators: search.operators,
      draftOperators: search.draftOperators,
      labels,
      optionLabels: providerLabels.ui,
      uiLabels: providerLabels.ui,
    }, filterLabels),
    [resolved, filterLabels, search.params, search.draft, search.operators, search.draftOperators, compareDraft, labels, providerLabels.ui],
  );
}

/** `useFilterStatus` 의 입력 — 적용 조건 단추 · 창에 필요한 것. */
export interface UseFilterStatusOptions<T extends RowData> {
  /** 검색 상태. */
  search: FilterStatusSearch<T>;
  /** 헤더 · 선택지를 읽을 컬럼 — 없으면 `search.columns`. */
  columns?: TableColumnDefs<T>;
  /** 초안과 비교해 미적용 항목을 보인다. @default true */
  compareDraft?: boolean;
  /** 미적용 변경이 있으면 배지를 경고색으로. @default true */
  highlightDirty?: boolean;
  /** 단추 툴팁 — 없으면 "적용 조건 보기". */
  tooltip?: string;
  /** 미적용 변경을 적용한다 — 주면 창에 "편집 중인 조건 적용" 단추가 생긴다(`search.apply`). */
  onApply?: () => void;
}

/** `useFilterStatus` 가 돌려주는 것. */
export interface UseFilterStatusReturn {
  /** 적용 조건 요약. */
  summary: SearchSummary;
  /** 적용 중인 조건 수 (배지). */
  appliedCount: number;
  /** 미적용 변경이 있고 강조가 켜졌나 — 배지를 경고색으로. */
  dirty: boolean;
  /** 단추 접근명. */
  tooltip: string;
  /** 툴팁 문구 — 미적용이면 "(미적용 변경 있음)" 을 덧붙인다. */
  tooltipText: string;
  /** 창이 열렸나. */
  open: boolean;
  /** 창을 연다. */
  openStatus: () => void;
  /** 창을 닫는다. */
  closeStatus: () => void;
  /** "편집 중인 조건 적용" 단추를 보이나. */
  canApplyDraft: boolean;
  /** 초안을 적용하고 창을 닫는다. */
  applyDraft: () => void;
}

/**
 * 적용 조건 단추와 창의 상태 — 요약 · 배지 수 · 미적용 강조 · 열림 · 초안 적용.
 * @param options - 검색 상태 · 컬럼 · 강조 · 적용 콜백.
 */
export function useFilterStatus<T extends RowData>(options: UseFilterStatusOptions<T>): UseFilterStatusReturn {
  const { search, columns, compareDraft = true, highlightDirty = true, onApply } = options;
  const ui = useTableLabels().ui;
  const tooltip = options.tooltip ?? ui.filterStatusOpen;
  const [open, setOpen] = useState(false);
  const summary = useFilterStatusSummary(search, columns, compareDraft);
  const dirty = highlightDirty && search.isDirty;
  const closeStatus = () => setOpen(false);
  return {
    summary,
    appliedCount: summary.appliedCount,
    dirty,
    tooltip,
    tooltipText: dirty ? `${tooltip} (${ui.filterStatusDirty})` : tooltip,
    open,
    openStatus: () => setOpen(true),
    closeStatus,
    canApplyDraft: !!onApply && search.isDirty,
    applyDraft: () => { onApply?.(); closeStatus(); },
  };
}

// ── 필터 모달 ──

/** 모달이 요구하는 최소 검색 상태 — 검색·취소·초기화가 각각 부르는 메서드 */
export type FilterModalSearch<T extends RowData> = Pick<
  TableSearch<T>, "params" | "operators" | "isDirty" | "apply" | "reset" | "setDraft" | "getFilterFields"
>;

/** `useFilterModal` 의 입력. */
export interface UseFilterModalOptions<T extends RowData> {
  /** 검색 상태 — 검색은 `apply()`, 취소는 `setDraft(params)`, 초기화는 `reset()`. */
  search: FilterModalSearch<T>;
  /** 닫기 — 검색 · 취소 뒤 부른다. */
  onClose: () => void;
  /** 단추 문구 재정의 — 없는 것은 Provider 문구. */
  labels?: Partial<{ search: string; cancel: string; reset: string }>;
  /** 초기화 뒤 닫는다. @default false */
  closeOnReset?: boolean;
  /** 제목 — 없으면 Provider `filterTitle`. */
  title?: ReactNode;
}

/** `useFilterModal` 이 돌려주는 것. */
export interface UseFilterModalReturn {
  /** 적용 중인 조건 수 (제목 옆 칩). */
  activeCount: number;
  /** 칩 문구 — "N개 조건". 0 이면 null. */
  activeCountText: string | null;
  /** 제목. */
  title: ReactNode;
  /** 단추 문구. */
  text: { search: string; cancel: string; reset: string; close: string };
  /** 취소 — 편집분을 버리고 닫는다 (배경 클릭 · ESC 포함). */
  cancel: () => void;
  /** 검색하고 닫는다. */
  apply: () => void;
  /** 초기화 — 즉시 적용된다. `closeOnReset` 이면 닫는다. */
  reset: () => void;
}

/**
 * 필터 모달의 동작 — 검색은 적용 뒤 닫고, 취소는 초안을 적용된 값으로 되돌리고, 초기화는 바로 적용한다.
 * @param options - 검색 상태 · 닫기 · 문구.
 */
export function useFilterModal<T extends RowData>(options: UseFilterModalOptions<T>): UseFilterModalReturn {
  const { search, onClose, labels, closeOnReset = false } = options;
  const ui = useTableLabels().ui;
  const count = countActiveConditions(search.params, search.operators);
  return {
    activeCount: count,
    activeCountText: count > 0 ? ui.filterModalActiveCount(count) : null,
    title: options.title ?? ui.filterTitle,
    text: { search: ui.search, cancel: ui.cancel, reset: ui.reset, ...labels, close: ui.close },
    cancel: () => {
      search.setDraft(search.params);
      onClose();
    },
    apply: () => {
      search.apply();
      onClose();
    },
    reset: () => {
      search.reset();
      if (closeOnReset) onClose();
    },
  };
}

/** `useFilterModalTrigger` 의 입력. */
export interface UseFilterModalTriggerOptions<T extends RowData> {
  /** 검색 상태 — 배지의 조건 수를 센다. */
  search: Pick<TableSearch<T>, "params" | "operators">;
  /** 단추 툴팁 — 없으면 "필터 설정". */
  tooltip?: string;
}

/** `useFilterModalTrigger` 가 돌려주는 것. */
export interface UseFilterModalTriggerReturn {
  /** 모달이 열렸나. */
  open: boolean;
  /** 모달을 연다. */
  openModal: () => void;
  /** 모달을 닫는다. */
  close: () => void;
  /** 적용 중인 조건 수 (배지). */
  count: number;
  /** 단추 툴팁 · 접근명. */
  tooltip: string;
}

/**
 * 필터 모달을 여는 단추의 상태 — 열림과 배지 수.
 * @param options - 검색 상태 · 툴팁.
 */
export function useFilterModalTrigger<T extends RowData>({ search, tooltip }: UseFilterModalTriggerOptions<T>): UseFilterModalTriggerReturn {
  const ui = useTableLabels().ui;
  const [open, setOpen] = useState(false);
  return {
    open,
    openModal: () => setOpen(true),
    close: () => setOpen(false),
    count: countActiveConditions(search.params, search.operators),
    tooltip: tooltip ?? ui.filterSettings,
  };
}
