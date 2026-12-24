/**
 * 컬럼 정의 시 받는 타입 — 한눈에 보는 표.
 *
 * `TableColumnDef<T, V, Ext>` = TanStack `ColumnDef<T, V>` + 아래 세 필드.
 * `V` 는 셀 값 타입(`defineColumns` 의 열은 `key` 의 값 타입을 따른다),
 * `Ext` 는 `meta.custom` 의 타입(소비 앱 확장 슬롯. 기본 `{}`).
 *
 * | 위치 | 필드 | 뜻 |
 * |---|---|---|
 * | `TableColumnDef` | `id` / `accessorKey` / `accessorFn` | 컬럼 키·값 접근 (TanStack) |
 * | `TableColumnDef` | `header` / `cell` / `footer` | 렌더 (TanStack) |
 * | `TableColumnDef` | `size` / `minSize` / `maxSize` / `enableSorting` / `enableGrouping` … | TanStack 옵션 통과 |
 * | `TableColumnDef` | `meta?: ColumnMeta<Ext>` | 슬라이스의 합 (아래) — TanStack 이 유일하게 열어 둔 확장 자리라 물리적으로는 여기 모인다 |
 * | `TableColumnDef` | `filter?: FilterSpec<V>` | 필터 선언 (아래) |
 * | `TableColumnDef` | `filterLabel?: ReactNode` | 필터 패널 전용 라벨 (헤더가 ReactNode 일 때) |
 * | `FilterSpec` | `kind` | 필터 kind (`defineFilterKind` 객체 또는 등록된 id) — 있으면 연산자·판정·직렬화·문구·codec 의 근거 |
 * | `FilterSpec` | `variant` / `operators` / `defaultOperator` | 필터 UI 종류 · 허용 연산자 · 기본 연산자 (kind 가 있으면 kind 의 연산자로 좁혀진다) |
 * | `FilterSpec` | `render` / `hidden` | 커스텀 입력 · 필터 제외 |
 * | `FilterSpec` | `apply` / `debounceMs` | 이 칸을 거는 때(즉시 · 버튼) · 즉시 조회의 지연(ms, 컬럼 단위가 `TableSearchOptions.debounceMs` 보다 우선) |
 * | `FilterSpec` | `defaultValue` | 초기값 |
 *
 * `ColumnMeta` 는 **슬라이스의 합**이다. 키마다 읽는 접근자가 **한 모듈**에 있고, 이 파일은 그 모듈들을
 * `import type` 으로 모아 합칠 뿐이다. `meta?.x` 를 직접 읽지 말고 그 모듈의 접근자를 부른다.
 *
 * | 슬라이스 | 모듈 | 키 | 쓰는 곳 → 읽는 접근자 |
 * |---|---|---|---|
 * | `CoreMeta` | `columns/read.ts` | `dataType` · `visibility` · `selectOptions` · `enableAgg` · `aggregations` | 열의 `type` · `hidden` · `options` · `agg` → `columnDataType` · `columnVisibility` · `selectOptionsOf` · `aggregationOf` |
 * | `HeaderMeta` | `columns/headerMeta.ts` | `align` · `headerAlign` · `headerTooltip` · `header` | `align` · `header: { label, tooltip, def }` → `headerMetaOf` |
 * | `CellDecorMeta` | `columns/cellDecor.ts` | `chip` · `placeholder` · `ellipsis` · `tooltip` · `format` | `cell: { format, chip, placeholder, ellipsis, tooltip }` → `cellDecorOf` · `numberFormatOf` |
 * | `EditMeta` | `columns/editMeta.ts` | `edit` | `edit` → `editOf` · `editKindOf` · `editOptionsOf` |
 * | `SortMeta` | `sorting/sortMeta.ts` | `sortExpandsTo` | `sort: { expandsTo }` → `sortExpandsToOf` |
 * | `DateFilterMeta` | `columns/dateMeta.ts` | `dateFilterMode` | `filter: { dateMode }` → `dateFilterModeOf` |
 * | `LinkMeta` | `columns/link.ts` | `link` | `cell: { link }` → `linkOf` |
 * | `RelationMeta` | `columns/relation.ts` | `relationColumns` | `type: "relation"` 의 `fields` → `relationColumnsOf` |
 * | `LinearMeta` | `columns/linear.ts` | `linearConfig` | `type: "linear"` 의 `config` · `editor` → `linearConfigOf` |
 * | `AggRenderMeta` | `columns/composite.ts` | `aggRender` | `type: "composite"` 의 `aggRender` → `aggRenderOf` |
 * | `CascadeMeta` | `columns/cascade.ts` | `cascadeFilterLevels` | `options: cascade({ levels })` → `cascadeLevelsOf` |
 * | `DependentFilterSlice` | `columnFilters/dependentFilter.ts` | `dependentFilter` | `options: cascade({ dependsOn })` → `dependentFilterOf` |
 * | `OptionsMeta` | `columns/options.ts` | `optionsLoad` · `optionsAll` | `options: load(fn)` → `selectOptionsOf` · `optionsLoadingOf` |
 * | — | `columns/read.ts` | `custom?: Ext` | `custom` → `customOf` |
 *
 * 필터 값 타입은 셀 값 타입 `V` 와 **독립**이다(숫자 컬럼의 범위 필터는 `[number, number]`).
 * `filter.kind` 가 있으면 필터 값·연산자 타입은 kind 가 정한다(`FilterSpecOf<K>`, `FilterSpecInput`).
 * kind 가 없는 variant 경로에서만 `FilterSpec<V>` 의 `V` 가 `render`/`defaultValue` 의 편의 타입이며,
 * 다르면 `FilterSpec<any>` 로 둔다.
 */
import type { ReactNode } from "react";
import type { ColumnDef, RowData } from "@tanstack/react-table";
import type { FilterSpecInput } from "../columnFilters/filter";
// 슬라이스 — 전부 `import type` 이라 런타임 순환이 없다
import type { CoreMeta } from "../columns/read";
import type { HeaderMeta } from "../columns/headerMeta";
import type { CellDecorMeta } from "../columns/cellDecor";
import type { EditMeta } from "../columns/editMeta";
import type { SortMeta } from "../sorting/sortMeta";
import type { DateFilterMeta } from "../columns/dateMeta";
import type { LinkMeta } from "../columns/link";
import type { RelationMeta } from "../columns/relation";
import type { LinearMeta } from "../columns/linear";
import type { AggRenderMeta } from "../columns/composite";
import type { CascadeMeta } from "../columns/cascade";
import type { DependentFilterSlice } from "../columnFilters/dependentFilter";
import type { OptionsMeta } from "../columns/options";

/**
 * 편집 입력의 종류 — 주지 않으면 렌더러가 데이터 종류와 선택지에서 고른다(`editKindOf`):
 * 참거짓 → `boolean`(누르면 바로 확정되는 스위치), 선택지 → `select`, 숫자 → `number`, 날짜 → `date`(시각까지면 `datetime`), 그 밖 → `text`.
 */
export type EditKind = "text" | "number" | "select" | "date" | "datetime" | "boolean";

/** 편집 확정 — Promise 를 돌려주면 칸이 기다리는 동안 흐려지고, 거부되면 값을 되돌리고 칸에 오류를 보인다 */
export type EditCommit<T extends RowData = any> = (value: unknown, row: T, columnId: string) => void | Promise<unknown>;

/** 편집 선언 — 열의 `edit` 에 적은 값이 `ColumnMeta.edit` 에 이 타입으로 담긴다 */
export interface EditSpec<T extends RowData = any> {
  /** 셀 편집을 허용할지 여부. */
  enabled: boolean;
  /** 값을 편집할 입력 종류. */
  kind?: EditKind;
  /** 선택형 편집기의 표시 방식.
   * @default "dropdown"
   */
  variant?: "dropdown" | "chip" | "button";
  /**
   * 고르기 목록 — 기본은 열의 선택지(`options`, 참거짓 열이면 "참"·"거짓")다.
   * 행마다 좁힐 때만 함수 `(row, options) => options` 를 준다. 배열을 주면 열 선택지 대신 그 목록을 쓴다.
   */
  options?: SelectOption[] | ((row: T, options: SelectOption[]) => SelectOption[]);
  /** 칩·버튼 편집기에 적용할 MUI 색상.
   * @default "primary"
   */
  color?: string;
  /** 칩·버튼 편집기의 크기.
   * @default "small"
   */
  size?: "small" | "medium";
  /**
   * 이 열의 값 확정 — 있으면 표의 `edit.onCommit` 대신 이것만 불린다(좁은 것이 이긴다, 두 번 저장하지 않는다).
   * 둘 다 없으면 `row[key]` 에 직접 반영한다
   */
  onCommit?: EditCommit<T>;
  /** 렌더러가 그대로 전달할 입력 props */
  inputProps?: Record<string, unknown>;
}

/** select/multiSelect 필터의 선택지 */
export interface SelectOption {
  /** 선택지의 표시 이름. */
  label: string;
  /** 선택지의 문자열 값. */
  value: string;
  /** 계층 옵션의 상위 체인 표시용 ("대분류 > 중분류") */
  ancestorChain?: string;
  /** 나무 선택지(`cascade({ levels, tree })`)의 부모 값 — 없으면 맨 위 단계 */
  parent?: string;
  /**
   * 코어가 써넣은 선택지("참"·"거짓"·"전체")의 문구 자리 — 렌더러가 Provider 문구로 `label` 을 바꿔 그린다.
   * 앱이 준 선택지에는 없다.
   */
  labelKey?: OptionLabelKey;
  /** 쓰지 않는 선택지 — 칸 · 필터에는 남고, 편집 고르기에서는 그 칸의 지금 값일 때만 보인다 */
  inactive?: boolean;
}

/** 코어가 열 정의에 써넣는 선택지 문구의 자리 */
export type OptionLabelKey = "booleanTrue" | "booleanFalse" | "allOption";

/** 컬럼의 실제 데이터 타입. 필터 UI 종류(`FilterVariant`)와는 직교다. */
export type ColumnDataType =
  | "number" | "text" | "date" | "datetime" | "boolean" | "enum";

/**
 * 날짜 열 필터의 범위 입력 방식 — `month` · `quarter` · `year` 는 그 기간 하나를 골라 범위로 채우고, `range` 는 시작·끝 날짜를 직접 넣는다.
 * 열에서는 `filter: { dateMode }` 로 정한다.
 */
export type DateFilterMode = "month" | "quarter" | "year" | "range";

/**
 * 컬럼 표시 — 표 축만 말한다. 필터 축은 `filter.hidden` 이 따로 정한다. 열에서는 `hidden: true` 가 `"hidden"`, `hidden: "always"` 가 `"never"` 다.
 * - `"hidden"` — 기본 숨김. 열 표시 메뉴·프리셋으로 켤 수 있다.
 * - `"never"` — 영구 숨김. 토글·프리셋으로도 안 보이고 정렬·그룹·집계 후보·내보내기에서도 빠진다.
 *   필터는 **기본으로 같이 꺼지지만**(고스트 필터 방지) `filter.hidden: false` 면 남는다(`hidden: "always"` 가 그렇다) —
 *   통합 열이 이미 보여 주는 값을 필터로만 쓰고 싶을 때.
 */
export type ColumnVisibility = "visible" | "hidden" | "never";
/** 칸·머리글의 가로 정렬 — `left` · `center` · `right` 가운데 하나다. */
export type CellAlign = "left" | "center" | "right";

/** `meta.aggRender` 가 받는 값 — mui `AggRenderProps` 와 같은 모양 */
export interface AggRenderValues {
  /** 선택된(또는 첫) 집계 함수의 값 */
  value: unknown;
  /** 대상 열의 ID. */
  columnId: string;
  /** 이 그룹 노드의 집계 전체 (`node.aggregates`) — 다른 컬럼의 값도 볼 수 있다 */
  allAggregates: Record<string, Record<string, unknown>>;
}

/**
 * 커스텀 집계 렌더러 — `(values, column)` 규약.
 * `column` 은 렌더러 패키지의 컬럼 인스턴스(TanStack `Column`)라 코어에서는 `unknown` 이다.
 */
export type AggRenderFn = (values: AggRenderValues, column?: unknown) => ReactNode;

/**
 * 컬럼 메타 — 슬라이스의 합. 각 슬라이스는 자기 모듈이 쓰고 읽는다(파일 머리 표).
 *
 * 필터 관련 항목은 `FilterSpec` 에 있다(`filter.hidden` 등). `visibility` 는 순수하게 **컬럼 표시** 여부이며
 * `defineColumns` 가 정의 시점에 확정해 둔다 — 읽는 쪽은 `columns/read.ts` 의 접근자를 쓰고 다시 해석하지 않는다.
 */
export interface ColumnMeta<Ext = {}>
  extends CoreMeta, HeaderMeta, CellDecorMeta, EditMeta, SortMeta, DateFilterMeta,
    LinkMeta, RelationMeta, LinearMeta, AggRenderMeta, CascadeMeta, DependentFilterSlice, OptionsMeta {
  /**
   * 소비 앱 확장 슬롯. 코어·렌더러는 읽지 않는다.
   * 열의 `custom` 에 쓰고 `customOf<Ext>(column)` 으로 읽는다 — `TableColumnDef<T, V, Ext>` 로 타입을 살린다.
   */
  custom?: Ext;
}

/**
 * 이 패키지의 컬럼 정의 = TanStack `ColumnDef` + `meta` + `filter`.
 *
 * 교차 타입으로 얹는 이유: `ColumnDef` 는 유니온이라 `interface extends` 가 안 되고,
 * 전역 module augmentation 은 이 패키지를 쓰지 않는 소비자에게까지 새어 나간다.
 *
 * `V` 의 기본값이 `any` 인 이유: `ColumnDef<T, V>` 는 `cell` 콜백 때문에 `V` 에 반변이라
 * `TableColumnDef<T, number>` 가 `TableColumnDef<T, unknown>` 에 들어가지 않는다.
 * 값 타입이 정해진 컬럼을 `TableColumnDef<T>` 파라미터가 그대로 받으려면
 * 기본값이 `any` 여야 한다 (기존 호출부는 전부 `TableColumnDef<T, any>` 를 받고 있었다).
 */
export type TableColumnDef<T extends RowData, V = any, Ext = {}> = ColumnDef<T, V> & {
  meta?: ColumnMeta<Ext>;
  /** 필터 선언 — kind 별로 좁혀진 유니온. 읽을 때는 `FilterSpec` 모양으로 보면 된다 */
  filter?: FilterSpecInput<V>;
  /** 필터 라벨 전용 오버라이드 — 헤더가 ReactNode 일 때 사용 */
  filterLabel?: ReactNode;
};

/** 더 들어갈 것이 없는 값 — 점 경로를 여기서 멈춘다 */
type PathLeaf = string | number | boolean | bigint | symbol | null | undefined | Date
  | readonly unknown[] | ((...args: never[]) => unknown);

/** 깊이 세기 — `Prev[3] = 2` 식으로 한 칸씩 줄인다 */
type Prev = [never, 0, 1, 2, 3];

/**
 * 행 타입 `T` 의 키와 **점 경로** (`"customer.id"`). 편집기 자동완성 후보다.
 *
 * 깊이는 기본 3단까지다. 제한이 없으면 서로 참조하는 타입에서 재귀가 폭발하고 `tsc` 가 느려진다.
 * 배열·`Date`·함수는 더 들어가지 않는다 — 그 안의 키는 컬럼 경로로 쓰이지 않는다.
 */
export type Path<T, D extends 0 | 1 | 2 | 3 = 3> =
  [D] extends [0] ? never
    : T extends PathLeaf ? never
      : {
        [K in Extract<keyof T, string>]:
        | K
        | (NonNullable<T[K]> extends PathLeaf ? never : `${K}.${Path<NonNullable<T[K]>, Prev[D]>}`);
      }[Extract<keyof T, string>];

/**
 * `Path` 처럼 점 경로를 풀되 **목록 안으로도** 들어간다 (`"details.product.name"`). 관계 열의 안쪽 필드 후보다.
 * 값의 안쪽을 타입이 모르면(`unknown` · 글자 목록 · 행에 없는 이름) 아무 문자열이나 받는다.
 */
export type RelationPath<V> = [DeepPath<NonNullable<V>>] extends [never] ? string : DeepPath<NonNullable<V>>;

/**
 * 행에서 시작해 **목록을 하나라도 지나는** 경로 (`"details.quantity"`) — `Path` 가 멈추는 자리의 안쪽이다. 깊이는 `Path` 처럼 3단까지.
 * 값의 안쪽을 타입이 모르면(`unknown`) 그 아래는 아무 이름이나 받는다.
 */
export type ListPath<T, D extends 0 | 1 | 2 | 3 = 3> =
  [D] extends [0] ? never
    : T extends PathLeaf ? never
      : {
        [K in Extract<keyof T, string>]:
          unknown extends T[K] ? `${K}.${string}`
            : NonNullable<T[K]> extends readonly unknown[] ? `${K}.${DeepPath<NonNullable<T[K]>, Prev[D]>}`
            : NonNullable<T[K]> extends PathLeaf ? never : `${K}.${ListPath<NonNullable<T[K]>, Prev[D]>}`;
      }[Extract<keyof T, string>];

type DeepPath<T, D extends 0 | 1 | 2 | 3 = 3> =
  [D] extends [0] ? never
    // 목록의 목록은 풀지 않는다 — 자기 목록을 담는 타입(json)이면 끝나지 않는다
    : T extends readonly (infer E)[] ? DeepPath<Exclude<NonNullable<E>, readonly unknown[]>, D>
      : T extends PathLeaf ? never
        : {
          [K in Extract<keyof T, string>]: K | `${K}.${DeepPath<NonNullable<T[K]>, Prev[D]>}`;
        }[Extract<keyof T, string>];

/**
 * 행 타입 `T` 에서 키 `K` 의 값 타입. **점 경로도 푼다**. 어느 쪽도 아니면 `unknown`.
 * `defineColumns` 가 `key` 로 셀 값 타입을 정하는 데 쓴다.
 */
export type ValueOfKey<T, K extends string> =
  K extends keyof T ? T[K]
    : K extends `${infer Head}.${infer Rest}`
      ? Head extends keyof T ? ValueOfKey<NonNullable<T[Head]>, Rest> : unknown
      : unknown;

/** `ListPath` 의 끝에 있는 값 하나의 타입 — 목록은 그 안의 것으로 푼다 */
export type ItemOfKey<T, K extends string> =
  T extends readonly (infer E)[] ? ItemOfKey<NonNullable<E>, K>
    : K extends keyof T ? T[K]
      : K extends `${infer Head}.${infer Rest}`
        ? Head extends keyof T ? ItemOfKey<NonNullable<T[Head]>, Rest> : unknown
        : unknown;

/**
 * 이종 컬럼 배열.
 *
 * 컬럼마다 필터 값 타입이 다른데(텍스트는 string, 상태는 string[], 기간은 [Date, Date])
 * 동종 배열 하나로는 "원소마다 각자의 V" 를 표현할 수 없다 — 존재 타입이 필요한데
 * TS 에 없다. TanStack 이 `ColumnDef<T, any>[]` 를 권장하는 것과 같은 이유이고,
 * 같은 관례를 따른다. 개별 컬럼을 만들 때는 `TableColumnDef<T, V>` 로 V 를 살린다.
 */
export type TableColumnDefs<T extends RowData, Ext = {}> = Array<TableColumnDef<T, any, Ext>>;
