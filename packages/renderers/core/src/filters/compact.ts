'use client';
import { useCallback, useState } from "react";
import { localizeOptions, type OptionLabels } from "../../../../core/src/columns/optionLabels";
import { relationColumnsOf } from "../../../../core/src/columns/presets/relation";
import { selectOptionsOf } from "../../../../core/src/columns/read";
import { describeFilter } from "../../../../core/src/filters/describe";
import type { FilterField } from "../../../../core/src/columnFilters/filter";
import type { FilterDescribeLabels } from "../../../../core/src/filters/filterKind";
import { isUnsetFilterValue } from "../../../../core/src/utils/getValue";
import { describeLabelsFromUi } from "../searchSummary";
import { useTableLabels } from "../provider";
import { slotClass } from "../slots";
import { filterFieldName } from "./filterInput";

/**
 * 기본으로 요약 배치가 되는 variant — 현재 내장 입력 중에는 없다.
 * 관계(`relation`)·선형(`linear`) 은 입력기가 스스로 한 줄 + 팝오버라 여기서 뺀다 — 감싸면 팝오버가 겹친다.
 */
export const COMPACT_FILTER_VARIANTS: ReadonlySet<string> = new Set<string>();

/** 이 필드를 그리드에서 요약 한 줄로 접을지 — 컬럼 `filter.layout` > Provider `defaults.compactFilters` + variant 기본
 * @param field - 필터 필드.
 * @param enabled - 기능을 사용할지 여부.
 */
export function isCompactFilter(field: FilterField, enabled: boolean): boolean {
  if (field.layout === "compact") return true;
  if (field.layout === "inline") return false;
  return enabled && !field.render && COMPACT_FILTER_VARIANTS.has(String(field.variant));
}

/** 현재 조건 한 줄 문구 — `summarizeSearch` 와 같은 `describeFilter`. `optionLabels` 는 코어가 써넣은 선택지의 문구
 * @param field - 필터 필드.
 * @param optionLabels - 전체·빈 값·참/거짓 선택지의 표시 문구.
 * @param describeLabels - 값 문구(`(없음)`·예/아니오·`외 N개` 등). 주지 않으면 코어 기본 한국어.
 */
export function summarizeFilterField(field: FilterField, optionLabels?: Partial<OptionLabels>, describeLabels?: FilterDescribeLabels): string {
  return describeFilter(field.kind, field.operator, field.value, {
    operator: field.operator,
    variant: field.variant,
    options: localizeOptions(selectOptionsOf(field), optionLabels),
    relationColumns: relationColumnsOf(field),
    maxListItems: 3,
    labels: describeLabels,
  });
}

/** `useCompactFilter` 의 결과 — 요약 한 줄과 편집기 팝오버. */
export interface UseCompactFilterReturn {
  /** 값이 걸려 있는가. */
  isActive: boolean;
  /** 걸린 조건 수(0 또는 1) — 요약 단추의 표시에 쓴다. */
  activeCount: number;
  /** 지금 조건 한 줄 문구 — 없으면 빈 글자. */
  summary: string;
  /** 요약 칸 자리표시. */
  placeholder: string;
  /** 요약 칸 · 편집 단추의 접근성 이름 — `"<머리글> 조건 편집"`. */
  editLabel: string;
  /** 지우기 단추의 접근성 이름. */
  clearLabel: string;
  /** 팝오버 닫기 단추 문구. */
  doneLabel: string;
  /** 팝오버의 기준 요소 — 닫혀 있으면 null. */
  anchor: HTMLElement | null;
  /** 팝오버가 열려 있는가. */
  isOpen: boolean;
  /** 편집기 팝오버를 연다. */
  open: (anchor: HTMLElement | null) => void;
  /** 닫는다 — 편집은 이미 draft 에 반영돼 있다. */
  close: () => void;
  /** 조건을 지우고 바로 조회한다. */
  clear: () => void;
  /** 요약 칸 자리 class (`koko-filter-input`). */
  className: string;
  /** 팝오버 자리 class (`koko-filter-popover`). */
  popoverClassName: string;
}

/**
 * 요약 필터의 상태 — 그리드 한 칸에 **현재 조건 문구 한 줄**만 두고, 누르면 팝오버에 원래 편집기를 연다.
 * 조건 줄이 쌓이는 필터가 옆 필터와 다음 줄을 밀어내지 않게 하는 배치다.
 *
 * @param field - 필터 필드.
 */
export function useCompactFilter(field: FilterField): UseCompactFilterReturn {
  const labels = useTableLabels();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const unset = isUnsetFilterValue(field.value);
  const close = useCallback(() => setAnchor(null), []);
  return {
    isActive: !unset,
    activeCount: unset ? 0 : 1,
    summary: unset ? "" : summarizeFilterField(field, labels.ui, describeLabelsFromUi(labels.ui, labels.operators)),
    placeholder: labels.ui.compactFilterPlaceholder,
    editLabel: `${filterFieldName(field)} ${labels.ui.compactFilterEdit}`,
    clearLabel: `${filterFieldName(field)} ${labels.ui.compactFilterClear}`,
    doneLabel: labels.ui.compactFilterDone,
    anchor,
    isOpen: !!anchor,
    open: setAnchor,
    close,
    clear: () => {
      field.onChange(undefined);
      field.apply?.();
    },
    className: slotClass("filterInput"),
    popoverClassName: slotClass("filterPopover"),
  };
}
