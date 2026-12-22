import type { RowData, Table } from "@tanstack/react-table";
import type { ColumnSortState, SortEntry, SortSource, ToggleSortOptions } from "./types";
import type { AnySortSource, DataTable } from "../types/table";
import type { TableSearch } from "../state/search";
import { flattenColumnDefs } from "../columns/read";
import { columnKey } from "../columnFilters/deriveOperators";

/**
 * 정렬 계약 — 검색 상태에서.
 *
 * 토글 순환은 TanStack 기본과 같다: 해제 -> 오름차순 -> 내림차순 -> 해제.
 * 컬럼이 `setSort({ descFirst: true })` 면 그 컬럼만 **내림차순부터** 돈다
 * (해제 -> 내림 -> 오름 -> 해제). 선언하지 않은 컬럼은 지금 그대로다.
 * `multi` 를 주면 기존 정렬을 유지한 채 뒤에 붙이고, 이미 정렬 중인 열은 제자리에서 바꾼다.
 *
 * @param search - 정렬을 읽고 쓸 검색 상태.
 * @param options - `multi: false` 면 늘 한 열로만 정렬한다(`features.multiSort`).
 */
export function sortSource<T extends RowData>(search: TableSearch<T>, { multi = true }: Pick<SortSource, "multi"> = {}): SortSource {
  const current = () => search.params.sorting;

  const columnSort = (columnId: string): ColumnSortState | null => {
    const index = current().findIndex((s) => s.id === columnId);
    if (index < 0) return null;
    return { desc: current()[index]!.desc, index };
  };

  /** 첫 클릭 방향 — 컬럼 `sortDescFirst`(`setSort({ descFirst })`). 미선언이면 오름차순 */
  const firstDesc = (columnId: string): boolean => {
    const column = flattenColumnDefs(search.columns).find((c) => columnKey(c) === columnId);
    return (column as { sortDescFirst?: boolean } | undefined)?.sortDescFirst === true;
  };

  return {
    multi,
    getSort: current,
    getColumnSort: columnSort,
    toggleSort(columnId: string, options: ToggleSortOptions = {}) {
      const existing = columnSort(columnId);
      const first = firstDesc(columnId);
      // 첫 방향 다음은 반대 방향, 그다음은 해제
      const desc = options.desc ?? (existing === null ? first : existing.desc === first ? !first : undefined);
      const entry: SortEntry[] = desc === undefined ? [] : [{ id: columnId, desc }];
      const at = existing?.index ?? current().length;
      search.setSorting(options.multi && multi ? [...current().slice(0, at), ...entry, ...current().slice(at + 1)] : entry);
    },
    clearSort(columnId?: string) {
      search.setSorting(columnId ? current().filter((s) => s.id !== columnId) : []);
    },
  };
}

/**
 * TanStack 테이블 인스턴스에서 `SortSource` 를 만든다 — `useDataTable` 인스턴스면 붙은 검색 상태의 `sortSource` 를 쓰고,
 * 아니면 인스턴스의 정렬 상태와 컬럼 토글에 맡긴다.
 *
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 */
export function sortSourceFromTable<T extends RowData>(table: Table<T>): SortSource {
  const attached = (table as DataTable<T>).search;
  const multi = table.options.enableMultiSort !== false;
  if (attached) return sortSource(attached, { multi });

  return {
    multi,
    getSort: () => table.getState().sorting.map((s) => ({ id: s.id, desc: s.desc })),
    getColumnSort(columnId) {
      const index = table.getState().sorting.findIndex((s) => s.id === columnId);
      if (index < 0) return null;
      return { desc: table.getState().sorting[index]!.desc, index };
    },
    toggleSort(columnId, options = {}) {
      const column = table.getColumn(columnId);
      if (!column) return;
      if (options.desc !== undefined) column.toggleSorting(options.desc, options.multi);
      else column.toggleSorting(undefined, options.multi);
    },
    clearSort(columnId) {
      if (columnId) table.getColumn(columnId)?.clearSorting();
      else table.resetSorting(true);
    },
  };
}

/** 값이 이미 `SortSource` 계약(`toggleSort` 가 있음)인지 본다 — 아니면 테이블 인스턴스로 다룬다.
 * @param value - 정렬 소스 계약을 만족하는지 검사할 값.
 */
export function isSortSource(value: unknown): value is SortSource {
  return typeof (value as SortSource | undefined)?.toggleSort === "function";
}

/** 테이블 인스턴스나 `SortSource` 를 받아 `SortSource` 로 맞춘다 — 컴포넌트 진입점에서 한 번 부른다. */
export function toSortSource<T extends RowData>(src: AnySortSource<T>): SortSource {
  return isSortSource(src) ? src : sortSourceFromTable(src as Table<T>);
}
