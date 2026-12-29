'use client';
import { sanitizePivotAnalysis } from "../../../../core/src/pivot/analysis";
import { reorderList } from "./useGroupingBar";
import { useRef } from "react";
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../../../../core/src/types/column";
import { columnValueKind, flattenColumnDefs, groupTransformOptionsOf } from "../../../../core/src/columns/read";
import { columnKey } from "../../../../core/src/filters/deriveOperators";
import { contractAggOf, valueKeyOf } from "../../../../core/src/pivot/axes";
import {
  AGG_FUNCS_BY_TYPE, type HavingOperator, type PivotAggFunc, type PivotColumnSpec, type PivotDisplay, type PivotHaving, type PivotSpec, type PivotValueSpec,
} from "../../../../core/src/pivot/runClientPivot";
import { TRANSFORMS_BY_TYPE, type ColumnTransform } from "../../../../core/src/pivot/transforms";
import { bundleOf } from "../../../../core/src/options/instance";
import type { KokoTableInstance } from "../../../../core/src/options/types";
import { useTableLabels } from "../provider";
import type { AggFnKey } from "../../../../core/src/grouping/aggregate";

/** 피벗 필드의 값 종류 — 집계 함수 · 축 변환 선택지를 이것으로 고른다(`AGG_FUNCS_BY_TYPE` · `TRANSFORMS_BY_TYPE`). */
export type PivotFieldType = "text" | "number" | "date" | "datetime" | "boolean" | "enum";

/** 피벗 설정에서 고를 거리 하나 — 원본 필드(`id` = `PivotColumnSpec.source`)와 이름, 값 종류. */
export interface PivotField {
  /** 원본 필드 경로 — 축 · 값 명세의 `source` */
  id: string;
  /** 화면에 보일 이름 */
  label: string;
  /** 값의 종류 — 고를 수 있는 집계와 변환을 정한다. */
  type: PivotFieldType;
  /** 축의 표시 후보와 원본 식별자에 대응하는 속성. */
  display?: PivotDisplay;
  /** 값의 숫자 서식 후보. 실제 선택은 값마다 format에 저장한다. */
  numberFormats?: readonly { label: string; format: NonNullable<PivotValueSpec["format"]> }[];
  /** 행 · 열 축에 둘 수 있는가.
   * @default true
   */
  axis?: boolean;
  /** 값(집계)으로 쓸 수 있는가.
   * @default true
   */
  value?: boolean;
  /** 이 필드에 허용할 집계 — 없으면 값 종류의 기본(날짜는 최솟값 · 최댓값 제외) */
  aggs?: ReadonlyArray<Lowercase<PivotAggFunc>>;
  /** 이 필드에 허용할 축 변환(`"none"` 포함) — 없으면 날짜는 날짜 단위 모두, 그 외는 `"none"`(원래 값)뿐. 숫자 단위는 적은 것만 고를 수 있다 */
  transforms?: readonly ColumnTransform[];
}

/** 피벗 축 — 행(`axes[0]`) · 열(`axes[1]`). `PivotState` 의 깊이 · 경로와 같은 이름이다. */
export type PivotAxisName = "rows" | "columns";

/** `usePivotConfig` 의 옵션 */
export interface UsePivotConfigOptions<T extends RowData = unknown> {
  /** 지금 명세 — 훅은 상태를 들지 않는다(바꾼 명세는 `onChange` 로) */
  spec: PivotSpec;
  /** 바꾼 명세를 받는다. */
  onChange: (spec: PivotSpec) => void;
  /** 고를 거리를 만들 표 — 열 정의에서 필드를 뽑는다. `fields` 를 주면 그것이 이긴다 */
  table?: KokoTableInstance<T>;
  /** 고를 거리를 만들 열 정의 — `table` 없이 쓸 때 */
  columns?: TableColumnDefs<T>;
  /** 고를 거리를 직접 — 표에 없는 원본(조인 필드)을 쓰거나 고를 열을 줄일 때 */
  fields?: readonly PivotField[];
  /** `reset()` 의 목적지 — 없으면 처음 받은 `spec` */
  initialSpec?: PivotSpec;
}

/** 선택지 하나 */
export interface PivotConfigOption<V extends string = string> {
  /** 고르면 넘길 값. */
  value: V;
  /** 화면에 보일 이름. */
  label: string;
  /** 다른 항목이 이미 써서 고를 수 없음 */
  disabled?: boolean;
}

/** 축의 한 단계 — 화면이 그릴 값과 선택지 */
export interface PivotAxisItem {
  /** 목록 안의 키 — 필드와 변환 */
  key: string;
  /** 이 단계의 명세(필드 · 변환 · 거르기). */
  spec: PivotColumnSpec;
  /** 고른 필드. 목록에 없는 필드면 `undefined`. */
  field: PivotField | undefined;
  /** "주문일(연-월)" */
  label: string;
  /** 고를 수 있는 필드(같은 필드 · 같은 변환이 이미 있으면 막힘) */
  fieldOptions: PivotConfigOption[];
  /** 고를 수 있는 변환 — 변환이 없는 필드는 `"none"` 하나 */
  transformOptions: PivotConfigOption<ColumnTransform>[];
}

/** 값 하나 — 화면이 그릴 값과 선택지 */
export interface PivotValueItem {
  /** 값 키(`amount_SUM`) — 결과의 `valueKeys` 와 같다 */
  key: string;
  /** 이 값의 명세(필드 · 집계 · 형식). */
  spec: PivotValueSpec;
  /** 고른 필드. 목록에 없는 필드면 `undefined`. */
  field: PivotField | undefined;
  /** "금액 합계" */
  label: string;
  /** 고를 수 있는 필드. */
  fieldOptions: PivotConfigOption[];
  /** 이 필드에 쓸 수 있는 집계. */
  aggOptions: PivotConfigOption<Lowercase<PivotAggFunc>>[];
}

/** 집계 조건 하나 */
export interface PivotHavingItem {
  /** 집계 조건의 명세. */
  spec: PivotHaving;
  /** 비교할 값의 키 */
  valueKey: string;
  /** 조건을 걸 수 있는 값. */
  valueOptions: PivotConfigOption[];
  /** 고를 수 있는 비교 연산자. */
  operatorOptions: PivotConfigOption<HavingOperator>[];
}

/** `usePivotConfig` 의 결과 — 그릴 목록과 바꾸는 함수 */
export interface UsePivotConfigReturn {
  /** 지금 명세. */
  spec: PivotSpec;
  /** 고를 수 있는 필드 전부. */
  fields: readonly PivotField[];
  /** 필드를 id 로 찾는다. */
  field(id: string): PivotField | undefined;
  /** 필드 이름 — 없으면 id */
  fieldLabel(id: string): string;
  /** 행 축의 단계 — 위에서 아래로. */
  rows: PivotAxisItem[];
  /** 열 축의 단계 — 위에서 아래로. */
  columns: PivotAxisItem[];
  /** 집계 값 목록. */
  values: PivotValueItem[];
  /** 집계 조건 목록. */
  having: PivotHavingItem[];
  /** 축에 더 넣을 거리가 있는가 */
  canAdd(axis: PivotAxisName): boolean;
  /** 축에서 뺄 수 있는가 — 빈 축은 전체로 센다 */
  canRemove(axis: PivotAxisName): boolean;
  /** 축에 더 놓을 수 있는 필드 — 두 축을 통틀어 아직 남은 것 */
  addOptions: PivotConfigOption[];
  /** `source` 를 주지 않으면 아직 안 쓴 필드부터 고른다 */
  add(axis: PivotAxisName, source?: string): void;
  /** 축에서 단계 하나를 뺀다. */
  remove(axis: PivotAxisName, index: number): void;
  /** 축 안에서 단계의 순서를 바꾼다. */
  move(axis: PivotAxisName, from: number, to: number): void;
  /** 단계의 필드를 바꾼다. */
  setField(axis: PivotAxisName, index: number, source: string): void;
  /** 단계의 표시 형식만 바꾼다. `undefined`면 필드 기본값으로 돌아간다. */
  setAxisDisplay(axis: PivotAxisName, index: number, display: PivotColumnSpec["display"]): void;
  /** 단계의 값 거르기를 바꾼다. `undefined` 면 지운다. */
  setAxisFilter(axis: PivotAxisName, index: number, filter: PivotColumnSpec["filter"]): void;
  /** `moveField` 로 그 구역에 놓을 수 있는가 — 마지막 값, 계산 값, 이미 쓴 필드는 옮기지 못한다 */
  canMoveField(from: PivotAxisName | "values", index: number, to: PivotAxisName | "values"): boolean;
  /** 행 · 열 · 값 사이로 옮긴다. `position` 이 없으면 맨 뒤. */
  moveField(from: PivotAxisName | "values", index: number, to: PivotAxisName | "values", position?: number): void;
  /** 단계의 변환을 바꾼다(날짜의 연 · 월, 숫자의 구간 …). */
  setTransform(axis: PivotAxisName, index: number, transform: ColumnTransform): void;
  /** 행과 열을 맞바꾼다(깊이도 함께) */
  swap(): void;
  /** 값을 더 넣을 거리가 있는가. */
  canAddValue: boolean;
  /** 값은 하나는 남는다 */
  canRemoveValue: boolean;
  /** 값으로 더할 수 있는 필드 */
  addValueOptions: PivotConfigOption[];
  /** `source` 를 주지 않으면 숫자 필드의 합계부터 고른다 */
  addValue(source?: string): void;
  /** 두 값으로 계산하는 비율 값을 더한다. */
  addRatio(): void;
  /** 비율 값의 분자 · 분모 · 기준을 바꾼다. */
  setRatio(index: number, patch: Partial<NonNullable<PivotValueSpec["ratio"]>>): void;
  /** 값 하나를 뺀다. */
  removeValue(index: number): void;
  /** 값의 순서를 바꾼다. */
  moveValue(from: number, to: number): void;
  /** 값이 집계할 필드를 바꾼다. */
  setValueField(index: number, source: string): void;
  /** 행 정렬을 바꾼다. `undefined` 면 푼다. */
  setRowSort(sort: PivotSpec["rowSort"]): void;
  /** 맨 위 단계에서 남길 행 수를 정한다. `undefined` 면 모두 남긴다. */
  setTopN(limit: PivotSpec["topN"]): void;
  /** 값의 단위 · 소수 자리 · 백분율 표시를 바꾼다. */
  setFormat(index: number, format: PivotValueSpec["format"]): void;
  /** 값 보기 방식을 바꾼다. */
  setShowAs(index: number, mode: NonNullable<PivotValueSpec["showAs"]>): void;
  /** 값의 집계 함수를 바꾼다. */
  setValueAgg(index: number, agg: PivotAggFunc): void;
  /** `valueKey` 를 주지 않으면 첫 값에 건다 */
  addHaving(valueKey?: string): void;
  /** 집계 조건 하나를 지운다. */
  removeHaving(index: number): void;
  /** 집계 조건의 연산자 · 숫자 · 값을 바꾼다. */
  setHaving(index: number, patch: Partial<Pick<PivotHaving, "operator" | "value">> & { valueKey?: string }): void;
  /** 처음 명세(`initialSpec`)로 */
  reset(): void;
  /** 지금 명세가 처음 명세와 같은가 */
  pristine: boolean;
}

const AXIS_INDEX: Record<PivotAxisName, 0 | 1> = { rows: 0, columns: 1 };
const HAVING_OPERATORS: readonly HavingOperator[] = ["gte", "gt", "lte", "lt", "eq", "ne"];

/** 열 정의의 값 종류 → 피벗 필드 종류 */
function fieldTypeOf(kind: string): PivotFieldType {
  return kind === "number" || kind === "date" || kind === "datetime" || kind === "boolean" || kind === "enum" ? kind : "text";
}

/**
 * 표의 열 정의 → 피벗 필드. 값을 읽는 열(접근자가 있는 열)만 — 선택 · 행 번호 같은 표시 열은 뺀다.
 * 숫자 열이 `group` 에 적은 단위는 피벗에서도 고를 수 있다. 직접 정한 간격(`range:5000`)은 피벗에 없는 단위라 뺀다.
 * @param columns - 표의 열 정의.
 */
export function pivotFieldsFromColumns<T extends RowData>(columns: TableColumnDefs<T>): PivotField[] {
  const out: PivotField[] = [];
  for (const column of flattenColumnDefs(columns)) {
    const c = column as { accessorKey?: unknown; accessorFn?: unknown; header?: unknown; filterLabel?: unknown };
    if (c.accessorKey == null && typeof c.accessorFn !== "function") continue;
    const id = columnKey(column);
    if (!id) continue;
    const header = c.filterLabel ?? c.header;
    const label = typeof header === "string" ? header
      : header && typeof (header as { label?: unknown }).label === "string" ? (header as { label: string }).label : id;
    const type = fieldTypeOf(columnValueKind(column));
    const declared: readonly string[] = type === "number" ? groupTransformOptionsOf(column) : [];
    const units = TRANSFORMS_BY_TYPE.number!.filter((t) => declared.includes(t));
    out.push({ id, label, type, ...(units.length > 0 && { transforms: ["none", ...units] }) });
  }
  return out;
}

/** 필드에 허용할 집계 — 날짜의 최솟값 · 최댓값은 숫자로 견줄 수 없어(차트 · 집계 조건) 뺀다
 * @param field - 피벗 필드.
 */
export function pivotAggOptions(field: PivotField): Array<Lowercase<PivotAggFunc>> {
  if (field.aggs) return [...field.aggs];
  const base = AGG_FUNCS_BY_TYPE[field.type] ?? AGG_FUNCS_BY_TYPE.other!;
  return field.type === "date" || field.type === "datetime" ? base.filter((agg) => agg !== "min" && agg !== "max") : [...base];
}

/** 필드에 허용할 축 변환 — 적은 것이 없으면 날짜 · 시각은 날짜 단위(`date` 가 하루라 `"none"` 은 없다), 그 외는 `"none"` 뿐
 * @param field - 피벗 필드.
 */
export function pivotTransformOptions(field: PivotField): ColumnTransform[] {
  if (field.transforms) return [...field.transforms];
  return field.type === "date" || field.type === "datetime" ? [...TRANSFORMS_BY_TYPE[field.type]!] : ["none"];
}

/** 새로 축에 놓을 때의 변환 — 날짜는 해를 담은 달(연-월), 그 외는 원래 값 */
function defaultTransform(field: PivotField, taken: ReadonlySet<string>): ColumnTransform | undefined {
  const options = pivotTransformOptions(field);
  const preferred: ColumnTransform[] = field.type === "date" || field.type === "datetime"
    ? ["year_month", "year", "year_quarter", "month", "quarter", ...options] : options;
  return preferred.find((t) => options.includes(t) && !taken.has(axisId({ source: field.id, transform: t })));
}

/** 축 단계의 정체 — (필드, 변환). 별칭은 보지 않는다(같은 필드 · 같은 변환을 이름만 달리 두 번 두지 않게) */
const axisId = (spec: Pick<PivotColumnSpec, "source" | "transform">) => `${spec.source}\u0000${spec.transform ?? "none"}`;

const cleanTransform = (spec: PivotColumnSpec): PivotColumnSpec =>
  spec.transform && spec.transform !== "none" ? { source: spec.source, transform: spec.transform } : { source: spec.source };

const sameAgg = (a: PivotAggFunc, b: PivotAggFunc) => contractAggOf(a) === contractAggOf(b);

/** 명세 비교용 글 — 축 · 값 · 조건 · 깊이 · 상한 */
export function pivotSpecKey(spec: PivotSpec): string {
  return JSON.stringify([
    spec.axes.map((axis) => axis.map((s) => [s.source, s.transform ?? "none", s.alias ?? null, s.hierarchy !== false, s.filter ?? null, s.display?.id, s.display?.template])),
    spec.values.map((v) => [v.source, contractAggOf(v.agg), v.alias ?? null, v.showAs ?? "value", v.ratio ?? null, v.format?.unit, v.format?.currency, v.format?.decimals, v.format?.percent, v.format?.scale]),
    (spec.having ?? []).map((h) => [h.source, contractAggOf(h.agg), h.operator, h.value, h.valueKey ?? null]),
    spec.rowSort ?? null, spec.topN ?? null,
    spec.prioritySort ?? [], spec.valueFilters ?? [], spec.compare ?? null, spec.columnOrder ?? [],
    spec.depth ?? null, spec.path ?? null, spec.maxPivotValues ?? null,
  ]);
}

/**
 * 피벗 설정 — 표의 열(또는 `fields`)에서 고를 거리를 만들고, 행 · 열 · 값 · 집계 조건을 바꾼다. 상태는 들지 않는다.
 *
 * 규칙: 축은 비울 수 있고 값 하나는 남는다. 같은 필드를 다른 변환으로 두 번 둘 수 있다(주문일(연도) › 주문일(월)) —
 * 같은 필드 · 같은 변환은 두 축을 통틀어 한 번. 값은 (필드, 집계)마다 하나이고, 값을 빼면 그 값의 집계 조건도 빠진다.
 * 축을 바꾸면 들어간 갈래(`path`)와 깊이는 지운다(맞바꾸기는 깊이도 맞바꾼다).
 *
 * ```tsx
 * const config = usePivotConfig({ table, spec, onChange: setSpec });
 * config.rows.map((item, i) => <select value={item.spec.source} onChange={(e) => config.setField("rows", i, e.target.value)} />);
 * ```
 */
export function usePivotConfig<T extends RowData>(options: UsePivotConfigOptions<T>): UsePivotConfigReturn {
  const { spec, table, columns, fields: given } = options;
  const onChange = (next: PivotSpec) => options.onChange(next.compare || next.prioritySort || next.valueFilters || next.columnOrder
    ? sanitizePivotAnalysis(next) : next);
  const labels = useTableLabels();
  const ui = labels.ui;
  const first = useRef(options.initialSpec ?? spec);
  const initial = options.initialSpec ?? first.current;
  const fields: readonly PivotField[] = given
    ?? pivotFieldsFromColumns((columns ?? (table ? bundleOf(table).definition.columns : [])) as TableColumnDefs<T>);
  const byId = new Map(fields.map((f) => [f.id, f]));
  const fieldLabel = (id: string) => byId.get(id)?.label ?? id;
  const aggName = (agg: PivotAggFunc) => labels.aggregations[agg.toLowerCase() as AggFnKey] ?? agg;
  const transformName = (t: ColumnTransform) => ui.pivotTransformNames[t] ?? t;
  const baseLabel = (v: PivotValueSpec) => `${fieldLabel(v.source)} ${aggName(v.agg)}`;
  const valueLabel = (v: PivotValueSpec) => {
    if (!v.ratio) return baseLabel(v);
    if (!/^ratio_\d+$/.test(valueKeyOf(v))) return valueKeyOf(v);
    const label = (key: string) => {
      const item = base.find(b => valueKeyOf(b) === key);
      return item ? baseLabel(item) : key;
    };
    return `${label(v.ratio.numerator)} ÷ ${label(v.ratio.denominator)} · ${ui.pivotRatioScopes[v.ratio.scope]}`;
  };

  const axes = spec.axes;
  const allAxis = [...axes[0], ...axes[1]];
  const axisKeys = (except?: PivotColumnSpec) => new Set(allAxis.filter((s) => s !== except).map(axisId));

  // 축을 바꾼 명세 — 들어간 갈래 · 깊이는 이전 축의 것이라 지운다
  const clearColumn = (next: PivotSpec) => {
    const { rowSort, topN } = next;
    delete next.columnOrder;
    if (next.prioritySort) next.prioritySort = next.prioritySort.filter(s => !s.column);
    if (next.valueFilters) next.valueFilters = next.valueFilters.filter(h => !h.column);
    if (rowSort && (rowSort.leafKey !== undefined || rowSort.column)) {
      const { leafKey: _key, column: _column, ...sort } = rowSort;
      next.rowSort = sort;
    }
    if (topN && (topN.leafKey !== undefined || topN.column)) {
      const { leafKey: _key, column: _column, ...limit } = topN;
      next.topN = limit;
    }
    return next;
  };
  const commitAxes = (next: PivotSpec["axes"]) => {
    const { path: _path, depth: _depth, ...rest } = spec;
    const updated = { ...rest, axes: next };
    onChange(next[1] === axes[1] ? updated : clearColumn(updated));
  };
  const withAxis = (axis: PivotAxisName, list: PivotColumnSpec[]): PivotSpec["axes"] =>
    AXIS_INDEX[axis] === 0 ? [list, axes[1]] : [axes[0], list];

  const axisItems = (axis: PivotAxisName): PivotAxisItem[] => axes[AXIS_INDEX[axis]].map((s) => {
    const field = byId.get(s.source);
    const others = axisKeys(s);
    const transform = s.transform ?? "none";
    const transforms = field ? pivotTransformOptions(field) : [transform];
    return {
      key: axisId(s),
      spec: s,
      field,
      label: transform === "none" ? fieldLabel(s.source) : `${fieldLabel(s.source)}(${transformName(transform)})`,
      fieldOptions: [
        ...(field ? [] : [{ value: s.source, label: s.source }]),
        ...fields.filter((f) => f.axis !== false).map((f) => ({
          value: f.id, label: f.label,
          disabled: f.id !== s.source && defaultTransform(f, others) === undefined,
        })),
      ],
      transformOptions: (transforms.includes(transform) ? transforms : [transform, ...transforms]).map((t) => ({
        value: t, label: transformName(t), disabled: t !== transform && others.has(axisId({ source: s.source, transform: t })),
      })),
    };
  });

  const nextAxisSpec = (taken: ReadonlySet<string>, source?: string): PivotColumnSpec | undefined => {
    const used = new Set(allAxis.map((s) => s.source));
    // 아직 안 쓴 필드부터(글 · 선택지 · 날짜가 먼저, 숫자는 구간으로 묶어야 축이 되므로 뒤), 다 썼으면 다른 변환이 남은 필드(날짜)
    const rank = (f: PivotField) => (used.has(f.id) ? 2 : 0) + (f.type === "number" ? 1 : 0);
    const ordered = [...fields].sort((a, b) => rank(a) - rank(b));
    for (const f of ordered) {
      if (f.axis === false || (source !== undefined && f.id !== source)) continue;
      const transform = defaultTransform(f, taken);
      if (transform !== undefined) return cleanTransform({ source: f.id, transform });
    }
    return undefined;
  };

  // ── 값 ──
  const values = spec.values;
  const base = values.filter((v) => !v.ratio);
  const valueKeySet = (except?: number) => new Set(values.filter((v, i) => !v.ratio && i !== except).map((v) => `${v.source}\u0000${contractAggOf(v.agg)}`));
  const freeAggs = (f: PivotField, except?: number) => {
    const taken = valueKeySet(except);
    return pivotAggOptions(f).filter((agg) => !taken.has(`${f.id}\u0000${contractAggOf(agg)}`));
  };
  const valueFields = fields.filter((f) => f.value !== false);
  const matches = (v: PivotValueSpec, h: PivotHaving) => h.valueKey !== undefined
    ? valueKeyOf(v) === h.valueKey : !v.ratio && v.source === h.source && sameAgg(v.agg, h.agg);
  // 참조하던 집계가 바뀌면 비율과 조건도 따라가고, 없어지면 함께 뺀다.
  const commitValues = (next: PivotValueSpec[], moved?: { from: PivotValueSpec; to: PivotValueSpec }, nextAxes?: PivotSpec["axes"]) => {
    const raw = new Map(next.filter((v) => !v.ratio).map((v) => [valueKeyOf(v), v]));
    const rename = (key: string) => moved && key === valueKeyOf(moved.from) ? valueKeyOf(moved.to) : key;
    const updated = next.flatMap((v): PivotValueSpec[] => {
      if (!v.ratio) return [v];
      const numerator = rename(v.ratio.numerator);
      const denominator = rename(v.ratio.denominator);
      const source = raw.get(numerator);
      if (!source || !raw.has(denominator)) return [];
      return [{ ...v, source: source.source, agg: source.agg, ratio: { ...v.ratio, numerator, denominator } }];
    });
    const having = (spec.having ?? []).flatMap((h): PivotHaving[] => {
      const before = values.find((v) => matches(v, h));
      if (!before) return [h];
      const after = updated.find((v) => valueKeyOf(v) === rename(valueKeyOf(before)));
      if (!after) return [];
      if (before.source === after.source && before.agg === after.agg && valueKeyOf(before) === valueKeyOf(after)) return [h];
      return [{ ...h, source: after.source, agg: after.agg, ...(h.valueKey !== undefined && { valueKey: valueKeyOf(after) }) }];
    });
    const result = { ...spec, values: updated, ...(spec.having && { having }) };
    const remaining = new Set(updated.map(valueKeyOf));
    if (spec.prioritySort) result.prioritySort = spec.prioritySort.map(s => s.valueKey === undefined ? s : { ...s, valueKey: rename(s.valueKey) });
    if (spec.valueFilters) result.valueFilters = spec.valueFilters.map(h => ({ ...h, valueKey: rename(h.valueKey) }));
    if (spec.rowSort?.valueKey !== undefined) {
      const valueKey = rename(spec.rowSort.valueKey);
      if (remaining.has(valueKey)) result.rowSort = { ...spec.rowSort, valueKey };
      else delete result.rowSort;
    }
    if (spec.topN) {
      const valueKey = rename(spec.topN.valueKey);
      if (remaining.has(valueKey)) result.topN = { ...spec.topN, valueKey };
      else delete result.topN;
    }
    const retarget = (axis: PivotColumnSpec[]) => axis.map((item) => {
      if (!item.filter?.topN) return item;
      const { topN, ...filter } = item.filter;
      const valueKey = rename(topN.valueKey);
      if (remaining.has(valueKey)) return { ...item, filter: { ...filter, topN: { ...topN, valueKey } } };
      const { filter: _filter, ...rest } = item;
      return filter.text || filter.operator ? { ...rest, filter } : rest;
    });
    const [rows, columns] = nextAxes ?? axes;
    result.axes = [retarget(rows), retarget(columns)];
    if (nextAxes) {
      delete result.path;
      delete result.depth;
      if (columns !== axes[1]) clearColumn(result);
    }
    onChange(result);
  };
  const valueItems: PivotValueItem[] = values.map((v, i) => {
    const field = byId.get(v.source);
    const aggs = field ? freeAggs(field, i) : [];
    const current = v.agg.toLowerCase() as Lowercase<PivotAggFunc>;
    return {
      key: valueKeyOf(v),
      spec: v,
      field,
      label: valueLabel(v),
      fieldOptions: [
        ...(field ? [] : [{ value: v.source, label: v.source }]),
        ...valueFields.map((f) => ({ value: f.id, label: f.label, disabled: f.id !== v.source && !freeAggs(f, i).length })),
      ],
      aggOptions: (aggs.includes(current) ? aggs : [current, ...aggs]).map((agg) => ({ value: agg, label: aggName(agg) })),
    };
  });

  // ── 집계 조건 ──
  const having = spec.having ?? [];
  const valueOptions = values.map((v) => ({ value: valueKeyOf(v), label: valueLabel(v) }));
  const operatorOptions = HAVING_OPERATORS.map((op) => ({ value: op, label: ui.pivotHavingOperators[op] }));
  const havingItems: PivotHavingItem[] = having.map((h) => {
    const value = values.find((v) => matches(v, h));
    if (value) return { spec: h, valueKey: valueKeyOf(value), valueOptions, operatorOptions };
    // 값이 아닌 원본을 보는 조건 — 선택지 맨 앞에 그 (필드, 집계)를 둔다
    const own = { source: h.source, agg: h.agg };
    return { spec: h, valueKey: valueKeyOf(own), valueOptions: [{ value: valueKeyOf(own), label: valueLabel(own) }, ...valueOptions], operatorOptions };
  });
  const commitHaving = (next: PivotHaving[]) => onChange({ ...spec, having: next });

  const canMoveField: UsePivotConfigReturn["canMoveField"] = (from, index, to) => {
    if (from === to) return true;
    const item = from === "values" ? values[index] : axes[AXIS_INDEX[from]][index];
    const field = item && byId.get(item.source);
    if (!field) return !!item && from !== "values" && to !== "values";
    if (to === "values") return field.value !== false && freeAggs(field).length > 0;
    if (from !== "values") return true;
    return !values[index]!.ratio && base.length > 1 && field.axis !== false && defaultTransform(field, axisKeys()) !== undefined;
  };

  const reorder = <I>(list: readonly I[], from: number, to: number): I[] | undefined => {
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return undefined;
    return reorderList(list, from, to);
  };

  return {
    spec,
    fields,
    field: (id) => byId.get(id),
    fieldLabel,
    rows: axisItems("rows"),
    columns: axisItems("columns"),
    values: valueItems,
    having: havingItems,
    canAdd: () => nextAxisSpec(axisKeys()) !== undefined,
    canRemove: (axis) => axes[AXIS_INDEX[axis]].length > 0,
    addOptions: fields.filter((f) => nextAxisSpec(axisKeys(), f.id) !== undefined).map((f) => ({ value: f.id, label: f.label })),
    add: (axis, source) => {
      const next = nextAxisSpec(axisKeys(), source);
      if (next) commitAxes(withAxis(axis, [...axes[AXIS_INDEX[axis]], next]));
    },
    remove: (axis, index) => {
      const list = axes[AXIS_INDEX[axis]];
      if (!list[index]) return;
      commitAxes(withAxis(axis, list.filter((_, i) => i !== index)));
    },
    move: (axis, from, to) => {
      const next = reorder(axes[AXIS_INDEX[axis]], from, to);
      if (next) commitAxes(withAxis(axis, next));
    },
    setField: (axis, index, source) => {
      const list = axes[AXIS_INDEX[axis]];
      const current = list[index];
      const field = byId.get(source);
      if (!current || !field || current.source === source) return;
      const transform = defaultTransform(field, axisKeys(current));
      if (transform === undefined) return;
      commitAxes(withAxis(axis, list.map((s, i) => (i === index ? cleanTransform({ source, transform }) : s))));
    },
    setAxisDisplay: (axis, index, display) => {
      const list = axes[AXIS_INDEX[axis]];
      const next = list.map((step, i) => {
        if (i !== index) return step;
        const { display: _old, ...rest } = step;
        return display ? { ...rest, display } : rest;
      });
      onChange({ ...spec, axes: withAxis(axis, next) });
    },
    setAxisFilter: (axis, index, filter) => {
      if (filter?.topN && (!Number.isSafeInteger(filter.topN.count) || filter.topN.count < 1)) return;
      const list = axes[AXIS_INDEX[axis]];
      const next = list.map((item, i) => {
        if (i !== index) return item;
        const { filter: _filter, ...rest } = item;
        return filter && (filter.text || filter.operator || filter.topN) ? { ...rest, filter } : rest;
      });
      onChange({ ...spec, axes: withAxis(axis, next) });
    },
    canMoveField,
    moveField: (from, index, to, position) => {
      if (!canMoveField(from, index, to)) return;
      const insert = <I>(list: I[], item: I) => {
        const next = [...list];
        next.splice(position ?? list.length, 0, item);
        return next;
      };
      if (from === to) {
        const reorderAt = <I>(list: I[]) => reorder(list, index, Math.min(position ?? list.length, list.length - 1));
        if (from === "values") {
          const next = reorderAt(values);
          if (next) commitValues(next);
        } else {
          const next = reorderAt(axes[AXIS_INDEX[from]]);
          if (next) commitAxes(withAxis(from, next));
        }
        return;
      }
      if (from === "values") {
        const value = values[index];
        if (!value || to === "values") return;
        const transform = defaultTransform(byId.get(value.source)!, axisKeys());
        const list = insert(axes[AXIS_INDEX[to]], cleanTransform({ source: value.source, transform }));
        commitValues(values.filter((_, i) => i !== index), undefined, withAxis(to, list));
        return;
      }
      const list = axes[AXIS_INDEX[from]];
      const item = list[index];
      if (!item) return;
      const next = withAxis(from, list.filter((_, i) => i !== index));
      if (to === "values") {
        commitValues(insert(values, { source: item.source, agg: freeAggs(byId.get(item.source)!)[0]! }), undefined, next);
      } else {
        next[AXIS_INDEX[to]] = insert(next[AXIS_INDEX[to]], item);
        commitAxes(next);
      }
    },
    setTransform: (axis, index, transform) => {
      const list = axes[AXIS_INDEX[axis]];
      const current = list[index];
      if (!current || (current.transform ?? "none") === transform) return;
      if (axisKeys(current).has(axisId({ source: current.source, transform }))) return;
      const next = cleanTransform({ source: current.source, transform });
      if (current.hierarchy !== undefined) next.hierarchy = current.hierarchy;
      if (current.filter) next.filter = current.filter;
      commitAxes(withAxis(axis, list.map((s, i) => (i === index ? next : s))));
    },
    swap: () => {
      const { path, depth, ...rest } = spec;
      onChange({
        ...clearColumn(rest), axes: [axes[1], axes[0]],
        ...(depth && { depth: { ...(depth.columns !== undefined && { rows: depth.columns }), ...(depth.rows !== undefined && { columns: depth.rows }) } }),
        ...(path && { path: { ...(path.columns && { rows: path.columns }), ...(path.rows && { columns: path.rows }) } }),
      });
    },
    canAddValue: valueFields.some((f) => freeAggs(f).length > 0),
    canRemoveValue: values.length > 1,
    addRatio: () => {
      const first = base[0];
      if (!first) return;
      let i = 1;
      while (values.some((v) => valueKeyOf(v) === `ratio_${i}`)) i++;
      const ratio = {
        numerator: valueKeyOf(first), denominator: valueKeyOf(base[1] ?? first),
        scope: base[1] ? "cell" as const : "grand" as const,
      };
      commitValues([...values, { source: first.source, agg: first.agg, alias: `ratio_${i}`, ratio }]);
    },
    setRatio: (index, patch) => {
      const current = values[index];
      if (!current?.ratio) return;
      const ratio = { ...current.ratio, ...patch };
      if (![ratio.numerator, ratio.denominator].every((key) => base.some((v) => valueKeyOf(v) === key))) return;
      commitValues(values.map((v, i) => i === index ? { ...v, ratio } : v));
    },
    addValueOptions: valueFields.filter((f) => freeAggs(f).length > 0).map((f) => ({ value: f.id, label: f.label })),
    addValue: (source) => {
      // 숫자 필드의 합계부터 — 없으면 남은 첫 (필드, 집계)
      const candidates = source === undefined ? valueFields : valueFields.filter((f) => f.id === source);
      const sum = candidates.find((f) => f.type === "number" && freeAggs(f).includes("sum"));
      if (sum) return commitValues([...values, { source: sum.id, agg: "sum" }]);
      const ordered = [...candidates.filter((f) => f.type === "number"), ...candidates.filter((f) => f.type !== "number")];
      for (const f of ordered) {
        const agg = freeAggs(f)[0];
        if (agg) return commitValues([...values, { source: f.id, agg }]);
      }
    },
    removeValue: (index) => {
      if (!values[index] || (!values[index]?.ratio && base.length <= 1)) return;
      commitValues(values.filter((_, i) => i !== index));
    },
    moveValue: (from, to) => {
      const next = reorder(values, from, to);
      if (next) commitValues(next);
    },
    setValueField: (index, source) => {
      const current = values[index];
      const field = byId.get(source);
      if (!current || current.ratio || !field || current.source === source) return;
      const aggs = freeAggs(field, index);
      const keep = aggs.find((agg) => sameAgg(agg, current.agg));
      const agg = keep ?? aggs[0];
      if (!agg) return;
      // 매출액의 만원 단위가 수량 등 다른 필드에 넘어가지 않게 한다.
      const { format, ...rest } = current;
      const next = { ...(format?.scale !== undefined || byId.get(current.source)?.numberFormats ? rest : current), source, agg };
      commitValues(values.map((v, i) => i === index ? next : v), { from: current, to: next });
    },
    setRowSort: (rowSort) => {
      const { rowSort: _sort, ...rest } = spec;
      onChange(rowSort ? { ...rest, rowSort } : rest);
    },
    setTopN: (topN) => {
      if (topN && (!Number.isSafeInteger(topN.count) || topN.count < 1)) return;
      const { topN: _limit, ...rest } = spec;
      onChange(topN ? { ...rest, topN } : rest);
    },
    setFormat: (index, format) => {
      const current = values[index];
      if (!current) return;
      const { format: _format, ...rest } = current;
      const next = format && Object.values(format).some((v) => v !== undefined) ? { ...rest, format } : rest;
      commitValues(values.map((v, i) => i === index ? next : v));
    },
    setShowAs: (index, showAs) => {
      const current = values[index];
      if (!current || (current.showAs ?? "value") === showAs) return;
      commitValues(values.map((v, i) => i === index ? { ...v, showAs } : v));
    },
    setValueAgg: (index, agg) => {
      const current = values[index];
      if (!current || current.ratio || sameAgg(current.agg, agg)) return;
      if (valueKeySet(index).has(`${current.source}\u0000${contractAggOf(agg)}`)) return;
      const { format, ...rest } = current;
      const count = agg.toLowerCase().startsWith("count");
      const next = values.map((v, i) => i === index ? { ...(count && (format?.scale !== undefined || byId.get(v.source)?.numberFormats) ? rest : v), agg } : v);
      commitValues(next, { from: current, to: { ...current, agg } });
    },
    addHaving: (valueKey) => {
      const v = valueKey === undefined ? values[0] : values.find((item) => valueKeyOf(item) === valueKey);
      if (v) commitHaving([...having, { source: v.source, agg: v.agg, ...(v.ratio && { valueKey: valueKeyOf(v) }), operator: "gte", value: 0 }]);
    },
    removeHaving: (index) => {
      if (!having[index]) return;
      commitHaving(having.filter((_, i) => i !== index));
    },
    setHaving: (index, patch) => {
      const current = having[index];
      if (!current) return;
      const value = patch.valueKey !== undefined ? values.find((v) => valueKeyOf(v) === patch.valueKey) : undefined;
      const next: PivotHaving = {
        ...current,
        ...(value && { source: value.source, agg: value.agg }),
        ...(patch.operator !== undefined && { operator: patch.operator }),
        ...(patch.value !== undefined && Number.isFinite(patch.value) && { value: patch.value }),
      };
      if (value?.ratio) next.valueKey = valueKeyOf(value);
      else if (value) delete next.valueKey;
      commitHaving(having.map((h, i) => (i === index ? next : h)));
    },
    reset: () => onChange(initial),
    pristine: pivotSpecKey(spec) === pivotSpecKey(initial),
  };
}
