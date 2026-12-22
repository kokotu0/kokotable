/**
 * 내장 필터 kind — 전부 `defineFilterKind` 로 정의하고 전역 `filterKinds` 에 등록한다.
 * helper 프리셋·`ColumnBuilder` 가 `filter.kind` 에 이것을 넣는다(dogfooding).
 */
import type { AnyFilterKind, FilterVariant } from "../../types";
import { filterKinds } from "../kind";
import { textKind } from "./text";
import { numberKind } from "./number";
import { dateKind } from "./date";
import { periodKind } from "./period";
import { booleanKind } from "./boolean";
import { enumKind } from "./enum";
import { cascadeKind } from "./cascade";
import { relationKind } from "./relation";
import { linearKind } from "./linear";

export { textKind, numberKind, dateKind, periodKind, booleanKind, enumKind, cascadeKind, relationKind, linearKind };
export type { TextFilterValue } from "./text";
export type { NumberFilterValue, NumberBound } from "./number";
export type { DateFilterValue, DateBound } from "./date";
export type { PeriodFilterValue } from "./period";
export type { BooleanFilterValue } from "./boolean";
export type { EnumFilterValue, EnumOperator } from "./_list";
export type { RelationKindValue } from "./relation";
export { ENUM_OPERATORS, matchListOperator } from "./_list";

/** 내장 필터 kind 전부(text · number · date · period · boolean · enum · cascade · relation · linear) — 불러오는 순간 전역 `filterKinds` 에 등록된다. */
export const BUILTIN_FILTER_KINDS = [
  textKind, numberKind, dateKind, periodKind, booleanKind, enumKind,
  cascadeKind, relationKind, linearKind,
] as const;

for (const kind of BUILTIN_FILTER_KINDS) filterKinds.register(kind);

/** 문자열 id 좁힘용 — `FilterKindRegistry` 가 이 맵을 상속한다 */
declare module "../filterKind" {
  interface BuiltinFilterKindMap {
    /** 문자열 필터의 내장 kind. */
    text: typeof textKind;
    /** 숫자 필터의 내장 kind. */
    number: typeof numberKind;
    /** 날짜 필터의 내장 kind. */
    date: typeof dateKind;
    /** 상대 기간 필터의 내장 kind. */
    period: typeof periodKind;
    /** 참/거짓 필터의 내장 kind. */
    boolean: typeof booleanKind;
    /** 선택지 필터의 내장 kind. */
    enum: typeof enumKind;
    /** 계층 선택 필터의 내장 kind. */
    cascade: typeof cascadeKind;
    /** 관계 행 필터의 내장 kind. */
    relation: typeof relationKind;
    /** 선형 수량 필터의 내장 kind. */
    linear: typeof linearKind;
  }
}

/**
 * variant → 내장 kind. `ColumnBuilder.setFilter({ variant })` / `dataType` 유추가 kind 를 함께 붙이는 표.
 * `custom` 은 kind 가 없다(호출부가 `render` 로 값 해석을 전담).
 */
export const BUILTIN_KIND_BY_VARIANT: Partial<Record<FilterVariant, AnyFilterKind>> = {
  text: textKind,
  number: numberKind,
  date: dateKind,
  datetime: dateKind,
  boolean: booleanKind,
  select: enumKind,
  multiSelect: enumKind,
  relation: relationKind,
  linear: linearKind,
};

/** 필터 variant 에 맞는 내장 kind 를 돌려준다 — `custom` 처럼 표에 없는 variant 는 undefined. */
export function builtinKindForVariant(variant: FilterVariant): AnyFilterKind | undefined {
  return BUILTIN_KIND_BY_VARIANT[variant];
}
