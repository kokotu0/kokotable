/**
 * 공개 옵션(`KokoTableOptions`) → 안쪽 정의(`TableDefinition`). 엔진 · 화면 안쪽은 안쪽 정의만 읽는다.
 *
 * 자료 자리(함수)를 부르는 일은 훅이 하고, 여기는 이미 풀린 자료(`client` / `server`)를 받는다.
 * 순수 함수다 — 같은 입력이면 같은 모양을 낸다.
 */
import type { RowData } from "@tanstack/react-table";
import { DEFAULT_COLUMN_GROUP, DEFAULT_FEATURES, GROUP_TOOLS, PAGE_SIZE_ALL, getTableDefaults } from "../defaults";
import type { ClientTableStatus } from "../hooks/useTableData";
import type { SearchState } from "../state/search";
import type { SortEntry } from "../sorting/types";
import type { TableDefinition, TableFeatures, TableRowSelect, TableServerOptions } from "../definition/types";
import type { TableColumnDefs } from "../types/column";
import { isVirtualColumn, resolveDataKind } from "../filters/registry";
import { columnKey } from "../columnFilters/deriveOperators";
import { flattenColumnDefs, isNeverVisible } from "../columns/read";
import type { KokoTableAppDefaults } from "./appDefaults";
import type { FieldErrors } from "../types/data";
import type { CellErrors, GroupByEntry, KokoTableInstance, KokoTableOptions, SortKey, TableFeature } from "./types";

/** 훅이 풀어 넘기는 자료 — 클라이언트면 행과 조회 상태, 서버면 조회 함수 묶음 */
export type ResolvedSource<T extends RowData> =
  | { mode: "client"; data: T[]; status?: ClientTableStatus }
  | { mode: "server"; server: TableServerOptions<T> };

export interface NormalizeContext<T extends RowData> {
  /** 표 이름 — 옵션의 `key`, 없으면 훅이 만든 화면 안 고유값 */
  key: string;
  source: ResolvedSource<T>;
  /** `<KokoProvider defaults>` */
  app?: KokoTableAppDefaults;
  /** 만들어진 표 객체 — `select.actions(rows, table)` 가 그릴 때 읽는다 */
  table?: () => KokoTableInstance<T>;
}

const cellErrorCache = new WeakMap<CellErrors, FieldErrors>();

/** `cellErrors`(행 → 열 → 문구) → 안쪽 칸 오류(행 → 열 → `{ message }`). 같은 객체면 같은 결과를 돌려준다 */
function toFieldErrors(errors: CellErrors): FieldErrors {
  let out = cellErrorCache.get(errors);
  if (!out) {
    out = Object.fromEntries(Object.entries(errors).map(([rowId, cells]) => [
      rowId, Object.fromEntries(Object.entries(cells).map(([columnId, message]) => [columnId, { message }])),
    ]));
    cellErrorCache.set(errors, out);
  }
  return out;
}

/** 기능 켜짐 — 내장 ← 앱 기본값 ← 표 */
export function resolveFeatures(
  app: Partial<Record<TableFeature, boolean>> | undefined,
  own: Partial<Record<TableFeature, boolean>> | undefined,
): Record<TableFeature, boolean> {
  const on = {} as Record<TableFeature, boolean>;
  for (const name of Object.keys(DEFAULT_FEATURES) as TableFeature[]) {
    on[name] = own?.[name] ?? app?.[name] ?? DEFAULT_FEATURES[name];
  }
  return on;
}

/** `"-price"` → `{ id: "price", desc: true }` */
export function toSortEntries<T>(sort: SortKey<T> | ReadonlyArray<SortKey<T>> | undefined): SortEntry[] | undefined {
  if (sort === undefined) return undefined;
  const list = (typeof sort === "string" ? [sort] : sort) as readonly string[];
  return list.map((key) => (key.startsWith("-") ? { id: key.slice(1), desc: true } : { id: key, desc: false }));
}

/** `{ id: "price", desc: true }` → `"-price"` */
export function fromSortEntries(entries: readonly SortEntry[] | undefined): string[] {
  return (entries ?? []).map((entry) => (entry.desc ? "-" + entry.id : entry.id));
}

/** 묶기 기준 목록을 열 id · 단위 · 단계 방식으로 나눈다 */
export function splitGroupBy<T>(entries: ReadonlyArray<GroupByEntry<T>> | undefined) {
  const ids: string[] = [];
  const transforms: NonNullable<SearchState["groupingTransforms"]> = {};
  const cascade: NonNullable<SearchState["groupingCascade"]> = {};
  for (const entry of entries ?? []) {
    if (typeof entry === "string") { ids.push(entry); continue; }
    ids.push(entry.id);
    if (entry.transform) transforms[entry.id] = entry.transform;
    if (entry.cascade) cascade[entry.id] = entry.cascade;
  }
  return { ids, transforms, cascade };
}

/** `data: undefined` — 받는 중 */
export const LOADING_STATUS: ClientTableStatus = { isLoading: true, isInitialLoading: true };

/** `remember` 는 저장 이름이 있어야 한다 — `urlSync` 는 주소 파라미터(`paramKey`, 기본 `tp`)를 쓰므로 `key` 가 없어도 된다 */
export function checkNamedFeatures(options: { key?: string; remember?: unknown }): void {
  if (options.remember && !options.key) {
    throw new Error(`[koko-table] useKokoTable: remember 는 저장할 이름이 필요합니다 — key 를 주세요 (예: key: "orders").`);
  }
}

/** `searchIn` 검사 — 빈 목록은 `features.search: false` 와 겹치고, 글자 열이 아닌 열은 서버가 볼 수 없다 */
export function checkSearchIn<T extends RowData>(searchIn: readonly string[] | undefined, columns: TableColumnDefs<T>): void {
  if (searchIn === undefined) return;
  if (searchIn.length === 0) {
    throw new Error("[koko-table] searchIn: [] 은 쓰지 않습니다 — 위쪽 검색창을 없애려면 features: { search: false } 를 쓰세요.");
  }
  const byKey = new Map(flattenColumnDefs(columns).map((column) => [columnKey(column), column] as const));
  for (const id of searchIn) {
    const column = byKey.get(id);
    // 선언하지 않은 경로(N:1 대상 `supplier.name` 등)는 서버 필드일 수 있어 받는다 — 서버가 버리면 응답 meta 비교가 알린다
    if (!column || isVirtualColumn(column)) continue;
    const kind = resolveDataKind(column);
    if (kind !== "text") {
      throw new Error(`[koko-table] searchIn: "${id}" 는 ${kind} 열이라 글자로 찾을 수 없습니다 — 글자 열만 넣으세요.`);
    }
  }
}

/** `select.actions(rows, table)` → 안쪽의 `actions(rows)` — 표 객체는 그릴 때 읽는다 */
function withTable<T extends RowData>(
  select: Exclude<NonNullable<KokoTableOptions<T>["select"]>, boolean>,
  table: (() => KokoTableInstance<T>) | undefined,
): TableRowSelect<T> {
  const { actions, ...rest } = select;
  if (!actions) return rest;
  return { ...rest, actions: (rows: T[]) => actions(rows, table!()) };
}

/** 임베드 모양에서 접는 화면 도구 — 정렬 · 쪽 · 걸린 조건 보기(링크가 건 조건이 보여야 한다)는 둔다 */
const EMBED_OFF: Partial<Record<TableFeature, boolean>> = {
  filters: false, search: false, group: false,
  columnMenu: false, columnDrag: false, columnResize: false, columnVisibility: false,
};

// 같은 열 묶음을 여러 표가 공유한다. 정책마다 한 번만 풀고 바뀐 가지 밖은 참조를 유지한다.
const groupingCache = {
  allow: new WeakMap<object, unknown>(),
  deny: new WeakMap<object, unknown>(),
};

function resolveColumnGrouping<T extends RowData>(columns: TableColumnDefs<T>, fallback: boolean): TableColumnDefs<T> {
  const cache = fallback ? groupingCache.allow : groupingCache.deny;
  // 원본 배열이 키이므로 저장한 결과도 같은 행 타입이다.
  const cached = cache.get(columns) as TableColumnDefs<T> | undefined;
  if (cached) return cached;
  const next = columns.map((column) => {
    if ("columns" in column && column.columns) {
      const children = resolveColumnGrouping<T>(column.columns, fallback);
      return children === column.columns ? column : { ...column, columns: children };
    }
    const hasValue = ("accessorKey" in column && !!column.accessorKey)
      || ("accessorFn" in column && typeof column.accessorFn === "function");
    const eligible = hasValue && !isVirtualColumn(column);
    const enableGrouping = eligible && (column.enableGrouping ?? (fallback && !isNeverVisible(column)));
    return column.enableGrouping === enableGrouping ? column : { ...column, enableGrouping };
  });
  const result = next.every((column, i) => column === columns[i]) ? columns : next;
  cache.set(columns, result);
  return result;
}

/** 공개 옵션을 안쪽 정의로 */
export function toDefinition<T extends RowData>(options: KokoTableOptions<T>, ctx: NormalizeContext<T>): TableDefinition<T> {
  const { app, source } = ctx;
  checkNamedFeatures(options);
  checkSearchIn(options.searchIn as readonly string[] | undefined, options.columns);
  // 임베드는 보기만 — 조건 · 열 도구를 접는다. 앱이 직접 켠 기능은 이긴다
  const own = resolveFeatures(app?.features, options.features);
  const on = resolveFeatures(app?.features, options.embed ? { ...EMBED_OFF, ...options.features } : options.features);
  const initial = options.initial ?? {};
  const group = splitGroupBy(initial.groupBy);
  const sorting = toSortEntries(initial.sort);
  const pageSize = on.page || options.infinite ? (initial.pageSize ?? app?.pageSize) : PAGE_SIZE_ALL;

  const searchState: Partial<SearchState> = {};
  if (initial.filters) {
    // 빈 값(undefined · null · "")은 조건이 아니다 — `filters: { status: opts.status }` 를 삼항 없이 쓰게
    searchState.columnFilters = Object.entries(initial.filters)
      .filter(([, value]) => value !== undefined && value !== null && value !== "")
      .map(([id, value]) => ({ id, value }));
  }
  if (initial.filterStages) searchState.filterStages = initial.filterStages;
  if (initial.search !== undefined) searchState.globalFilter = initial.search;
  if (sorting) searchState.sorting = sorting;
  if (pageSize !== undefined || initial.page !== undefined) {
    searchState.pagination = { pageIndex: options.infinite ? 0 : initial.page ?? 0, pageSize: pageSize ?? getTableDefaults().pageSize };
  }
  if (Object.keys(group.transforms).length) searchState.groupingTransforms = group.transforms;
  if (Object.keys(group.cascade).length) searchState.groupingCascade = group.cascade;
  // 처음 식 열 — 서버 모드는 서버가, 클라이언트 모드는 엔진이 같은 뜻으로 계산한다
  if (initial.formulaColumns?.length) {
    searchState.virtualColumns = {};
    searchState.virtualColumnNames = {};
    initial.formulaColumns.forEach(({ name, expr, type }, index) => {
      const slot = `vc_${index + 1}`;
      searchState.virtualColumns![slot] = type ? { expr, type } : { expr };
      searchState.virtualColumnNames![slot] = name;
    });
  }

  const features: TableFeatures<T> = {
    columnMenu: on.columnMenu,
    columnDrag: on.columnDrag,
    columnVisibilityMenu: on.columnVisibility,
    filterStatus: on.appliedFilters,
    filters: on.filters,
    page: on.page,
    ...(options.infinite ? { infinite: true } : {}),
    group: on.group,
    ...(on.search ? {} : { globalFilter: false }),
    ...(app?.columnResizeMode ? { columnResizeMode: app.columnResizeMode } : {}),
  };
  const formula = options.formulaColumns;
  if (formula) {
    features.virtualColumns = formula === true ? true : {
      ...(formula.max !== undefined ? { maxSlots: formula.max } : {}),
      ...(formula.filter !== undefined ? { enableFilter: formula.filter } : {}),
      ...(formula.apply ? { applyImmediately: formula.apply !== "button" } : {}),
    };
  }

  // 묶기 도구를 꺼도 개발자가 준 처음 묶기는 건다 — 엔진은 켜고 화면 도구만 끈다(features.group)
  const groupingOn = on.group || group.ids.length > 0;
  const expand = initial.expand;

  // 임베드가 접은 것만 링크의 조건을 받는다 — 앱이 끈 조건(잠근 필터)은 임베드여도 링크로 못 연다
  const embed = options.embed
    ? { ...(options.embed === true ? {} : options.embed), folded: { filters: own.filters, search: own.search } }
    : undefined;
  const select = embed ? undefined : options.select;
  const detail = options.detail;
  const apply = options.apply ?? app?.apply;

  const definition: TableDefinition<T> = {
    key: ctx.key,
    columns: resolveColumnGrouping(options.columns, options.columnDefaults?.group ?? app?.columnDefaults?.group ?? DEFAULT_COLUMN_GROUP),
    ...(source.mode === "client"
      ? { mode: "client" as const, data: source.data, ...(source.status ? { status: source.status } : {}) }
      : { mode: "server" as const, server: source.server }),
    ...(Object.keys(searchState).length ? { initial: searchState } : {}),
    ...(initial.operators ? { initialOperators: initial.operators } : {}),
    search: {
      ...(apply ? { mode: apply === "instant" ? "auto" as const : "button" as const } : {}),
      // 앱의 지연은 입력 즉시 조회에만 — 버튼 방식에서 바로 반영되는 열(선택 · 체크)은 지연 없이 0 이다
      ...(apply === "instant" && app?.debounceMs !== undefined ? { debounceMs: app.debounceMs } : {}),
    },
    ...(options.searchIn ? { globalFilterFields: options.searchIn as string[] } : {}),
    ...(options.urlSync !== undefined ? { urlSync: options.urlSync } : {}),
    ...((options.remember ?? app?.remember) !== undefined ? { remember: options.remember ?? app?.remember } : {}),
    ...(options.history !== undefined ? { history: options.history } : {}),
    grouping: {
      enabled: groupingOn,
      ...(group.ids.length ? { initial: group.ids } : {}),
      // 두 모드 같은 깊이 — 클라이언트 묶기(useGrouping)도 initialExpandDepth 까지만 펼친다
      ...(expand === "all" ? { initialExpanded: true, initialExpandDepth: Number.POSITIVE_INFINITY } : {}),
      ...(typeof expand === "number" ? { initialExpanded: expand > 0, initialExpandDepth: expand } : {}),
    },
    row: {
      ...((options.rowId ?? app?.rowId) ? { id: options.rowId ?? app?.rowId } : {}),
      ...(select ? { select: select === true ? true : withTable(select, ctx.table) } : {}),
      ...(detail ? { detail: typeof detail === "function" ? { render: (row: T) => detail(row) } : detail } : {}),
      ...(options.rowActions && !embed ? { actions: options.rowActions } : {}),
      ...(options.rowNumbers ? { numbers: options.rowNumbers } : {}),
    },
    features,
    ...(options.edit && !embed ? { edit: options.edit } : {}),
    ...(embed ? { embed } : {}),
    ...(options.cellErrors ? { fieldErrors: toFieldErrors(options.cellErrors) } : {}),
    tableOptions: {
      enableSorting: on.sort,
      enableMultiSort: on.multiSort,
      enableColumnResizing: on.columnResize,
      // 묶기 기능이 켜져 있으면 머리를 그룹 바로 끌 수 있다 (useHeaderCell 은 enableGrouping === true 를 본다)
      ...options.tanstack,
      meta: { ...options.tanstack?.meta, [GROUP_TOOLS]: on.group },
      enableGrouping: on.group && (options.tanstack?.enableGrouping ?? true),
    },
  };
  return definition;
}
