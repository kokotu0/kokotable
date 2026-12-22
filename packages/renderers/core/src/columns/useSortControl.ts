'use client';
import { useState } from "react";
import type { RowData } from "@tanstack/react-table";
import { flattenColumnDefs, isNeverVisible } from "../../../../core/src/columns/read";
import type { TableColumnDefs } from "../../../../core/src/types/column";
import type { AnySortSource } from "../../../../core/src/types/table";
import type { SortSource } from "../../../../core/src/types/sources";
import { toSortSource } from "../../../../core/src/adapters/sources";
import { columnKey } from "../../../../core/src/columnFilters/deriveOperators";
import { useTableLabels } from "../provider";

/** 정렬 후보 열 하나 — id 와 보일 이름. */
export interface SortCandidate {
  /** 열 id. */
  id: string;
  /** 보일 이름 — `filterLabel` → 문자열 `header` → id. */
  label: string;
}

/** 지금 걸린 정렬 하나 — 칩 하나로 그린다. */
export interface SortControlEntry {
  /** 열 id. */
  id: string;
  /** 내림차순인가. */
  desc: boolean;
  /** 0부터의 순서. */
  index: number;
  /** 열 이름. */
  label: string;
  /** 칩 문구 — 정렬이 둘 이상이면 `"1. 이름"` 처럼 순번을 붙인다. */
  chipLabel: string;
  /** 방향을 뒤집는다 — 다른 정렬 기준은 그대로 둔다. */
  toggleDirection: () => void;
  /** 이 정렬을 뺀다. */
  remove: () => void;
}

/** `useSortControl` 의 입력 — 정렬 원천 · 후보 열 · 정렬이 없을 때의 문구. */
export interface UseSortControlOptions<T extends RowData> {
  /** 정렬 상태 조회와 방향 전환을 제공하는 소스. */
  source: AnySortSource<T>;
  /** 정렬 후보 열 — `search.columns` 를 그대로 넘긴다. */
  columns: TableColumnDefs<T>;
  /** 정렬이 없을 때의 문구 — 없으면 `labels.ui.sortNone`. */
  placeholder?: string;
}

/** `useSortControl` 의 결과 — 걸린 정렬 · 더할 수 있는 후보 · 동작 · 후보 메뉴 앵커. */
export interface UseSortControlReturn {
  /** 정렬 소스(어댑터를 거친 것). */
  sort: SortSource;
  /** 모든 정렬 후보. */
  candidates: SortCandidate[];
  /** 지금 걸린 정렬. */
  current: SortControlEntry[];
  /** 아직 걸리지 않은 후보 — "정렬 추가" 메뉴의 항목. */
  remaining: SortCandidate[];
  /** 정렬이 없을 때의 문구. */
  placeholder: string;
  /** 열 id → 이름. */
  labelOf: (id: string) => string;
  /** 후보를 정렬에 더한다 — 이미 정렬이 있으면 다중 정렬로 붙이고 메뉴를 닫는다. */
  add: (id: string) => void;
  /** 모든 정렬을 푼다. */
  clearAll: () => void;
  /** "정렬 추가" 메뉴의 앵커 — 닫혀 있으면 null. */
  anchorEl: HTMLElement | null;
  /** 메뉴를 연다. */
  openMenu: (element: HTMLElement) => void;
  /** 메뉴를 닫는다. */
  closeMenu: () => void;
}

function candidatesOf<T extends RowData>(columns: TableColumnDefs<T>): SortCandidate[] {
  const list: SortCandidate[] = [];
  for (const column of flattenColumnDefs(columns)) {
    const id = columnKey(column);
    if (!id) continue;
    if (column.enableSorting === false) continue;
    if (isNeverVisible(column)) continue;
    const header = column.filterLabel ?? column.header;
    list.push({ id, label: typeof header === "string" ? header : id });
  }
  return list;
}

/**
 * 단독 정렬 컨트롤 — **표 헤더 없이** 정렬을 조작한다. 카드 · 차트처럼 헤더가 없는 화면에서도 같은 정렬 상태를 쓴다.
 * 헤더(`useHeaderCell`)가 같은 정렬 소스를 쓰므로 둘이 늘 일치한다.
 *
 * @param options - 정렬 원천 · 후보 열 · 문구.
 */
export function useSortControl<T extends RowData>({
  source, columns, placeholder: placeholderProp,
}: UseSortControlOptions<T>): UseSortControlReturn {
  const ui = useTableLabels().ui;
  const placeholder = placeholderProp ?? ui.sortNone;
  const sort = toSortSource(source);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const all = candidatesOf(columns);
  const labelOf = (id: string) => all.find((c) => c.id === id)?.label ?? id;
  const sorting = sort.getSort();
  const remaining = all.filter((c) => !sorting.some((s) => s.id === c.id));
  const current = sorting.map((entry, index): SortControlEntry => {
    const label = labelOf(entry.id);
    return {
      id: entry.id,
      desc: entry.desc,
      index,
      label,
      chipLabel: sorting.length > 1 ? `${index + 1}. ${label}` : label,
      // 방향 전환은 multi 로 — 아니면 다른 정렬 기준이 함께 날아간다
      toggleDirection: () => sort.toggleSort(entry.id, { desc: !entry.desc, multi: true }),
      remove: () => sort.clearSort(entry.id),
    };
  });

  return {
    sort,
    candidates: all,
    current,
    remaining,
    placeholder,
    labelOf,
    add: (id) => {
      sort.toggleSort(id, { multi: sorting.length > 0 });
      setAnchorEl(null);
    },
    clearAll: () => sort.clearSort(),
    anchorEl,
    openMenu: setAnchorEl,
    closeMenu: () => setAnchorEl(null),
  };
}
