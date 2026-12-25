/**
 * `defineColumns` — 열을 평범한 객체로 적는다. `type` 이 열 종류, 나머지 칸은 그 종류가 받는 것이다.
 *
 * 종류마다의 기본은 `columns/kinds.ts` 의 표 하나에 있고, 여기서는 그 위에 앱이 적은 칸을 얹어 표 열 정의를 한 번에 만든다.
 */
import type { RowData } from "@tanstack/react-table";
import type {
  AggRenderFn, ColumnMeta, DateFilterMode, ItemOfKey, ListPath, Path, RelationPath, TableColumnDef, ValueOfKey,
} from "../types/column";
import type { FilterSpec } from "../filters/filter";
import type { AnyFilterKind } from "../filters/filterKind";
import type { LinearFilterValue } from "../filters/linear";
import type { AggregationId } from "../grouping/aggregate";
import { inferVariant } from "../filters/deriveOperators";
import { filterKindVariant } from "../filters/kind";
import { builtinKindForVariant, cascadeKind } from "../filters/kinds";
import { cascadeTreeKind } from "../filters/kinds/cascade";
import {
  offeredOperators, OPERATORS_BY_VARIANT, type DateOperator, type FilterOperator, type FilterVariant, type LinearOperator,
  type ListOperator, type NumberOperator, type PassOperator, type RelationOperator, type TextOperator,
} from "../filters/operators";
import { footerTotal, type FooterTotalFn } from "../grouping/footerTotal";
import { tableLocaleOf } from "../tableLocale";
import { getValue, pathAccessor, valuesThrough } from "../utils/getValue";
import { cellOptionLabelsOf, cellText, type CellSpec } from "./cellDecor";
import { KINDS, type AnyColumn, type ColumnKind } from "./kinds";
import { toSelectOptions, withAllOption } from "./options";
import { isCascadeOptions, isLoadedOptions } from "./props";
import { reducedAccessor, type Reducer } from "./reduce";
import type {
  AlignProp, CellProp, ColumnType, EditProp, GroupProp, HeaderProp, LoadedOptions, OptionItem, OptionList, OptionValue, Options,
  PassThroughProps, SizingProps, SortSpec,
} from "./props";
import type { CompositeComponent } from "./composite";
import type { LinearEditorMeta } from "./linear";
import type { RelationConditionOperator, RelationInnerOption, RelationOperatorOf } from "./relation";
import type { ColumnCustom, ColumnMetaSource } from "./read";

/**
 * 자리에서 적지 않고 `const LIST = ["a", "b"]` 로 빼 둔 배열 — 타입이 `string[]` 라 값을 볼 수 없어 받아 준다.
 * 자리에서 적은 배열은 글자 하나하나가 타입이라 여기에 맞지 않고, 틀린 값이 걸린다.
 */
type WideArray<S> = readonly S[] & { indexOf: (item: S) => number };

/** `key` 가 경로인 안쪽 필드의 종류 */
type RelationFieldType = "text" | "number" | "boolean" | "select" | "isNull";

/**
 * 관계 열이 거를 수 있는 안쪽 필드 — 바깥 열처럼 `key` · `header` · `type` 으로 적는다.
 * `P` 는 관계 행 안의 필드 경로다. `defineColumns` 가 열의 `key` 에서 읽어 오타를 잡는다.
 */
export type RelationField<P extends string = string> = {
  /** 조건 편집기에 보일 이름 */
  header: string;
  /** `select` 의 선택지 · `tree` 의 나무 선택지(`parent` 로 잇는다). `load(fn)` 이면 편집기가 열릴 때 한 번 불러온다 */
  options?: readonly RelationInnerOption[] | LoadedOptions<RelationInnerOption>;
} & ({
  /** 관계 행 안의 필드 경로 — 안의 목록도 지난다 */
  key: P;
  levels?: undefined;
} & {
  [D in RelationFieldType]: {
    /** `text` · `number` · `boolean` · `select` · `isNull` · `tree`. 없으면 연산자 전부에 기본 `equals` */
    type: D;
    /** 이 필드에서 고를 수 있는 연산자 — 그 `type` 의 것이거나 빈 값 찾기. 없으면 `type` 에 맞는 전부. */
    operators?: readonly RelationOperatorOf<D>[];
  }
}[RelationFieldType] | {
  key: P;
  type?: undefined;
  levels?: undefined;
  operators?: readonly RelationConditionOperator[];
} | {
  /** 조건 편집기의 이름일 뿐이다 — 경로는 `levels` 에 적는다 */
  key: P | (string & {});
  type: "tree";
  operators?: readonly RelationOperatorOf<"tree">[];
  /** 단계 필드의 경로 (위 → 아래) */
  levels?: readonly P[] | WideArray<string>;
});

/** 열 종류가 받는 연산자 — 네 서버와 브라우저가 그 종류에서 뜻대로 거르는 것. 나머지는 글자 비교로 떨어져 엉뚱한 행이 남는다 */
interface OperatorsOf {
  text: TextOperator | ListOperator | "isEmpty";
  number: NumberOperator | ListOperator;
  date: DateOperator | ListOperator;
  boolean: "equals" | "notEquals" | "isEmpty" | ListOperator;
  relation: RelationOperator;
  linear: LinearOperator;
  composite: FilterOperator;
}

/** 열 종류에 맞는 필터 입력 — 고르기는 어느 종류나, 직접 그리는 `custom` 도 된다 */
interface VariantsOf {
  text: "text";
  number: "number";
  date: "date" | "datetime";
  boolean: "boolean";
  relation: "relation";
  linear: "linear";
  composite: FilterVariant;
}
type VariantOf<D extends ValueType> = VariantsOf[D] | "select" | "multiSelect" | "custom";

/** 값을 읽는 열 종류 */
type ValueType = Exclude<ColumnType, "display">;

type FilterObject<D extends ValueType> = Omit<FilterSpec<any>, "kind" | "variant" | "hidden" | "operators" | "defaultOperator"> & {
  /** 선택지 앞의 '전체' 항목 — 기본 켜짐 */
  allOption?: boolean;
  /** 날짜 필터의 입력 방식 — 날짜 열만 */
  dateMode?: [D] extends ["date"] ? DateFilterMode : undefined;
} & ({
  kind?: undefined;
  /** 필터 입력의 종류 — 없으면 열 종류의 것, 선택지가 있으면 고르기 */
  variant?: VariantOf<D>;
  operators?: readonly (OperatorsOf[D] | PassOperator)[] | "all";
  defaultOperator?: OperatorsOf[D] | PassOperator;
} | {
  /** 직접 만든 필터 종류 — 연산자는 그 종류의 이름이다. 이름까지 검사하려면 `filter: filterSpec(kind, { … })` */
  kind: AnyFilterKind;
  variant?: FilterVariant;
  operators?: readonly string[];
  defaultOperator?: string;
});

type Scalar = string | number | boolean;

/** 구조 값 열(relation · linear · composite)의 선택지 — 셀 값(행 배열)이 아니라 고르는 값(id 등)의 목록이다 */
type ScalarOptions = OptionList<Scalar> | LoadedOptions<OptionItem<Scalar>> | readonly Scalar[];

/** 값을 그대로 읽는 열의 선택지 — 줄여 적은 값 배열도 `{ value, label }` 처럼 그 열의 값이어야 한다 */
type ValueOptions<V> = Options<OptionValue<V>> | (unknown extends V ? readonly Scalar[] : ShortOptions<Extract<OptionValue<V>, Scalar>>);

type ShortOptions<V extends Scalar> = readonly V[] | ([V] extends [string] ? WideArray<string> : [V] extends [number] ? WideArray<number> : never);

/** 어느 열 종류나 받는 칸 */
interface AnyKindColumn<T extends RowData> extends SizingProps {
  /** 머리글 — 글자, 또는 툴팁 · 헤더 정의까지 적은 객체 */
  header: HeaderProp;
  /** `true` = 처음엔 숨김(열 보이기에서 켤 수 있다), `"always"` = 표에 그리지 않는다(필터는 남는다 — 없애려면 `filter: false`) */
  hidden?: boolean | "always";
  /** 처음 고정할 쪽 — 가로로 밀어도 남는다. 여러 열이면 선언한 순서대로 붙는다 */
  pin?: "left" | "right";
  /** 앱의 칸 — 라이브러리는 읽지 않는다. 타입은 앱이 `ColumnCustom` 에 한 번 선언한다 */
  custom?: ColumnCustom;
  /** 칸 정렬 — 글자, 또는 `{ cell, header }` */
  align?: AlignProp;
  /** TanStack 열 정의 통과구 — `enableResizing` · `meta` 등. 위 칸이 만든 값 위에 덮인다 */
  props?: PassThroughProps<T>;
}

/** 값을 읽는 열이 받는 칸 — `V` 는 셀 값 타입, `O` 는 선택지 */
interface ValueColumn<T extends RowData, V, D extends ValueType, O = ValueOptions<V>> extends AnyKindColumn<T> {
  /** 정렬 — 켜고 끄기, 첫 클릭 방향, 서버에 대신 보낼 필드 */
  sort?: boolean | SortSpec;
  /** 이 열로 묶을 수 있는가(기본 꺼짐). 객체면 묶는 단위까지 정한다 */
  group?: GroupProp;
  /** 묶은 그룹 줄의 집계 — `"sum"` 또는 `["sum", "avg"]`. 기본 없음. `false` 면 사용자가 메뉴에서 집계를 더할 수도 없다 */
  agg?: AggregationId | readonly AggregationId[] | false;
  /** 표 바닥 합계 줄 — 묶지 않았으면 이 쪽의 행, 묶었으면 맨 위 그룹을 합친다. 같은 함수가 `agg` 에도 들어간다 */
  total?: FooterTotalFn;
  /** `false` 면 필터 구역에서 뺀다(`true` 는 기본 그대로 — `filter: isAdmin` 처럼 쓴다). 종류 이름만 주면 `{ variant }` 의 줄임. `operators: "all"` 은 그 종류의 연산자 전부 */
  filter?: boolean | VariantOf<D> | FilterObject<D>;
  /** 선택지 — 값 배열(`["a", "b"]`, 라벨 = 값)이나 `{ value, label }` 목록. 있으면 필터가 고르기가 된다 */
  options?: O;
  /** 셀 — 렌더러 함수, 또는 표기 · 칩 · 링크 · 툴팁 등을 적은 객체 */
  cell?: CellProp<T, V, D>;
  /** 셀 편집 — 켜고 끄기, 또는 편집 정의 객체 */
  edit?: EditProp<T>;
}

interface DateColumn<T extends RowData, V> extends ValueColumn<T, V, "date"> {
  /** 시각까지 받음(dataType `datetime`). 기본 꺼짐 */
  withTime?: boolean;
}

/** 관계 — 1:N 자식 행에 조건을 거는 필터. 연산자는 `filter.operators` 로 */
interface RelationColumn<T extends RowData, V> extends ValueColumn<T, V, "relation", ScalarOptions> {
  /** 관계 필터에서 조건을 걸 수 있는 안쪽 필드 */
  fields: ReadonlyArray<RelationField<RelationPath<V>>>;
}

/** 선형 — 수량 조건 필터 */
interface LinearColumn<T extends RowData, V> extends ValueColumn<T, V, "linear", ScalarOptions> {
  /** 선형 필터의 테이블·대상·측정값 연결 설정. */
  config: Partial<LinearFilterValue>;
  /** 편집기 재료 — 대상 검색·후보·수량 사용 여부. 값에는 실리지 않는다 */
  editor?: LinearEditorMeta;
}

/** 합성 — 여러 부품 열을 서버가 집계해 한 칸으로. 칸은 앱이 그린다 */
interface CompositeColumn<T extends RowData, V> extends ValueColumn<T, V, "composite", ScalarOptions> {
  /** 복합 값을 구성할 필드 목록. */
  components: CompositeComponent[];
  /** 복합 값을 표시할 셀 렌더러. */
  cell: CellProp<T, V, "composite">;
  /** 복합 열의 집계 결과 렌더러. */
  aggRender?: AggRenderFn;
}

/** 값을 읽는 열 종류 → 그 종류가 받는 칸 */
interface ValueColumns<T extends RowData, V> {
  text: ValueColumn<T, V, "text">;
  number: ValueColumn<T, V, "number">;
  date: DateColumn<T, V>;
  boolean: ValueColumn<T, V, "boolean">;
  relation: RelationColumn<T, V>;
  linear: LinearColumn<T, V>;
  composite: CompositeColumn<T, V>;
}

/** 표에 그리지 않고 필터로만 쓰는 구조 값 종류 — 행에 없는(서버만 아는) 필드도 `id` 로 건다 */
type FilterOnlyType = "relation" | "linear" | "composite";

/**
 * 그 필드에 적을 수 있는 열 종류 — 참거짓은 숫자나 날짜가 아니고, 값 하나인 필드에는 관계도 수량 조건도 걸 수 없다.
 * 막지 않는 것과 까닭은 packages/core/checks/README.md.
 */
type TypesFor<V> = unknown extends V ? ValueType
  : [NonNullable<V>] extends [never] ? ValueType
    : [NonNullable<V>] extends [boolean] ? Exclude<ValueType, "number" | "date" | "relation" | "linear">
      : [NonNullable<V>] extends [Scalar] ? Exclude<ValueType, "relation" | "linear"> : ValueType;

/**
 * 행의 키(점 경로 포함)를 읽는 열 — 셀 값 타입이 그 필드 타입이다.
 * 필드에 맞지 않는 종류는 빼지 않고 `key` 에서 막는다. 종류를 빼면 행 타입이 정해지지 않은 도우미(`<T extends …>`)에서 열 전체가 풀리지 않는다.
 */
type KeyedColumn<T extends RowData, K extends string> = {
  [D in ValueType]: {
    type: D;
    /** 행의 키 · 점 경로(3단까지) — 셀 값을 읽는 곳이자 열 id. 있는 키인데 오류면 열 종류가 그 필드에 맞지 않는 것이다 */
    key: D extends TypesFor<ValueOfKey<T, K>> ? K : never;
    id?: never;
    value?: never;
    reduce?: never;
  } & ValueColumns<T, ValueOfKey<T, K>>[D];
}[ValueType];

/** 목록을 지나는 키의 값을 하나로 줄인 열 — `V` 는 그 경로 끝의 값 하나 */
type ReducedColumn<T extends RowData, V> = {
  /**
   * 목록의 값 여럿을 하나로 줄이는 법 — `sum` 합계 · `count` 빈 값이 아닌 것의 수(둘 다 줄이 없으면 0) · `max` · `min`(줄이 없으면 `null`).
   * 칸 · 정렬 · 거르기 · 묶기 · 집계가 모두 이 값을 쓴다. 열 id 는 `"details.quantity:sum"` 이고 서버에도 이 이름으로 보낸다.
   */
  reduce: Reducer;
  /** 여러 줄에서 나온 값이라 고칠 칸이 없다 */
  edit?: never;
} & (
  // 더할 수 있는 것은 숫자뿐이다. 소수를 글자로 싣는 서버가 있어 글자는 막지 못한다
  | ({ type: "number"; reduce: "count" | (unknown extends V ? "sum" : [V] extends [number | string | bigint | null | undefined] ? "sum" : never) }
    // number 가 담지 못하는 합계는 글자로 온다 — 필드가 number 뿐이면 그럴 일이 없다
    & ValueColumn<T, unknown extends V ? number : [V] extends [number | null | undefined] ? number : number | string, "number">)
  | { [D in "text" | "number" | "date" | "boolean"]: { type: D; reduce: "max" | "min" } & ValueColumns<T, V | null>[D] }[
    "text" | "number" | "date" | "boolean"]
);

/** 목록을 지나는 키(`"details.quantity"`)의 열 — 끝이 값이면 하나로 줄이고, 끝이 또 목록이면 관계 필터를 건다(칸의 값은 모든 줄의 것을 모은 목록) */
type ListColumn<T extends RowData, K extends string, V = ItemOfKey<T, K>> = {
  /** 목록을 지나는 점 경로(3단까지) */
  key: K;
  id?: never;
  value?: never;
} & (unknown extends V ? ReducedColumn<T, V>
  : [NonNullable<V>] extends [readonly unknown[]] ? { type: "relation"; reduce?: never } & RelationColumn<T, NonNullable<V>>
    : ReducedColumn<T, V>);

/** 행에 없는 값을 계산해 읽는 열 — `id` 가 열 id, `value` 가 값. 필터 · 정렬 · 묶기 · 내보내기가 이 값을 쓴다 */
type ComputedColumn<T extends RowData> = {
  [D in ValueType]: { type: D; id: string; value: (row: T) => unknown; key?: never } & ValueColumns<T, ValueOfKey<T, string>>[D];
}[ValueType];

/**
 * 필터로만 쓰는 구조 값 열 — `hidden: "always"` 라 표에 그리지 않으므로 값(`key` · `value`)이 필요 없다.
 * `id` 는 서버 필드(관계 이름) — 클라이언트 모드는 행의 같은 이름 필드로 거른다.
 */
type FilterOnlyColumn<T extends RowData> = {
  [D in FilterOnlyType]: { type: D; id: string; hidden: "always"; key?: never; value?: never }
    & Omit<ValueColumns<T, ValueOfKey<T, string>>[D], "hidden" | "cell">;
}[FilterOnlyType];

/** 값을 읽지 않고 그리기만 하는 열 — 필터 · 정렬 · 묶기 · 집계가 꺼져 있고 내보내기에서 빠진다 */
interface DisplayColumn<T extends RowData> extends AnyKindColumn<T> {
  type: "display";
  /** 데이터 필드와 독립적인 표시 열 ID. */
  id: string;
  key?: never;
  value?: never;
  /** 원본 행으로 표시 내용을 만드는 렌더러. */
  cell: CellProp<T, undefined, "display">;
}

/**
 * 열 하나. `key` 가 행의 키면 셀 값 타입이 그 필드 타입으로 좁혀진다.
 *
 * ```ts
 * { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } }
 * { type: "number", id: "lineTotal", header: "품목 금액", value: (row) => row.unit_price * row.quantity }
 * { type: "number", key: "details.quantity", reduce: "sum", header: "총 수량" }
 * { type: "display", id: "actions", header: "", cell: ({ row }) => <RowMenu row={row} /> }
 * ```
 */
export type KokoColumn<T extends RowData> =
  | { [K in Path<T>]: KeyedColumn<T, K> }[Path<T>]
  | { [K in ListPath<T>]: ListColumn<T, K> }[ListPath<T>]
  | ComputedColumn<T>
  | FilterOnlyColumn<T>
  | DisplayColumn<T>;

/** 여러 열을 머리글 하나 아래 묶는다(다단 머리글) */
export interface KokoColumnGroup<T extends RowData> {
  /** 묶음에는 종류를 적지 않는다 — `type` 이 있으면 열로 읽는다. */
  type?: never;
  /** 묶음 머리글 */
  header: TableColumnDef<T, any>["header"];
  /** 묶음 id. 없으면 글자 머리글을 쓴다 */
  id?: string;
  /** 묶음 안의 열. 묶음을 또 넣을 수 있다. */
  columns: ReadonlyArray<KokoColumnInput<T>>;
}

/** `defineColumns` 배열의 한 칸 — 열, 열 묶음, 또는 직접 쓴 TanStack 열 정의 */
export type KokoColumnInput<T extends RowData> = KokoColumn<T> | KokoColumnGroup<T> | (TableColumnDef<T, any> & { type?: never });

/** 만들고 있는 필터 — 종류(`variant`)는 처음부터 정해져 있다 */
type ColumnFilter = Omit<FilterSpec<any>, "kind" | "variant"> & { kind?: AnyFilterKind; variant: FilterVariant };

/** 앱이 적은 필터 칸을 지금 필터 위에 얹는다 — 종류(`kind` · `variant`)가 바뀌면 판정과 연산자도 그 종류의 것으로 간다 */
function mergeFilter(current: ColumnFilter, { kind, variant, ...rest }: Partial<ColumnFilter>): ColumnFilter {
  if (kind) {
    return {
      ...current, ...rest, kind, variant: variant ?? filterKindVariant(kind),
      operators: rest.operators ?? kind.offered ?? kind.operatorNames,
      // 연산자를 하나도 적지 않았을 때만 종류의 기본 연산자를 쓴다 — 안 적으면 연산자 목록의 첫째가 기본이 된다
      ...(rest.operators === undefined && rest.defaultOperator === undefined && kind.defaultOperator !== undefined
        ? { defaultOperator: kind.defaultOperator }
        : {}),
    };
  }
  if (variant && variant !== current.variant) {
    return {
      ...current, ...rest, kind: builtinKindForVariant(variant), variant, operators: rest.operators ?? offeredOperators(variant),
    };
  }
  return { ...current, ...rest };
}

/** 열의 필터 — 데이터 종류의 기본 → 열 종류의 것 → 선택지가 있으면 고르기 → 앱이 적은 것. 뒤의 것이 이긴다 */
function toFilter(column: AnyColumn, kind: ColumnKind, options: Options | undefined): ColumnFilter {
  const { type, hidden, filter: given } = column;
  const variant = inferVariant({ dataType: kind.dataType });
  let filter: ColumnFilter = { kind: builtinKindForVariant(variant), variant, operators: offeredOperators(variant) };
  if (hidden || given === false) filter.hidden = given === false;
  if (kind.filter) filter = mergeFilter(filter, kind.filter);

  if (isCascadeOptions(options) && options.levels) {
    // 나무 입력의 부정 연산자는 단계 AND 로 뜻이 서지 않아 없다
    filter = mergeFilter(filter, options.tree
      ? { kind: cascadeTreeKind(options.levels), variant: "multiSelect", operators: ["inArray"] }
      : { kind: cascadeKind, variant: "select", operators: ["inArray", "notInArray"] });
  } else if (options && (filter.variant === "text" || filter.variant === "number")) {
    // 라벨과 저장값이 다른데 자유 입력이면 화면의 라벨을 쳐서 조용히 0건이 된다
    filter = mergeFilter(filter, { variant: "select" });
  }

  if (typeof given === "string") filter = mergeFilter(filter, { variant: given });
  else if (typeof given === "object") {
    const { allOption: _all, dateMode: _mode, operators, ...spec } = given;
    const patch: Partial<ColumnFilter> = { ...spec };
    if (operators === "all") {
      const asked = spec.variant ?? (column.options !== undefined ? "select" : kind.dataType === "datetime" ? "datetime" : type as FilterVariant);
      patch.operators = OPERATORS_BY_VARIANT[asked];
      if (!patch.operators) throw new Error(`[kokotable] defineColumns: "${String(column.key ?? column.id)}" 열의 필터 종류 "${asked}" 에는 operators: "all" 을 쓸 수 없습니다.`);
    } else if (operators !== undefined) patch.operators = operators;
    filter = mergeFilter(filter, patch);
  }
  if (kind.showFilter === false && hidden !== "always") filter.hidden = true;
  return filter;
}

/** 선택지가 meta 에 남기는 것 — 고정 목록이나 불러오는 함수, 단계 선택지면 단계와 정렬까지 */
function optionsMeta(options: Options, allOption: boolean): Partial<ColumnMeta> {
  const source = (isCascadeOptions(options) ? options.items : options) as OptionList | LoadedOptions;
  return {
    ...(!isCascadeOptions(options) ? {}
      : options.levels ? {
        // 한 열이 단계 필드마다 필터와 정렬을 건다
        cascadeFilterLevels: options.levels.map((key) => ({ key, operator: "inArray", operatorOptions: ["inArray", "notInArray"] })),
        sortExpandsTo: [...options.levels],
      } : { dependentFilter: { dependsOn: options.dependsOn!, items: options.items } }),
    ...(isLoadedOptions(source)
      ? { optionsLoad: source, optionsAll: allOption }
      : { selectOptions: withAllOption(toSelectOptions(source), allOption) }),
  };
}

/** 열이 켜는 집계 — `total` 의 함수도 넣는다: 묶었을 때 바닥 줄은 맨 위 그룹의 집계를 합친다 */
function aggregationsOf({ agg, total, key, id }: AnyColumn): AggregationId[] {
  if (agg === false && total !== undefined) {
    throw new Error(`[kokotable] defineColumns: 열 "${String(key ?? id)}" 에 agg: false 와 total 을 함께 줄 수 없습니다 — 바닥 합계는 같은 집계를 씁니다.`);
  }
  const list = agg === undefined || agg === false ? [] : typeof agg === "string" ? [agg as AggregationId] : [...agg as readonly AggregationId[]];
  return total === undefined || list.includes(total) ? list : [...list, total];
}

/** 열 하나를 표 열 정의로 만든다 — 열 종류의 기본 위에 앱이 적은 칸을 얹고, 딸린 열이 있으면 그 앞에 둔다 */
function toColumnDefs<T extends RowData>(column: AnyColumn): Array<TableColumnDef<T, any>> {
  const { header, sort, align, group, edit, total, reduce } = column;
  const kind = KINDS[column.type](column);
  // 계산 열(`value`)과 필터로만 쓰는 열(`key` 없이 `id`)은 id 가 열 id 다
  const key = String(column.value !== undefined || column.key === undefined ? column.id : column.key);
  const id = reduce ? `${key}:${reduce}` : key;
  const label = typeof header === "string" ? { label: header } : header;
  const options = Array.isArray(column.options)
    ? column.options.map((o: unknown) => (o !== null && typeof o === "object" ? o as OptionItem : { value: o, label: String(o) }))
    : column.options as Options | undefined ?? kind.options;
  const filter = typeof column.filter === "object" ? column.filter : undefined;
  const aggregations = aggregationsOf(column);
  const cell: CellSpec<any> = typeof column.cell === "function" ? { render: column.cell } : column.cell ?? {};

  const meta: ColumnMeta = { dataType: kind.dataType, ...kind.meta };
  if (label.tooltip !== undefined) meta.headerTooltip = label.tooltip;
  if (label.def !== undefined) meta.header = label.def;
  if (column.hidden || column.filter === false) {
    meta.visibility = column.hidden === "always" ? "never" : column.hidden ? "hidden" : "visible";
  }
  if (options) Object.assign(meta, optionsMeta(options, filter?.allOption ?? true));
  if (filter?.dateMode !== undefined) meta.dateFilterMode = filter.dateMode;
  if (typeof sort === "object" && sort.expandsTo !== undefined) meta.sortExpandsTo = sort.expandsTo;
  if (typeof group === "object") {
    if (group.transform !== undefined) meta.groupTransform = group.transform;
    if (group.transforms) meta.groupTransforms = [...group.transforms];
    if (group.cascade) meta.groupCascade = group.cascade;
  }
  if (aggregations.length > 0) Object.assign(meta, { enableAgg: true, aggregations });
  else if (column.agg === false || kind.agg === false) meta.enableAgg = false;
  if (column.custom !== undefined) meta.custom = { ...column.custom };
  for (const name of ["chip", "placeholder", "ellipsis", "tooltip"] as const) {
    if (cell[name] !== undefined) Object.assign(meta, { [name]: cell[name] });
  }
  if (cell.format !== undefined) meta.format = { ...cell.format };
  if (cell.link !== undefined) meta.link = { to: cell.link.to as (props: unknown) => string, ...(cell.link.external ? { external: true } : {}) };
  if (edit !== undefined) meta.edit = typeof edit === "boolean" ? { enabled: edit } : { ...edit, enabled: edit.enabled ?? true };
  const aligned = typeof align === "object" ? align : { cell: align ?? kind.align };
  if (aligned.cell !== undefined) meta.align = aligned.cell;
  if (aligned.header !== undefined) meta.headerAlign = aligned.header;

  const def: Record<string, unknown> = { id, header: label.label, meta, filter: toFilter(column, kind, options) };
  // 값은 바꾸지 않고 읽는다 — 필터 · 정렬 · 집계가 원값으로 계산하므로 셀만 다른 값을 보면 어긋난다
  if (kind.accessor !== false) def.accessorFn = reduce ? reducedAccessor(key, reduce, column.type === "number") : pathAccessor(id);
  // 목록 안의 목록은 경로로 읽히지 않는다 — 관계 필터가 보는 것과 같은 행들을 칸에 준다
  if (column.type === "relation" && id.includes(".")) def.accessorFn = (row: T) => getValue(row, id) ?? valuesThrough(row, id.split("."));

  // 선택지는 표가 그려진 뒤에 올 수도 있다 — 표가 지금 쓰는 정의에서 라벨과 표기를 읽는다
  const textOf = (ctx: any, value: unknown) =>
    cellText((ctx.column?.columnDef ?? def) as ColumnMetaSource, value, cellOptionLabelsOf(ctx), tableLocaleOf(ctx.table));
  const { render } = cell;
  def.cell = render
    ? (ctx: any) => {
      const value = ctx.getValue();
      // 줄이 없으면 0 이라 앱의 셀은 늘 숫자를 받는다. null 은 목록을 받지 못한 행이다
      if (value === null && (reduce === "sum" || reduce === "count")) return textOf(ctx, value);
      const drawn = render({ value, row: ctx.row.original, rowIndex: ctx.row.index, columnId: id, renderedValue: textOf(ctx, value) });
      return kind.dash ? drawn ?? "-" : drawn;
    }
    : kind.dash ? () => "-" : (ctx: any) => textOf(ctx, ctx.getValue());

  for (const name of ["size", "minSize", "maxSize"] as const) if (column[name] !== undefined) def[name] = column[name];
  const sortable = (typeof sort === "object" ? sort.enabled : sort) ?? kind.sort;
  if (sortable !== undefined) def.enableSorting = sortable;
  if (typeof sort === "object" && sort.descFirst !== undefined) def.sortDescFirst = sort.descFirst;
  if ((group ?? kind.group) !== undefined) def.enableGrouping = (group ?? kind.group) !== false;

  Object.assign(def, column.props);
  if (total && !column.props?.footer) def.footer = footerTotal(id, total);
  if (column.value !== undefined) def.accessorFn = column.value;
  if (column.pin) def.meta = { ...def.meta as ColumnMeta, pin: column.pin };
  return [...(kind.before ?? []).flatMap((c) => toColumnDefs<T>(c)), def as unknown as TableColumnDef<T, any>];
}

/**
 * 열 배열을 표 열 정의로 만든다. 모듈 상수로 두거나 메모한다 — 렌더마다 새 배열이면 열을 다시 계산한다.
 *
 * ```ts
 * export const columns = defineColumns<Order>([
 *   { type: "text", key: "order_no", header: "주문번호" },
 *   { type: "text", key: "customer.name", header: "고객" },
 *   { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } },
 *   { header: "기간", columns: [{ type: "date", key: "ordered_at", header: "주문일" }] },
 * ]);
 * ```
 * @param entries - 열 · 열 묶음 · 직접 쓴 TanStack 열 정의.
 */
export function defineColumns<T extends RowData>(entries: ReadonlyArray<KokoColumnInput<T>>): Array<TableColumnDef<T, any>> {
  return entries.flatMap((entry): Array<TableColumnDef<T, any>> => {
    const { type, columns } = entry as { type?: unknown; columns?: unknown };
    if (typeof type === "string") {
      if (!Object.hasOwn(KINDS, type)) {
        throw new Error(`[kokotable] defineColumns: 열 종류 "${type}" 를 모릅니다 — ${Object.keys(KINDS).join(" · ")} 가운데 하나를 쓰세요.`);
      }
      return toColumnDefs<T>(entry as unknown as AnyColumn);
    }
    if (Array.isArray(columns)) return [{ ...entry, columns: defineColumns<T>(columns as ReadonlyArray<KokoColumnInput<T>>) } as TableColumnDef<T, any>];
    return [entry as TableColumnDef<T, any>];
  });
}
