/**
 * `defineColumns` — 열을 평범한 객체로 적는다. `type` 이 열 종류, 나머지 칸은 그 종류가 받는 것이다.
 *
 * 종류마다의 기본은 `columns/kinds.ts` 의 표 하나에 있고, 여기서는 그 위에 앱이 적은 칸을 얹어 표 열 정의를 한 번에 만든다.
 */
import type { RowData } from "@tanstack/react-table";
import type { ColumnMeta, Path, RelationPath, TableColumnDef, ValueOfKey } from "../types/column";
import type { FilterSpec } from "../columnFilters/filter";
import type { AnyFilterKind } from "../filters/filterKind";
import type { AggregationId } from "../grouping/aggregate";
import type { ApplyMode } from "../options/types";
import { inferVariant } from "../columnFilters/deriveOperators";
import { filterKindVariant } from "../filters/kind";
import { builtinKindForVariant, cascadeKind } from "../filters/kinds";
import { cascadeTreeKind } from "../filters/kinds/cascade";
import {
  offeredOperators, OPERATORS_BY_VARIANT, type DateOperator, type FilterOperator, type FilterVariant, type LinearOperator,
  type ListOperator, type NumberOperator, type PassOperator, type RelationOperator, type TextOperator,
} from "../filters/operators";
import { footerTotal, type FooterTotalFn } from "../grouping/footerTotal";
import { tableLocaleOf } from "../tableLocale";
import { pathAccessor } from "../utils/getValue";
import { cellOptionLabelsOf, cellText, type CellSpec } from "./cellDecor";
import { KINDS, type AnyColumn, type ColumnKind } from "./kinds";
import { toSelectOptions, withAllOption } from "./options";
import { isCascadeOptions, isLoadedOptions } from "./props";
import type {
  BooleanProps, CompositeProps, DateProps, DisplayProps, FilterProps, LinearProps, LoadedOptions, NumberProps, OptionItem,
  OptionList, OptionValue, Options, PassThroughProps, RelationProps, TextProps,
} from "./props";
import type { RelationConditionOperator, RelationInnerOption } from "./presets/relation";
import type { ColumnMetaSource } from "./read";

/**
 * 자리에서 적지 않고 `const LIST = ["a", "b"]` 로 빼 둔 배열 — 타입이 `string[]` 라 값을 볼 수 없어 받아 준다.
 * 자리에서 적은 배열은 글자 하나하나가 타입이라 여기에 맞지 않고, 틀린 값이 걸린다.
 */
type WideArray<S> = readonly S[] & { indexOf: (item: S) => number };

/**
 * 관계 열이 거를 수 있는 안쪽 필드 — 바깥 열처럼 `key` · `header` · `type` 으로 적는다.
 * `P` 는 관계 행 안의 필드 경로다. `defineColumns` 가 열의 `key` 에서 읽어 오타를 잡는다.
 */
export type RelationField<P extends string = string> = {
  /** 조건 편집기에 보일 이름 */
  header: string;
  /** `select` 의 선택지 · `tree` 의 나무 선택지(`parent` 로 잇는다). `load(fn)` 이면 편집기가 열릴 때 한 번 불러온다 */
  options?: readonly RelationInnerOption[] | LoadedOptions<RelationInnerOption>;
  /** 이 필드에서 고를 수 있는 연산자. 없으면 `type` 에 맞는 전부. */
  operators?: readonly RelationConditionOperator[];
} & ({
  /** 관계 행 안의 필드 경로 — 안의 목록도 지난다 */
  key: P;
  /** `text` · `number` · `boolean` · `select` · `isNull` · `tree`. 없으면 연산자 전부에 기본 `equals` */
  type?: "text" | "number" | "boolean" | "select" | "isNull";
  levels?: undefined;
} | {
  /** 조건 편집기의 이름일 뿐이다 — 경로는 `levels` 에 적는다 */
  key: P | (string & {});
  type: "tree";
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

/** 값을 읽는 열 종류 */
type ValueType = keyof OperatorsOf;

type FilterObject<D extends ValueType> = Omit<FilterProps<D>, "kind" | "operators" | "defaultOperator" | "applyOnChange"> & {
  /** 이 칸만 거는 때를 표의 `apply` 와 다르게 — `"instant"` 는 입력 즉시, `"button"` 은 '검색' 버튼으로 */
  apply?: ApplyMode;
} & ({
  kind?: undefined;
  operators?: readonly (OperatorsOf[D] | PassOperator)[] | "all";
  defaultOperator?: OperatorsOf[D] | PassOperator;
} | {
  /** 직접 만든 필터 종류 — 연산자는 그 종류의 이름이다. 이름까지 검사하려면 `filter: filterSpec(kind, { … })` */
  kind: AnyFilterKind;
  operators?: readonly string[];
  defaultOperator?: string;
});

type Scalar = string | number | boolean;

/** 구조 값 열(relation · linear · composite)의 선택지 — 셀 값(행 배열)이 아니라 고르는 값(id 등)의 목록이다 */
type ScalarOptions = OptionList<Scalar> | LoadedOptions<OptionItem<Scalar>> | readonly Scalar[];

/** 값을 그대로 읽는 열의 선택지 — 줄여 적은 값 배열도 `{ value, label }` 처럼 그 열의 값이어야 한다 */
type ValueOptions<V> = Options<OptionValue<V>> | (unknown extends V ? readonly Scalar[] : ShortOptions<Extract<OptionValue<V>, Scalar>>);

type ShortOptions<V extends Scalar> = readonly V[] | ([V] extends [string] ? WideArray<string> : [V] extends [number] ? WideArray<number> : never);

/**
 * 열 props 를 객체 꼴로 다듬는다 — 표시는 `hidden`, 집계는 이름 하나 · 목록, 선택지는 값 배열도, 필터는 끄기 · 종류 줄임도 받는다.
 * 옛 `visibility` · `agg` 객체 · 관계의 `innerColumns` 는 공개 꼴에서 뺀다(같은 일은 한 길).
 */
type Shape<P> = Omit<P, "visibility" | "agg" | "filter" | "options" | "innerColumns"> & {
  /** `true` = 처음엔 숨김(열 보이기에서 켤 수 있다), `"always"` = 표에 그리지 않는다(필터는 남는다 — 없애려면 `filter: false`) */
  hidden?: boolean | "always";
  /** 처음 고정할 쪽 — 가로로 밀어도 남는다. 여러 열이면 선언한 순서대로 붙는다 */
  pin?: "left" | "right";
};

/** 값을 읽는 열 — 종류 `D` 의 props 에 집계 · 필터 · 선택지를 더한 것 */
type ValueShape<P, D extends ValueType, O> = Shape<P> & {
  /** 묶은 그룹 줄의 집계 — `"sum"` 또는 `["sum", "avg"]`. 기본 없음. `false` 면 사용자가 메뉴에서 집계를 더할 수도 없다 */
  agg?: AggregationId | readonly AggregationId[] | false;
  /** 표 바닥 합계 줄 — 묶지 않았으면 이 쪽의 행, 묶었으면 맨 위 그룹을 합친다. 같은 함수가 `agg` 에도 들어간다 */
  total?: FooterTotalFn;
  /** `false` 면 필터 구역에서 뺀다(`true` 는 기본 그대로 — `filter: isAdmin` 처럼 쓴다). 종류 이름만 주면 `{ variant }` 의 줄임. `operators: "all"` 은 그 종류의 연산자 전부 */
  filter?: boolean | FilterVariant | FilterObject<D>;
  /** 선택지 — 값 배열(`["a", "b"]`, 라벨 = 값)이나 `{ value, label }` 목록. 있으면 필터가 고르기가 된다 */
  options?: O;
};

/** 값을 읽는 열 종류 → 그 종류의 props */
interface ColumnTypeProps<T extends RowData, K extends string> {
  text: ValueShape<TextProps<T, K>, "text", ValueOptions<ValueOfKey<T, K>>>;
  number: ValueShape<NumberProps<T, K>, "number", ValueOptions<ValueOfKey<T, K>>>;
  date: ValueShape<DateProps<T, K>, "date", ValueOptions<ValueOfKey<T, K>>>;
  boolean: ValueShape<BooleanProps<T, K>, "boolean", ValueOptions<ValueOfKey<T, K>>>;
  relation: ValueShape<RelationProps<T, K>, "relation", ScalarOptions> & {
    /** 관계 필터에서 조건을 걸 수 있는 안쪽 필드 */
    fields: ReadonlyArray<RelationField<RelationPath<ValueOfKey<T, K>>>>;
  };
  linear: ValueShape<LinearProps<T, K>, "linear", ScalarOptions>;
  composite: ValueShape<CompositeProps<T, K>, "composite", ScalarOptions>;
}

/** 표에 그리지 않고 필터로만 쓰는 구조 값 종류 — 행에 없는(서버만 아는) 필드도 `id` 로 건다 */
type FilterOnlyType = "relation" | "linear" | "composite";

/** 열 종류 — 값을 읽는 일곱과 그리기만 하는 `display` */
export type ColumnType = keyof ColumnTypeProps<RowData, string> | "display";

interface ColumnExtras<T extends RowData> {
  /** TanStack 열 정의 통과구 — `enableResizing` · `meta` 등. 위 칸이 만든 값 위에 덮인다 */
  props?: PassThroughProps<T>;
}

/** 행의 키(점 경로 포함)를 읽는 열 — 셀 값 타입이 그 필드 타입이다 */
type KeyedColumn<T extends RowData, K extends string> = {
  [D in keyof ColumnTypeProps<T, K>]: { type: D; id?: never; value?: never } & ColumnTypeProps<T, K>[D] & ColumnExtras<T>;
}[keyof ColumnTypeProps<T, K>];

/** 행에 없는 값을 계산해 읽는 열 — `id` 가 열 id, `value` 가 값. 필터 · 정렬 · 묶기 · 내보내기가 이 값을 쓴다 */
type ComputedColumn<T extends RowData> = {
  [D in keyof ColumnTypeProps<T, string>]: { type: D; id: string; value: (row: T) => unknown; key?: never }
    & Omit<ColumnTypeProps<T, string>[D], "key"> & ColumnExtras<T>;
}[keyof ColumnTypeProps<T, string>];

/**
 * 필터로만 쓰는 구조 값 열 — `hidden: "always"` 라 표에 그리지 않으므로 값(`key` · `value`)이 필요 없다.
 * `id` 는 서버 필드(관계 이름) — 클라이언트 모드는 행의 같은 이름 필드로 거른다.
 */
type FilterOnlyColumn<T extends RowData> = {
  [D in FilterOnlyType]: { type: D; id: string; hidden: "always"; key?: never; value?: never }
    & Omit<ColumnTypeProps<T, string>[D], "key" | "hidden" | "cell"> & ColumnExtras<T>;
}[FilterOnlyType];

/** 값을 읽지 않고 그리기만 하는 열 — 필터 · 정렬 · 묶기 · 집계가 꺼져 있고 내보내기에서 빠진다 */
type DisplayColumn<T extends RowData> = { type: "display"; key?: never; value?: never } & Shape<DisplayProps<T>> & ColumnExtras<T>;

/**
 * 열 하나. `key` 가 행의 키면 셀 값 타입이 그 필드 타입으로 좁혀진다.
 *
 * ```ts
 * { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } }
 * { type: "number", id: "lineTotal", header: "품목 금액", value: (row) => row.unit_price * row.quantity }
 * { type: "display", id: "actions", header: "", cell: ({ row }) => <RowMenu row={row} /> }
 * ```
 */
export type KokoColumn<T extends RowData> =
  | { [K in Path<T>]: KeyedColumn<T, K> }[Path<T>]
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
    const { apply, allOption: _all, dateMode: _mode, operators, ...spec } = given;
    const patch: Partial<ColumnFilter> = { ...spec, ...(apply !== undefined ? { applyOnChange: apply === "instant" } : {}) };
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
  const { header, sort, align, group, edit, total } = column;
  const kind = KINDS[column.type](column);
  // 계산 열(`value`)과 필터로만 쓰는 열(`key` 없이 `id`)은 id 가 열 id 다
  const id = String(column.value !== undefined || column.key === undefined ? column.id : column.key);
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
  if (kind.accessor !== false) def.accessorFn = pathAccessor(id);

  // 선택지는 표가 그려진 뒤에 올 수도 있다 — 표가 지금 쓰는 정의에서 라벨과 표기를 읽는다
  const textOf = (ctx: any, value: unknown) =>
    cellText((ctx.column?.columnDef ?? def) as ColumnMetaSource, value, cellOptionLabelsOf(ctx), tableLocaleOf(ctx.table));
  const { render } = cell;
  def.cell = render
    ? (ctx: any) => {
      const value = ctx.getValue();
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
  if (total && !column.props?.footer) def.footer = footerTotal(String(column.id ?? column.key), total);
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
