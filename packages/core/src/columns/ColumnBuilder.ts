import type { RowData } from "@tanstack/react-table";
import type { ColumnDataType, ColumnMeta, ColumnVisibility, EditSpec, TableColumnDef } from "../types/column";
import type { AnyFilterKind, FilterSpec } from "../columnFilters/filter";
import type { FilterVariant } from "../filters/operators";
import { offeredOperators } from "../filters/operators";
import { inferVariant } from "../columnFilters/deriveOperators";
import { defaultAggregationsFor } from "./read";
import { DEFAULT_OPTION_LABELS } from "./optionLabels";
import {
  cellOptionLabelsOf, cellText, formatByDataType,
  type CellRender, type CellRenderProps, type CellSpec,
} from "./cellDecor";
import { pathAccessor } from "../utils/getValue";
import { tableLocaleOf } from "../tableLocale";
import { filterKindVariant } from "../filters/kind";
import { builtinKindForVariant, cascadeKind } from "../filters/kinds";
import { cascadeTreeKind } from "../filters/kinds/cascade";
import { toSelectOptions, withAllOption } from "./options";
import {
  isCascadeOptions, isLoadedOptions,
  type AggProp, type AlignProp, type GroupProp, type CellProp, type ColumnBuilder, type ColumnDataKind, type EditProp,
  type FilterProps, type HeaderProp, type KindFilterProps, type OptionItem, type Options, type OptionValue,
  type PassThroughProps, type SizingProps,
} from "./props";
import type { ColumnCustom } from "./read";

export type { CellRender, CellRenderProps, CellSpec, ColumnBuilder };
export { formatByDataType };

/** 필터 구역에서의 표시 — `"visible"`(보임) 또는 `"hidden"`(필터 구역에서 뺌). `VisibilitySpec.filter` 의 값이다 */
export type FilterVisibility = "visible" | "hidden";

/**
 * 열의 `visibility` 칸(= `setVisibility`) — 표(`column`)와 필터 구역(`filter`)에서의 표시를 따로 정한다.
 * 부를 때마다 통째로 정하고, `column: "never"` 면 필터도 기본으로 숨는다.
 */
export interface VisibilitySpec {
  /** 표에서의 표시. `"hidden"` 은 기본 숨김(토글로 켤 수 있다), `"never"` 는 영구 숨김. 기본 `"visible"` */
  column?: ColumnVisibility;
  /**
   * 필터 구역에서의 표시. 기본 `"visible"` — 단 `column: "never"` 면 기본이 `"hidden"` 이다(고스트 필터 방지).
   * `never` 인데 필터만 남기려면 `filter: "visible"` 을 명시한다
   */
  filter?: FilterVisibility;
}

/** 열의 `edit` 에 적는 객체 — `enabled` 는 생략하면 true */
export type EditSpecInput<T extends RowData> = Omit<EditSpec<T>, "enabled"> & { enabled?: boolean };

/** 열의 `sort` 에 적는 객체 */
export interface SortSpec {
  /** 정렬 가능 여부 (기본 true) */
  enabled?: boolean;
  /** 이 컬럼으로 정렬할 때 서버에 대신 보낼 실제 필드 (가상·통합 컬럼) */
  expandsTo?: string[];
  /** 첫 클릭이 내림차순 */
  descFirst?: boolean;
}

export type { EditSpec };

/** `dataType` → 기본 필터 UI 종류 (`deriveOperators.inferVariant` 와 같은 표) */
export const inferFilterVariant = (dataType: ColumnDataType): FilterVariant =>
  inferVariant({ dataType });

/** 선택지를 얹으면 고르기가 되는 필터 종류 — 참거짓·날짜·구조 값 입력은 그대로 둔다 */
const OPTION_UPGRADES: ReadonlySet<FilterVariant> = new Set<FilterVariant>(["text", "number"]);

/**
 * 열 빌더 — 공개 타입은 `ColumnBuilder<T, V, D>`(`columns/props.ts`). 이 클래스는 패키지 밖으로 나가지 않는다.
 *
 * meta 를 통째로 쓰는 메서드는 없다. 각 메서드는 자기 슬라이스 모듈(`columns/headerMeta.ts` · `cellDecor.ts` · `editMeta.ts` ·
 * `sortMeta.ts` · `dateMeta.ts` · `options.ts` · `read.ts`)의 키만 `mergeMeta` 로 쓰고, 구조 값 열·팩의 고유 키는 그 모듈이
 * `columns/internal.ts` 의 `assignMeta` 로 쓴다. 읽는 쪽은 그 모듈의 접근자를 부른다 — `meta?.x` 를 직접 보지 않는다.
 *
 * **MUI 를 모른다.** 편집 입력·칩 같은 렌더 선언은 데이터로 남기고, 실제 컴포넌트는 렌더러 패키지가 읽어서 그린다.
 */
export class ColumnBuilderImpl<T extends RowData, V = any, D extends ColumnDataKind = ColumnDataKind>
implements ColumnBuilder<T, V, D> {
  /** 만들고 있는 정의 — 패키지 안에서만 만진다(공개 타입에는 없다) */
  column: TableColumnDef<T, V>;
  readonly key: string;
  readonly dataType: ColumnDataType;
  /** 딸린 숨김 열 — `buildColumns` 가 이 열의 앞(`leading`) · 뒤(`trailing`)에 펼친다 */
  readonly leading: Array<ColumnBuilderImpl<T, any, any>> = [];
  readonly trailing: Array<ColumnBuilderImpl<T, any, any>> = [];
  /** '전체' 항목을 선택지 앞에 붙일지 — `filter.allOption` */
  private allOption = true;

  /** `accessor: false` 면 값을 읽지 않는 열(`display`) */
  constructor(key: string, header: string, dataType: ColumnDataType = "text", options: { accessor?: boolean } = {}) {
    this.key = String(key);
    this.dataType = dataType;

    const variant = inferVariant({ dataType });
    this.column = {
      id: this.key,
      header,
      meta: { dataType },
      filter: {
        // 내장 kind 를 같이 붙인다 — 판정·직렬화·문구·codec 이 kind 경로로 간다 (dogfooding)
        kind: builtinKindForVariant(variant),
        variant,
        operators: offeredOperators(variant),
      },
    } as TableColumnDef<T, V>;

    if (options.accessor !== false) this.applyAccessor();
    this.applyDefaultCell();
  }

  /**
   * 점 표기 key 는 `accessorKey` 대신 `accessorFn` 으로 읽는다.
   * TanStack 의 깊은 `accessorKey` 접근은 중간 객체가 없으면 행마다 경고를 낸다
   * (확장 자식 행 등) — 안전 접근으로 대체해 조용히 undefined 를 돌려준다.
   *
   * 값은 **변환하지 않는다.** 필터·정렬·집계는 2층이 원값(`getValue`)으로 계산하므로
   * 셀만 다른 값(boolean 문자열, NaN→0, Date 객체)을 보면 두 경로가 어긋난다.
   * 표시 포맷은 `formatByDataType` 이 원값에서 만든다.
   */
  private applyAccessor(): void {
    const key = this.key;
    (this.column as { accessorFn?: (row: T) => unknown }).accessorFn = pathAccessor<T>(key);
  }

  private applyDefaultCell(): void {
    // 선택지가 있는 열은 데이터 종류와 상관없이 저장값이 아니라 **라벨**을 그린다 — 그룹 행·피벗 축과 같은 규칙.
    // 선택지·숫자 표기는 나중에 붙고 `load(fn)` 의 선택지는 표가 그려진 뒤에 오므로, 그릴 때 표가 쓰는 정의
    // (없으면 빌더의 지금 정의)에서 읽는다
    (this.column as { cell?: unknown }).cell = (ctx: { getValue: () => unknown; column?: { columnDef?: unknown }; table?: unknown }) =>
      cellText((ctx.column?.columnDef ?? this.column) as TableColumnDef<T, V>, ctx.getValue(), cellOptionLabelsOf(ctx), tableLocaleOf(ctx.table));

    if (this.dataType === "boolean") {
      this.setOptions([
        { label: DEFAULT_OPTION_LABELS.booleanTrue, value: "true", labelKey: "booleanTrue" },
        { label: DEFAULT_OPTION_LABELS.booleanFalse, value: "false", labelKey: "booleanFalse" },
      ] as unknown as Options<OptionValue<V>>);
    }
  }

  /**
   * meta 슬라이스 얕은 병합 — 공개 타입에 없다. 이름 붙은 메서드가 자기 슬라이스 키를 쓸 때만 부른다.
   * 구조 값 열 모듈은 `columns/internal.ts` 의 `assignMeta`.
   */
  mergeMeta(slice: Partial<ColumnMeta>): this {
    this.column.meta = { ...this.column.meta, ...slice } as ColumnMeta;
    return this;
  }

  /** meta 키를 지운다 — `setOptions` 가 앞선 선택지(목록·불러오기·단계)를 갈아 끼울 때 */
  private dropMeta(keys: ReadonlyArray<keyof ColumnMeta>): void {
    const meta = { ...this.column.meta } as Record<string, unknown>;
    for (const key of keys) delete meta[key];
    this.column.meta = meta as ColumnMeta;
  }

  /** TanStack 칸 얕은 병합 — 이름 붙은 메서드가 자기 칸(`enableSorting` · 폭 …)을 쓸 때 */
  private assignProps(props: Record<string, unknown>): void {
    // ColumnDef 는 accessorKey/accessorFn/display 세 갈래 유니온이라 스프레드가
    // 어느 갈래인지 잃는다. 빌더는 처음 갈래를 유지하므로 단언한다.
    this.column = { ...this.column, ...props } as TableColumnDef<T, V>;
  }

  /** 필터 묶음 얕은 병합 — 내부용(필터 숨김은 `setVisibility` 가 정한다) */
  private mergeFilter(patch: Record<string, unknown>): void {
    this.column.filter = { ...this.column.filter, ...patch } as unknown as TableColumnDef<T, V>["filter"];
  }

  /** 필터 구역에서 뺀다 — `display` · 합성 열의 기본값. 앱은 `setVisibility({ filter })` 로 */
  hideFilter(): this {
    this.mergeFilter({ hidden: true });
    return this;
  }

  /** 머리글 — 글자, 또는 `{ label, tooltip, def }`. 글자가 아닌 머리글은 헤더 정의 `def` 로 그린다 */
  setHeader(header: HeaderProp): this {
    if (typeof header === "string") {
      (this.column as { header?: unknown }).header = header;
      return this;
    }
    (this.column as { header?: unknown }).header = header.label;
    if (header.tooltip !== undefined) this.mergeMeta({ headerTooltip: header.tooltip });
    if (header.def !== undefined) this.mergeMeta({ header: header.def });
    return this;
  }

  /** 폭 — 준 키만 바꾼다. `size` 가 없으면 폭을 고정하지 않는다 */
  setSizing(sizing: SizingProps): this {
    const props: Record<string, unknown> = {};
    if (sizing.size !== undefined) props.size = sizing.size;
    if (sizing.minSize !== undefined) props.minSize = sizing.minSize;
    if (sizing.maxSize !== undefined) props.maxSize = sizing.maxSize;
    this.assignProps(props);
    return this;
  }

  /**
   * 표시 — 표(`column`)와 필터 구역(`filter`)을 따로 말한다. 부를 때마다 **통째로** 정한다.
   *
   * - `column: "hidden"` 기본 숨김. 사용자 토글·프리셋으로 다시 켤 수 있다
   * - `column: "never"` 영구 숨김 — 토글·프리셋으로도 안 살아나고 정렬·그룹·집계 후보에서도 빠진다. 필터도 **기본으로** 꺼진다.
   * - `column: "never", filter: "visible"` 표에는 없고 필터만 남는 열 (통합 열이 대신 보여 주는 값을 필터로만)
   * - `filter: "hidden"` 필터 구역에서만 뺀다 (표에는 그대로)
   */
  setVisibility(spec: VisibilitySpec): this {
    const column = spec.column ?? "visible";
    // never 의 filter 기본값은 hidden(고스트 필터 방지). 명시한 filter 는 존중한다 — "표에는 없고 필터만" 이 그 길이다
    const filter = spec.filter ?? (column === "never" ? "hidden" : "visible");
    // 정의 시점에 확정 — 읽는 쪽은 columns/read.ts 접근자로 그대로 읽는다
    this.mergeMeta({ visibility: column });
    this.mergeFilter({ hidden: filter === "hidden" });
    return this;
  }

  /**
   * 필터 — 준 키만 바꾼다.
   *
   * - `kind`: 필터 kind 객체(`defineFilterKind`). 연산자·기본값·문구·codec 을 kind 가 정하고 타입도 그 kind 로 좁혀진다.
   *   연산자 후보는 `operators` > kind 의 `offered` > 전체, variant 는 `variant` > kind 의 힌트
   * - `variant`: 입력 UI 종류. 지금과 다른 종류로 바꾸면 내장 kind 와 연산자 후보(`operators` 가 없으면 그 종류의 기본)도 함께 갈아끼운다
   * - `allOption`: 선택지 앞의 '전체' 항목(기본 true) — 선택지가 먼저 왔어도 나중에 왔어도 붙는다
   * - `dateMode`: 날짜 범위 입력 방식(`meta.dateFilterMode`) — 날짜 열만
   * - 그 밖(`operators · defaultOperator · defaultValue · layout · applyOnChange · debounceMs · allowEmpty · render`): 얕은 병합
   */
  setFilter<K extends AnyFilterKind>(spec: KindFilterProps<K, D>): this;
  setFilter(spec: FilterProps<D> & { kind?: undefined }): this;
  setFilter(spec: FilterProps<D> | KindFilterProps<AnyFilterKind, D>): this {
    const { allOption, dateMode, kind, variant, ...rest } =
      spec as FilterProps<"date"> & { kind?: AnyFilterKind; variant?: FilterVariant };
    const current = this.column.filter as (FilterSpec<any> & { kind?: AnyFilterKind; variant?: FilterVariant }) | undefined;
    if (kind) {
      this.column.filter = {
        ...current, ...rest, kind,
        variant: variant ?? filterKindVariant(kind),
        operators: rest.operators ?? kind.offered ?? kind.operatorNames,
        // 후보를 kind 에서 채웠으면 기본 연산자도 kind 의 것 — 손으로 쓴 `{ filter: { kind } }` 와 같게
        // (안 넘기면 후보를 명시한 것으로 읽혀 `offered` 의 첫째가 기본이 된다)
        ...(rest.operators === undefined && rest.defaultOperator === undefined && kind.defaultOperator !== undefined
          ? { defaultOperator: kind.defaultOperator }
          : {}),
      } as unknown as TableColumnDef<T, V>["filter"];
    } else if (variant && variant !== current?.variant) {
      // 종류가 바뀌면 내장 kind 와 후보도 그 종류의 것으로 (`custom` 은 kind 없음)
      this.column.filter = {
        ...current, ...rest, kind: builtinKindForVariant(variant), variant,
        operators: rest.operators ?? offeredOperators(variant),
      } as unknown as TableColumnDef<T, V>["filter"];
    } else if (variant || Object.keys(rest).length > 0) {
      this.column.filter = { ...current, ...rest, ...(variant ? { variant } : {}) } as unknown as TableColumnDef<T, V>["filter"];
    }
    if (allOption !== undefined && allOption !== this.allOption) {
      this.allOption = allOption;
      const meta = this.column.meta;
      if (meta?.selectOptions) this.mergeMeta({ selectOptions: withAllOption(meta.selectOptions, allOption) });
      if (meta?.optionsLoad) this.mergeMeta({ optionsAll: allOption });
    }
    if (dateMode !== undefined) this.mergeMeta({ dateFilterMode: dateMode });
    return this;
  }

  /**
   * 선택지 — 목록, `load(fn)`, `cascade({ levels | dependsOn, items })`. 앞선 선택지를 **통째로** 바꾼다.
   *
   * 필터 입력을 고르기로(글자·숫자 열), 칸에 값 대신 라벨을, 편집을 고르기로 바꾼다. 값은 글자로 저장된다
   * (필터 값·요청·공유 링크가 글자로 싣는다). '전체' 항목은 `filter.allOption` 대로 앞에 붙는다.
   */
  setOptions(options: Options<OptionValue<V>>): this {
    this.dropMeta(["selectOptions", "optionsLoad", "optionsAll", "cascadeFilterLevels", "dependentFilter"]);
    const opts = options as Options<unknown>;
    let source: ReadonlyArray<OptionItem<unknown>> | Options<unknown>;

    if (isCascadeOptions(opts)) {
      source = opts.items as Options<unknown>;
      if (opts.levels) {
        // 한 열이 단계 필드마다 필터를 건다 — 요청에는 단계 필드마다 `inArray` 가 실린다
        // 나무 입력은 경로 값을 단계 필드별로 나눠 싣는 kind 를 열마다 만든다 — 부정 연산자는 단계 AND 로 뜻이 서지 않아 없다
        this.setFilter((opts.tree
          ? { kind: cascadeTreeKind(opts.levels), variant: "multiSelect", operators: ["inArray"] }
          : { kind: cascadeKind, variant: "select", operators: ["inArray", "notInArray"] }) as unknown as KindFilterProps<AnyFilterKind, D>);
        this.mergeMeta({
          cascadeFilterLevels: opts.levels.map((key) => ({ key, operator: "inArray", operatorOptions: ["inArray", "notInArray"] })),
        });
        this.setSort({ expandsTo: [...opts.levels] });
      } else {
        this.mergeMeta({ dependentFilter: { dependsOn: opts.dependsOn!, items: opts.items } });
      }
    } else {
      source = opts;
    }

    if (isLoadedOptions(source as Options<unknown>)) {
      this.mergeMeta({ optionsLoad: source as never, optionsAll: this.allOption });
    } else {
      this.mergeMeta({ selectOptions: withAllOption(toSelectOptions(source as ReadonlyArray<OptionItem<unknown>>), this.allOption) });
    }
    // 라벨과 저장값이 다른데 자유 입력이면 화면의 라벨을 쳐서 조용히 0건이 된다 — 고르기로 올린다
    const variant = (this.column.filter as { variant?: FilterVariant } | undefined)?.variant;
    if (variant && OPTION_UPGRADES.has(variant)) this.setFilter({ variant: "select" } as FilterProps<D> & { kind?: undefined });
    return this;
  }

  /**
   * 앱의 칸 — `meta.custom` 에 얕게 병합한다(여러 번 부르면 합쳐진다). 라이브러리는 읽지 않는다.
   * 타입은 앱이 `ColumnCustom` 에 한 번 선언하고, 읽기는 `customOf(column)`(`columns/read.ts`).
   */
  setCustom(custom: ColumnCustom): this {
    return this.mergeMeta({ custom: { ...((this.column.meta?.custom ?? {}) as object), ...custom } });
  }

  /** 정렬 — 가능 여부·서버 대체 필드·첫 클릭 방향. `false` 는 정렬 불가 */
  setSort(spec: boolean | SortSpec): this {
    const resolved: SortSpec = typeof spec === "boolean" ? { enabled: spec } : spec;
    if (resolved.enabled !== undefined) this.assignProps({ enableSorting: resolved.enabled });
    if (resolved.descFirst !== undefined) this.assignProps({ sortDescFirst: resolved.descFirst });
    if (resolved.expandsTo !== undefined) this.mergeMeta({ sortExpandsTo: resolved.expandsTo });
    return this;
  }

  /**
   * 그룹 기준으로 쓸 수 있는가 (헤더 메뉴·그룹핑 바 후보·머리 끌기). **기본 꺼짐** — 묶을 열만 `setGroup(true)`.
   * dataType 으로 추측하지 않는다. 집계 함수는 `setAgg`
   */
  setGroup(spec: GroupProp): this {
    this.assignProps({ enableGrouping: spec !== false });
    // `{ transform }` 은 날짜 · 숫자처럼 이어진 값을 구간으로 묶는 기본 단위다 (`grouping/transforms`)
    if (typeof spec === "object") {
      if (spec.transform !== undefined) this.mergeMeta({ groupTransform: spec.transform });
      if (spec.transforms) this.mergeMeta({ groupTransforms: [...spec.transforms] });
      if (spec.cascade) this.mergeMeta({ groupCascade: spec.cascade });
    }
    return this;
  }

  /**
   * 집계 — `true` 는 켜고(앞서 준 함수 목록이 있으면 그대로, 없으면 숫자 `sum` · 그 밖 `count_distinct`),
   * `false` 는 "집계 대상 아님", `{ aggregations }` 는 그 함수들로 켠다. 읽기는 `aggregationOf(column)`.
   */
  setAgg(spec: AggProp): this {
    if (spec === false) return this.mergeMeta({ enableAgg: false });
    const given = spec === true ? undefined : spec.aggregations;
    return this.mergeMeta({
      enableAgg: true,
      aggregations: given ?? this.column.meta?.aggregations ?? defaultAggregationsFor(this.dataType),
    });
  }

  /** 정렬 — 글자면 칸 정렬, `{ cell, header }` 면 준 것만. 표 기본은 `cellAlign`(center) */
  setAlign(spec: AlignProp): this {
    if (typeof spec === "string") return this.mergeMeta({ align: spec });
    return this.mergeMeta({
      ...(spec.cell !== undefined ? { align: spec.cell } : {}),
      ...(spec.header !== undefined ? { headerAlign: spec.header } : {}),
    });
  }

  /** TanStack 셀 컨텍스트 → 순수 값 props. `renderedValue` 는 라벨과 포맷을 거친 글자 */
  private toCellProps(ctx: any): CellRenderProps<T, V> {
    const value = ctx.getValue() as V;
    return {
      value,
      row: ctx.row.original as T,
      rowIndex: ctx.row.index as number,
      columnId: this.key,
      renderedValue: cellText(ctx.column?.columnDef ?? this.column, value, cellOptionLabelsOf(ctx), tableLocaleOf(ctx.table)),
    };
  }

  /**
   * 셀 — 칸이 보이는 법을 모두 여기 하나로(`demo-site/docs/cell-definition.md`). 함수만 주면 렌더러(`value` 는 셀 값 타입 `V`),
   * 객체면 `{ render, format, chip, placeholder, ellipsis, link, tooltip }` 가운데 준 키만 바꾼다(`format` 은 키마다 병합,
   * 숫자 열만). 읽기는 `cellDecorOf(column)` · `numberFormatOf(column)` · `linkOf(column)`.
   */
  setCell(spec: CellProp<T, V, D>): this {
    const { render, format, chip, placeholder, ellipsis, link, tooltip } =
      typeof spec === "function" ? { render: spec } as CellSpec<T, V> : spec as CellSpec<T, V>;
    if (render) (this.column as { cell?: unknown }).cell = (ctx: any) => render(this.toCellProps(ctx));
    if (format !== undefined) this.mergeMeta({ format: { ...this.column.meta?.format, ...format } });
    if (chip !== undefined) this.mergeMeta({ chip });
    if (placeholder !== undefined) this.mergeMeta({ placeholder });
    if (ellipsis !== undefined) this.mergeMeta({ ellipsis });
    if (link !== undefined) {
      this.mergeMeta({ link: { to: link.to as (props: unknown) => string, ...(link.external ? { external: true } : {}) } });
    }
    if (tooltip !== undefined) this.mergeMeta({ tooltip: tooltip as ColumnMeta["tooltip"] });
    return this;
  }

  /**
   * 편집 — 선언만 남기고 입력 컴포넌트는 렌더러가 그린다 (읽기는 `editOf(column)`, 입력 종류는 `editKindOf(column)`).
   * `true`/`false` 는 켜고 끔, 객체는 준 키만 바꾼다 — 두 번 부르면 앞의 것과 병합한다(`setEdit({ enabled: false })` 가
   * `onCommit` 을 지우지 않는다). 객체에서 `enabled` 를 빼면 켠다.
   * 입력 종류를 주지 않으면 그릴 때 데이터 종류와 선택지에서 고른다(선택지 → 고르기, 숫자 · 날짜 · 참거짓 → 그 입력, 그 밖 → 글자).
   */
  setEdit(spec: EditProp<T>): this {
    const current = this.column.meta?.edit as EditSpec<T> | undefined;
    const patch = typeof spec === "boolean" ? { enabled: spec } : { ...spec, enabled: spec.enabled ?? true };
    return this.mergeMeta({ edit: { ...current, ...patch } as ColumnMeta["edit"] });
  }

  /**
   * 이름 붙은 메서드가 없는 TanStack 칸(`footer` · `accessorFn` · `enableHiding` · `enablePinning` …)을 그대로 넘기는 길.
   * `meta` 와 메서드가 맡는 칸은 타입이 막는다.
   */
  setProps(props: PassThroughProps<T>): this {
    this.assignProps(props as Record<string, unknown>);
    return this;
  }

  build(): TableColumnDef<T, V> {
    return this.column;
  }

  /** 이 열과 딸린 숨김 열 — 지금 순서대로(앞 · 이 열 · 뒤) */
  expand(): Array<TableColumnDef<T, any>> {
    return [...this.leading.map((b) => b.build()), this.build(), ...this.trailing.map((b) => b.build())];
  }
}

/** 패키지가 만든 빌더인가 */
export function isColumnBuilder(value: unknown): value is ColumnBuilderImpl<any, any, any> {
  return value instanceof ColumnBuilderImpl;
}

/**
 * 컬럼 그룹(다단 헤더) 선언 — `columns` 안에 **빌더를 그대로** 넣을 수 있다.
 *
 * TanStack `GroupColumnDef` 의 `columns` 는 `ColumnDef[]` 라 빌더를 넣으면 타입이 막는다.
 * 소비 앱이 자기 헬퍼로 만든 빌더를 그룹 안에 그대로 쓰도록 이 입력 모양을 따로 둔다 —
 * `buildColumns` 가 재귀로 `build()` 한다.
 */
export interface ColumnGroupInput<T extends RowData> {
  /** 묶음 머리글 내용 또는 렌더러. */
  header: TableColumnDef<T, any>["header"];
  /** 묶음 열 ID. 생략하면 문자열 머리글을 사용한다. */
  id?: string;
  /** 이 묶음에 속할 하위 열·열 빌더 목록. */
  columns: BuildColumnsInput<T>;
  /** 그 밖의 TanStack 그룹 옵션(`footer` 등) 통과구 */
  [key: string]: unknown;
}

/** `buildColumns` 가 받는 배열 — 열 빌더, 이미 만든 열 정의, 빌더를 담은 컬럼 그룹(`ColumnGroupInput`)을 섞어 넣는다. */
export type BuildColumnsInput<T extends RowData> = Array<
  ColumnBuilder<T, any, any> | TableColumnDef<T, any> | ColumnGroupInput<T>
>;

/** 중첩 `columns` 가 있으면 그 안까지 build 한다 — 없으면 **입력 그대로**(참조 동일) */
function buildNested<T extends RowData>(entry: TableColumnDef<T, any> | ColumnGroupInput<T>): TableColumnDef<T, any> {
  const nested = (entry as { columns?: unknown }).columns;
  if (!Array.isArray(nested) || nested.length === 0) return entry as TableColumnDef<T, any>;
  return { ...entry, columns: buildColumns<T>(nested as BuildColumnsInput<T>) } as TableColumnDef<T, any>;
}

/**
 * 빌더 배열을 컬럼 정의 배열로. 딸린 숨김 열(합성의 집계 열)은 지금 순서대로 펼친다 —
 * 열 순서가 요청의 `aggregation` 순서와 표 기억에 남는 순서를 정한다. 중첩 `columns`(다단 헤더) 안의 빌더도 build 한다.
 *
 * @see demo-site/docs/column-definition.md
 */
export function buildColumns<T extends RowData>(
  builders: BuildColumnsInput<T>,
): Array<TableColumnDef<T, any>> {
  const result: Array<TableColumnDef<T, any>> = [];
  for (const entry of builders) {
    if (isColumnBuilder(entry)) result.push(...(entry.expand() as Array<TableColumnDef<T, any>>));
    else if (typeof (entry as { build?: unknown }).build === "function") result.push((entry as ColumnBuilder<T>).build());
    else result.push(buildNested<T>(entry as TableColumnDef<T, any> | ColumnGroupInput<T>));
  }
  return result;
}

