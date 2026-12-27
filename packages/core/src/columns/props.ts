/**
 * 열의 칸에 적는 값 — 선택지(`options` · `load` · `cascade`)와 여러 열 종류가 함께 쓰는 칸(`header` · `group` · `sort` · `cell` · `edit` · `align`)의 모양.
 * 칸을 모아 열 하나로 만든 타입(`KokoColumn`)은 `columns/defineColumns.ts` 에 있다 (demo-site/docs/column-definition.md).
 */
import type { RowData } from "@tanstack/react-table";
import type { GroupingTransform } from "../grouping/transforms";
import type { CascadeGrouping } from "../grouping/cascade";
import type { CellAlign, EditSpec, TableColumnDef } from "../types/column";
import type { CellRender, CellSpec } from "./cellDecor";
import type { HeaderDefRef } from "./headerMeta";

/** 열 종류 — 값을 읽는 일곱과 그리기만 하는 `display` */
export type ColumnType =
  | "text" | "number" | "date" | "boolean"
  | "relation" | "linear" | "composite"
  | "display";

// ─────────────────────────────────────────────────────────────
// 선택지
// ─────────────────────────────────────────────────────────────

/** 선택지 하나 — `value` 는 그 열의 값 타입을 따른다. 필터 값·요청·공유 링크에는 지금처럼 글자로 실린다 */
export interface OptionItem<V = unknown> {
  /** 필터나 편집 확정 시 사용할 선택지 값. */
  value: V;
  /** 선택지에 표시할 이름. */
  label: string;
  /**
   * 쓰지 않는 선택지(공통코드의 사용 안 함 등) — 옛 행의 칸 · 필터에는 라벨이 그대로 남고,
   * 편집 고르기에서는 그 칸이 이미 가진 값일 때만 보인다.
   */
  inactive?: boolean;
}

/** 고정 선택지 목록 — `OptionItem` 의 읽기 전용 배열. `options` 칸에 그대로 준다 */
export type OptionList<V = unknown> = ReadonlyArray<OptionItem<V>>;

/**
 * `load(fn)` 의 결과 — 표가 처음 그려질 때 한 번 부르고 그 표가 살아 있는 동안 결과를 쓴다.
 * `I` 는 항목 모양: 선택지(`OptionItem`)나 단계 항목(`CascadeItem`).
 */
export interface LoadedOptions<I extends OptionItem<unknown> = OptionItem<unknown>> {
  /** 비동기 로딩 선택지임을 나타내는 식별자. */
  readonly kind: "load";
  /** 선택지 배열을 동기 또는 비동기로 불러온다. */
  readonly load: () => readonly I[] | Promise<readonly I[]>;
}

/** 위아래로 이어진 선택지의 항목 — `parent` 는 상위 단계(또는 `dependsOn` 열)의 값 */
export interface CascadeItem<V = unknown, P = V> extends OptionItem<V> {
  /** 이 선택지가 속한 상위 선택지 값. 없으면 상위 연결이 없다. */
  parent?: P | null;
}

/** `cascade(...)` 의 `items` — 단계 항목(`CascadeItem`)의 고정 목록, 또는 `load(fn)` 으로 불러오는 목록이다. */
export type CascadeItems<V = unknown, P = V> = ReadonlyArray<CascadeItem<V, P>> | LoadedOptions<CascadeItem<V, P>>;

/**
 * `cascade(...)` 의 결과. `levels` 는 한 열이 단계 필드마다 필터를 거는 꼴, `dependsOn` 은 다른 열에서 고른 값의
 * 자식만 남기는 꼴이다 — 둘 중 하나만.
 */
export type CascadeOptions<V = unknown, P = V> = {
  readonly kind: "cascade";
  readonly items: CascadeItems<V, P>;
} & (
  | { readonly levels: readonly string[]; readonly dependsOn?: undefined; readonly tree?: boolean }
  | { readonly dependsOn: string; readonly levels?: undefined; readonly tree?: undefined }
);

/**
 * 열의 `options` 칸 — 고정 목록, `load(fn)`, `cascade(...)`
 * @see demo-site/docs/column-definition.md#선택지
 */
export type Options<V = unknown> = OptionList<V> | LoadedOptions<OptionItem<V>> | CascadeOptions<V, any>;

/**
 * 열 값 타입 → 선택지 값 타입. 행에 없는 키라 값 타입을 모르면(`unknown`) 아무 값이나, 아니면 null 을 뺀 값 타입.
 * 값이 배열인 열은 그 원소 타입이다(칸은 원소마다 라벨을 찾아 쉼표로 잇는다).
 * 빈 값은 선택지가 아니라 필터의 `allowEmpty` 가 맡는다.
 */
export type OptionValue<V> = unknown extends V
  ? unknown
  : NonNullable<V> extends ReadonlyArray<infer E> ? NonNullable<E> : NonNullable<V>;

// `load(fn)` 을 만든 차례 — 표가 앞에 그린 뒤에 새로 만든 것인지 가린다 (`hooks/useColumnLoads`)
const made = new WeakMap<object, number>();
let count = 0;
export const madeAt = (loader: object): number => made.get(loader) ?? Infinity;
export const loadsMade = (): number => count;

/** 목록을 돌려주는 함수를 선택지로 — 앱이 쓰는 데이터 도구(fetch · react-query)를 그대로 부른다
 * @param fn - 선택지 배열을 동기 또는 비동기로 반환하는 로더.
 */
export function load<I extends OptionItem<unknown>>(fn: () => readonly I[] | Promise<readonly I[]>): LoadedOptions<I> {
  const loader: LoadedOptions<I> = { kind: "load", load: fn };
  made.set(loader, ++count);
  return loader;
}

/** 위아래로 이어진 선택지 — `levels`(한 열이 단계 필드마다 거름) 또는 `dependsOn`(상위 열 값으로 좁힘)
 * @param spec - 단계 키 목록 또는 상위 필터 ID와 계층 선택지 목록.
 */
export function cascade<V, P = V>(spec: {
  levels: readonly string[];
  /** 단계 항목 — 값 배열(`["서울", "부산"]`, 라벨 = 값, 상위 없음)도 받는다 */
  items: CascadeItems<V, P> | ReadonlyArray<string | number>;
  /**
   * 한 칸에서 위 단계 ▸ 아래 단계를 펼쳐 고르는 나무 입력 — `items` 는 `parent` 로 이어진 나무다.
   * 값은 경로 목록이고 요청에는 단계 필드마다 `inArray` 로 나뉘어 실린다. 단계 값은 같은 부모 아래에서만 달라도 된다.
   */
  tree?: boolean;
}): CascadeOptions<V, P>;
/**
 * @param spec - 단계 키 목록 또는 상위 필터 ID와 계층 선택지 목록.
 */
export function cascade<V, P = V>(spec: { dependsOn: string; items: CascadeItems<V, P> | ReadonlyArray<string | number> }): CascadeOptions<V, P>;
export function cascade<V, P = V>(
  spec: { levels?: readonly string[]; dependsOn?: string; items: CascadeItems<V, P> | ReadonlyArray<string | number>; tree?: boolean },
): CascadeOptions<V, P> {
  const hasLevels = spec.levels !== undefined;
  const hasParent = spec.dependsOn !== undefined;
  if (hasLevels === hasParent) throw new Error("cascade: levels 와 dependsOn 가운데 하나만 줍니다");
  // 값 배열은 `options` 처럼 { value, label } 로 편다
  const items = Array.isArray(spec.items)
    ? (spec.items as ReadonlyArray<unknown>).map((item) => (item !== null && typeof item === "object" ? item : { value: item, label: String(item) }))
    : spec.items;
  return (hasLevels
    ? { kind: "cascade", levels: spec.levels, items, ...(spec.tree ? { tree: true } : {}) }
    : { kind: "cascade", dependsOn: spec.dependsOn, items }) as CascadeOptions<V, P>;
}

/** 고정 목록이 아니라 `load` · `cascade` 로 준 선택지인가 */
export function isLoadedOptions(options: Options<unknown> | undefined): options is LoadedOptions {
  return !Array.isArray(options) && (options as { kind?: unknown } | undefined)?.kind === "load";
}

export function isCascadeOptions(options: Options<unknown> | undefined): options is CascadeOptions<unknown, unknown> {
  return !Array.isArray(options) && (options as { kind?: unknown } | undefined)?.kind === "cascade";
}

// ─────────────────────────────────────────────────────────────
// 공통 칸의 값
// ─────────────────────────────────────────────────────────────

/** `header` — 글자, 또는 툴팁·헤더 정의까지. 글자가 아닌 머리글은 헤더 정의 `def` 로 그린다 */
export type HeaderProp = string | { label: string; tooltip?: string; def?: HeaderDefRef };

/** 열 폭 셋 */
export interface SizingProps {
  /** 열 폭(px) — TanStack `size`. 열 가상화 · `colgroup` 은 선언한 폭을 그대로 쓴다 */
  size?: number;
  /** 사용자가 줄일 수 있는 가장 좁은 폭(px) — TanStack `minSize` */
  minSize?: number;
  /** 사용자가 늘릴 수 있는 가장 넓은 폭(px) — TanStack `maxSize` */
  maxSize?: number;
}

/**
 * 그룹 선언 — `true` 는 원래 값으로 묶는다. 객체는 그룹 설정(톱니)의 기본값과 고를 거리를 정한다.
 * 날짜 열은 `date` · `year_month` · `year_quarter` · `year`, 숫자 열은 `range_10k` ~ `range_100m` 과 직접 정한 `range:<정수>`.
 * 숫자 열은 적은 단위만 고를 수 있다. 이름이 정해진 단위는 피벗 설정에도 나온다(`range:<정수>` 는 피벗에 없다).
 */
export type GroupProp = boolean | {
  /** 기본 묶는 단위 — `null` 이면 원래 값 그대로(날짜 · 시각 열의 기본 `date` 를 끈다) */
  transform?: GroupingTransform | null;
  /** 그룹 설정에서 고를 단위 목록 — 없으면 날짜 · 시각 열만 기본 목록이 있다. 예: `["range:5000", "range:50000"]` */
  transforms?: readonly GroupingTransform[];
  /** 통합 열(`cascade({ levels })`)의 기본 묶는 방식 — `levels`(단계별, 기본) · `leaf`(하나로) */
  cascade?: CascadeGrouping;
};

/** 열의 `sort` 에 적는 객체 */
export interface SortSpec {
  /** 정렬 가능 여부 (기본 true) */
  enabled?: boolean;
  /** 이 컬럼으로 정렬할 때 서버에 대신 보낼 실제 필드 (가상·통합 컬럼) */
  expandsTo?: string[];
  /** 첫 클릭이 내림차순 */
  descFirst?: boolean;
}

/**
 * 셀 쪽 칸 — 셀 정의가 정한다. `cell` 은 렌더러 함수이거나 칸이 보이는 법을 모은 묶음.
 * 숫자 표기 `format` 은 숫자 열(`D = "number"`)만 받는다.
 */
export type CellProp<T extends RowData, V = unknown, D extends ColumnType = ColumnType> =
  | CellRender<T, V>
  | ([D] extends ["number"] ? CellSpec<T, V> : Omit<CellSpec<T, V>, "format"> & { format?: undefined });
/** 열의 `edit` 에 적는 객체 — `enabled` 는 생략하면 true */
export type EditSpecInput<T extends RowData> = Omit<EditSpec<T>, "enabled"> & { enabled?: boolean };
/** 열의 `edit` 칸 — `true`/`false` 로 켜고 끄거나, 편집 정의 객체를 준다(객체에서 `enabled` 를 빼면 켠다). */
export type EditProp<T extends RowData> = boolean | EditSpecInput<T>;
/** 열의 `align` 칸 — 글자면 칸 정렬, `{ cell, header }` 면 칸·머리글을 따로 정한다. */
export type AlignProp = CellAlign | { cell?: CellAlign; header?: CellAlign };

/** 열의 `props` 가 받지 않는 칸 — 이름 붙은 칸이 맡거나(`filter` · `cell` · 폭 · 정렬 · 묶기) 앱이 쓰지 않는 칸(`meta`) */
type ManagedColumnKey =
  | "meta" | "filter" | "cell" | "header" | "size" | "minSize" | "maxSize"
  | "enableSorting" | "sortDescFirst" | "enableGrouping";

type DistributiveOmit<U, K extends PropertyKey> = U extends unknown ? Omit<U, K> : never;

/**
 * 열의 `props` — 이름 붙은 칸이 없는 TanStack 칸(`footer` · `accessorFn` · `enableHiding` · `enablePinning` …)을 그대로 넘기는 길.
 * `sortingFn` · `filterFn` 은 받아도 쓰지 않는다 — 정렬과 필터는 서버와 같은 규칙으로 표가 한다.
 */
export type PassThroughProps<T extends RowData> = DistributiveOmit<Partial<TableColumnDef<T, any>>, ManagedColumnKey>;
