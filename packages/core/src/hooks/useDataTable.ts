import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { columnPin, columnVisibility, flattenColumnDefs, isNeverVisible } from "../columns/read";
import { isOptionsLoading, startOptionsLoad, subscribeOptionsLoad } from "../columns/options";
import {
  useReactTable,
  type ColumnDef, type ColumnPinningState, type OnChangeFn, type RowData, type RowModel, type SortingState,
  type Table, type TableState, type VisibilityState,
} from "@tanstack/react-table";
import type { DataTable, DataTableOptions } from "../types/table";
import type { TableColumnDefs } from "../types/column";
import { columnKey } from "../filters/deriveOperators";
import { mergeDeclaredTree } from "../columns/declaredTree";
import { FILTER_LABELS } from "../columns/labels";
import { useFilterLabels } from "../state/useTableSearch";
import { rememberSelectedRows } from "../sources";
import { sourceRowOf } from "../formulaColumns/evaluate";
import { idFieldOrIndex, isPositionalRow, rowIdField } from "../rows/rowId";
import { getLazyRowModel, recordsOf } from "../rows/rowModel";
import { sameContent } from "../rows/sameRecord";
import { useHydrating } from "./useHydrating";
import { TABLE_LOCALE_META } from "../tableLocale";
import { useAppDefaults } from "../options/appDefaults";
import { useSameList } from "../options/instance";
import { useColumnLoads } from "./useColumnLoads";

/**
 * 비어 있는 grouping 상태의 **고정 참조**.
 *
 * `search.params.grouping ?? []` 처럼 렌더마다 새 배열을 넘기면 TanStack 의
 * row model 메모가 매번 무효화되고, 그 `onChange` 가 `_autoResetExpanded()` 를
 * 큐에 넣어 상태를 바꾼다 -> 다시 렌더 -> 또 새 배열 -> **무한 루프**로 탭이 멈춘다.
 * (실측: 그룹 펼치기·단순 리렌더 양쪽에서 렌더러 정지)
 */
const EMPTY_GROUPING: string[] = [];

/** `visibility !== "visible"` 인 컬럼의 기본 숨김 맵 */
function defaultVisibility<T extends RowData>(columns: TableColumnDefs<T>): VisibilityState {
  const map: VisibilityState = {};
  for (const column of flattenColumnDefs(columns)) {
    const id = columnKey(column);
    if (id && columnVisibility(column) !== "visible") map[id] = false;
  }
  return map;
}

/** 열의 `pin` 을 처음 고정 상태로 — 선언한 순서대로 */
function defaultPinning<T extends RowData>(columns: TableColumnDefs<T>): ColumnPinningState {
  const pinning: Required<ColumnPinningState> = { left: [], right: [] };
  for (const column of flattenColumnDefs(columns)) {
    const id = columnKey(column);
    const side = columnPin(column);
    if (id && side) pinning[side].push(id);
  }
  return pinning;
}

/** `"never"` 컬럼 — 토글·프리셋보다 우선해 **항상** 숨긴다(되살아나면 헤더 없는 빈 열이 된다) */
function neverVisibleColumns<T extends RowData>(columns: TableColumnDefs<T>): VisibilityState {
  const map: VisibilityState = {};
  for (const column of flattenColumnDefs(columns)) {
    const id = columnKey(column);
    if (id && isNeverVisible(column)) map[id] = false;
  }
  return map;
}

/**
 * `options: load(fn)` 선택지를 열이 쓰는 동안 한 번 부른다. 불러오기가 끝나면 늘어나는 수를 돌려준다 —
 * 그 수가 바뀌면 열을 새 배열로 넘겨 칸과 필터 입력이 불러온 선택지로 다시 그려진다.
 */
function useOptionLoads(called: ReturnType<typeof useColumnLoads>[1]): number {
  const loaders = useSameList(called)!;
  const started = useRef<typeof loaders>([]);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    // 앞에서부터 쓰던 것은 다시 부르지 않는다. 뺐다가 다시 넣은 것은 다시 부른다
    const before = started.current;
    started.current = loaders;
    if (loaders.length === 0) return undefined;
    const bump = () => setVersion((v) => v + 1);
    const unsubscribe = loaders.map((loader) => subscribeOptionsLoad(loader, bump));
    for (const loader of loaders) if (!before.includes(loader)) startOptionsLoad(loader);
    // 숨어 있던 동안(`<Activity>`) 끝난 것은 소식을 듣지 못했다
    if (loaders.some((loader) => before.includes(loader) && !isOptionsLoading(loader))) bump();
    return () => { for (const off of unsubscribe) off(); };
  }, [loaders]);
  return version;
}

/**
 * 행 id 가 순번이면 정렬 · 거르기 · 재조회로 같은 id 에 다른 기록이 온다 — 고른 기록이 그 자리에 없으면 선택에서 뺀다.
 * 두면 일괄 작업이 고르지 않은 기록을 받는다. 자료가 비어 있는 동안은 앞의 것과 견주려고 기다린다.
 */
function useDeselectMoved<T extends RowData>(table: Table<T>): void {
  const model = table.getCoreRowModel();
  const hydrating = useHydrating();
  const seen = useRef<RowModel<T>>(undefined);
  useLayoutEffect(() => {
    if (hydrating || model.rows.length === 0) return;
    const before = seen.current;
    seen.current = model;
    const selection = table.getState().rowSelection ?? {};
    if (!before || before === model || Object.keys(selection).length === 0) return;
    /** 행 id 가 순번인가 — 기본 규칙이면 행 객체를 만들지 않고 자료만 본다 */
    const positional = ({ records, rowAt }: ReturnType<typeof recordsOf<T>>, index: number) =>
      table.options.getRowId === idFieldOrIndex ? rowIdField(records[index]) === undefined : isPositionalRow(table, rowAt(index));
    const now = recordsOf(model);
    const places = new Map<string, number>();
    now.ids.forEach((id, index) => { if (selection[id]) places.set(id, index); });
    const was = recordsOf(before);
    const moved = was.ids.filter((id, index) => {
      if (!selection[id]) return false;
      const place = places.get(id);
      const [a, b] = [was.records[index], place === undefined ? undefined : now.records[place]] as [object, object | undefined];
      if (b && sourceRowOf(a) === sourceRowOf(b)) return false;
      // 앞뒤 어느 쪽이든 순번이면 id 만으로는 같은 기록인지 모른다
      if (!positional(was, index) && !(place !== undefined && positional(now, place))) return false;
      return !b || !sameContent(a, b);
    });
    if (moved.length === 0) return;
    table.setRowSelection((prev) => {
      const next = { ...prev };
      for (const id of moved) delete next[id];
      return next;
    });
  }, [table, model, hydrating]);
}

/**
 * 3층 — 1·2층을 TanStack 인스턴스에 연결한다. **선택 사항이다.**
 *
 * 필터·정렬·페이지는 이미 2층이 계산했으므로 TanStack 에는 `manual*` 을 켜서
 * 다시 계산하지 않게 한다. 두 번 거르면 client 모드에서 결과가 달라진다
 * (2층은 서버 의미, TanStack 은 자체 filterFn 의미로 걸기 때문).
 *
 * `search` / `data` 는 프로퍼티로 얹기만 하고 `getState()` 는 감싸지 않는다.
 */
export function useDataTable<T extends RowData>(
  options: DataTableOptions<T>,
): DataTable<T> {
  const [{ columns, search, data, fieldErrors, tableOptions }, called] = useColumnLoads(options);

  const sorting = useMemo<SortingState>(
    () => search.params.sorting.map((s) => ({ id: s.id, desc: s.desc })),
    [search.params.sorting],
  );

  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    const next = typeof updater === "function" ? updater(sorting) : updater;
    search.setSorting(next.map((s) => ({ id: s.id, desc: s.desc })));
  };

  // 컬럼 표시는 **완전 제어형**이다. onChange 를 연결하지 않고 state 만 밀어넣으면
  // 컬럼 메뉴의 "숨기기"와 프리셋 복원이 다음 렌더에 되돌아간다.
  /**
   * TanStack 에 넘길 컬럼 — 묶음 선언(`tableOptions.columns`)이 있으면 **거기 빠진 열을 되돌려 끼운다.**
   * 그냥 덮으면 렌더러가 넣은 표시 전용 열(번호·선택·확장·행 액션)이 통째로 사라진다.
   */
  const declaredTree = tableOptions?.columns as TableColumnDefs<T> | undefined;
  const optionsVersion = useOptionLoads(called);
  const effectiveColumns = useMemo(
    () => {
      const merged = declaredTree ? mergeDeclaredTree(columns, declaredTree) : columns;
      // 불러온 선택지가 오면 TanStack 이 열을 다시 읽게 새 배열로 — 칸 라벨·필터 입력이 그 선택지로 다시 그려진다
      return optionsVersion > 0 ? [...merged] : merged;
    },
    [columns, declaredTree, optionsVersion],
  );

  const baseVisibility = useMemo(() => defaultVisibility(columns), [columns]);
  const forced = useMemo(() => neverVisibleColumns(columns), [columns]);
  // 정의의 표시 기본값 — 첫 상태이자 `table.resetColumnVisibility()` 가 돌아갈 자리(`initialState`).
  // 여기 넣지 않으면 reset 이 `{}`(전부 보임)로 가서 `hidden: true` 인 열이 되살아난다
  const givenInitialVisibility = tableOptions?.initialState?.columnVisibility;
  const initialVisibility = useMemo(
    (): VisibilityState => ({ ...baseVisibility, ...givenInitialVisibility, ...forced }),
    [baseVisibility, givenInitialVisibility, forced],
  );
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(initialVisibility);
  // 열의 `pin` 이 처음 고정이다 — 엔진 탈출구로 준 `initialState.columnPinning` 이 있으면 그쪽이 이긴다
  const basePinning = useMemo(() => defaultPinning(columns), [columns]);
  const initialPinning = tableOptions?.initialState?.columnPinning ?? basePinning;

  // 컬럼 정의가 바뀌면 새 기본값을 합치되 사용자가 바꾼 값은 유지한다
  useEffect(() => {
    setColumnVisibility((prev) => {
      const merged = { ...baseVisibility, ...prev, ...forced };
      const prevKeys = Object.keys(prev);
      const same =
        Object.keys(merged).length === prevKeys.length &&
        prevKeys.every((key) => merged[key] === prev[key]);
      return same ? prev : merged;
    });
  }, [baseVisibility, forced]);

  const onColumnVisibilityChange: OnChangeFn<VisibilityState> = useCallback(
    (updater) => {
      setColumnVisibility((prev) => ({
        ...(typeof updater === "function" ? updater(prev) : updater),
        // 프리셋 복원은 맵을 통째로 교체하므로 여기서 다시 고정한다
        ...forced,
      }));
    },
    [forced],
  );

  // state 객체도 매 렌더 새로 만들지 않는다 — 위와 같은 이유다
  const state = useMemo(
    (): Partial<TableState> => ({
      sorting,
      columnVisibility,
      pagination: search.params.pagination,
      globalFilter: search.params.globalFilter,
      grouping: search.params.grouping ?? EMPTY_GROUPING,
      ...tableOptions?.state,
    }),
    [sorting, columnVisibility, search.params, tableOptions?.state],
  );

  // 칸 · 집계 · 내보내기가 `tableLocaleOf(table)` 로 읽는 숫자·날짜 로캘 — Provider `defaults.locale`
  const locale = useAppDefaults().locale;
  const givenMeta = tableOptions?.meta;
  const meta = useMemo(() => ({ ...givenMeta, [TABLE_LOCALE_META]: locale }), [givenMeta, locale]);

  const table = useReactTable<T>({
    data: data.rows,
    getCoreRowModel: getLazyRowModel<T>(),
    // 그룹핑·확장은 `useGrouping` 이 따로 계산한다. TanStack 의 grouped/expanded
    // row model 을 등록하면 쓰지도 않는 auto-reset 기계장치만 딸려온다 —
    // 필요하면 호출부가 `tableOptions` 로 직접 넣는다.
    // 2층이 이미 필터·정렬·페이지를 적용했다. 여기서 또 거르면 이중 적용이 된다.
    manualFiltering: true,
    manualSorting: true,
    manualPagination: true,
    rowCount: data.total,
    ...tableOptions,
    // `columns` 는 위에서 합쳐 둔 것을 쓴다 — 스프레드가 덮지 않게 다시 박는다
    columns: effectiveColumns as ColumnDef<T, unknown>[],
    initialState: { ...tableOptions?.initialState, columnVisibility: initialVisibility, columnPinning: initialPinning },
    meta,
    state,
    onSortingChange,
    onColumnVisibilityChange,
  });

  // 쪽을 넘겨도 선택 바·`getSelectedRows()` 가 다른 쪽의 고른 행을 내도록 고를 때 본 행을 기억한다
  rememberSelectedRows(table);
  useDeselectMoved(table);

  // 한 검색 상태를 여러 표가 함께 쓸 수 있으므로 묶음 이름은 이 표에만 붙인다.
  const labels = useFilterLabels(search.columns, effectiveColumns);
  const boundSearch = useMemo(() => {
    if (!labels.size) return search;
    const current = (search as { [FILTER_LABELS]?: typeof labels })[FILTER_LABELS];
    if (current?.size === labels.size && [...labels].every(([id, label]) => current.get(id) === label)) return search;
    return {
      ...search, [FILTER_LABELS]: labels,
      getFilterFields: () => search.getFilterFields().map(field => ({ ...field, header: labels.get(field.id) ?? field.header })),
    };
  }, [search, labels]);
  return useMemo(
    () => Object.assign(table, { search: boundSearch, data, fieldErrors }) as DataTable<T>,
    [table, boundSearch, data, fieldErrors],
  );
}
