import type { Row, RowData, RowModel, RowSelectionState, Table } from "@tanstack/react-table";
import { filterLabelOf } from "./columns/headerMeta";
import { groupedFilterLabels } from "./columns/labels";
import { isFilterHidden } from "./columns/read";
import type { FilterField, FilterRender } from "./filters/filter";
import type {
  ContentSource, FilterSource, PaginationSource,
  SelectionSource,
} from "./types/sources";
import type { FilterOperator } from "./filters/operators";
import type { TableColumnDef, TableColumnDefs } from "./types/column";
import type { TableSearch } from "./state/search";
import type { TableData } from "./types/data";
import type {
  AnyContentSource, AnyFilterSource, AnyPaginationSource, AnySelectionSource,
  DataTable,
} from "./types/table";
import { resolveOperatorOptions, resolveVariant } from "./filters/deriveOperators";
import { resolveFilterKind } from "./filters/kind";
import { recordsOf, toggleAllRows } from "./rows/rowModel";

/**
 * 어댑터 — 테이블 인스턴스를 좁은 계약으로 좁힌다.
 *
 * MRT 를 걷어내면 `MRT_TableHeadCellFilterContainer` 가 하던
 * "헤더 -> { value, onChange, operator }" 변환을 어차피 직접 짜야 한다.
 * 그 변환의 결과 타입을 `FilterSource` 로 고정한 것이 이 어댑터고,
 * 그래서 `TableSearch` 도 같은 자리에 꽂힌다 — 추가 비용이 거의 없다.
 *
 * @param value - 필터 소스 계약을 만족하는지 검사할 값.
 */

export function isFilterSource(value: unknown): value is FilterSource {
  return typeof (value as FilterSource | undefined)?.getFilterFields === "function";
}

/** 값이 이미 `PaginationSource` 계약(`getPagination` 이 있음)인지 본다 — 아니면 테이블 인스턴스로 다룬다.
 * @param value - 쪽 이동 소스 계약을 만족하는지 검사할 값.
 */
export function isPaginationSource(value: unknown): value is PaginationSource {
  return typeof (value as PaginationSource | undefined)?.getPagination === "function";
}

/** 값이 이미 `SelectionSource` 계약(`getSelectedRows` 가 있음)인지 본다 — 아니면 테이블 인스턴스로 다룬다.
 * @param value - 행 선택 소스 계약을 만족하는지 검사할 값.
 */
export function isSelectionSource<T>(value: unknown): value is SelectionSource<T> {
  return typeof (value as SelectionSource<T> | undefined)?.getSelectedRows === "function";
}

function hasSearch<T extends RowData>(value: unknown): value is DataTable<T> {
  return isFilterSource((value as DataTable<T> | undefined)?.search);
}

/**
 * TanStack 인스턴스에서 필터 필드를 뽑는다.
 *
 * 대상 컬럼은 `getAllLeafColumns()` 기준이다 — 숨김·그룹핑으로
 * `getLeafHeaders()` 에서 빠진 컬럼도 필터는 살아 있어야 하기 때문.
 *
 * `useDataTable` 로 만든 인스턴스는 `search` 를 들고 있으므로 그쪽에 위임한다.
 * 그래야 값이 draft 한 곳에서만 관리된다 (이중 소스 방지).
 *
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 */
export function filterSourceFromTable<T extends RowData>(table: Table<T>): FilterSource {
  if (hasSearch<T>(table)) {
    const { search } = table;
    // 검색 상태를 따로 만든 화면은 `tableOptions.columns` 의 묶음을 모른다 — 이름표만 표의 묶음으로 바꾼다
    const labels = groupedFilterLabels(search.columns, table.options.columns as TableColumnDefs<T>);
    if (labels.size === 0) return search;
    return { getFilterFields: () => search.getFilterFields().map((field) => ({ ...field, header: labels.get(field.id) ?? field.header })) };
  }

  return {
    getFilterFields(): FilterField[] {
      const fields: FilterField[] = [];
      for (const column of table.getAllLeafColumns()) {
        if (!column.getCanFilter()) continue;
        const def = column.columnDef as TableColumnDef<T, unknown>;
        if (isFilterHidden(def)) continue;
        const parents: TableColumnDef<T, unknown>[] = [];
        for (let parent = column.parent; parent; parent = parent.parent) parents.unshift(parent.columnDef as TableColumnDef<T, unknown>);

        fields.push({
          id: column.id,
          header: filterLabelOf(def, parents),
          variant: resolveVariant(def),
          kind: resolveFilterKind(def),
          meta: def.meta,
          value: column.getFilterValue(),
          onChange: (value: unknown) => column.setFilterValue(value),
          operator: (def.filter?.defaultOperator ?? "fuzzy") as FilterOperator,
          // 제어형 테이블만으로는 연산자를 바꿀 곳이 없다 — 연산자 변경이
          // 필요하면 `useTableSearch` 를 쓰거나 `search` 를 얹은 인스턴스를 넘긴다.
          onOperatorChange: () => {},
          operatorOptions: resolveOperatorOptions(def),
          // kind 별 값 타입으로 좁혀진 render 를 필드 계약(unknown) 으로 넘긴다
          render: def.filter?.render as FilterRender | undefined,
        });
      }
      return fields;
    },
  };
}

/**
 * 페이지네이션 계약 — 현재 페이지는 검색 상태가, 총 건수는 데이터가 안다.
 * 둘을 합쳐야 비로소 `PaginationSource` 가 성립한다.
 */
export function paginationSource<T extends RowData>(
  search: TableSearch<T>,
  data: TableData<T>,
): PaginationSource {
  return {
    getPagination() {
      const { pageIndex, pageSize } = search.params.pagination;
      return {
        pageIndex,
        pageSize,
        total: data.total,
        pageCount: pageSize > 0 ? Math.ceil(data.total / pageSize) : 0,
      };
    },
    setPageIndex: search.setPageIndex,
    setPageSize: search.setPageSize,
  };
}

/** TanStack 테이블 인스턴스에서 `PaginationSource` 를 만든다 — 쪽 상태와 행 수(`getRowCount`)를 읽고, 쪽 이동은 인스턴스에 맡긴다.
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 */
export function paginationSourceFromTable<T extends RowData>(table: Table<T>): PaginationSource {
  return {
    getPagination() {
      const { pageIndex, pageSize } = table.getState().pagination;
      const total = table.getRowCount();
      return {
        pageIndex,
        pageSize,
        total,
        pageCount: pageSize > 0 ? Math.ceil(total / pageSize) : 0,
      };
    },
    setPageIndex: (pageIndex) => table.setPageIndex(pageIndex),
    setPageSize: (pageSize) => table.setPageSize(pageSize),
  };
}

/** 표 하나의 선택 기억. `selection` · `model` 은 마지막으로 훑은 것 — 둘 다 그대로면 행을 다시 훑지 않는다 */
interface SelectedMemory {
  /** 행 id → 고를 때 본 행 자료 */
  rows: Map<string, unknown>;
  /** 그 가운데 지금 자료에 없는 것 — 기억한 차례대로 */
  elsewhere: unknown[];
  /** 지금 자료에 있는 것 — 행 차례대로 */
  here: unknown[];
  selection?: RowSelectionState;
  model?: RowModel<any>;
}

/**
 * 고를 때 본 행 자료 — 쪽을 넘기거나 조건을 바꿔 그 행이 지금 자료에 없어도
 * 선택 바의 수와 `getSelectedRows()` 가 모든 쪽의 고른 행을 내게 한다(서버 모드에서도 다시 부르지 않는다).
 * 표 인스턴스는 생애 내내 같은 객체라 WeakMap 키로 둔다.
 */
const selectedRowMemory = new WeakMap<object, SelectedMemory>();

/**
 * 고른 행을 기억한다 — 지금 자료의 고른 행을 넣고, 선택에서 빠진 id 는 지운다.
 * `useDataTable` 이 렌더마다 부르고, 한 번 부른 표는 `selectionSourceFromTable` 이 기억까지 본다.
 */
export function rememberSelectedRows<T extends RowData>(table: Table<T>): SelectedMemory {
  const selection = table.getState().rowSelection ?? {};
  const model = table.getCoreRowModel();
  let memory = selectedRowMemory.get(table);
  if (!memory) selectedRowMemory.set(table, memory = { rows: new Map(), elsewhere: [], here: [] });
  if (memory.selection === selection && memory.model === model) return memory;
  memory.selection = selection;
  memory.model = model;
  const { rows } = memory;
  const here = new Set<string>();
  memory.here = [];
  for (const id of [...rows.keys()]) if (!selection[id]) rows.delete(id);
  if (Object.keys(selection).length > 0) {
    const { ids, records } = recordsOf(model);
    ids.forEach((id, index) => {
      // 여러 그룹에 걸친 행은 자료에 여러 번 온다 — 일괄 작업과 내보내기는 한 번만 받는다
      if (!selection[id] || here.has(id)) return;
      rows.set(id, records[index]);
      memory.here.push(records[index]);
      here.add(id);
    });
  }
  memory.elsewhere = [...rows].filter(([id]) => !here.has(id)).map(([, row]) => row);
  return memory;
}

/** 다른 쪽(지금 자료에 없는) 고른 행 — 기억한 차례대로 */
function selectedElsewhere<T extends RowData>(table: Table<T>): readonly T[] {
  return selectedRowMemory.has(table) ? rememberSelectedRows(table).elsewhere as T[] : [];
}

/** 지금 자료의 고른 기록 — `table.getSelectedRowModel().rows` 의 `original` 과 같은 답이지만 행 객체를 만들지 않는다 */
export function selectedHere<T extends RowData>(table: Table<T>): readonly T[] {
  if (table.options.getSubRows || !selectedRowMemory.has(table)) return table.getSelectedRowModel().rows.map((row) => row.original);
  return rememberSelectedRows(table).here as T[];
}

const selectedIdLists = new WeakMap<RowSelectionState, readonly string[]>();

/** 고른 행 id — 선택이 그대로면 앞의 목록을 준다(10만 행을 모두 고른 채 다시 그릴 때마다 열쇠를 다시 뽑지 않는다) */
export function selectedIdsOf<T extends RowData>(table: Table<T>): readonly string[] {
  const selection = table.getState().rowSelection ?? {};
  let ids = selectedIdLists.get(selection);
  if (!ids) selectedIdLists.set(selection, ids = Object.keys(selection).filter((id) => selection[id]));
  return ids;
}

/** 보이는 쪽(행 모델)의 행 자리를 고른 것과 아닌 것으로 나눈 것 — 선택과 쪽이 그대로면 다시 훑지 않는다. 쪽이 사라지면 함께 사라진다 */
const pageSplits = new WeakMap<RowModel<any>, { selection: RowSelectionState; picked: number[]; rest: number[]; parents: Row<any>[] }>();

/**
 * 보이는 쪽을 모두 · 일부 골랐나 — TanStack 의 `getIsAllPageRowsSelected` · `getIsSomePageRowsSelected` 와 같은 답이다.
 * 그 둘은 부를 때마다 모든 행에 고를 수 있는지 묻는다. 여기서는 답이 정해질 때까지만 묻는다 — 규칙(`can`)의 답은 바뀔 수 있어 적어 두지 않는다.
 */
export function pageSelection<T extends RowData>(table: Table<T>): { all: boolean; some: boolean } {
  if (selectedIdsOf(table).length === 0) return { all: false, some: false };
  const selection = table.getState().rowSelection;
  const model = table.getPaginationRowModel();
  let split = pageSplits.get(model);
  if (split?.selection !== selection) {
    split = { selection, picked: [], rest: [], parents: [] };
    const lists = split;
    recordsOf(model).ids.forEach((id, index) => (selection[id] ? lists.picked : lists.rest).push(index));
    if (table.options.getSubRows) lists.parents = model.flatRows.filter((row) => row.subRows.length && !selection[row.id]);
    pageSplits.set(model, split);
  }
  const can = (row: Row<any>) => row.getCanSelect();
  const { rowAt } = recordsOf(model);
  const canAt = (index: number) => can(rowAt(index));
  const picked = split.picked.some(canAt);
  const all = picked && !split.rest.some(canAt);
  return { all, some: !all && (picked || split.parents.some((row) => can(row) && row.getIsSomeSelected())) };
}

/**
 * TanStack 테이블 인스턴스에서 `SelectionSource` 를 만든다 — 지금 쪽의 고른 행에 다른 쪽에서 고른 행까지 더해 낸다.
 * 전체 선택 · 판정은 보이는 쪽 기준이고, `deselectAll` 은 다른 쪽 선택까지 지운다.
 *
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 */
export function selectionSourceFromTable<T extends RowData>(table: Table<T>): SelectionSource<T> {
  return {
    // 다른 쪽에서 고른 행을 먼저, 지금 쪽의 고른 행을 행 차례대로
    getSelectedRows: () => [
      ...selectedElsewhere(table),
      ...selectedHere(table),
    ],
    countElsewhere: () => selectedElsewhere(table).length,
    selectAll: () => toggleAllRows(table, true),
    // 머리글 체크박스(보이는 쪽만)와 달리 다른 쪽에서 고른 것까지 모두 지운다
    deselectAll: () => table.setRowSelection({}),
    // 보이는 쪽 기준 — 다른 쪽 선택이 섞이면 TanStack 의 전체 판정은 쪽의 행 수와 견주어 어긋난다
    isAllSelected: () => pageSelection(table).all,
    isSomeSelected: () => pageSelection(table).some || selectedElsewhere(table).length > 0,
  };
}

/** 컴포넌트 진입점에서 한 번 정규화한다 */
export function toFilterSource<T extends RowData>(src: AnyFilterSource<T>): FilterSource {
  return isFilterSource(src) ? src : filterSourceFromTable(src as Table<T>);
}

/** 테이블 인스턴스나 `PaginationSource` 를 받아 `PaginationSource` 로 맞춘다 — 컴포넌트 진입점에서 한 번 부른다. */
export function toPaginationSource<T extends RowData>(
  src: AnyPaginationSource<T>,
): PaginationSource {
  return isPaginationSource(src) ? src : paginationSourceFromTable(src as Table<T>);
}

/** 테이블 인스턴스나 `SelectionSource` 를 받아 `SelectionSource` 로 맞춘다 — 컴포넌트 진입점에서 한 번 부른다. */
export function toSelectionSource<T extends RowData>(
  src: AnySelectionSource<T>,
): SelectionSource<T> {
  return isSelectionSource<T>(src) ? src : selectionSourceFromTable(src as Table<T>);
}

/**
 * 콘텐츠 구역 — 데이터에서 직접.
 * 카드 그리드·차트처럼 테이블 인스턴스가 없는 화면이 쓰는 경로다.
 */
export function contentSource<T extends RowData>(data: TableData<T>): ContentSource<T> {
  return {
    getRows: () => data.rows,
    getStatus: () => ({
      isLoading: data.isLoading,
      isInitialLoading: data.isInitialLoading,
      refetchReason: data.refetchReason,
      isError: data.isError,
      error: data.error,
      isEmpty: data.rows.length === 0,
    }),
    refetch: data.refetch,
  };
}

/**
 * 콘텐츠 구역 — 테이블 인스턴스에서.
 * `useDataTable` 로 만든 인스턴스는 `data` 를 들고 있으므로 상태를 그대로 쓴다.
 *
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 */
export function contentSourceFromTable<T extends RowData>(table: Table<T>): ContentSource<T> {
  const attached = (table as DataTable<T>).data;
  return {
    getRows: () => table.getRowModel().rows.map((row) => row.original),
    getStatus: () => ({
      isLoading: attached?.isLoading ?? false,
      isInitialLoading: attached?.isInitialLoading ?? false,
      refetchReason: attached?.refetchReason,
      isError: attached?.isError ?? false,
      error: attached?.error,
      isEmpty: table.getRowModel().rows.length === 0,
    }),
    refetch: () => attached?.refetch(),
  };
}

/** 값이 이미 `ContentSource` 계약(`getRows` 가 있음)인지 본다 — 아니면 테이블 인스턴스로 다룬다.
 * @param value - 콘텐츠 소스 계약을 만족하는지 검사할 값.
 */
export function isContentSource<T>(value: unknown): value is ContentSource<T> {
  return typeof (value as ContentSource<T> | undefined)?.getRows === "function";
}

/** 테이블 인스턴스나 `ContentSource` 를 받아 `ContentSource` 로 맞춘다 — 컴포넌트 진입점에서 한 번 부른다. */
export function toContentSource<T extends RowData>(src: AnyContentSource<T>): ContentSource<T> {
  return isContentSource<T>(src) ? src : contentSourceFromTable(src as Table<T>);
}

export { sortSource, sortSourceFromTable, isSortSource, toSortSource } from "./sorting/source";
