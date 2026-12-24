/**
 * `defineColumns` — 열을 평범한 객체로 적는다. `type` 이 열 종류, 나머지 칸은 그 종류의 props 다.
 *
 * 객체 하나가 헬퍼의 같은 이름 생성자를 부른 것과 같다(`{ type: "number", … }` = `number({ … })`).
 * 칸을 적용하는 순서는 헬퍼 생성자와 같다(columns/ColumnBuilder.ts).
 */
import type { RowData } from "@tanstack/react-table";
import type { Path, TableColumnDef } from "../types/column";
import type { AggregationId } from "../grouping/aggregate";
import { footerTotal, type FooterTotalFn } from "../grouping/footerTotal";
import { OPERATORS_BY_VARIANT, type FilterOperator, type FilterVariant } from "../filters/operators";
import { buildColumns, type BuildColumnsInput } from "./ColumnBuilder";
import { createColumnHelper } from "./helper";
import { isLoadedOptions } from "./props";
import type {
  BooleanProps, ColumnBuilder, CompositeProps, DateProps, DisplayProps, LinearProps, LoadedOptions, NumberProps, OptionItem,
  OptionList, PassThroughProps, RelationProps, TextProps,
} from "./props";
import type { RelationInnerColumn, RelationInnerOption } from "./presets/relation";
import { builderImpl } from "./internal";
import type { ApplyMode } from "../options/types";

/** 관계 열이 거를 수 있는 안쪽 필드 — 바깥 열처럼 `key` · `header` · `type` 으로 적는다 */
export interface RelationField {
  /** 관계 행 안의 필드 경로 */
  key: string;
  /** 조건 편집기에 보일 이름 */
  header: string;
  /** `text` · `number` · `boolean` · `select` · `tree` · `isNull`. 없으면 연산자 전부에 기본 `equals` */
  type?: "text" | "number" | "boolean" | "select" | "tree" | "isNull";
  /** `select` 의 선택지 · `tree` 의 나무 선택지(`parent` 로 잇는다). `load(fn)` 이면 편집기가 열릴 때 한 번 불러온다 */
  options?: readonly RelationInnerOption[] | LoadedOptions<RelationInnerOption>;
  /** 이 필드에서 고를 수 있는 연산자. 없으면 `type` 에 맞는 전부. */
  operators?: RelationInnerColumn["operators"];
  /** `type: "tree"` 의 단계 필드 (위 → 아래) */
  levels?: RelationInnerColumn["levels"];
}

type FilterInput<P> = P extends { filter?: infer F }
  ? boolean | FilterVariant | (Omit<NonNullable<F>, "operators" | "applyOnChange"> & {
    operators?: readonly FilterOperator[] | "all";
    /** 이 칸만 거는 때를 표의 `apply` 와 다르게 — `"instant"` 는 입력 즉시, `"button"` 은 '검색' 버튼으로 */
    apply?: ApplyMode;
  })
  : never;

/** 구조 값 열(relation · linear · composite)의 선택지 — 셀 값(행 배열)이 아니라 고르는 값(id 등)의 목록이다 */
type ScalarOptions = OptionList<string | number | boolean> | LoadedOptions<OptionItem<string | number | boolean>>
  | ReadonlyArray<string | number | boolean>;

/**
 * 열 props 를 객체 꼴로 다듬는다 — 표시는 `hidden`, 집계는 이름 하나 · 목록, 선택지는 값 배열도, 필터는 끄기 · 종류 줄임도 받는다.
 * 옛 `visibility` · `agg` 객체 · 관계의 `innerColumns` 는 공개 꼴에서 뺀다(같은 일은 한 길).
 */
type Shape<P, Scalar extends boolean = false> = Omit<P, "visibility" | "agg" | "filter" | "options" | "innerColumns"> & {
  /** `true` = 처음엔 숨김(열 보이기에서 켤 수 있다), `"always"` = 표에 그리지 않는다(필터는 남는다 — 없애려면 `filter: false`) */
  hidden?: boolean | "always";
  /** 처음 고정할 쪽 — 가로로 밀어도 남는다. 여러 열이면 선언한 순서대로 붙는다 */
  pin?: "left" | "right";
} & ("agg" extends keyof P ? {
  /** 묶은 그룹 줄의 집계 — `"sum"` 또는 `["sum", "avg"]`. 기본 없음. `false` 면 사용자가 메뉴에서 집계를 더할 수도 없다 */
  agg?: AggregationId | readonly AggregationId[] | false;
  /** 표 바닥 합계 줄 — 묶지 않았으면 이 쪽의 행, 묶었으면 맨 위 그룹을 합친다. 같은 함수가 `agg` 에도 들어간다 */
  total?: FooterTotalFn;
} : unknown) & ("filter" extends keyof P ? {
  /** `false` 면 필터 구역에서 뺀다(`true` 는 기본 그대로 — `filter: isAdmin` 처럼 쓴다). 종류 이름만 주면 `{ variant }` 의 줄임. `operators: "all"` 은 그 종류의 연산자 전부 */
  filter?: FilterInput<P>;
} : unknown) & ("options" extends keyof P ? {
  /** 선택지 — 값 배열(`["a", "b"]`, 라벨 = 값)이나 `{ value, label }` 목록. 있으면 필터가 고르기가 된다 */
  options?: Scalar extends true ? ScalarOptions
    : P extends { options?: infer O } ? NonNullable<O> | ReadonlyArray<string | number | boolean> : never;
} : unknown) & ("innerColumns" extends keyof P ? {
  /** 관계 필터에서 조건을 걸 수 있는 안쪽 필드 */
  fields: readonly RelationField[];
} : unknown);

/** 값을 읽는 열 종류 → 그 종류의 props */
interface ColumnTypeProps<T extends RowData, K extends string> {
  text: Shape<TextProps<T, K>>;
  number: Shape<NumberProps<T, K>>;
  date: Shape<DateProps<T, K>>;
  boolean: Shape<BooleanProps<T, K>>;
  relation: Shape<RelationProps<T, K>, true>;
  linear: Shape<LinearProps<T, K>, true>;
  composite: Shape<CompositeProps<T, K>, true>;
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

const COLUMN_TYPES: ReadonlySet<string> = new Set<ColumnType>([
  "text", "number", "date", "boolean", "relation", "linear", "composite", "display",
]);
const make = createColumnHelper<any>() as unknown as Record<ColumnType, (p: object) => ColumnBuilder<any, any, any>>;

/** 객체 꼴의 줄임(`hidden` · `agg` 이름 · 값 배열 선택지 · 필터 줄임 · `fields`)을 빌더 props 로 편다 */
function expand(type: string, input: Record<string, unknown>): Record<string, unknown> {
  const { hidden, agg, total, filter, options, fields, ...rest } = input;
  const out: Record<string, unknown> = { ...rest };
  // 선택지가 있는 숫자 열(공통코드 idx 등)은 라벨을 그리므로 글자처럼 왼쪽
  if (type === "number" && out.align === undefined && options === undefined) out.align = "right";
  if (Array.isArray(options)) {
    out.options = options.map((o) => (o !== null && typeof o === "object" ? o : { value: o, label: String(o) }));
  } else if (options !== undefined) out.options = options;
  const aggregations: AggregationId[] = agg === undefined || agg === false ? [] : typeof agg === "string" ? [agg as AggregationId] : [...(agg as AggregationId[])];
  if (total !== undefined) {
    if (agg === false) throw new Error(`[koko-table] defineColumns: 열 "${String(rest.key ?? rest.id)}" 에 agg: false 와 total 을 함께 줄 수 없습니다 — 바닥 합계는 같은 집계를 씁니다.`);
    // 묶었을 때 바닥 줄은 맨 위 그룹의 집계를 합치므로 같은 함수가 열 집계에 있어야 한다
    if (!aggregations.includes(total as AggregationId)) aggregations.push(total as AggregationId);
  }
  if (aggregations.length) out.agg = { aggregations };
  else if (agg === false) out.agg = false;
  if (fields !== undefined) {
    out.innerColumns = (fields as RelationField[]).map(({ header, type: kind, options: choices, ...f }) => ({
      ...f, label: header, ...(kind ? { type: kind === "text" ? "string" : kind } : {}),
      // 불러오는 선택지는 안쪽의 `loadOptions`(편집기가 열릴 때 한 번)로
      ...(isLoadedOptions(choices as never)
        ? { loadOptions: async () => [...await (choices as LoadedOptions<RelationInnerOption>).load()] }
        : choices ? { options: [...(choices as readonly RelationInnerOption[])] } : {}),
    }));
  }
  const visibility: Record<string, string> = {};
  if (hidden === true) visibility.column = "hidden";
  if (hidden === "always") { visibility.column = "never"; visibility.filter = "visible"; }
  if (filter === false) visibility.filter = "hidden";
  else if (filter === true) { /* 기본 필터 그대로 */ }
  else if (typeof filter === "string") out.filter = { variant: filter };
  else if (filter !== undefined) {
    const { apply, ...spec } = filter as Record<string, unknown>;
    if (apply !== undefined) spec.applyOnChange = apply === "instant";
    if (spec.operators === "all") {
      const variant = (spec.variant as FilterVariant | undefined) ?? (out.options !== undefined ? "select"
        : type === "date" && out.withTime ? "datetime" : type as FilterVariant);
      const all = OPERATORS_BY_VARIANT[variant];
      if (!all) throw new Error(`[koko-table] defineColumns: "${String(out.key ?? out.id)}" 열의 필터 종류 "${variant}" 에는 operators: "all" 을 쓸 수 없습니다.`);
      spec.operators = all;
    }
    out.filter = spec;
  }
  if (Object.keys(visibility).length) out.visibility = visibility;
  return out;
}

function toBuilder(entry: { type: string } & Record<string, unknown>): ColumnBuilder<any, any, any> {
  const { type, value, pin, ...shaped } = entry;
  // 열 `total` → 바닥 줄 footer(앱이 props.footer 를 따로 주면 그쪽)
  const total = shaped.total as FooterTotalFn | undefined;
  const props = total && !(entry.props as { footer?: unknown } | undefined)?.footer
    ? { ...(entry.props as object | undefined), footer: footerTotal(String(entry.id ?? entry.key), total) }
    : entry.props;
  delete shaped.props;
  if (!COLUMN_TYPES.has(type)) {
    throw new Error(
      `[koko-table] defineColumns: 열 종류 "${type}" 를 모릅니다 — ${[...COLUMN_TYPES].join(" · ")} 가운데 하나를 쓰세요.`,
    );
  }
  const rest = expand(type, shaped);
  let builder: ColumnBuilder<any, any, any>;
  if (type === "display") builder = make.display(rest);
  // 계산 열(`value`)과 필터로만 쓰는 열(`key` 없이 `id`)은 id 가 열 id 다
  else if (value !== undefined || (rest.key === undefined && rest.id !== undefined)) {
    const { id, ...others } = rest;
    builder = make[type as ColumnType]({ ...others, key: id });
  } else builder = make[type as ColumnType](rest);
  // value 는 accessorFn 이다 — 앱이 props 로 준 것과 한 번에 넘긴다(setProps 는 덮어쓴다)
  const passThrough = value !== undefined ? { ...(props as object | undefined), accessorFn: value } : props;
  if (passThrough) builder.setProps(passThrough as PassThroughProps<any>);
  if (pin === "left" || pin === "right") builderImpl(builder).mergeMeta({ pin });
  return builder;
}

function toBuildInput<T extends RowData>(entries: ReadonlyArray<KokoColumnInput<T>>): BuildColumnsInput<T> {
  return entries.map((entry) => {
    const e = entry as { type?: unknown; columns?: unknown };
    if (typeof e.type === "string") return toBuilder(entry as unknown as { type: string } & Record<string, unknown>);
    if (Array.isArray(e.columns)) return { ...entry, columns: toBuildInput(e.columns as ReadonlyArray<KokoColumnInput<T>>) };
    return entry as TableColumnDef<T, any>;
  }) as BuildColumnsInput<T>;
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
  return buildColumns<T>(toBuildInput(entries));
}
