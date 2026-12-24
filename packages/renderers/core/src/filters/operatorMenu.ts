'use client';
import { useCallback, useState } from "react";
import type { FilterOperator, FilterVariant } from "../../../../core/src/filters/operators";
import { operatorLabel } from "../labels";
import { useTableLabels } from "../provider";

/** `useOperatorMenu` 가 받는 것 — 필드의 지금 연산자와 후보, 바꾸는 함수. */
export interface UseOperatorMenuOptions {
  /** 필터 값을 비교할 지금 연산자. */
  operator: FilterOperator;
  /** 사용자가 고를 수 있는 연산자 목록. */
  options: readonly FilterOperator[];
  /** 고른 연산자를 받는다. */
  onChange: (operator: FilterOperator) => void;
  /** 필드의 입력 종류 — 같은 연산자라도 종류에 따라 뜻이 다른 이름(목록의 `between`)을 고르는 데 쓴다. */
  variant?: FilterVariant;
}

/** 연산자 메뉴의 한 줄. */
export interface OperatorMenuItem {
  /** 연산자 값. */
  value: FilterOperator;
  /** 표시 문구(Provider `labels.operators`, 없으면 값 그대로). */
  label: string;
  /** 지금 걸린 연산자인가. */
  selected: boolean;
}

/** `useOperatorMenu` 의 결과 — 메뉴 열림 상태와 줄 목록, 문구. */
export interface UseOperatorMenuReturn {
  /** 지금 연산자의 문구. */
  label: string;
  /** 단추·자리표시에 띄울 도움말 (`labels.ui.filterMode(label)`). */
  tooltip: string;
  /** 전환 단추의 접근성 이름 (`labels.ui.changeFilterMode`). */
  ariaLabel: string;
  /** 후보가 둘 이상이라 바꿀 수 있는가 — 아니면 누를 수 없는 자리표시만 그린다. */
  canChange: boolean;
  /** 메뉴 줄 — 후보 순서 그대로. */
  operators: OperatorMenuItem[];
  /** 메뉴의 기준 요소 — 닫혀 있으면 null. */
  anchor: HTMLElement | null;
  /** 메뉴가 열려 있는가. */
  isOpen: boolean;
  /** 메뉴를 연다. */
  open: (anchor: HTMLElement) => void;
  /** 메뉴를 닫는다. */
  close: () => void;
  /** 열려 있으면 닫고 닫혀 있으면 연다. */
  toggle: (anchor: HTMLElement) => void;
  /** 연산자를 고르고 메뉴를 닫는다. */
  select: (operator: FilterOperator) => void;
  /** 아무 연산자의 문구. */
  labelOf: (operator: FilterOperator) => string;
}

/**
 * 필터 연산자 전환 메뉴의 상태 — 열림 · 줄 목록 · 고르기 · 문구.
 * 후보가 하나 이하면 `canChange` 가 false 라 렌더러는 같은 크기의 자리표시만 그린다(빈 메뉴가 열리면 오히려 혼란스럽다).
 *
 * @param options - 지금 연산자 · 후보 · 바꾸는 함수.
 */
export function useOperatorMenu({ operator, options, onChange, variant }: UseOperatorMenuOptions): UseOperatorMenuReturn {
  const labels = useTableLabels();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const labelOf = (op: FilterOperator) => operatorLabel(op, labels.operators, variant);
  const label = labelOf(operator);
  const close = useCallback(() => setAnchor(null), []);
  const open = useCallback((el: HTMLElement) => setAnchor(el), []);
  const toggle = useCallback((el: HTMLElement) => setAnchor((prev) => (prev ? null : el)), []);
  return {
    label,
    tooltip: labels.ui.filterMode(label),
    ariaLabel: labels.ui.changeFilterMode,
    canChange: options.length >= 2,
    operators: options.map((value) => ({ value, label: labelOf(value), selected: value === operator })),
    anchor,
    isOpen: !!anchor,
    open,
    close,
    toggle,
    select: (op) => {
      onChange(op);
      setAnchor(null);
    },
    labelOf,
  };
}
