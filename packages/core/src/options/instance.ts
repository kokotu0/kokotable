/**
 * 안쪽 묶음(`TableBundle`) → 공개 표 객체(`KokoTableInstance`).
 *
 * 값은 렌더마다 새로 읽고, 바꾸는 함수는 최신 묶음을 보는 고정 함수다 — 효과 의존성에 넣어도 렌더마다 바뀌지 않는다.
 * 화면 키트 · 애드온은 공개되지 않은 기호(`TABLE_BUNDLE`)로 안쪽 묶음을 꺼낸다.
 */
import { useMemo, useRef } from "react";
import type { RowData } from "@tanstack/react-table";
import type { FilterOperator } from "../filters/operators";
import type { SearchState } from "../state/search";
import { sanitizeSearchState } from "../state/sanitizeSearchState";
import { deriveOperators } from "../columnFilters/deriveOperators";
import type { TableBundle } from "../definition/types";
import { selectedHere } from "../adapters/sources";
import { fromSortEntries, splitGroupBy, toSortEntries } from "./normalize";
import type { GroupByEntry, KokoTableInstance, SortKey, TableState, TableStatus } from "./types";

/** 표 객체 안의 안쪽 묶음 — 키트 · 애드온 전용, 공개하지 않는다 */
export const TABLE_BUNDLE: unique symbol = Symbol.for("kokotable.bundle") as never;

/**
 * 내용이 같으면 앞 목록을 그대로 돌려준다 — 옵션 객체를 렌더마다 새로 써도(`searchIn: ["name"]`)
 * 요청 · 거른 행이 렌더마다 새 참조가 되지 않게.
 */
export function useSameList<V>(list: readonly V[] | undefined): readonly V[] | undefined {
  const kept = useRef(list);
  const prev = kept.current;
  if (list !== prev && (!list || !prev || list.length !== prev.length || list.some((v, i) => v !== prev[i]))) kept.current = list;
  return kept.current;
}


/** 표 객체에서 안쪽 묶음을 꺼낸다. 옛 묶음을 그대로 받으면 그대로 돌려준다 */
export function bundleOf<T extends RowData>(table: KokoTableInstance<T> | TableBundle<T>): TableBundle<T> {
  return ((table as unknown as Record<symbol, unknown>)[TABLE_BUNDLE] as TableBundle<T> | undefined) ?? (table as TableBundle<T>);
}

function statusOf<T extends RowData>(bundle: TableBundle<T>): TableStatus {
  const data = bundle.data;
  if (data.isError) return "error";
  if (data.isInitialLoading) return "loading";
  if (data.isLoading) return "refreshing";
  return "ready";
}

function filterMap(state: SearchState): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const entry of state.columnFilters ?? []) out[entry.id] = entry.value;
  return out;
}

/** 묶음을 표 객체로 감싼다 */
export function useTableInstance<T extends RowData>(bundle: TableBundle<T>): KokoTableInstance<T> {
  const ref = useRef(bundle);
  ref.current = bundle;

  const actions = useMemo(() => {
    const b = () => ref.current;
    function setFilters(idOrValues: string | Record<string, unknown>, value?: unknown, operator?: FilterOperator) {
      const search = b().search;
      if (typeof idOrValues === "string") {
        if (operator) search.setOperator(idOrValues, operator);
        search.setFilter(idOrValues, value);
        return;
      }
      for (const [id, v] of Object.entries(idOrValues)) search.setFilter(id, v);
    }
    return {
      refetch: () => b().data.refetch(),
      setFilters: setFilters as KokoTableInstance<T>["filters"]["set"],
      clearFilters: (id?: string) => {
        const search = b().search;
        if (id !== undefined) { search.setFilter(id, undefined); return; }
        for (const entry of search.draft.columnFilters ?? []) search.setFilter(entry.id, undefined);
      },
      setSearch: (text: string) => b().search.setGlobalFilter(text),
      setSort: (by: SortKey<T> | ReadonlyArray<SortKey<T>>) => b().search.setSorting(toSortEntries(by) ?? []),
      setPage: ({ index, size }: { index?: number; size?: number }) => {
        const search = b().search;
        const current = search.params.pagination;
        // 무한 스크롤은 쪽 번호가 없다 — 크기만 받는다
        if (b().more) index = 0;
        search.setPagination({ pageIndex: index ?? (size !== undefined ? 0 : current.pageIndex), pageSize: size ?? current.pageSize });
      },
      setGroup: (by: ReadonlyArray<GroupByEntry<T>>) => {
        const { search, definition } = b();
        if (definition.features?.group === false) return;
        const { ids, transforms, cascade } = splitGroupBy(by);
        const grouping = sanitizeSearchState({ grouping: ids }, search.columns).grouping;
        if (!grouping) return;
        for (const [id, transform] of Object.entries(transforms)) if (grouping.includes(id)) search.setGroupingTransform(id, transform);
        for (const [id, mode] of Object.entries(cascade)) if (grouping.includes(id)) search.setGroupingCascade?.(id, mode);
        search.setGrouping(grouping);
      },
      setSelection: (ids: readonly string[]) => b().tanstack.setRowSelection(Object.fromEntries(ids.map((id) => [id, true]))),
      clearSelection: () => b().tanstack.resetRowSelection(),
      apply: () => b().search.apply(),
      reset: () => b().search.reset(),
      restore: (state: TableState) => {
        const { search, definition } = b();
        const saved = state as unknown as SearchState;
        const { grouping, groupingTransforms, groupingCascade } = definition.features?.group === false
          ? search.params
          : sanitizeSearchState(saved, search.columns);
        search.setParams({ ...saved, grouping, groupingTransforms, groupingCascade });
      },
      fetchAll: () => b().fetchAllRows(),
    };
  }, []);

  const b = bundle;
  const { search, data, tanstack } = b;
  const params = search.params;
  const size = params.pagination.pageSize;
  // 열의 기본 연산자와 다른 것만 — `initial.operators` 에 그대로 돌려줄 수 있는 모양
  const defaults = useMemo(() => deriveOperators(search.columns), [search.columns]);
  const draftOperators = search.draftOperators;
  const operators = useMemo(() => {
    const out: Record<string, FilterOperator> = {};
    for (const [id, op] of Object.entries(draftOperators)) if (defaults[id] !== op) out[id] = op;
    return out;
  }, [defaults, draftOperators]);
  const selectedIds = Object.keys(tanstack.getState().rowSelection ?? {}).filter((id) => tanstack.getState().rowSelection[id]);

  const instance: KokoTableInstance<T> = {
    rows: data.rows,
    total: data.total,
    status: statusOf(b),
    error: data.error,
    fetching: data.isLoading,
    refetch: actions.refetch,
    mode: b.mode,
    filters: { values: filterMap(search.draft), operators, set: actions.setFilters, clear: actions.clearFilters },
    search: { text: search.draft.globalFilter ?? "", set: actions.setSearch },
    sort: { by: fromSortEntries(params.sorting), set: actions.setSort },
    page: { index: params.pagination.pageIndex, size, set: actions.setPage },
    pageCount: size > 0 ? Math.max(1, Math.ceil(data.total / size)) : 1,
    ...(b.more ? { more: b.more } : {}),
    group: {
      by: params.grouping ?? [],
      set: actions.setGroup,
      items: b.grouping?.items ?? [],
      expand: b.grouping?.expand,
      ...(b.grouping?.loadMore ? { loadMore: b.grouping.loadMore } : {}),
      ...(b.grouping?.retry ? { retry: b.grouping.retry } : {}),
    },
    selection: {
      ids: selectedIds,
      get rows() { return [...selectedHere(tanstack)]; },
      set: actions.setSelection,
      clear: actions.clearSelection,
    },
    apply: actions.apply,
    unapplied: search.isDirty,
    reset: actions.reset,
    state: params as unknown as TableState,
    restore: actions.restore,
    request: b.request,
    fetchAll: actions.fetchAll,
    urlSync: b.urlSync,
    history: b.history,
    tanstack,
  };
  Object.defineProperty(instance, TABLE_BUNDLE, { value: bundle, enumerable: false });
  return instance;
}
