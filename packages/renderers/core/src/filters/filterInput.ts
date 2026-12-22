'use client';
import type { ReactNode } from "react";
import type { FilterField, FilterRender } from "../../../../core/src/columnFilters/filter";
import type { BUILTIN_FILTER_KINDS } from "../../../../core/src/filters/kinds";
import type { FilterOperator, FilterVariant } from "../../../../core/src/filters/operators";
import { isValuelessOperator } from "../../../../core/src/filters/operators";
import { isUnsetFilterValue } from "../../../../core/src/utils/getValue";
import { slotClass } from "../slots";

/** 날짜와 시각은 같은 입력을 쓰고, custom은 앱이 그린다. */
export type FilterInputKind = Exclude<FilterVariant, "datetime" | "custom">;

type BuiltinId = (typeof BUILTIN_FILTER_KINDS)[number]["id"];

// 변형과 내장 종류를 따로 검사한다. 기간과 계층 선택은 독립된 종류지만 변형 이름은 따로 없다.
const KIND_INPUTS = {
  text: "text",
  number: "number",
  date: "date",
  period: "date",
  boolean: "boolean",
  enum: "enum",
  cascade: "enum",
  relation: "relation",
  linear: "linear",
} as const satisfies Record<BuiltinId, FilterInputKind | "enum">;

function hasBuiltinInput(id: string): id is BuiltinId {
  return Object.hasOwn(KIND_INPUTS, id);
}

const VARIANT_INPUTS = {
  text: "text",
  number: "number",
  date: "date",
  datetime: "date",
  boolean: "boolean",
  select: "select",
  multiSelect: "multiSelect",
  relation: "relation",
  linear: "linear",
  custom: undefined,
} as const satisfies { [V in FilterVariant]: V extends "custom" ? undefined : V extends "datetime" ? "date" : V };

/**
 * variant 의 기본 입력 종류 — kind 가 없는 컬럼과 editor 없는 kind 의 마지막 폴백.
 * `custom` 은 그릴 방법이 없어 `undefined` 다(텍스트로 떨어뜨리면 값 모양이 안 맞아 조용히 0건이 된다).
 *
 * @param variant - 필드의 입력 variant.
 */
export function filterInputKindOfVariant<V extends FilterVariant>(variant: V): (typeof VARIANT_INPUTS)[V] {
  return VARIANT_INPUTS[variant];
}

/**
 * 필드가 쓸 내장 입력 종류 — 컬럼 `filter.render` · `kind.editor` 같은 앱 정의 입력은 보지 않는다(렌더러가 먼저 본다).
 * 내장 kind 면 그 kind 의 입력, 아니면 variant 의 기본 입력이다.
 *
 * @param field - 필터 필드.
 */
export function resolveFilterInputKind(field: Pick<FilterField, "kind" | "variant">): FilterInputKind | undefined {
  const id: string | undefined = field.kind?.id;
  const byKind = id !== undefined && hasBuiltinInput(id) ? KIND_INPUTS[id] : undefined;
  if (byKind === "enum") return field.variant === "multiSelect" ? "multiSelect" : "select";
  if (byKind) return byKind;
  return filterInputKindOfVariant(field.variant);
}

/** 필드 머리글을 접근성 이름으로 — 글자가 아니면 컬럼 id 를 쓴다
 * @param field - 필터 필드.
 */
export function filterFieldName(field: Pick<FilterField, "header" | "id">): string {
  return typeof field.header === "string" ? field.header : field.id;
}

/** `useFilterInput` 의 결과 — 필드 하나를 그리는 데 드는 공통 값과 동작. */
export interface UseFilterInputReturn<V = unknown> {
  /** 컬럼 id. */
  id: string;
  /** 필터 이름표(컬럼 머리글). */
  header: ReactNode;
  /** 접근성 이름 — 머리글이 글자면 그것, 아니면 컬럼 id. */
  name: string;
  /** 그릴 내장 입력 종류 — 앱이 준 입력(`render`·`kindEditor`)이 있으면 그것을 먼저 쓴다. `custom` variant 면 undefined. */
  inputKind: FilterInputKind | undefined;
  /** 입력 variant. */
  variant: FilterVariant;
  /** 필터 kind id (variant 경로면 undefined). */
  kindId: string | undefined;
  /** 컬럼 `filter.render` — 있으면 렌더러가 무엇보다 먼저 쓴다. */
  render: FilterRender<V> | undefined;
  /** 필터 종류에 적은 입력(`editor`) — 있으면 내장 입력보다 먼저 쓴다. */
  kindEditor: FilterRender<V> | undefined;
  /** 지금 연산자. */
  operator: FilterOperator;
  /** 고를 수 있는 연산자. */
  operators: readonly FilterOperator[];
  /** 연산자를 바꾼다. */
  setOperator: (operator: FilterOperator) => void;
  /** 지금 값(없으면 undefined). */
  value: V | undefined;
  /** 값을 바꾼다 — undefined 면 조건을 지운다. 조회 시점은 검색 상태가 정한다. */
  setValue: (value: V | undefined) => void;
  /** 바로 조회에 반영한다(필드가 `apply` 를 줄 때만 뜻이 있다). */
  apply: () => void;
  /** 조건을 지우고 바로 반영한다. */
  clear: () => void;
  /** 값이 걸려 있는가. */
  isActive: boolean;
  /** 값을 쓰지 않는 연산자(비어 있음 등)인가 — 그때는 값 칸을 그리지 않는다. */
  valueless: boolean;
  /** 입력을 막았는가. */
  disabled: boolean;
  /** 입력 자리 class (`koko-filter-input`). */
  className: string;
}

/**
 * 필터 필드 하나의 공통 상태 — 어떤 입력을 그릴지, 지금 값 · 연산자, 바꾸고 지우는 동작.
 * 필드(`FilterField`)는 `useFilterArea` 나 `toFilterSource(source).getFilterFields()` 가 검색 상태에서 만든다.
 *
 * @param field - 필터 필드.
 */
export function useFilterInput<V = unknown>(field: FilterField<V>): UseFilterInputReturn<V> {
  return {
    id: field.id,
    header: field.header,
    name: filterFieldName(field),
    inputKind: resolveFilterInputKind(field),
    variant: field.variant,
    kindId: field.kind?.id,
    render: field.render,
    kindEditor: field.kind?.editor,
    operator: field.operator,
    operators: field.operatorOptions,
    setOperator: field.onOperatorChange,
    value: field.value,
    setValue: field.onChange,
    apply: () => field.apply?.(),
    clear: () => {
      field.onChange(undefined);
      field.apply?.();
    },
    isActive: !isUnsetFilterValue(field.value),
    valueless: isValuelessOperator(field.operator),
    disabled: field.disabled === true,
    className: slotClass("filterInput"),
  };
}
