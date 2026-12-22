'use client';
import type { SelectOption } from "../../../../core/src/types/column";
import type { FilterField } from "../../../../core/src/columnFilters/filter";
import { localizeOptions } from "../../../../core/src/columns/optionLabels";
import { selectOptionsOf } from "../../../../core/src/columns/read";
import { optionsLoadingOf } from "../../../../core/src/columns/options";
import { ALL_FILTER_VALUE, EMPTY_FILTER_VALUE } from "../../../../core/src/filters/list";
import { useTableLabels } from "../provider";
import { slotClass } from "../slots";

/**
 * 필드의 선택지 — 코어가 써넣은 것("참"·"거짓"·"전체")은 Provider 문구로 바꾼다. 캐스케이드 선택지는 `ancestorChain` 을 단다.
 * @param field - 필터 필드.
 */
export function useFilterOptions(field: FilterField): SelectOption[] {
  const labels = useTableLabels();
  return localizeOptions(selectOptionsOf(field) ?? [], labels.ui);
}

/** 지금 값이 EMPTY 센티널인가 — 단일·다중 둘 다 본다
 * @param value - 필드 값.
 */
export function hasEmptyFilterValue(value: unknown): boolean {
  if (Array.isArray(value)) return value.some((entry) => String(entry) === EMPTY_FILTER_VALUE);
  return value !== undefined && value !== null && String(value) === EMPTY_FILTER_VALUE;
}

/**
 * "비어 있음"을 고를 수 있게 센티널을 덧붙인다 (백엔드 `EMPTY_FILTER_VALUE`).
 *
 * 기본은 빼고(`filter.allowEmpty: true` 일 때만 둔다 — NOT NULL 컬럼에는 뜻이 없는 선택지다),
 * **이미 그 값이 걸려 있으면 남긴다** — URL·프리셋으로 복원된 조건이 라벨을 잃거나 조용히 사라지면 안 된다.
 *
 * @param list - 선택지.
 * @param field - 필터 필드(`allowEmpty` · 지금 값).
 * @param emptyLabel - "(비어 있음)" 문구.
 */
export function withEmptyOption(
  list: SelectOption[], field: Pick<FilterField, "allowEmpty" | "value">, emptyLabel: string,
): SelectOption[] {
  if (list.some((option) => option.value === EMPTY_FILTER_VALUE)) return list;
  if (field.allowEmpty !== true && !hasEmptyFilterValue(field.value)) return list;
  return [...list, { label: emptyLabel, value: EMPTY_FILTER_VALUE }];
}

/** `useSelectFilter` 의 결과 — 단일 선택의 선택지 · 고른 것 · 고르기. */
export interface UseSelectFilterReturn {
  /** 고를 수 있는 선택지 — "전체" 는 빼고(자리표시로만 쓴다) "(비어 있음)" 은 더한 것. */
  options: SelectOption[];
  /** 고른 선택지 — 없으면 null. 선택지에 없는 값(URL 복원 등)도 임시 항목으로 보여 준다. */
  selected: SelectOption | null;
  /** 고른 값(없으면 빈 글자). */
  value: string;
  /** 자리표시 — 불러오는 중 문구 > "전체" 선택지 문구 > 기본 문구. */
  placeholder: string;
  /** 선택지를 불러오는 중인가(`load(fn)`). */
  loading: boolean;
  /** 불러오는 중 문구 — 아니면 undefined. */
  loadingText: string | undefined;
  /** 고르고(null 이면 지우고) 바로 조회한다. */
  select: (option: SelectOption | null) => void;
  /** 값으로 고른다 — 빈 글자면 지운다. */
  selectValue: (value: string) => void;
  /** 조건을 지우고 바로 조회한다. */
  clear: () => void;
  /** 입력 자리 class (`koko-filter-input`). */
  className: string;
}

/**
 * 단일 선택 · 불리언 필터의 상태. "전체"(`ALL_FILTER_VALUE`) 는 고르는 것과 지우는 것이 같은 뜻이라 목록에 넣지 않는다.
 * @param field - 필터 필드.
 */
export function useSelectFilter(field: FilterField): UseSelectFilterReturn {
  const labels = useTableLabels();
  const all = useFilterOptions(field);
  const loadingText = optionsLoadingOf(field) ? labels.ui.optionsLoading : undefined;
  const list = withEmptyOption(all.filter((option) => option.value !== ALL_FILTER_VALUE), field, labels.ui.emptyOption);
  const value = field.value === undefined || field.value === null || field.value === ALL_FILTER_VALUE ? "" : String(field.value);
  const allOption = all.find((option) => option.value === ALL_FILTER_VALUE);
  const placeholder = loadingText ?? allOption?.label ?? labels.ui.selectPlaceholder;
  // 선택지에 없는 값(URL 복원 등)도 잃지 않게 임시 항목으로 보여 준다
  const selected = value === "" ? null : (list.find((option) => option.value === value) ?? { label: value, value });
  const select = (next: SelectOption | null) => {
    field.onChange(next ? next.value : undefined);
    field.apply?.();
  };
  return {
    options: list,
    selected,
    value,
    placeholder,
    loading: loadingText !== undefined,
    loadingText,
    select,
    selectValue: (next) => select(next === "" ? null : (list.find((option) => option.value === next) ?? { label: next, value: next })),
    clear: () => select(null),
    className: slotClass("filterInput"),
  };
}

/** `useMultiSelectFilter` 의 결과 — 다중 선택의 선택지 · 고른 값 · 넣고 빼기. */
export interface UseMultiSelectFilterReturn {
  /** 고를 수 있는 선택지 — "전체" 는 빼고 "(비어 있음)" 은 더한 것. */
  options: SelectOption[];
  /** 고른 값. */
  selected: string[];
  /** 고른 값 가운데 선택지에 있는 것 — 칩으로 그린다. */
  selectedOptions: SelectOption[];
  /** 자리표시 — 고른 것이 있으면 빈 글자. */
  placeholder: string;
  /** 선택지를 불러오는 중인가. */
  loading: boolean;
  /** 불러오는 중 문구 — 아니면 undefined. */
  loadingText: string | undefined;
  /** 이 값을 골랐는가. */
  isSelected: (value: string) => boolean;
  /** 고른 값을 통째로 바꾸고 바로 조회한다 — 비면 조건을 지운다. */
  setValues: (values: readonly string[]) => void;
  /** 값 하나를 넣거나 뺀다. */
  toggle: (value: string) => void;
  /** 선택지를 모두 고른다. */
  selectAll: () => void;
  /** 모두 고른 상태인가. */
  allSelected: boolean;
  /** 조건을 지우고 바로 조회한다. */
  clear: () => void;
  /** 입력 자리 class (`koko-filter-input`). */
  className: string;
}

/**
 * 다중 선택 필터의 상태. 값은 **문자열 배열**로 나간다(서버 `ListFilter` 가 읽는 모양) — 다 빼면 `undefined` 로 "조건 없음".
 * @param field - 필터 필드.
 */
export function useMultiSelectFilter(field: FilterField): UseMultiSelectFilterReturn {
  const labels = useTableLabels();
  const list = withEmptyOption(useFilterOptions(field).filter((option) => option.value !== ALL_FILTER_VALUE), field, labels.ui.emptyOption);
  const selected = Array.isArray(field.value) ? field.value.map(String) : [];
  const selectedOptions = list.filter((option) => selected.includes(option.value));
  const loadingText = optionsLoadingOf(field) ? labels.ui.optionsLoading : undefined;
  const setValues = (values: readonly string[]) => {
    field.onChange(values.length === 0 ? undefined : [...values]);
    field.apply?.();
  };
  return {
    options: list,
    selected,
    selectedOptions,
    placeholder: selected.length ? "" : loadingText ?? labels.ui.selectPlaceholder,
    loading: loadingText !== undefined,
    loadingText,
    isSelected: (value) => selected.includes(value),
    setValues,
    toggle: (value) => setValues(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]),
    selectAll: () => setValues(list.map((option) => option.value)),
    allSelected: list.length > 0 && list.every((option) => selected.includes(option.value)),
    clear: () => setValues([]),
    className: slotClass("filterInput"),
  };
}
