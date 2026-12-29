import { sanitizePivotAnalysis } from "../pivot/analysis";
/**
 * 직렬화 가능한 `PresetState` 로 표 설정을 저장하고 복원한다.
 * 검색 상태는 `table.search`, 컬럼 UI 는 TanStack 상태로 읽고 쓴다.
 * `density` · `pivot` 은 TanStack 상태에 없으므로 `extras` / `handlers` 로 전달한다.
 */
import type { RowData } from "@tanstack/react-table";
import type { DataTable } from "../types/table";
import type { SearchState } from "../state/search";
import type { FilterOperator } from "../filters/operators";
import type { TableColumnDefs } from "../types/column";
import type { ColumnFilterEntry } from "../contract";
import { GROUP_TOOLS, getTableDefaults } from "../defaults";
import { decodeFilterValues, encodeFilterValues, filterKindMap } from "../filters/codec";
import { sanitizeSearchState } from "../state/sanitizeSearchState";
import { valueKeyOf } from "../pivot/axes";
import type { HavingOperator, PivotSpec, PivotValueSpec, PivotShowAs } from "../pivot/runClientPivot";
import { TRANSFORM_LABELS } from "../pivot/transforms";

/** 프리셋에 저장하는 표 밀도(행 간격) 값이다 — 세 값 중 하나만 받고 나머지는 적용 때 버린다. */
export type PresetDensity = "comfortable" | "compact" | "spacious";

/** 프리셋에 저장하는 열 배치·검색·표시 상태. */
export interface PresetState {
  // 컬럼 설정
  /** 열 ID별 표시 여부. */
  columnVisibility?: Record<string, boolean>;
  /** 표시할 열 ID의 순서. */
  columnOrder?: string[];
  /** 열 ID별 폭(px). */
  columnSizing?: Record<string, number>;
  /** 왼쪽·오른쪽에 고정할 열 ID 목록. */
  columnPinning?: { left?: string[]; right?: string[] };
  // 필터/정렬/그룹핑
  /** 요청 형식으로 지정한 필터 단계. */
  filterStages?: SearchState["filterStages"];
  /** 열 ID별 필터 값 목록. */
  columnFilters?: Array<{ id: string; value: unknown }>;
  /** 열 ID별 필터 연산자 맵. */
  columnFilterFns?: Record<string, string>;
  /** 전체 검색 대상 열에서 찾을 검색어. */
  globalFilter?: string;
  /** 우선순위 순서의 열 정렬 조건. */
  sorting?: Array<{ id: string; desc: boolean; key?: string }>;
  /** 그룹을 묶는 열 ID 목록. 앞의 열부터 바깥 그룹이 된다. */
  grouping?: string[];
  /** 열마다 고른 묶는 단위 — `null` 은 그대로 */
  groupingTransforms?: SearchState["groupingTransforms"];
  /** 통합 열의 그룹 방식(`levels` · `leaf`) */
  groupingCascade?: SearchState["groupingCascade"];
  // 뷰 설정
  /** 행 높이와 셀 여백에 적용할 표 밀도. */
  density?: PresetDensity;
  /** 현재 쪽 번호와 쪽당 행 수. */
  pagination?: { pageIndex: number; pageSize: number };
  /** 교차표 보기 — 두 축 · 값 · 깊이. 같은 행으로 "선수별 선호 챔피언" · "챔피언 승률" 처럼 보기를 바꾼다 */
  pivot?: PivotSpec;
}

/** `extractPresetState` 에 표 상태 밖의 값을 함께 넘긴다 — density 와 피벗 명세. */
export interface ExtractPresetExtras {
  /** koko 에는 density 상태가 없다 — 렌더러/호출부가 들고 있는 값을 넘긴다 */
  density?: PresetDensity;
  /** 지금 `usePivot` 에 준 명세 — 저장하면 프리셋에 실린다 */
  pivot?: PivotSpec;
}

/** `applyPresetState` 가 표 상태 밖의 값을 돌려줄 곳이다 — density 와 피벗 명세. */
export interface ApplyPresetHandlers {
  /** 피벗만 적용하고 표의 검색 조건과 열 설정은 그대로 둔다. */
  pivotOnly?: boolean;
  /** 저장된 density 를 받을 곳. 미지정이면 density 는 무시된다 */
  setDensity?: (density: PresetDensity) => void;
  /** 저장된 피벗 명세를 받을 곳 — 모양을 검사한 것만 온다. 미지정이거나 프리셋에 피벗이 없으면 부르지 않는다 */
  setPivot?: (spec: PivotSpec) => void;
}

/** 검색 부분만 — `usePresets` 없이 `useTableSearch({ initial })` 에 넘길 때 */
export type PresetSearchPart = Pick<
  PresetState,
  "columnFilters" | "filterStages" | "columnFilterFns" | "globalFilter" | "sorting" | "grouping" | "groupingTransforms" | "groupingCascade" | "pagination"
>;

// ── 저장된 프리셋 읽기 — 저장소(localStorage·서버·공유 프리셋)는 손상·조작될 수 있다 ──
// 검색 부분은 `sanitizeSearchState`, 컬럼 UI 부분은 아래 모양 검사를 거친다. 틀린 부분은 버리고 throw 하지 않는다.

const UNSAFE_KEYS: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);
const PRESET_DENSITIES: ReadonlySet<string> = new Set<PresetDensity>(["comfortable", "compact", "spacious"]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.prototype.toString.call(value) === "[object Object]";
}

function recordOf<V>(value: unknown, accept: (v: unknown) => v is V): Record<string, V> | undefined {
  if (!isPlainRecord(value)) return undefined;
  const out: Record<string, V> = {};
  for (const key of Object.keys(value)) {
    const item = value[key];
    if (!UNSAFE_KEYS.has(key) && accept(item)) out[key] = item;
  }
  return out;
}

function stringList(value: unknown): string[] | undefined {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.length > 0) : undefined;
}

const isBoolean = (v: unknown): v is boolean => typeof v === "boolean";
const isSize = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

const PIVOT_AGGS: ReadonlySet<string> = new Set(["sum", "count", "avg", "min", "max", "count_distinct"]);
const HAVING_OPERATORS: ReadonlySet<string> = new Set(["eq", "ne", "gt", "gte", "lt", "lte"]);
const isName = (v: unknown): v is string => typeof v === "string" && v.length > 0 && !UNSAFE_KEYS.has(v);
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1;
const aggOf = (v: unknown) => (typeof v === "string" && PIVOT_AGGS.has(v.toLowerCase()) ? v as PivotSpec["values"][number]["agg"] : undefined);

/**
 * 저장소에서 온 피벗 명세의 모양 검사 — 축 배열 둘(빈 축 허용) · 값 1개 이상이 아니면 통째로 버린다(`undefined`).
 * 축 · 값 항목 중 틀린 것은 빼고, 깊이 · 열 상한 · having 도 틀리면 그 칸만 버린다. 갈래(`path`)는 싣지 않는다 —
 * 프리셋은 "어떤 보기" 이고, 들어간 갈래는 그때의 자료에 묶인 값이라서.
 * 열 이름이 정의에 있는지는 보지 않는다 — 서버 모드에서는 백엔드가 모르는 열을 거절하고, 클라이언트 모드에서는 빈 칸이 된다.
 */
export function sanitizePivotSpec(raw: unknown): PivotSpec | undefined {
  if (!isPlainRecord(raw) || !Array.isArray(raw.axes) || raw.axes.length !== 2) return undefined;
  const axis = (list: unknown) => (Array.isArray(list) ? list : []).filter(isPlainRecord).filter((a) => isName(a.source)).map((a) => ({
    source: a.source as string,
    ...(typeof a.transform === "string" && Object.prototype.hasOwnProperty.call(TRANSFORM_LABELS, a.transform) ? { transform: a.transform as keyof typeof TRANSFORM_LABELS } : {}),
    ...(typeof a.hierarchy === "boolean" ? { hierarchy: a.hierarchy } : {}),
    ...(isName(a.alias) ? { alias: a.alias } : {}),
    ...(isPlainRecord(a.display) && isName(a.display.id) && a.display.id.length <= 128 && { display: {
      id: a.display.id,
      ...(a.display.id === "custom" && typeof a.display.template === "string" && a.display.template.length <= 256 && { template: a.display.template }),
    } }),
    ...axisFilter(a.filter),
  }));
  if (!Array.isArray(raw.axes[0]) || !Array.isArray(raw.axes[1])) return undefined;
  const modes: readonly PivotShowAs[] = ["value", "grand", "row", "column", "parent", "running", "difference", "rank"];
  const parsed = (Array.isArray(raw.values) ? raw.values : []).filter(isPlainRecord).flatMap((v): PivotValueSpec[] => {
    const agg = aggOf(v.agg);
    if (!agg || !isName(v.source)) return [];
    const value: PivotValueSpec = { agg, source: v.source };
    if (isName(v.alias)) value.alias = v.alias;
    if (modes.includes(v.showAs as PivotShowAs)) value.showAs = v.showAs as PivotShowAs;
    if (isPlainRecord(v.format)) {
      const { unit, currency, decimals, percent, scale } = v.format;
      const format = {
        ...(typeof unit === "string" && { unit }),
        ...(typeof currency === "string" && /^[a-z]{3}$/i.test(currency) && { currency }),
        ...(isSize(decimals) && Number.isInteger(decimals) && decimals <= 20 && { decimals }),
        ...(isBoolean(percent) && { percent }),
        ...(typeof scale === "number" && Number.isFinite(scale) && scale > 0 && { scale }),
      };
      if (Object.keys(format).length) value.format = format;
    }
    if (v.ratio !== undefined) {
      if (!value.alias || !isPlainRecord(v.ratio)) return [];
      const { numerator, denominator, scope } = v.ratio;
      if (!isName(numerator) || !isName(denominator) ||
        !(scope === "cell" || scope === "row" || scope === "column" || scope === "grand")) return [];
      value.ratio = { numerator, denominator, scope };
    }
    return [value];
  });
  const base = new Set(parsed.filter((v) => !v.ratio).map(valueKeyOf));
  const values = parsed.filter((v) => !v.ratio || (!base.has(valueKeyOf(v)) && base.has(v.ratio.numerator) && base.has(v.ratio.denominator)));
  const keys = new Set(values.map(valueKeyOf));
  const known = (key: unknown): key is string => isName(key) && keys.has(key);
  function axisFilter(raw: unknown): Pick<PivotSpec["axes"][0][number], "filter"> {
    if (!isPlainRecord(raw)) return {};
    const { text, operator, topN } = raw;
    const filter: NonNullable<PivotSpec["axes"][0][number]["filter"]> = {};
    if (typeof text === "string" && text) {
      filter.text = text;
      if (operator === "startsWith" || operator === "contains") filter.operator = operator;
    }
    if (isPlainRecord(topN) && known(topN.valueKey) && isCount(topN.count)) {
      filter.topN = { valueKey: topN.valueKey, count: topN.count, ...(isBoolean(topN.bottom) && { bottom: topN.bottom }) };
    }
    return filter.text || filter.topN ? { filter } : {};
  }
  const rows = axis(raw.axes[0]), columns = axis(raw.axes[1]);
  const sort = raw.rowSort, limit = raw.topN;
  function columnOf(raw: unknown) {
    const column = recordOf(raw, (v): v is string | number | boolean | null =>
      v === null || typeof v === "string" || isBoolean(v) || (typeof v === "number" && Number.isFinite(v)));
    return column && Object.keys(column).length ? Object.fromEntries(Object.entries(column).sort(([a], [b]) => a.localeCompare(b))) : undefined;
  }
  let rowSort: PivotSpec["rowSort"];
  if (isPlainRecord(sort) && (sort.direction === "asc" || sort.direction === "desc") &&
    (sort.valueKey === undefined || known(sort.valueKey))) {
    rowSort = { direction: sort.direction };
    if (known(sort.valueKey)) {
      rowSort.valueKey = sort.valueKey;
      if (isName(sort.leafKey)) rowSort.leafKey = sort.leafKey;
      const column = columnOf(sort.column);
      if (column) rowSort.column = column;
    }
  }
  const topN = isPlainRecord(limit) && known(limit.valueKey) && isCount(limit.count) ? {
    valueKey: limit.valueKey, count: limit.count,
    ...(isBoolean(limit.bottom) && { bottom: limit.bottom }),
    ...(isName(limit.leafKey) && { leafKey: limit.leafKey }),
    ...(limit.column !== undefined && { column: columnOf(limit.column) }),
  } : undefined;
  if ((raw.axes[0].length && !rows.length) || (raw.axes[1].length && !columns.length) || !values.length) return undefined;
  const having = (Array.isArray(raw.having) ? raw.having : []).filter(isPlainRecord).flatMap((h) => {
    const agg = aggOf(h.agg);
    if (h.valueKey !== undefined && !known(h.valueKey)) return [];
    return agg && isName(h.source) && typeof h.operator === "string" && HAVING_OPERATORS.has(h.operator) && typeof h.value === "number" && Number.isFinite(h.value)
      ? [{ agg, source: h.source, operator: h.operator as HavingOperator, value: h.value, ...(known(h.valueKey) && { valueKey: h.valueKey }) }] : [];
  });
  const depth = isPlainRecord(raw.depth) ? {
    ...(isCount(raw.depth.rows) ? { rows: raw.depth.rows } : {}),
    ...(isCount(raw.depth.columns) ? { columns: raw.depth.columns } : {}),
  } : undefined;
  if (keys.size !== values.length) return undefined;
  return sanitizePivotAnalysis({
    axes: [rows, columns], values,
    ...Object.fromEntries(["valueFilters", "prioritySort", "columnOrder", "compare"].map(key => [key, raw[key]])),
    ...(rowSort && { rowSort }), ...(topN && { topN }),
    ...(having.length > 0 ? { having } : {}),
    ...(isCount(raw.maxPivotValues) ? { maxPivotValues: raw.maxPivotValues } : {}),
    ...(depth && Object.keys(depth).length > 0 ? { depth } : {}),
  });
}

/** kind codec 이 이상한 값에 throw 해도 — 그 kind 의 항목만 빼고 나머지는 살린다 */
function decodeFilters(columns: TableColumnDefs<any> | undefined, filters: ColumnFilterEntry[]): ColumnFilterEntry[] {
  try {
    return decodeFilterValues(columns, filters);
  } catch {
    const kinds = filterKindMap(columns);
    return filters.filter((entry) => !kinds.get(entry.id)?.codec);
  }
}

/**
 * `DataTable` 에서 저장할 상태를 추출한다.
 *
 * - 컬럼 UI(columnVisibility/Order/Sizing/Pinning)는 `table.getState()`
 * - 검색(columnFilters/columnFilterFns/globalFilter/sorting/grouping/pagination)은
 *   `table.search.params`. 연산자는 `search.operators`(컬럼 기본값 + 사용자 변경분의
 *   완전한 맵)를 싣는다.
 * - density 는 `extras.density`
 * - 필터 값은 컬럼 kind 의 `codec.encode` 를 거친다 (내장 date kind: Date/ISO → `YYYY-MM-DD`)
 */
export function extractPresetState<T extends RowData>(
  table: DataTable<T>,
  extras: ExtractPresetExtras = {},
): PresetState {
  const state = table.getState();
  const params = table.search.params;

  return {
    columnVisibility: { ...state.columnVisibility },
    columnOrder: [...(state.columnOrder ?? [])],
    columnSizing: { ...state.columnSizing },
    columnPinning: {
      left: [...(state.columnPinning?.left ?? [])],
      right: [...(state.columnPinning?.right ?? [])],
    },
    columnFilters: encodeFilterValues(table.search.columns, params.columnFilters)
      .map((f) => ({ id: f.id, value: f.value })),
    columnFilterFns: { ...table.search.operators },
    ...(params.filterStages && { filterStages: params.filterStages }),
    globalFilter: params.globalFilter ?? "",
    sorting: params.sorting.map((s) => ({ id: s.id, desc: s.desc, ...(s.key ? { key: s.key } : {}) })),
    grouping: [...(params.grouping ?? [])],
    ...(params.groupingTransforms && { groupingTransforms: { ...params.groupingTransforms } }),
    ...(params.groupingCascade && { groupingCascade: { ...params.groupingCascade } }),
    ...(extras.density !== undefined ? { density: extras.density } : {}),
    ...(extras.pivot ? { pivot: stripPivotPath(extras.pivot) } : {}),
    pagination: {
      pageIndex: params.pagination?.pageIndex ?? state.pagination?.pageIndex ?? 0,
      pageSize: params.pagination?.pageSize ?? state.pagination?.pageSize ?? getTableDefaults().pageSize,
    },
  };
}

/** 들어간 갈래는 그때의 자료에 묶인 값이라 프리셋에 싣지 않는다(`sanitizePivotSpec`) */
function stripPivotPath({ path: _path, ...spec }: PivotSpec): PivotSpec {
  return spec;
}

/**
 * 저장된 columnOrder 를 현재 컬럼 정의와 맞춘다.
 *
 * TanStack 은 order 배열에 없는 컬럼을 맨 뒤에 append 하므로, 프리셋 저장 이후
 * 추가된 컬럼이 표 오른쪽 끝으로 밀려난다. 정의 순서상 바로 앞 컬럼 뒤에 끼워넣어
 * 원래 자리에 가깝게 복원한다. 사라진 컬럼 id 는 제거.
 *
 * @param currentIds - 현재 정의에 존재하는 열 ID 목록.
 * @param storedOrder - 프리셋에 저장된 열 ID 순서.
 */
export function reconcileColumnOrder(currentIds: string[], storedOrder: string[]): string[] {
  const currentSet = new Set(currentIds);
  const result = storedOrder.filter((id) => currentSet.has(id));
  const kept = new Set(result);

  currentIds.forEach((id, i) => {
    if (kept.has(id)) return;
    let anchor = -1;
    for (let j = i - 1; j >= 0; j--) {
      const pos = result.indexOf(currentIds[j]!);
      if (pos !== -1) {
        anchor = pos;
        break;
      }
    }
    result.splice(anchor + 1, 0, id);
    kept.add(id);
  });

  return result;
}

/**
 * 프리셋의 검색 부분을 **완전한 SearchState** 로 만든다.
 *
 * `table.search.setParams` 는 부분 상태를 받지 않으므로 현재 params 위에 얹는다.
 * 연산자는 컬럼 기본값
 * (`baseOperators`, 보통 `search.operators`)이 새 컬럼을 보완하고, 프리셋 값이 덮어쓴다.
 * `columns` 를 주면 필터 값이 컬럼 kind 의 `codec.decode` 를 거친다.
 *
 * 프리셋은 저장소에서 온 값이라 먼저 `sanitizeSearchState(preset, columns)` 를 거친다 — 모양이 틀린 부분,
 * (`columns` 를 주면) 정의에 없는 컬럼·허용하지 않는 연산자는 버린다. 현재 식 열 슬롯의 조건은 살린다.
 *
 * @param baseOperators - 저장된 연산자보다 먼저 적용할 기본 연산자 맵.
 */
export function presetToSearchState(
  preset: PresetSearchPart,
  current: SearchState,
  baseOperators: Record<string, FilterOperator> = current.columnFilterFns,
  columns?: TableColumnDefs<any>,
): SearchState {
  // 지금 걸린 상태는 믿는다 — 그 표의 범위 조건·페이지 크기를 프리셋이 지우지 않게
  const safe = sanitizeSearchState(preset, columns, { knownVirtualColumns: current.virtualColumns, trusted: current });
  return {
    ...current,
    filterStages: safe.filterStages,
    columnFilters: decodeFilters(columns, safe.columnFilters ?? []),
    columnFilterFns: { ...baseOperators, ...safe.columnFilterFns },
    sorting: safe.sorting ?? [],
    grouping: safe.grouping ?? [],
    groupingTransforms: safe.groupingTransforms,
    groupingCascade: safe.groupingCascade,
    globalFilter: safe.globalFilter ?? "",
    // 쪽 정보가 없는 프리셋(손으로 쓴 것·서버의 것)은 쪽 크기를 정하지 않은 것이다 — 지금 쪽 크기를 둔다.
    // 조건이 바뀌므로 쪽 번호만 첫 쪽으로 돌린다
    pagination: {
      pageIndex: safe.pagination?.pageIndex ?? 0,
      pageSize: safe.pagination?.pageSize ?? current.pagination?.pageSize ?? getTableDefaults().pageSize,
    },
  };
}

/**
 * `useTableSearch({ initial })` 에 넘길 검색 초기값 — 마운트 시점에 기본 프리셋을
 * 적용할 때 쓴다. 연산자는 `initialState` 가 `deriveOperators(columns)` 위에 얹는다.
 * `presetToSearchState` 와 같이 `sanitizeSearchState(preset, columns)` 를 먼저 거친다 — `columns` 를 주는 것을 권한다.
 * `trusted` 에는 앱이 직접 쓴 초기값(정의의 `initial`)을 준다 — 거기 있는 선언 안 된 조건·`PAGE_SIZE_ALL` 은 지우지 않는다.
 *
 * @param trusted - 허용 목록을 정하는 신뢰할 수 있는 검색 초기 설정.
 */
export function presetToSearchInitial(
  preset: PresetSearchPart,
  columns?: TableColumnDefs<any>,
  trusted?: Partial<SearchState>,
): Partial<SearchState> {
  const safe = sanitizeSearchState(preset, columns, { trusted });
  return {
    columnFilters: decodeFilters(columns, safe.columnFilters ?? []),
    ...(safe.filterStages && { filterStages: safe.filterStages }),
    columnFilterFns: { ...safe.columnFilterFns },
    globalFilter: safe.globalFilter ?? "",
    sorting: safe.sorting ?? [],
    ...(safe.grouping !== undefined ? { grouping: safe.grouping } : {}),
    ...(safe.groupingTransforms !== undefined ? { groupingTransforms: safe.groupingTransforms } : {}),
    ...(safe.groupingCascade !== undefined ? { groupingCascade: safe.groupingCascade } : {}),
    ...(safe.pagination !== undefined ? { pagination: safe.pagination } : {}),
  };
}

/**
 * 프리셋 상태를 `DataTable` 에 적용한다.
 *
 * - 검색 부분은 `table.search.setParams(완전한 상태)` 로 즉시 적용 (조회 트리거)
 * - 컬럼 UI 부분은 TanStack setter 로 즉시 적용 (시각 변경만)
 * - density 는 `handlers.setDensity` 가 있을 때만
 * - 피벗 명세는 `handlers.setPivot` 이 있고 `sanitizePivotSpec` 을 통과했을 때만
 *
 * 저장소에서 온 값이라 모양을 검사한다 — 검색 부분은 `sanitizeSearchState`, 컬럼 UI 는 맵·배열 모양이 맞는 것만
 * (표시는 boolean, 폭은 0 이상의 숫자, 순서·고정은 문자열), density 는 세 값 중 하나만. 틀린 부분은 건너뛴다.
 */
export function applyPresetState<T extends RowData>(
  table: DataTable<T>,
  preset: PresetState,
  handlers: ApplyPresetHandlers = {},
): void {
  const source: PresetState = isPlainRecord(preset) ? preset : {};
  if (handlers.pivotOnly) {
    const pivot = sanitizePivotSpec(source.pivot);
    if (pivot) handlers.setPivot?.(pivot);
    return;
  }
  const current = table.search.params;
  const next = presetToSearchState(source, current, { ...table.search.operators }, table.search.columns);
  if (table.options?.meta && GROUP_TOOLS in table.options.meta && table.options.meta[GROUP_TOOLS] === false) {
    next.grouping = current.grouping;
    next.groupingTransforms = current.groupingTransforms;
    next.groupingCascade = current.groupingCascade;
  }
  table.search.setParams(next);

  const visibility = recordOf(source.columnVisibility, isBoolean);
  if (visibility) table.setColumnVisibility(visibility);

  const order = stringList(source.columnOrder);
  if (order) {
    const currentIds = table.getAllLeafColumns().map((c) => c.id);
    table.setColumnOrder(currentIds.length > 0 ? reconcileColumnOrder(currentIds, order) : order);
  }

  const sizing = recordOf(source.columnSizing, isSize);
  if (sizing) table.setColumnSizing(sizing);

  if (isPlainRecord(source.columnPinning)) {
    table.setColumnPinning({
      left: stringList(source.columnPinning.left) ?? [],
      right: stringList(source.columnPinning.right) ?? [],
    });
  }
  if (typeof source.density === "string" && PRESET_DENSITIES.has(source.density)) {
    handlers.setDensity?.(source.density);
  }
  if (handlers.setPivot && source.pivot !== undefined) {
    const pivot = sanitizePivotSpec(source.pivot);
    if (pivot) handlers.setPivot(pivot);
  }
}
