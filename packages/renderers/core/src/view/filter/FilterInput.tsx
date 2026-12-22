'use client';
import { replaceable } from "../replaceable";
import { createContext, useContext, type ReactNode } from "react";
import type { FilterField } from "kokotable/engine";
import { resolveRendererFilter, useRenderer, useFilterInput, type FilterInputKind } from "kokotable/renderers/core";
import { TextFilterInput } from "./inputs/TextFilterInput";
import { NumberFilterInput } from "./inputs/NumberFilterInput";
import { DateFilterInput } from "./inputs/DateFilterInput";
import { BooleanFilterInput, MultiSelectFilterInput, SelectFilterInput } from "./inputs/SelectFilterInput";
import { RelationFilterInput } from "./inputs/RelationFilterInput";
import { TreeFilterInput } from "./inputs/TreeFilterInput";
import { LinearFilterInput } from "./inputs/LinearFilterInput";

/** 입력 종류마다 앱이 바꿔 끼울 입력 — `<FilterEditorsProvider value={{ date: (f) => <MyDate field={f} /> }}>` */
export type FilterEditors = Partial<Record<FilterInputKind, (field: FilterField) => ReactNode>>;

const FilterEditorsContext = createContext<FilterEditors>({});

/** 아래 필터가 사용할 입력기들을 종류별로 교체한다. */
export function FilterEditorsProvider({ value, children }: { value: FilterEditors; children?: ReactNode }) {
  const parent = useContext(FilterEditorsContext);
  return <FilterEditorsContext.Provider value={{ ...parent, ...value }}>{children}</FilterEditorsContext.Provider>;
}

import { type FilterVariant } from "kokotable";
import { filterKinds, type FilterKindStore, type FilterKind, type AnyFilterKind, type FilterRender } from "kokotable/engine";
import { BUILTIN_FILTER_KINDS } from "kokotable/engine";
import { filterInputKindOfVariant, type RendererFilters } from "kokotable/renderers/core";

/** 필터 kind 의 표시 부분 — 입력 렌더러(`editor`)와 값 칩(`chip`)이다. `withEditor` 로 kind 에 붙인다. */
export interface FilterKindDisplay<TValue = unknown, TOp extends string = string> {
  /** 필터 값을 편집할 렌더러. */
  editor?: FilterRender<TValue>;
  /** 필터 값을 요약하는 칩 렌더러. */
  chip?(value: TValue, operator: TOp): ReactNode;
}

/**
 * Provider `filterKinds` 항목이 요구하는 느슨한 표시 모양. `withEditor` 의 결과가 kind 이면서 이 모양도 만족하도록
 * 교차 타입으로 얹는다 — Provider 쪽 `chip: (value: unknown, operator: string)` 은 속성 함수 타입이라
 * kind 의 좁은 `chip(value: TValue, operator: TOp)` 가 그대로는 들어가지 않는다(strictFunctionTypes).
 */
export interface LooseFilterKindDisplay {
  /** 필터 값을 편집할 렌더러. */
  editor?: NonNullable<RendererFilters["filterInputs"]>[FilterVariant];
  /** 필터 값을 요약하는 칩 렌더러. */
  chip?(value: unknown, operator: string): ReactNode;
}

/** kind 에 editor/chip 을 붙인 **새** kind — Provider `filterKinds` 나 컬럼 `filter.kind` 에 넣는다 */
export function withEditor<Id extends string, TValue, TOp extends string, TRow>(
  kind: FilterKind<Id, TValue, TOp, TRow>,
  display: FilterKindDisplay<TValue, TOp>,
): FilterKind<Id, TValue, TOp, TRow> & LooseFilterKindDisplay {
  return {
    ...kind,
    ...(display.editor ? { editor: display.editor } : {}),
    ...(display.chip ? { chip: display.chip } : {}),
  } as FilterKind<Id, TValue, TOp, TRow> & LooseFilterKindDisplay;
}

/** select / multiSelect 는 같은 enum kind — `field.variant` 로 가른다 */
const enumEditor: FilterRender = (field) =>
  field.variant === "multiSelect" ? <MultiSelectFilterInput field={field} /> : <SelectFilterInput field={field} />;

// 새 입력 종류가 생기면 모든 키트의 기본 편집기를 반드시 지정한다.
const inputEditors: Readonly<Record<FilterInputKind, FilterRender>> = {
  text: field => <TextFilterInput field={field} />,
  number: field => <NumberFilterInput field={field} />,
  date: field => <DateFilterInput field={field} />,
  boolean: field => <BooleanFilterInput field={field} />,
  select: enumEditor,
  multiSelect: enumEditor,
  relation: field => <RelationFilterInput field={field} />,
  linear: field => <LinearFilterInput field={field} />,
};

type BuiltinId = (typeof BUILTIN_FILTER_KINDS)[number]["id"];

/** 내장 종류에 연결된 기본 입력. 기간은 날짜, 계층 선택은 선택지 입력을 공유한다. */
export const builtinFilterEditors: Readonly<Record<BuiltinId, FilterRender>> = {
  text: inputEditors.text,
  number: inputEditors.number,
  date: inputEditors.date,
  period: inputEditors.date,
  boolean: inputEditors.boolean,
  enum: enumEditor,
  // 나무 선택(`cascade({ levels, tree: true })`)의 kind 는 조건을 단계 필드로 나누는 `split` 을 가진다
  cascade: (field) => field.kind?.split ? <TreeFilterInput field={field} /> : enumEditor(field),
  relation: inputEditors.relation,
  linear: inputEditors.linear,
};

function hasBuiltinEditor(id: string): id is BuiltinId {
  return Object.hasOwn(builtinFilterEditors, id);
}

/** variant 별 기본 입력 — kind 가 없는(variant 경로) 컬럼과 editor 없는 kind 의 마지막 폴백.
 * 갈래는 `filterInputKindOfVariant` 가 정한다 — custom 인데 render 가 없으면 그릴 방법이 없어 아무것도 그리지 않는다.
 */
export function defaultEditorForVariant(variant: Exclude<FilterVariant, "custom">): FilterRender;
export function defaultEditorForVariant(variant: "custom"): undefined;
export function defaultEditorForVariant(variant: FilterVariant): FilterRender | undefined;
export function defaultEditorForVariant(variant: FilterVariant): FilterRender | undefined {
  const kind = filterInputKindOfVariant(variant);
  return kind === undefined ? undefined : inputEditors[kind];
}

/**
 * 내장 kind 를 editor 가 붙은 채로 레지스트리에 다시 등록한다.
 * `FilterInput` 은 이것 없이도 `builtinFilterEditors` 를 보므로 필수는 아니다 —
 * `filterKinds.get("text").editor` 처럼 레지스트리에서 표시 부분까지 읽고 싶을 때 부른다.
 */
export function registerBuiltinEditors(store: FilterKindStore = filterKinds): void {
  for (const kind of BUILTIN_FILTER_KINDS) {
    store.register({ ...kind, editor: builtinFilterEditors[kind.id] });
  }
}

/** Provider 가 넘기는 `filterKinds` 항목 — kind 전체이거나 표시 부분만 */
export type ProvidedFilterKinds = Readonly<Record<string, (FilterKindDisplay & { id?: string }) | AnyFilterKind>>;

/** `resolveFilterEditor`·`resolveFilterChip` 의 설정 — Provider 의 `filterKinds`·`filterInputs` 를 넘긴다. */
export interface ResolveFilterEditorConfig {
  /** Provider `filterKinds` — `{ [id]: withEditor(kind, …) | { editor, chip } }` */
  filterKinds?: ProvidedFilterKinds;
  /** Provider `filterInputs[variant]` */
  filterInputs?: RendererFilters["filterInputs"];
}

/**
 * 입력 렌더러 해석 — 우선순위는 **컬럼 > Provider > kind > 내장**:
 * 1. `column.filter.render` (`field.render`)
 * 2. `Provider.filterKinds[kind.id].editor`
 * 3. `Provider.filterInputs[variant]`
 * 4. `kind.editor` (`withEditor` 로 붙인 것)
 * 5. 내장 kind 의 기본 입력 (`builtinFilterEditors[kind.id]`)
 * 6. variant 별 기본 입력 (`custom` 이면 없음)
 */
export function resolveFilterEditor(field: FilterField, config: ResolveFilterEditorConfig = {},
  kit?: RendererFilters,
): FilterRender | undefined {
  const id: string | undefined = field.kind?.id;
  return resolveRendererFilter(field, config, kit)
    ?? (id !== undefined && hasBuiltinEditor(id) ? builtinFilterEditors[id] : undefined)
    ?? defaultEditorForVariant(field.variant);
}

/** 칩 렌더러 해석 — 우선순위는 editor 와 같다 (Provider > kind) */
export function resolveFilterChip(field: FilterField, config: ResolveFilterEditorConfig = {}): FilterKindDisplay["chip"] | undefined {
  const kind = field.kind;
  if (!kind) return undefined;
  return (config.filterKinds?.[kind.id]?.chip ?? kind.chip) as FilterKindDisplay["chip"] | undefined;
}

/**
 * 필드 하나를 그린다. 열의 직접 설정, 앱 입력기, kind 편집기, 내장 입력 순서로 고른다.
 */
export const FilterInput = replaceable("FilterInput", function FilterInput({ field }: { field: FilterField }) {
  const input = useFilterInput(field);
  const editors = useContext(FilterEditorsContext);
  const renderer = useRenderer();
  const appEditor = input.inputKind && editors[input.inputKind];
  const editor = resolveFilterEditor(field, renderer, {
    filterInputs: appEditor ? { [field.variant]: appEditor } : undefined,
  });
  return editor ? <>{editor(field)}</> : null;
});
