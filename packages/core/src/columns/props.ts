/**
 * 열 정의 props — 열 하나를 선언하는 모양 (demo-site/docs/column-definition.md).
 *
 * 어느 데이터 종류든 같은 공통 칸(`ColumnProps`)을 받고, 칸 이름은 같은 이름 메서드에서 `set` 을 뺀 것이며
 * 넣는 값도 그 메서드가 받는 값과 같다. 선택지(`options`)는 열 종류가 아니라 어느 열에나 얹는 성질이다.
 *
 * 이 모듈의 `ColumnBuilder` · `ColumnHelper` · `ColumnFactory` 가 빌더·헬퍼의 공개 타입이다. 빌더 클래스
 * (`columns/ColumnBuilder.ts`)와 헬퍼(`columns/helper.ts`)가 이것을 지킨다.
 */
import type { RowData } from "@tanstack/react-table";
import type { AggregationId } from "../grouping/aggregate";
import type { GroupingTransform } from "../grouping/transforms";
import type { CascadeGrouping } from "../grouping/cascade";

/**
 * 그룹 선언 — `true` 는 원래 값으로 묶는다. 객체는 그룹 설정(톱니)의 기본값과 고를 거리를 정한다.
 * 날짜 열은 `date` · `year_month` · `year_quarter` · `year`, 숫자 열은 `range_10k` ~ `range_100m` 과 직접 정한 `range:<정수>`.
 */
export type GroupProp = boolean | {
  /** 기본 묶는 단위 — `null` 이면 원래 값 그대로(날짜 · 시각 열의 기본 `date` 를 끈다) */
  transform?: GroupingTransform | null;
  /** 그룹 설정에서 고를 단위 목록 — 없으면 열 타입의 기본 목록. 예: `["range:5000", "range:50000"]` */
  transforms?: readonly GroupingTransform[];
  /** 통합 열(`cascade({ levels })`)의 기본 묶는 방식 — `levels`(단계별, 기본) · `leaf`(하나로) */
  cascade?: CascadeGrouping;
};
import type { LinearFilterValue, LinearOperatorName } from "../filters/linear";
import type { RelationOperatorName } from "../filters/relation";
import type {
  AggRenderFn, CellAlign, ColumnDataType, ColumnKey, DateFilterMode, TableColumnDef, ValueOfKey,
} from "../types/column";
import type { FilterSpec } from "../columnFilters/filter";
import type { AnyFilterKind, FilterSpecOf } from "../filters/filterKind";
import type { EditSpecInput, SortSpec, VisibilitySpec } from "./ColumnBuilder";
import type { CellRender, CellSpec } from "./cellDecor";
import type { HeaderDefRef } from "./headerMeta";
import type { CompositeComponent } from "./presets/composite";
import type { LinearEditorMeta } from "./presets/linear";
import type { RelationInnerColumn } from "./presets/relation";
import type { ColumnCustom } from "./read";

// ─────────────────────────────────────────────────────────────
// 데이터 종류
// ─────────────────────────────────────────────────────────────

/**
 * 빌더가 실은 데이터 종류 — 헬퍼 메서드 이름과 같다. 종류에 따라 받는 칸이 좁혀진다
 * (`filter.dateMode` 는 `"date"` 만). 저장되는 `dataType`(`ColumnDataType`)과는 다르다: 날짜는 `withTime` 으로
 * `date` · `datetime` 둘이 되고, 구조 값 열은 `text` 로 저장된다.
 */
export type ColumnDataKind =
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

/** 열의 `options` 칸 — 고정 목록, `load(fn)`, `cascade(...)` */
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

/** 폭 셋 — `setSizing` 이 받는 것과 같다 */
export interface SizingProps {
  /** 열 폭(px) — TanStack `size`. 열 가상화 · `colgroup` 은 선언한 폭을 그대로 쓴다 */
  size?: number;
  /** 사용자가 줄일 수 있는 가장 좁은 폭(px) — TanStack `minSize` */
  minSize?: number;
  /** 사용자가 늘릴 수 있는 가장 넓은 폭(px) — TanStack `maxSize` */
  maxSize?: number;
}

/** `agg` — 켜고 끄기, 또는 함수 목록. 목록 없이 켜면 숫자는 `sum`, 그 밖은 `count_distinct` */
export type AggProp = boolean | { aggregations?: AggregationId[] };

/**
 * `filter` — `FilterSpec` 에서 다른 칸이 맡는 것을 뺀 것. 숨김은 `visibility.filter`, 선택지는 `options` 가 맡는다.
 * `allOption` 은 선택지 앞의 '전체' 항목(기본 켜짐), `dateMode` 는 날짜 열만.
 */
export type FilterProps<D extends ColumnDataKind = ColumnDataKind> =
  Omit<FilterSpec<any>, "kind" | "hidden" | "detail"> & {
    kind?: AnyFilterKind;
    allOption?: boolean;
  } & DateModeProp<D>;

/** kind 객체를 주는 `setFilter` — 연산자·기본값이 그 kind 로 좁혀진다 */
export type KindFilterProps<K extends AnyFilterKind, D extends ColumnDataKind = ColumnDataKind> =
  Omit<FilterSpecOf<K>, "kind" | "hidden" | "detail"> & { kind: K; allOption?: boolean } & DateModeProp<D>;

type DateModeProp<D extends ColumnDataKind> =
  [D] extends ["date"] ? { dateMode?: DateFilterMode } : { dateMode?: undefined };

/**
 * 셀 쪽 칸 — 셀 정의가 정한다. `cell` 은 렌더러 함수이거나 칸이 보이는 법을 모은 묶음.
 * 숫자 표기 `format` 은 숫자 열(`D = "number"`)만 받는다.
 */
export type CellProp<T extends RowData, V = unknown, D extends ColumnDataKind = ColumnDataKind> =
  | CellRender<T, V>
  | ([D] extends ["number"] ? CellSpec<T, V> : Omit<CellSpec<T, V>, "format"> & { format?: undefined });
/** 열의 `edit` 칸(= `setEdit`) — `true`/`false` 로 켜고 끄거나, 편집 정의 객체를 준다(객체에서 `enabled` 를 빼면 켠다). */
export type EditProp<T extends RowData> = boolean | EditSpecInput<T>;
/** 열의 `align` 칸(= `setAlign`) — 글자면 칸 정렬, `{ cell, header }` 면 칸·머리글을 따로 정한다. */
export type AlignProp = CellAlign | { cell?: CellAlign; header?: CellAlign };

// ─────────────────────────────────────────────────────────────
// props
// ─────────────────────────────────────────────────────────────

/**
 * 어느 데이터 종류든 받는 공통 칸. `K` 는 `key` 리터럴이라 행의 키·점 경로 후보가 뜨고 셀 값 타입 `V` 가 그것에서
 * 추론된다(행에 없는 키면 `unknown`).
 */
export interface ColumnProps<
  T extends RowData,
  K extends string = string,
  V = ValueOfKey<T, K>,
  D extends ColumnDataKind = ColumnDataKind,
> extends SizingProps {
  /** 행의 키 · 점 경로(3단까지) — 셀 값을 읽는 곳이자 열 id */
  key: K;
  /** = `setHeader` */
  header: HeaderProp;
  /** = `setVisibility` */
  visibility?: VisibilitySpec;
  /** = `setFilter` */
  filter?: FilterProps<D>;
  /** = `setSort` */
  sort?: boolean | SortSpec;
  /** = `setGroup` */
  group?: GroupProp;
  /** = `setAgg` */
  agg?: AggProp;
  /** = `setOptions` — 필터 입력을 고르기로, 칸에 라벨을, 편집을 고르기로 */
  options?: Options<OptionValue<V>>;
  /** = `setCustom` — 앱의 칸. 타입은 앱이 `ColumnCustom` 에 한 번 선언한다 */
  custom?: ColumnCustom;
  /** = `setCell` (셀 정의) */
  cell?: CellProp<T, V, D>;
  /** = `setEdit` (셀 정의) */
  edit?: EditProp<T>;
  /** = `setAlign` (셀 정의) */
  align?: AlignProp;
}

/** `text` 열의 props — 공통 칸(`ColumnProps`)을 글자 열로 좁힌 것이다. */
export type TextProps<T extends RowData, K extends string = string> = ColumnProps<T, K, ValueOfKey<T, K>, "text">;
/** `number` 열의 props — 공통 칸(`ColumnProps`)을 숫자 열로 좁힌 것이다. `cell.format` 으로 숫자 표기를 정한다 */
export type NumberProps<T extends RowData, K extends string = string> = ColumnProps<T, K, ValueOfKey<T, K>, "number">;
/** `boolean` 열의 props — 공통 칸(`ColumnProps`)을 참거짓 열로 좁힌 것이다. 선택지 '참' · '거짓' 이 기본으로 붙는다 */
export type BooleanProps<T extends RowData, K extends string = string> = ColumnProps<T, K, ValueOfKey<T, K>, "boolean">;

/** `date` 열의 props — 공통 칸에 `withTime`(시각까지) 을 더한 것이다. `filter.dateMode` 는 이 열만 받는다 */
export interface DateProps<T extends RowData, K extends string = string>
  extends ColumnProps<T, K, ValueOfKey<T, K>, "date"> {
  /** 시각까지 받음(dataType `datetime`). 기본 꺼짐 */
  withTime?: boolean;
}

/** 관계 — 1:N 자식 행에 조건을 거는 필터. 연산자는 `filter.operators` 로 */
export interface RelationProps<T extends RowData, K extends string = string>
  extends ColumnProps<T, K, ValueOfKey<T, K>, "relation"> {
  /** 관계 필터에서 조건을 걸 수 있는 하위 필드. */
  innerColumns: RelationInnerColumn[];
  filter?: FilterProps<"relation"> & { operators?: readonly RelationOperatorName[] };
}

/** 선형 — 수량 조건 필터 */
export interface LinearProps<T extends RowData, K extends string = string>
  extends ColumnProps<T, K, ValueOfKey<T, K>, "linear"> {
  /** 선형 필터의 테이블·대상·측정값 연결 설정. */
  config: Partial<LinearFilterValue>;
  /** 편집기 재료 — 대상 검색·후보·수량 사용 여부. 값에는 실리지 않는다 */
  editor?: LinearEditorMeta;
  filter?: FilterProps<"linear"> & { operators?: readonly LinearOperatorName[] };
}

/** 합성 — 여러 부품 열을 서버가 집계해 한 칸으로. 칸은 앱이 그린다 */
export interface CompositeProps<T extends RowData, K extends string = string>
  extends Omit<ColumnProps<T, K, ValueOfKey<T, K>, "composite">, "cell"> {
  /** 복합 값을 구성할 필드 목록. */
  components: CompositeComponent[];
  /** 복합 값을 표시할 셀 렌더러. */
  cell: CellProp<T, ValueOfKey<T, K>, "composite">;
  /** 복합 열의 집계 결과 렌더러. */
  aggRender?: AggRenderFn;
}

/** 그리기만 하는 열 — 값을 읽지 않는다. 필터·정렬·묶기·집계·선택지가 없다 */
export interface DisplayProps<T extends RowData> extends SizingProps {
  /** 데이터 필드와 독립적인 표시 열 ID. */
  id: string;
  /** 표시 열의 머리글. */
  header: HeaderProp;
  /** 원본 행으로 표시 내용을 만드는 렌더러. */
  cell: CellProp<T, undefined, "display">;
  /** 표시 열의 표시·숨김 규칙. */
  visibility?: Pick<VisibilitySpec, "column">;
  /** 표시 열에 보관할 앱 메타데이터. */
  custom?: ColumnCustom;
  /** 표시 열의 셀·머리글 정렬. */
  align?: AlignProp;
}

// ─────────────────────────────────────────────────────────────
// 빌더 · 헬퍼
// ─────────────────────────────────────────────────────────────

/** `setProps` 가 받지 않는 칸 — 이름 붙은 메서드가 맡거나(`filter` · `cell` · 폭 · 정렬 · 묶기) 앱이 쓰지 않는 칸(`meta`) */
type ManagedColumnKey =
  | "meta" | "filter" | "cell" | "header" | "size" | "minSize" | "maxSize"
  | "enableSorting" | "sortDescFirst" | "enableGrouping";

type DistributiveOmit<U, K extends PropertyKey> = U extends unknown ? Omit<U, K> : never;

/**
 * `setProps` — 이름 붙은 메서드가 없는 TanStack 칸(`footer` · `accessorFn` · `enableHiding` · `enablePinning` …)을 그대로 넘기는 길.
 * `sortingFn` · `filterFn` 은 받아도 쓰지 않는다 — 정렬과 필터는 서버와 같은 규칙으로 표가 한다.
 */
export type PassThroughProps<T extends RowData> = DistributiveOmit<Partial<TableColumnDef<T, any>>, ManagedColumnKey>;

/**
 * 바뀐 뒤의 열 빌더. `V` 는 셀 값 타입, `D` 는 데이터 종류. props 의 칸 하나는 같은 이름 메서드를 한 번 부른 것과
 * 같고, props 위에 부른 메서드가 이긴다.
 */
export interface ColumnBuilder<T extends RowData, V = unknown, D extends ColumnDataKind = ColumnDataKind> {
  /** 열이 읽는 필드 경로. */
  readonly key: string;
  /** 이 빌더가 만드는 열의 데이터 타입. */
  readonly dataType: ColumnDataType;
  /** 열 머리글을 지정하고 빌더를 반환한다. */
  setHeader(header: HeaderProp): this;
  /** 열 폭·최소/최대 폭·말줄임을 설정한다. */
  setSizing(sizing: SizingProps): this;
  /** 열과 필터 구역의 표시 여부를 설정한다. */
  setVisibility(spec: VisibilitySpec): this;
  setFilter<K extends AnyFilterKind>(spec: KindFilterProps<K, D>): this;
  /** kind 없이 — kind 를 주면 위 꼴이 그 kind 의 연산자·값으로 좁힌다 */
  setFilter(spec: FilterProps<D> & { kind?: undefined }): this;
  /** 정렬 사용 여부와 서버 정렬 키를 설정한다. */
  setSort(spec: boolean | SortSpec): this;
  /** 이 열로 그룹을 묶을 수 있는지 설정한다. */
  setGroup(spec: GroupProp): this;
  /** 사용할 집계 함수를 설정한다. */
  setAgg(spec: AggProp): this;
  /** 선택지 배열 또는 로더를 설정한다. */
  setOptions(options: Options<OptionValue<V>>): this;
  /** 앱 전용 메타데이터를 설정한다. */
  setCustom(custom: ColumnCustom): this;
  /** 셀 렌더러와 장식을 설정한다. */
  setCell(spec: CellProp<T, V, D>): this;
  /** 셀 편집 가능 여부와 편집기를 설정한다. */
  setEdit(spec: EditProp<T>): this;
  /** 셀과 머리글 정렬을 설정한다. */
  setAlign(spec: AlignProp): this;
  /** 필터·셀·머리글로 넘길 props를 설정한다. */
  setProps(props: PassThroughProps<T>): this;
  /** 설정을 TanStack 열 정의로 만들어 반환한다. */
  build(): TableColumnDef<T, V>;
}

/** 헬퍼에 더하는 열 — 빌더 **하나**를 돌려준다(딸린 숨김 열은 그 빌더에 딸려 나온다) */
export type ColumnFactory<T extends RowData> = (...args: never[]) => ColumnBuilder<T, any, any>;

/** 인자 없는 헬퍼 `createColumnHelper<T>()` 가 돌려주는 것. `Packs` 는 `extend` 로 더한 팩 */
export type ColumnHelper<
  T extends RowData,
  Packs extends Record<string, ColumnFactory<T>> = Record<never, never>,
> = {
  text<K extends ColumnKey<T>>(p: TextProps<T, K>): ColumnBuilder<T, ValueOfKey<T, K>, "text">;
  number<K extends ColumnKey<T>>(p: NumberProps<T, K>): ColumnBuilder<T, ValueOfKey<T, K>, "number">;
  date<K extends ColumnKey<T>>(p: DateProps<T, K>): ColumnBuilder<T, ValueOfKey<T, K>, "date">;
  boolean<K extends ColumnKey<T>>(p: BooleanProps<T, K>): ColumnBuilder<T, ValueOfKey<T, K>, "boolean">;
  relation<K extends ColumnKey<T>>(p: RelationProps<T, K>): ColumnBuilder<T, ValueOfKey<T, K>, "relation">;
  linear<K extends ColumnKey<T>>(p: LinearProps<T, K>): ColumnBuilder<T, ValueOfKey<T, K>, "linear">;
  composite<K extends ColumnKey<T>>(p: CompositeProps<T, K>): ColumnBuilder<T, ValueOfKey<T, K>, "composite">;
  display(p: DisplayProps<T>): ColumnBuilder<T, unknown, "display">;
  extend<E extends Record<string, ColumnFactory<T>>>(
    ext: E | ((self: ColumnHelper<T, Packs>) => E),
  ): ColumnHelper<T, Packs & E>;
} & Packs;
