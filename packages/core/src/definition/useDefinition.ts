import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  createRow, functionalUpdate, type OnChangeFn, type Row, type RowData, type RowSelectionState, type TableOptions,
} from "@tanstack/react-table";
import { editOf } from "../columns/editMeta";
import { flattenColumnDefs } from "../columns/read";
import type { TableColumnDefs } from "../types/column";
import type { TableData } from "../types/data";
import type { DataTable } from "../types/table";
import type { SearchState, TableSearch, TableSearchOptions } from "../state/search";
import type { TableBundle, TableBundleGrouping, TableColumnsTransform, TableDefinition } from "./types";
import { resolveDefinitionMode, resolveRowSelect, validateTableDefinition } from "./types";
import { hasIndexIds, idFieldOrIndex, rowContextOf, rowIdField } from "../rows/rowId";
import type { AggregationSpec } from "../grouping/aggregate";
import { runClientQuery } from "../client/runClientQuery";
import { DEFAULT_GROUP_BATCH_SIZE, PAGE_SIZE_ALL, getTableDefaults } from "../defaults";
import { useClientInfinite, useClientMore } from "../pagination/infinite";
import { useLastPage } from "../pagination/usePagination";
import { useAppDefaults } from "../options/appDefaults";
import { FILTERS_FROM_URL, LABEL_COLUMNS, RESTART, useTableSearch, type Restart } from "../state/useTableSearch";
import { useTableData } from "../hooks/useTableData";
import { useHydrating } from "../hooks/useHydrating";
import { useColumnLoads } from "../hooks/useColumnLoads";
import { useDataTable } from "../hooks/useDataTable";
import { useGrouping } from "../grouping/useGrouping";
import { useAggregationRegistry } from "../grouping/aggregationRegistry";
import { readUrlSearchState, useUrlSync, type UrlSync } from "../state/useUrlSync";
import { useSearchHistory, type SearchHistory } from "../state/useSearchHistory";

/** 비어 있는 그룹 배열의 고정 참조 — 렌더마다 새 배열이면 그룹 트리 메모가 매번 무효화된다 */
const EMPTY_GROUPING: string[] = [];

/** 정의가 직접 쓴 검색 초기값 — `initial` 위에 `grouping.initial/aggregation` 을 깐다. 주소창 정규화의 `trusted` 이기도 하다 */
function definitionInitial<T extends RowData>(definition: TableDefinition<T>): Partial<SearchState> | undefined {
  let initial: Partial<SearchState> | undefined = definition.initial;
  const grouping = definition.grouping;
  if (grouping?.initial && initial?.grouping === undefined) {
    initial = { ...initial, grouping: [...grouping.initial] };
  }
  if (grouping?.aggregation && initial?.aggregation === undefined) {
    initial = { ...initial, aggregation: grouping.aggregation };
  }
  return initial;
}

/**
 * 꺼진 기능의 상태 칸 — 주소에서 온 값은 받지 않고 정의의 처음 상태만 건다(`features: { group: false }` + 처음 묶기는
 * '묶여 고정된 표'). 공유 링크로 잠근 표를 풀거나, 묶기를 모르는 백엔드에 묶기 요청을 보내지 않게 한다.
 */
export function disabledStateKeys<T extends RowData>(definition: TableDefinition<T>): Array<keyof SearchState> {
  const features = definition.features ?? {};
  const keys: Array<keyof SearchState> = [];
  if (features.group === false) keys.push("grouping", "groupingTransforms", "groupingCascade");
  // 임베드가 접은 칸은 링크에 실린 조건 · 검색어를 그대로 건다. 앱이 끈 칸(잠근 조건)은 임베드여도 버린다
  const folded = definition.embed?.folded;
  if (features.filters === false && !folded?.filters) keys.push("columnFilters", "columnFilterFns", "filterStages");
  if (features.globalFilter === false && !folded?.search) keys.push("globalFilter");
  if (definition.tableOptions?.enableSorting === false) keys.push("sorting");
  // 무한 스크롤 표는 쪽 막대를 꺼도 묶으면 쪽으로 나눈다 — 묶지 않았을 때의 쪽 번호는 `useTableSearch` 가 지운다
  if (features.page === false && !features.infinite) keys.push("pagination");
  return keys;
}

/**
 * 주소창의 값이 정의 초기값을 마지막에 덮는다 (공유 링크가 기본값을 이긴다).
 * `filtersFromUrl` 은 필터 목록이 주소에서 왔는가다 — 열의 `filter.defaultValue` 도 그 목록을 덧쓰지 않는다.
 */
function resolveInitialSearch<T extends RowData>(
  definition: TableDefinition<T>,
  base: Partial<SearchState> | undefined,
  trusted: Partial<SearchState> | undefined,
  pageSize: number,
): { value: Partial<SearchState> | undefined; filtersFromUrl: boolean; linked: boolean } {
  if (!definition.urlSync) return { value: base, filtersFromUrl: false, linked: false };
  const options = typeof definition.urlSync === "object" ? definition.urlSync : {};
  const drop = disabledStateKeys(definition);
  const fromUrl = readUrlSearchState({
    ...options,
    columns: definition.columns,
    sanitize: { pageSize, ...options.sanitize, trusted, drop },
  });
  return {
    value: fromUrl ? { ...base, ...fromUrl } : base,
    filtersFromUrl: fromUrl?.columnFilters !== undefined && !drop.includes("columnFilters"),
    linked: fromUrl !== undefined,
  };
}

/**
 * 그룹을 끈 정의는 어디서 온 그룹 상태(`initial` · `grouping.initial` · 주소)도 받지 않는다 —
 * 남겨 두면 요청에 `grouping` 이 실려 서버가 그룹 노드만 돌려주고 표가 빈다
 */
function withoutDisabledGrouping<T extends RowData>(
  definition: TableDefinition<T>,
  state: Partial<SearchState> | undefined,
): Partial<SearchState> | undefined {
  if (definition.grouping?.enabled || !state) return state;
  const rest = { ...state };
  delete rest.grouping;
  delete rest.groupingTransforms;
  delete rest.groupingCascade;
  return rest;
}

/** `useDefinitionSearch` 가 돌려주는 검색 묶음이다 — 검색 상태와, 정의에서 켠 경우의 URL 동기화·검색 이력을 담는다. */
export interface DefinitionSearch<T extends RowData> {
  /** 검색 상태와 조건 변경 API. */
  search: TableSearch<T>;
  /** URL과 검색 상태 동기화 결과. */
  urlSync?: UrlSync;
  /** 검색 상태 되돌리기·앞으로 가기 API. */
  history?: SearchHistory;
}

/**
 * 1층 + 애드온 — 정의에서 검색 상태·URL 동기화·이력을 만든다.
 * 클라이언트(`useClientTable`)와 서버(`useServerTable`) 조립이 공유하는 부분이다.
 */
export function useDefinitionSearch<T extends RowData>(definition: TableDefinition<T>): DefinitionSearch<T> {
  const appPageSize = useAppDefaults().pageSize;
  // 초기값은 마운트 시 한 번만 계산한다 — URL 읽기가 렌더마다 돌면 popstate 복원과 경쟁한다
  const initialRef = useRef<{
    trusted: Partial<SearchState> | undefined; value: Partial<SearchState> | undefined; filtersFromUrl: boolean; linked: boolean;
  } | null>(null);
  const hydrating = useHydrating();
  const readInitial = (urlSync: typeof definition.urlSync) => {
    const base = definitionInitial(definition);
    // 정의의 연산자(`initialOperators`)도 정의가 쓴 것이다 — 빠지면 선언 안 된 조건이 서버 기본 연산자로 넓어진다
    const trusted = definition.initialOperators
      ? { ...base, columnFilterFns: { ...definition.initialOperators, ...base?.columnFilterFns } }
      : base;
    const { value, ...rest } = resolveInitialSearch({ ...definition, urlSync }, base, trusted, appPageSize);
    return { trusted, value: withoutDisabledGrouping(definition, value), ...rest };
  };
  if (initialRef.current === null) initialRef.current = readInitial(hydrating ? undefined : definition.urlSync);

  const searchOptions: TableSearchOptions<T> & { debounceMs?: number; [FILTERS_FROM_URL]?: boolean; [LABEL_COLUMNS]?: TableColumnDefs<T> } = {
    [LABEL_COLUMNS]: definition.tableOptions?.columns as TableColumnDefs<T> | undefined,
    [FILTERS_FROM_URL]: initialRef.current.filtersFromUrl,
    columns: definition.columns,
    initial: initialRef.current.value,
    initialOperators: definition.initialOperators,
  };
  // `TableSearchOptions.debounceMs` 는 1층이 지원할 때만 의미가 있다 — 없으면 무시된다
  if (definition.search?.debounceMs !== undefined) searchOptions.debounceMs = definition.search.debounceMs;
  if (definition.search?.mode !== undefined) searchOptions.searchMode = definition.search.mode;
  // 그룹핑 없이도 집계를 싣는다 — 옛 wire 와 맞추려는 소비자용
  if (definition.search?.alwaysSendAggregation !== undefined) {
    searchOptions.alwaysSendAggregation = definition.search.alwaysSendAggregation;
  }
  // 위쪽 검색창의 대상 열 — 클라이언트 엔진과 같은 목록을 요청에 실어 서버도 같은 열을 본다
  if (definition.globalFilterFields) searchOptions.globalFilterFields = definition.globalFilterFields;
  if (definition.features?.infinite) searchOptions.infinite = true;
  const search = useTableSearch<T>(searchOptions);

  // 서버는 주소를 모른다 — 서버가 그린 화면을 그대로 이어받은 뒤에 링크의 조건을 건다. 첫 요청 · 주소 쓰기 · 이력은 그다음이다
  useLayoutEffect(() => {
    if (!hydrating) return;
    const start = readInitial(definition.urlSync);
    if (!start.linked) return;
    initialRef.current = start;
    (search as { [RESTART]?: Restart })[RESTART]?.(start.value, start.filtersFromUrl);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const urlOptions = definition.urlSync
    ? (typeof definition.urlSync === "object" ? definition.urlSync : {})
    : undefined;
  const urlSync = useUrlSync(search, {
    enabled: !!urlOptions && !hydrating,
    paramKey: urlOptions?.paramKey,
    fallback: urlOptions?.fallback,
    // 초기 읽기(`resolveInitialSearch`)와 같은 정규화 옵션으로 뒤로/앞으로 복원도 거른다
    sanitize: urlOptions
      ? { pageSize: appPageSize, ...urlOptions.sanitize, trusted: initialRef.current.trusted, drop: disabledStateKeys(definition) }
      : undefined,
  });

  const historyLimit = typeof definition.history === "object" ? definition.history.limit : undefined;
  const history = useSearchHistory(search, { limit: historyLimit, enabled: !!definition.history && !hydrating });

  return useMemo(
    (): DefinitionSearch<T> => ({
      search,
      urlSync: urlOptions ? urlSync : undefined,
      history: definition.history ? history : undefined,
    }),
    [search, urlSync, history, !!urlOptions, !!definition.history],
  );
}

/**
 * `row` → TanStack 옵션. 내장 기본(`enableColumnResizing`·`columnResizeMode`·`getRowId`)이
 * 그 위에, `definition.tableOptions` 가 맨 위에 덮이고 행 id 는 `row.id` 가 우선한다.
 * 아무도 행 id 를 주지 않으면 행 자료의 `id` 칸, 그것도 없으면 쪽 안 순번이다.
 */
export function definitionTableOptions<T extends RowData>(definition: TableDefinition<T>): Partial<TableOptions<T>> {
  const features = definition.features ?? {};
  const options: Partial<TableOptions<T>> = { getRowId: idFieldOrIndex };

  const select = resolveRowSelect(definition);
  if (select) {
    const can = select.can;
    options.enableRowSelection = can ? (row) => can(row.original, rowContextOf(row)) : true;
    if (select.multi === false) options.enableMultiRowSelection = false;
  }
  const canExpand = definition.row?.detail?.can;
  if (canExpand) options.getRowCanExpand = (row) => canExpand(row.original, rowContextOf(row));

  const defaults = getTableDefaults();
  /**
   * 폭 조절 방식 — 표(`features`)가 앱 기본값보다 우선한다.
   *
   * `"guide"` 는 **mui 가 직접 끄는 방식**이라 TanStack 은 모른다. 자기 핸들러가 아무것도 안 하도록
   * `onEnd` 로 넘기고, 안내선을 켜는 것은 `TableContent` 가 같은 축을 따로 읽어서 한다.
   * 그래서 `tableOptions.columnResizeMode` 를 `"onEnd"`/`"onChange"` 로 박아도 **안내선은 꺼지지 않는다** —
   * 그 둘은 TanStack 에게 하는 말이고, 안내선 스위치가 아니다. 끄려면 `features.columnResizeMode` 를 쓴다.
   */
  const resizeMode = features.columnResizeMode ?? defaults.columnResizeMode;
  const appOptions: Partial<TableOptions<T>> = {
    enableColumnResizing: defaults.enableColumnResizing,
    ...(resizeMode ? { columnResizeMode: resizeMode === "guide" ? "onEnd" as const : resizeMode } : {}),
    ...(defaults.getRowId ? { getRowId: defaults.getRowId } : {}),
  };
  const merged: Partial<TableOptions<T>> = { ...options, ...appOptions, ...definition.tableOptions };
  const ownId = definition.row?.id;
  if (ownId) merged.getRowId = (row, index) => ownId(row, index);
  return merged;
}

/** 앱이 행 id 를 어디에서도 주지 않았다 — 자료의 `id` 칸, 없으면 순번이 행 id 다 */
function rowIdIsImplicit<T extends RowData>(definition: TableDefinition<T>): boolean {
  return !(definition.row?.id || definition.tableOptions?.getRowId || getTableDefaults().getRowId);
}

/** 자료의 `id` 칸이 겹치는 첫 값 — 겹치면 두 행이 같은 행 id 가 되어 함께 골라지고 그려지는 키도 겹친다 */
function duplicateIdField(rows: ReadonlyArray<unknown>): string | undefined {
  const seen = new Set<string>();
  for (const row of rows) {
    const id = rowIdField(row);
    if (id === undefined) continue;
    if (seen.has(id)) return id;
    seen.add(id);
  }
  return undefined;
}

/** 행 id 에 매인 상태(선택 · 펼침 · 표 안 편집)를 켠 정의인가 */
function keepsRowState<T extends RowData>(definition: TableDefinition<T>): boolean {
  if (definition.row?.select || definition.row?.detail || definition.edit?.mode === "row") return true;
  return !definition.embed && definition.edit?.mode !== "modal" && flattenColumnDefs(definition.columns).some((column) => editOf(column)?.enabled);
}

/** 경고를 이미 낸 정의 key — 마운트·StrictMode 재실행마다 같은 말을 반복하지 않는다 */
const rowIdWarned = new Set<string>();

/**
 * 선택·펼침·편집을 켰는데 행 id 가 순번이면 한 번 경고한다 — 쪽을 넘기거나 정렬·재조회로 순번이 바뀌면
 * 펼친 행이 다른 행으로 옮겨 가고, 선택과 저장하지 않은 편집은 버린다. 읽기 전용 화면은 문제가 없어 보지 않는다.
 * 자료가 와야 `id` 칸이 있는지 알 수 있어 행이 없으면 아직 판단하지 않는다.
 *
 * 열 정의가 아니라 **조립할 때** 본다 — 행 id 를 정하는 앱 기본값(`<KokoProvider defaults={{ rowId }}>`)은 렌더 때에야 안다.
 */
function warnIfRowIdIsIndex<T extends RowData>(definition: TableDefinition<T>, rows: ReadonlyArray<T>): void {
  if (rows.length === 0) return;
  if (rowIdWarned.has(definition.key) || typeof console === "undefined") return;
  const duplicate = duplicateIdField(rows);
  if (duplicate !== undefined) {
    rowIdWarned.add(definition.key);
    console.warn(
      `[kokotable] "${definition.key}": 자료의 \`id\` 칸 "${duplicate}" 가 여러 행에 있어 행 id 가 겹칩니다 — ` +
        "겹친 행은 함께 골라지고 그려지는 키도 겹칩니다. `row.id` 로 행마다 다른 id 를 주세요.",
    );
    return;
  }
  if (!keepsRowState(definition) || !hasIndexIds(rows)) return;
  rowIdWarned.add(definition.key);
  console.warn(
    `[kokotable] "${definition.key}": 선택·펼침·편집을 켰는데 행 id 가 쪽 안 순번입니다 — ` +
      "표 옵션 `rowId`(또는 앱 기본 `<KokoProvider defaults={{ rowId }}>`)를 주거나 자료에 `id` 칸을 두세요. " +
      "순번이면 정렬·재조회 뒤 펼친 행이 다른 행으로 옮겨 가고, 그 자리의 내용이 바뀌거나 쪽을 넘기면 선택과 저장하지 않은 편집을 버립니다.",
  );
}

function selectionStateOf(ids: ReadonlyArray<string>): RowSelectionState {
  const state: RowSelectionState = {};
  for (const id of ids) state[id] = true;
  return state;
}

function selectedIdsOf(state: RowSelectionState): string[] {
  return Object.keys(state).filter((id) => state[id]);
}

/**
 * `row.select.selected` · `onSelectedChange` → TanStack `rowSelection` 상태와 그 바꾸개.
 * 앱이 `tableOptions` 로 `rowSelection` 을 직접 쥐면 그쪽을 그대로 둔다.
 */
function useRowSelectionOptions<T extends RowData>(definition: TableDefinition<T>): Partial<TableOptions<T>> | undefined {
  const select = resolveRowSelect(definition);
  const own = definition.tableOptions;
  const active = !!select && (select.selected !== undefined || select.onSelectedChange !== undefined)
    && own?.state?.rowSelection === undefined && own?.onRowSelectionChange === undefined;
  const [inner, setInner] = useState<RowSelectionState>(() => own?.initialState?.rowSelection ?? {});
  const selected = select?.selected;
  const rowSelection = useMemo(() => (selected ? selectionStateOf(selected) : inner), [selected, inner]);

  const latest = useRef({ rowSelection, selected, onSelectedChange: select?.onSelectedChange });
  latest.current = { rowSelection, selected, onSelectedChange: select?.onSelectedChange };
  const onRowSelectionChange = useCallback<OnChangeFn<RowSelectionState>>((updater) => {
    const { rowSelection: current, selected: controlled, onSelectedChange } = latest.current;
    const next = functionalUpdate(updater, current);
    if (next === current) return;
    // 다시 그리기 전에 한 번 더 바꿀 수 있다(한꺼번에 끝난 두 삭제) — 다음 것이 이 결과에서 이어 가게 한다
    if (controlled === undefined) setInner(latest.current.rowSelection = next);
    onSelectedChange?.(selectedIdsOf(next));
  }, []);

  return useMemo(
    () => (active ? { state: { rowSelection }, onRowSelectionChange } : undefined),
    [active, rowSelection, onRowSelectionChange],
  );
}

/**
 * 전체 자료의 행 id — 표가 매기는 것과 같게, 하위 행까지. 쪽 안의 자리만 아는 앱의 `rowId` 처럼 전체에 매길 수 없으면 `undefined`
 */
function allRowIds<T extends RowData>(table: DataTable<T>, data: T[]): ReadonlySet<string> | undefined {
  const { getRowId, getSubRows } = table.options;
  if (!getRowId) return undefined;
  const ids = new Set<string>();
  const walk = (rows: T[], parent?: Row<T>) => rows.forEach((row, index) => {
    const id = getRowId(row, index, parent);
    ids.add(id);
    const children = getSubRows?.(row, index);
    if (children?.length) walk(children, createRow(table, id, row, index, parent ? parent.depth + 1 : 0, undefined, parent?.id));
  });
  try {
    walk(data);
    return ids;
  } catch {
    return undefined;
  }
}

/**
 * 클라이언트 모드는 전체 자료를 안다 — 앞 자료에 있다가 새 자료에서 사라진 행을 선택에서도 뺀다. 두면 일괄 작업이 지워진 행을 다시 받는다.
 * 다른 쪽 · 거른 행은 자료에 있으므로 남는다. 앱이 접거나 거른 행을 빼고 넘기면 `select.exists` 가 가른다. 받는 중 · 실패한 자료는 보지 않는다.
 */
function useDeselectRemoved<T extends RowData>(table: DataTable<T>, definition: TableDefinition<T>): void {
  const { data, status } = definition;
  const settled = !(status?.isLoading || status?.isInitialLoading || status?.isError);
  // `tableOptions` 로 선택을 직접 켠 표도 있다. 선택을 잠시 끈 표는 보지 않는다 — 켜면 끄기 전에 본 자료와 견준다
  const own = definition.tableOptions;
  const selectable = !!(definition.row?.select || own?.enableRowSelection || own?.state?.rowSelection || own?.initialState?.rowSelection);
  /** 마지막으로 본 자료와 그때 매긴 id — 앱의 `rowId` 는 지금 자료만 알 수 있어 앞 자료에는 다시 부르지 않는다 */
  const last = useRef<{ data: T[]; ids: ReadonlySet<string> | undefined }>(undefined);
  const select = definition.row?.select;
  const exists = typeof select === "object" ? select.exists : undefined;
  useEffect(() => {
    if (!selectable || !settled || !data) return;
    const before = last.current?.ids;
    // 접어 둔 행만 없어지면 `data` 는 그대로고 `exists` 의 답만 바뀐다
    const now = last.current?.data === data ? before : allRowIds(table, data);
    last.current = { data, ids: now };
    if (!before || !now) return;
    const isRemoved = (id: string) => !now.has(id) && (exists ? !exists(id) : before.has(id));
    if (!selectedIdsOf(table.getState().rowSelection ?? {}).some(isRemoved)) return;
    table.setRowSelection((prev) => selectionStateOf(selectedIdsOf(prev).filter((id) => !isRemoved(id))));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 자료나 `exists` 가 바뀔 때만 본다
  }, [table, data, settled, selectable, exists]);
}

/** `useDefinitionTable` 의 입력이다 — 표 정의와, 이미 만든 검색 상태·데이터를 함께 넘긴다. */
export interface UseDefinitionTableOptions<T extends RowData> {
  /** 표의 열·행·기능 정의. */
  definition: TableDefinition<T>;
  /** 검색 상태와 조건 변경 API. */
  search: TableSearch<T>;
  /** 조회 상태와 결과 행. */
  data: TableData<T>;
  /** 지금은 고를 수 없는 행 — 곧 새 조건의 행으로 바뀔 앞 조건의 행. 고르면 사라진 행의 id 가 선택에 남는다 */
  lockedRows?: ReadonlySet<T>;
}

/**
 * `useDefinitionTable` 이 돌려주는 값이다 — TanStack 인스턴스와 지금 쓰는 컬럼 목록, 그 목록을 등록하는 함수.
 * `setTableColumns` 는 고정 목록이나 정의 컬럼에 적용할 변환을 받고, `null` 이면 정의 컬럼으로 돌아간다.
 */
export interface DefinitionTable<T extends RowData> {
  /** 정의와 검색·데이터를 결합한 표 인스턴스. */
  table: DataTable<T>;
  /** 현재 적용한 열 정의. */
  tableColumns: TableColumnDefs<T>;
  /** 열 정의를 교체하거나 변환한다. null이면 정의의 열로 복원한다. */
  setTableColumns: (columns: TableColumnDefs<T> | TableColumnsTransform<T> | null) => void;
}

/** 등록된 3층 컬럼 — 고정 목록 또는 정의 컬럼에 렌더마다 적용할 변환 */
type RegisteredColumns<T extends RowData> =
  | { kind: "list"; columns: TableColumnDefs<T> }
  | { kind: "transform"; transform: TableColumnsTransform<T> };

/**
 * 3층 — 정의의 `row`/`features`/`tableOptions` 로 TanStack 인스턴스를 만든다.
 *
 * 표시 전용 열(선택·확장·번호·액션)과 식 열은 렌더러 패키지가 만든다(코어는 MUI 를 모른다).
 * 그래서 컬럼 목록을 **등록하는 자리**(`setTableColumns`)를 둔다 — `KokoTableScreen` 이 마운트 시
 * `withDisplayColumns(...)` 결과를 넣고, 직접 조립하는 화면은 원하는 목록을 넣는다.
 */
export function useDefinitionTable<T extends RowData>(options: UseDefinitionTableOptions<T>): DefinitionTable<T> {
  const { definition, search, data, lockedRows } = options;
  const [registered, setRegistered] = useState<RegisteredColumns<T> | null>(null);
  // 변환은 **렌더 중에** 적용한다 — 정의 컬럼이 렌더마다 새 배열이어도(인라인 정의) 상태를 다시 쓰지 않는다.
  // 예전에는 렌더러가 완성된 목록을 effect 로 상태에 넣어, 인라인 컬럼이면 effect → setState → 렌더 → 새 목록 →
  // effect … 로 "Maximum update depth exceeded" 에 빠졌다.
  const tableColumns = useMemo((): TableColumnDefs<T> => {
    if (!registered) return definition.columns;
    return registered.kind === "list" ? registered.columns : registered.transform(definition.columns);
  }, [registered, definition.columns]);

  const setTableColumns = useCallback((columns: TableColumnDefs<T> | TableColumnsTransform<T> | null) => {
    setRegistered((prev) => {
      if (columns === null) return null;
      if (typeof columns === "function") {
        return prev?.kind === "transform" && prev.transform === columns ? prev : { kind: "transform", transform: columns };
      }
      return prev?.kind === "list" && prev.columns === columns ? prev : { kind: "list", columns };
    });
  }, []);

  // 정의는 렌더마다 새 객체다 — 모든 행을 훑는 일은 행이나 판단이 바뀔 때만 한다
  const implicitIds = rowIdIsImplicit(definition);
  useEffect(() => {
    if (implicitIds) warnIfRowIdIsIndex(definition, data.rows);
  }, [definition.key, data.rows, implicitIds, keepsRowState(definition)]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectionOptions = useRowSelectionOptions(definition);
  const tableOptions = useMemo((): Partial<TableOptions<T>> => {
    const base = definitionTableOptions(definition);
    const can = base.enableRowSelection;
    if (can && lockedRows?.size) {
      base.enableRowSelection = (row) => !lockedRows.has(row.original) && (typeof can === "function" ? can(row) : true);
    }
    if (!selectionOptions) return base;
    return { ...base, ...selectionOptions, state: { ...base.state, ...selectionOptions.state } };
  }, [definition, selectionOptions, lockedRows]);
  const table = useDataTable<T>({
    columns: tableColumns,
    search,
    data,
    fieldErrors: definition.fieldErrors,
    tableOptions,
  });

  // 행 id 가 순번이면 쪽마다 같은 id 가 되풀이된다 — 쪽을 넘길 때 선택을 지워 다른 쪽의 같은 순번 행이 골라져 보이지 않게
  const { pageIndex, pageSize } = search.params.pagination;
  // 이어받는 첫 렌더의 쪽은 세지 않는다 — 곧 걸리는 링크의 쪽은 사용자가 넘긴 것이 아니다
  const pageKey = useHydrating() ? undefined : `${pageIndex}:${pageSize}`;
  const lastPageKey = useRef(pageKey);
  // 자료가 비어 있는 동안(쪽을 넘겨 불러오는 중, 거른 결과 0건)은 순번인지 알 수 없다 — 마지막으로 본 자료의 판단을 쓰고,
  // 아직 아무 자료도 못 봤으면 지운다(그때는 지울 선택도 쪽 밖에서 온 것뿐이다)
  const lastIndexIds = useRef<boolean | undefined>(undefined);
  const indexIds = useMemo(() => implicitIds && hasIndexIds(data.rows), [implicitIds, data.rows]);
  if (data.rows.length > 0) lastIndexIds.current = indexIds;
  const clearsOnPage = !!definition.row?.select && implicitIds && (lastIndexIds.current ?? true);
  useEffect(() => {
    const before = lastPageKey.current;
    if (before === pageKey) return;
    lastPageKey.current = pageKey;
    if (before !== undefined && clearsOnPage && Object.keys(table.getState().rowSelection ?? {}).length > 0) table.setRowSelection({});
  }, [pageKey, clearsOnPage, table]);

  return useMemo(
    (): DefinitionTable<T> => ({ table, tableColumns, setTableColumns }),
    [table, tableColumns, setTableColumns],
  );
}

/**
 * 그룹 "더 보기" 배치 크기 — 정의 → **앱 기본값** → 현재 페이지 크기 → 100. 두 모드가 같이 쓴다.
 *
 * 정의가 명시했으면 그 값에서 시작해 사용자가 바꿀 수 있고(설정 UI 노출), 없으면 페이지 크기를 따른다.
 * 앱 기본값(`<KokoProvider defaults={{ groupBatchSize }}>`)은 **내장값(100)에서 바뀐 경우에만** 쓴다 — 안 바꾼 앱은
 * 0.97.5 동작(페이지 크기 준용) 그대로다. 앱 기본값은 '선언'이 아니라 고르기 UI 를 켜지 않는다.
 *
 * @param declared - 정의의 `grouping.batchSize`.
 * @param pageSize - 현재 쪽 크기.
 */
export function useGroupBatchSize(declared: number | undefined, pageSize: number | undefined) {
  const [override, setOverride] = useState(declared);
  const app = useAppDefaults().groupBatchSize;
  const batchSize = override ?? (app !== DEFAULT_GROUP_BATCH_SIZE ? app : undefined) ?? pageSize ?? DEFAULT_GROUP_BATCH_SIZE;
  return { batchSize, setBatchSize: declared === undefined ? undefined : setOverride };
}

/**
 * 클라이언트 모드 조립 — `useTableSearch` → `useTableData` → `useGrouping` → `useDataTable` + URL 동기화.
 *
 * 서버 모드 정의는 `server/useServerTable` 의 `useServerTable(definition)` 으로 조립한다. 공개 훅 `useKokoTable` 이 자료 칸으로 둘 중 하나를 고른다.
 * 반환값은 의존성이 바뀔 때만 새 객체다.
 */
export function useClientTable<T extends RowData>(definition: TableDefinition<T>): TableBundle<T> {
  const mode = resolveDefinitionMode(definition);
  if (mode === "server") {
    throw new Error(
      `[kokotable] useClientTable("${definition.key}"): 서버 모드 정의(server)는 useServerTable 로 조립합니다 — ` +
        "공개 훅 useKokoTable 에 getRows 를 주면 알아서 고릅니다.",
    );
  }

  definition = useColumnLoads(definition)[0];
  const { search, urlSync, history } = useDefinitionSearch(definition);

  // 사용 중 묶기 도구만 꺼도 현재 묶음과 요청은 그대로 유지한다.
  const groupingEnabled = !!definition.grouping?.enabled || (definition.features?.group === false && !!search.params.grouping?.length);
  const uiGrouping = groupingEnabled ? (search.params.grouping ?? EMPTY_GROUPING) : EMPTY_GROUPING;
  // 통합 열은 요청처럼 단계 필드로 편 키로 묶는다(`search.request.grouping`) — 서버 모드와 같은 키
  const groupingColumns = groupingEnabled ? (search.request.grouping ?? EMPTY_GROUPING) : EMPTY_GROUPING;
  // 무한 스크롤 — 묶은 표는 쪽으로 나눈다
  const infinite = !!definition.features?.infinite && groupingColumns.length === 0;
  const { effective, key: infiniteKey, open } = useClientInfinite(infinite, search.request);
  const data = useTableData<T>({
    columns: definition.columns,
    request: effective,
    data: definition.data,
    mode: "client",
    now: definition.now,
    globalFilterFields: definition.globalFilterFields,
    status: definition.status,
    // 묶으면 거른 전체를 맨 위 그룹으로 쪽을 나눈다 — 쪽마다 그룹 수·집계가 서버 모드와 같다
    grouping: groupingColumns,
  });

  useLastPage(search, data, infinite);
  const more = useClientMore(infinite, data.rows.length, data.total, infiniteKey, open);

  const rowCount = data.meta?.row_count;
  const { batchSize, setBatchSize } = useGroupBatchSize(definition.grouping?.batchSize, search.params.pagination.pageSize);
  const aggregationRegistry = useAggregationRegistry();
  const group = useGrouping<T>({
    rows: data.rows,
    columns: definition.columns,
    grouping: groupingColumns,
    // 요청에 실리는 것과 같은 명세 — 서버 모드와 집계 기준이 같아진다
    aggregation: search.request.aggregation as AggregationSpec | undefined,
    sorting: search.request.sorting,
    transforms: search.request.groupingTransforms,
    labelOf: search.groupLabelOf,
    totalCount: typeof rowCount === "number" ? rowCount : undefined,
    // Provider 에 등록한 집계도 계산하게 — 칩이 보는 것과 같은 레지스트리
    aggregations: aggregationRegistry,
    initialExpanded: definition.grouping?.initialExpanded,
    initialExpandDepth: definition.grouping?.initialExpandDepth,
    // 펼친 그룹은 서버 모드처럼 배치만큼씩 보인다 — 큰 그룹을 펼쳐도 행 수천 개를 한 번에 그리지 않는다
    batchSize,
  });

  const { table, tableColumns, setTableColumns } = useDefinitionTable({ definition, search, data });
  useDeselectRemoved(table, definition);

  const fetchAllRows = useCallback(async (): Promise<T[]> => {
    const { filtered } = runClientQuery(
      definition.data ?? [],
      definition.columns,
      { ...search.request, pagination: { pageIndex: 0, pageSize: PAGE_SIZE_ALL } },
      { now: definition.now, globalFilterFields: definition.globalFilterFields },
    );
    return filtered;
  }, [definition.data, definition.columns, definition.now, definition.globalFilterFields, search.request]);

  const grouping = useMemo((): TableBundleGrouping<T> | undefined => {
    if (!groupingEnabled) return undefined;
    return {
      enabled: group.enabled,
      // 바의 칩은 화면의 그룹 기준(통합 열 그대로)
      grouping: uiGrouping,
      setGrouping: search.setGrouping,
      items: group.items,
      expand: group.expand,
      loadMore: group.loadMore,
      rows: data.rows,
      batchSize,
      setBatchSize,
    };
  }, [groupingEnabled, group.enabled, group.items, group.expand, group.loadMore, uiGrouping, search.setGrouping, data.rows, batchSize, setBatchSize]);

  return useMemo(
    (): TableBundle<T> => ({
      definition,
      mode: "client",
      search,
      data,
      tanstack: table,
      grouping,
      more,
      urlSync,
      history,
      request: search.request,
      tableColumns,
      setTableColumns,
      fetchAllRows,
    }),
    [definition, search, data, table, grouping, more, urlSync, history, tableColumns, setTableColumns, fetchAllRows],
  );
}

/**
 * 옵션 검증 — 키 · 열 · 모드가 바뀔 때만 돈다. 옵션 객체를 컴포넌트 안에서 렌더마다 새로 만들어도 된다.
 * @param options - 검증할 표 옵션.
 */
export function useValidatedOptions<T extends RowData>(options: TableDefinition<T>): void {
  const mode = resolveDefinitionMode(options);
  const hasQueryFn = typeof options.server?.queryFn === "function";
  // 검증은 순수 함수다 — 던지면 렌더가 멈추고, 같은 입력이면 다시 돌 까닭이 없다
  useMemo(() => validateTableDefinition(options), [options.key, options.columns, mode, hasQueryFn, !!options.server]); // eslint-disable-line react-hooks/exhaustive-deps
}

