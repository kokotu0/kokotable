'use client';
import { useState, type KeyboardEvent, type MouseEvent } from "react";
import type { AggFnKey, AggregationDef, AggregationId } from "../../../../core/src/grouping/aggregate";
import type { Registry } from "../../../../core/src/registry";
import { aggregations as defaultAggregations, aggregationLabel } from "../../../../core/src/grouping/aggregate";
import { formatLocaleNumber } from "../../../../core/src/defaults";
import { useAppDefaults } from "../../../../core/src/options/appDefaults";
import { layerRegistry } from "../cells";
import { useKokoHeadlessConfig, useTableLabels } from "../provider";

/**
 * 현재 Provider 의 집계 레지스트리 — core 전역 `aggregations`(내장 세트) 위에 `registries.aggregations`(Provider `aggregations`) 를 얹은 것.
 * `useGrouping({ aggregations })`·`AggregationChips`·그룹 행 칩이 같은 것을 보게 이 결과를 넘긴다.
 */
export function useAggregations(): Registry<AggregationDef> {
  return layerRegistry(defaultAggregations, useKokoHeadlessConfig().registries.aggregations);
}

/** 집계 칩의 색 키 — MUI `Chip` 의 `color` 와 같은 이름이라 다른 키트는 이것을 제 색으로 옮긴다 */
export type AggChipColor = "default" | "primary" | "secondary" | "error" | "info" | "success" | "warning";

/**
 * 집계 함수별 칩 색 — 집계 성격으로 구분한다.
 * 합계는 주 집계(primary), 평균·중간값은 대표값(info), 최소/최대는 하한/상한(success/warning),
 * 표준편차·점유율은 산포/비율(secondary), 개수·고유·최빈값은 default.
 */
export const AGG_CHIP_COLORS: Record<AggFnKey, AggChipColor> = {
  sum: "primary",
  avg: "info",
  median: "info",
  min: "success",
  max: "warning",
  stddev: "secondary",
  count: "default",
  count_distinct: "default",
  count_true: "default",
  ratio: "secondary",
  mode: "default",
};

/** 칩 색 — 사용자 집계는 default
 * @param fn - 집계 함수 id.
 */
export function aggChipColor(fn: AggregationId): AggChipColor {
  return (AGG_CHIP_COLORS as Record<string, AggChipColor | undefined>)[fn] ?? "default";
}

/** 집계 아이콘 키 — 키트가 제 아이콘 세트에서 고른다 (MUI: Functions·ShowChart·…) */
export type AggIconKey = AggFnKey;

/** 집계 함수의 아이콘 키 — 내장 키는 그대로, 모르는 키(사용자 집계)는 합계(`"sum"`) 아이콘
 * @param fn - 집계 함수 id.
 */
export function aggIconKey(fn: AggregationId): AggIconKey {
  return Object.prototype.hasOwnProperty.call(AGG_CHIP_COLORS, fn) ? (fn as AggFnKey) : "sum";
}

/**
 * 칩에 찍을 값 문자열.
 * 정의에 `format` 이 있으면 그것(내장 `ratio` 는 퍼센트). 없으면 정수는 천 단위 구분, 소수는 최대 2자리, 그 외는 문자열 그대로.
 *
 * @param value - 화면에 표시할 집계 결과 값.
 * @param locale - 숫자 로캘. 안 주면 앱 기본.
 */
export function formatAggValue(
  value: unknown, fn?: AggregationId, registry: Registry<AggregationDef> = defaultAggregations, locale?: string,
): string {
  if (value === null || value === undefined) return "";
  const format = fn ? registry.get(fn)?.format : undefined;
  if (format) return format(value, locale);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return String(value);
    if (fn === "ratio") return `${formatLocaleNumber(value * 100, { maximumFractionDigits: 1 }, locale)}%`;
    return Number.isInteger(value)
      ? formatLocaleNumber(value, undefined, locale)
      : formatLocaleNumber(value, { maximumFractionDigits: 2 }, locale);
  }
  if (typeof value === "string") return value;
  return String(value);
}

/** `useAggregateChip` 의 입력 — 집계 함수·값과, 함수를 바꾸는 콜백·메뉴 후보. */
export interface UseAggregateChipOptions {
  /** 현재 집계 함수 (내장 키 또는 사용자 집계 id) */
  aggFn: AggregationId;
  /** 표시할 집계 값. 글자·숫자·빈 값은 `formatAggValue` 로 찍고, 그 밖(요소 등)은 키트가 그대로 그린다 */
  value: unknown;
  /** 함수 변경 콜백. 없으면 읽기 전용 */
  onChangeAggFn?(fn: AggregationId): void;
  /** 메뉴에 올릴 함수. 미지정 시 레지스트리 전체 */
  options?: AggregationId[];
  /** 집계 레지스트리 — 미지정 시 Provider(`useAggregations()`) */
  registry?: Registry<AggregationDef>;
  /** 접근성 라벨 접두 — "금액 합계: 1,234" 처럼 컬럼 이름을 앞에 붙인다 */
  columnLabel?: string;
}

/** 집계 칩 메뉴의 항목 하나. */
export interface AggregateChipOption {
  /** 집계 함수 id */
  fn: AggregationId;
  /** 표시 이름 */
  label: string;
  /** 아이콘 키 */
  iconKey: AggIconKey;
  /** 지금 함수인가 */
  selected: boolean;
  /** 이 함수로 바꾸고 메뉴를 닫는다 */
  select: () => void;
}

/** `useAggregateChip` 이 돌려주는 것 — 칩 글·접근명·색·메뉴 상태. */
export interface UseAggregateChipReturn {
  /** 함수 표시 이름 (Provider `labels.aggregations` → 정의 `label` → id) */
  fnLabel: string;
  /** 서식을 거친 값 글. 값이 글자·숫자·빈 값이 아니면 `null` — 키트가 원래 값을 그린다 */
  valueText: string | null;
  /** 칩 접근명 — `"금액 합계: 1,234"` */
  ariaLabel: string;
  /** 칩 색 키 */
  color: AggChipColor;
  /** 아이콘 키 */
  iconKey: AggIconKey;
  /** 함수를 바꿀 수 있는가 (`onChangeAggFn` 이 있다) */
  interactive: boolean;
  /** 바꾸기 안내 문구 — `labels.ui.aggregationChange(fnLabel)` */
  changeTooltip: string;
  /** 메뉴가 붙을 요소 — 닫혀 있으면 `null` */
  menuAnchor: HTMLElement | null;
  /** 메뉴가 열렸는가 */
  menuOpen: boolean;
  /** 칩 클릭 — 그룹 행 토글로 번지지 않게 막고 메뉴를 연다 */
  openMenu: (event: MouseEvent<HTMLElement>) => void;
  /** 메뉴를 닫는다 */
  closeMenu: () => void;
  /** 함수를 고른다 (콜백 후 메뉴 닫기) */
  select: (fn: AggregationId) => void;
  /** 메뉴 항목 */
  options: AggregateChipOption[];
  /** 이벤트가 행으로 번지지 않게 막는 처리기 — 칩 키 입력·메뉴의 클릭/키 입력에 단다 */
  stopPropagation: (event: MouseEvent | KeyboardEvent) => void;
  /** 함수 id → 표시 이름 */
  labelOf: (fn: AggregationId) => string;
}

/**
 * 집계 칩 하나의 상태 — `"합계: 1,234"` 의 글·접근명·색과 함수 바꾸기 메뉴.
 *
 * 그룹 행 안에 놓이므로 클릭·키보드 이벤트가 행(펼치기 토글)으로 번지지 않게 막는다 —
 * 메뉴가 포털이어도 React 이벤트는 트리를 따라 올라오기 때문에 메뉴에도 `stopPropagation` 을 단다.
 *
 * @param options - 집계 함수·값·바꾸기 콜백.
 */
export function useAggregateChip({
  aggFn, value, onChangeAggFn, options, columnLabel, registry: givenRegistry,
}: UseAggregateChipOptions): UseAggregateChipReturn {
  const labels = useTableLabels();
  const provided = useAggregations();
  const registry = givenRegistry ?? provided;
  const locale = useAppDefaults().locale;
  const aggLabels = labels.aggregations as Record<string, string | undefined>;
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const interactive = !!onChangeAggFn;

  // 라벨: Provider `labels.aggregations`(다국어) → 레지스트리 정의 `label` → id
  const labelOf = (fn: AggregationId) => aggLabels[fn] ?? aggregationLabel(fn, registry);
  const fnLabel = labelOf(aggFn);
  const valueText = typeof value === "string" || typeof value === "number" || value === null || value === undefined
    ? formatAggValue(value, aggFn, registry, locale)
    : null;
  const ariaLabel = `${columnLabel ? `${columnLabel} ` : ""}${fnLabel}${
    valueText !== null && valueText !== "" ? `: ${valueText}` : ""
  }`;

  const stopPropagation = (event: MouseEvent | KeyboardEvent) => event.stopPropagation();
  const openMenu = (event: MouseEvent<HTMLElement>) => {
    if (!onChangeAggFn) return;
    event.stopPropagation();
    setAnchorEl(event.currentTarget);
  };
  const closeMenu = () => setAnchorEl(null);
  const select = (fn: AggregationId) => {
    onChangeAggFn?.(fn);
    closeMenu();
  };

  const menuOptions = options ?? registry.list().map((def) => def.id);

  return {
    fnLabel,
    valueText,
    ariaLabel,
    color: aggChipColor(aggFn),
    iconKey: aggIconKey(aggFn),
    interactive,
    changeTooltip: labels.ui.aggregationChange(fnLabel),
    menuAnchor: anchorEl,
    menuOpen: !!anchorEl,
    openMenu,
    closeMenu,
    select,
    options: menuOptions.map((fn) => ({
      fn, label: labelOf(fn), iconKey: aggIconKey(fn), selected: fn === aggFn, select: () => select(fn),
    })),
    stopPropagation,
    labelOf,
  };
}
