'use client';
import { useState, type MouseEvent } from "react";
import type { Row, RowData, Table } from "@tanstack/react-table";
import { pageSelection, toSelectionSource } from "../../../../core/src/adapters/sources";
import type { TableRowAction } from "../../../../core/src/definition/types";
import type { TableRowContext } from "../../../../core/src/definition/types";
import type { AnySelectionSource } from "../../../../core/src/types/table";
import { rowContextOf } from "../../../../core/src/rows/rowId";
import { toggleAllRows } from "../../../../core/src/rows/rowModel";
import { useTableLabels } from "../provider";
import { canExpandRow } from "./columns";

// ── 행 선택 ──

/** `useRowSelection` 이 돌려주는 것 — 고른 행 수 · 목록 · 전체/일부 선택 상태와 바꾸기. */
export interface UseRowSelectionReturn<T> {
  /** 고른 행 — 표가 기억하면 다른 쪽에서 고른 행도 든다. */
  selectedRows: T[];
  /** 고른 행 수. */
  selectedCount: number;
  /** 고른 행 가운데 지금 쪽에 없는 것의 수(모르면 0). */
  elsewhereCount: number;
  /** 전부 골랐나. */
  allSelected: boolean;
  /** 일부만 골랐나. */
  someSelected: boolean;
  /** 모두 고른다. */
  selectAll: () => void;
  /** 모두 푼다. */
  clear: () => void;
  /** 전부 골랐으면 풀고, 아니면 모두 고른다. */
  toggleAll: () => void;
}

/**
 * 행 선택 상태 — 표 인스턴스나 `SelectionSource`(카드 화면) 어느 쪽이든 같은 모양으로.
 * @param source - 테이블 인스턴스 또는 `SelectionSource`.
 */
export function useRowSelection<T extends RowData>(source: AnySelectionSource<T>): UseRowSelectionReturn<T> {
  const selection = toSelectionSource<T>(source);
  const selectedRows = selection.getSelectedRows();
  const allSelected = selection.isAllSelected();
  return {
    selectedRows,
    selectedCount: selectedRows.length,
    elsewhereCount: selection.countElsewhere?.() ?? 0,
    allSelected,
    someSelected: selection.isSomeSelected(),
    selectAll: () => selection.selectAll(),
    clear: () => selection.deselectAll(),
    toggleAll: () => (allSelected ? selection.deselectAll() : selection.selectAll()),
  };
}

/** `useSelectionBar` 의 입력 — `SelectionBar` 의 동작 props 와 같다. */
export interface UseSelectionBarOptions<T extends RowData> {
  /** 테이블 인스턴스 또는 `SelectionSource`. */
  source: AnySelectionSource<T>;
  /** 오른쪽 끝 "해제" 단추를 그릴지 (기본 `true`) — 끄면 부분 선택의 체크 상자가 해제로 바뀐다. */
  showDeselect?: boolean;
  /** 부분 선택에서 체크 상자를 눌렀을 때 — 기본은 `showDeselect` 면 `"selectAll"`, 아니면 `"deselectAll"`. */
  partialAction?: "selectAll" | "deselectAll";
}

/** `useSelectionBar` 가 돌려주는 것 — 선택 바의 보임 · 체크 상자 · 문구 · 동작. */
export interface UseSelectionBarReturn<T> extends UseRowSelectionReturn<T> {
  /** 바를 보일까 — 하나라도 골랐을 때. */
  visible: boolean;
  /** 체크 상자의 반쯤 표시 — 일부만 골랐을 때. */
  indeterminate: boolean;
  /** 체크 상자를 누르면 푸는가(아니면 모두 고른다). */
  clears: boolean;
  /** 체크 상자의 접근명 — 푸는 쪽이면 `labels.ui.deselectAll`, 아니면 `selectAll`. */
  checkboxLabel: string;
  /** 체크 상자를 눌렀을 때. */
  onCheckboxChange: () => void;
  /** "N개 선택" 글. */
  countText: string;
  /** "다른 쪽 N건 포함" 글 — 없으면 `undefined`. */
  elsewhereText: string | undefined;
  /** 바(`role="toolbar"`)의 접근명. */
  toolbarLabel: string;
  /** "해제" 단추 글. */
  deselectText: string;
}

/**
 * 선택 행 액션 바의 상태 — 고른 행이 하나라도 있으면 보이고, 왼쪽 체크 상자 · 고른 수 · "해제" 단추의 문구와 동작을 준다.
 * @param options - 선택 원천과 해제 단추 · 부분 선택 동작.
 */
export function useSelectionBar<T extends RowData>({
  source, showDeselect = true, partialAction,
}: UseSelectionBarOptions<T>): UseSelectionBarReturn<T> {
  const labels = useTableLabels();
  const selection = useRowSelection(source);
  const visible = selection.selectedCount > 0;
  // 전부 선택된 상태에서는 늘 해제다. 부분 선택은 `partialAction` 이 정한다
  const clears = selection.allSelected || (partialAction ?? (showDeselect ? "selectAll" : "deselectAll")) === "deselectAll";
  return {
    ...selection,
    visible,
    indeterminate: !selection.allSelected && visible,
    clears,
    checkboxLabel: clears ? labels.ui.deselectAll : labels.ui.selectAll,
    onCheckboxChange: () => (clears ? selection.clear() : selection.selectAll()),
    countText: labels.ui.selectedCount(selection.selectedCount),
    elsewhereText: selection.elsewhereCount > 0 ? labels.ui.selectedElsewhere(selection.elsewhereCount) : undefined,
    toolbarLabel: labels.ui.selectionActions,
    deselectText: labels.ui.deselect,
  };
}

// ── 표시 전용 열의 칸 ──

/** `useSelectRowControl` 이 돌려주는 것 — 행 선택 체크 상자(다중) · 라디오(단일)의 상태. */
export interface UseSelectRowControlReturn {
  /** 다중 선택(체크 상자)인가 — `enableMultiRowSelection: false` 면 라디오. */
  multi: boolean;
  /** 골랐나. */
  checked: boolean;
  /** 고를 수 없는 행인가. */
  disabled: boolean;
  /** 바뀜 — 선택을 뒤집는다. */
  onChange: (event: unknown) => void;
  /** 클릭 — 행 클릭 선택(`selectOnRowClick`)으로 번져 두 번 뒤집히지 않게 막는다. */
  onClick: (event: MouseEvent) => void;
  /** 접근명 — `labels.ui.selectRow`. */
  ariaLabel: string;
}

/**
 * 행 선택 칸(`selectionColumn`)의 상태.
 * @param row - 대상 행.
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 */
export function useSelectRowControl<T extends RowData>(row: Row<T>, table: Table<T>): UseSelectRowControlReturn {
  const labels = useTableLabels();
  return {
    multi: table.options.enableMultiRowSelection !== false,
    checked: row.getIsSelected(),
    disabled: !row.getCanSelect(),
    onChange: row.getToggleSelectedHandler(),
    // 행 클릭 선택(`selectOnRowClick`)과 겹치면 두 번 토글된다
    onClick: (event) => event.stopPropagation(),
    ariaLabel: labels.ui.selectRow,
  };
}

/** `useSelectAllControl` 이 돌려주는 것 — 머리의 전체 선택 체크 상자 상태. */
export interface UseSelectAllControlReturn {
  /** 그릴까 — 꺼 두었거나(`selectAll: false`) 다중 선택이 아니면 그리지 않는다. */
  visible: boolean;
  /** 보이는 쪽의 행을 모두 골랐나. */
  checked: boolean;
  /** 일부만 골랐나. */
  indeterminate: boolean;
  /** 바뀜 — 보이는 쪽의 행을 모두 고르거나 푼다. */
  onChange: (event: unknown) => void;
  /** 접근명 — `labels.ui.selectAll`. */
  ariaLabel: string;
}

/**
 * 머리의 전체 선택 칸 — 보이는 쪽(현재 페이지)만 본다. 다른 쪽에서 고른 행까지 세면 이 쪽의 체크 상태가 어긋난다.
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 * @param selectAll - 전체 선택 체크 상자를 둘지 (기본 true).
 */
export function useSelectAllControl<T extends RowData>(table: Table<T>, selectAll = true): UseSelectAllControlReturn {
  const labels = useTableLabels();
  const { all, some } = pageSelection(table);
  return {
    visible: selectAll && table.options.enableMultiRowSelection !== false,
    checked: all,
    indeterminate: some,
    onChange: (event) => toggleAllRows(table, (event as { target: HTMLInputElement }).target.checked),
    ariaLabel: labels.ui.selectAll,
  };
}

/** `useExpandRowControl` 이 돌려주는 것 — 행 펼침 단추의 상태. */
export interface UseExpandRowControlReturn {
  /** 펼칠 수 있는 행인가 — 아니면 단추를 그리지 않는다. */
  canExpand: boolean;
  /** 펼쳐졌나 (`aria-expanded`). */
  expanded: boolean;
  /** 접근명 — 펼쳐졌으면 `labels.ui.collapse`, 아니면 `expand`. */
  ariaLabel: string;
  /** 클릭 — 행 클릭으로 번지지 않게 막고 펼침을 뒤집는다. */
  onClick: (event: MouseEvent) => void;
}

/**
 * 행 펼침 칸(`expandColumn`)의 상태 — 상세 패널(`renderDetailPanel`)과 짝.
 * @param row - 대상 행.
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 */
export function useExpandRowControl<T extends RowData>(row: Row<T>, table: Table<T>): UseExpandRowControlReturn {
  const labels = useTableLabels();
  const expanded = row.getIsExpanded();
  return {
    canExpand: canExpandRow(row, table),
    expanded,
    ariaLabel: expanded ? labels.ui.collapse : labels.ui.expand,
    onClick: (event) => {
      event.stopPropagation();
      row.toggleExpanded();
    },
  };
}

/** `useExpandAllControl` 이 돌려주는 것 — 머리의 전체 펼침 단추와 오른쪽 클릭 메뉴. */
export interface UseExpandAllControlReturn {
  /** 모두 펼쳐졌나. */
  all: boolean;
  /** 하나라도 펼쳐졌나. */
  some: boolean;
  /** 단추의 접근명 · 툴팁 — 모두 펼쳐졌으면 `labels.ui.collapseAll`, 아니면 `expandAll`. */
  label: string;
  /** 단추 클릭 — 모두 펼치기 / 모두 접기. */
  toggle: () => void;
  /** 메뉴 자리(화면 좌표) — 닫혀 있으면 `null`. */
  menuAt: { top: number; left: number } | null;
  /** 오른쪽 클릭 — 기본 메뉴를 막고 그 자리에 메뉴를 연다. */
  onContextMenu: (event: MouseEvent) => void;
  /** 메뉴를 닫는다. */
  closeMenu: () => void;
  /** 메뉴 항목 — 키 · 문구 · 꺼짐 · 실행(실행 뒤 메뉴를 닫는다). 페이지가 하나면 "현재 페이지만" 은 빠진다. */
  items: Array<{ key: "expand.all" | "expand.page" | "collapse.all"; label: string; disabled: boolean; run: () => void }>;
}

/**
 * 머리의 전체 펼침 칸 — 좌클릭은 모두 펼치기/접기, 오른쪽 클릭은 메뉴(모두 펼치기 / 현재 페이지만 펼치기 / 모두 접기).
 * "현재 페이지만" 은 지금 페이지의 펼칠 수 있는 행 id 만 기록에 넣어 다음 페이지를 건드리지 않는다.
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 */
export function useExpandAllControl<T extends RowData>(table: Table<T>): UseExpandAllControlReturn {
  const labels = useTableLabels();
  const [menuAt, setMenuAt] = useState<{ top: number; left: number } | null>(null);
  const all = table.getIsAllRowsExpanded();
  const some = table.getIsSomeRowsExpanded();
  const closeMenu = () => setMenuAt(null);
  const expandPage = () => {
    table.setExpanded((prev) => {
      const next: Record<string, boolean> = prev === true ? {} : { ...prev };
      for (const row of table.getRowModel().rows) if (canExpandRow(row, table)) next[row.id] = true;
      return next;
    });
  };
  const pick = (run: () => void) => () => { run(); closeMenu(); };
  const items: UseExpandAllControlReturn["items"] = [
    { key: "expand.all", label: labels.ui.expandAll, disabled: all, run: pick(() => table.toggleAllRowsExpanded(true)) },
  ];
  if (table.getPageCount() > 1) items.push({ key: "expand.page", label: labels.ui.expandPage, disabled: false, run: pick(expandPage) });
  items.push({ key: "collapse.all", label: labels.ui.collapseAll, disabled: !some, run: pick(() => table.toggleAllRowsExpanded(false)) });
  return {
    all,
    some,
    label: all ? labels.ui.collapseAll : labels.ui.expandAll,
    toggle: () => table.toggleAllRowsExpanded(!all),
    menuAt,
    onContextMenu: (event) => {
      event.preventDefault();
      event.stopPropagation();
      setMenuAt({ top: event.clientY, left: event.clientX });
    },
    closeMenu,
    items,
  };
}

/** 작업 열에 단추로 그리는 작업의 수 — 이보다 많으면 '⋮' 메뉴 하나로 접는다 */
export const ROW_ACTION_BUTTON_LIMIT = 2;

/** `useRowActions` 가 돌려주는 것 — 작업 열 한 칸의 작업 목록과 메뉴 상태. */
export interface UseRowActionsReturn<T extends RowData> {
  /** 이 행에 보이는 작업(`show` 가 참인 것). */
  visible: Array<TableRowAction<T>>;
  /** '⋮' 메뉴 하나로 접는가 — 보이는 작업이 둘을 넘을 때. */
  collapsed: boolean;
  /** 작업을 실행한다(원본 행과 행 문맥으로). */
  run: (action: TableRowAction<T>) => void;
  /** 메뉴 단추의 접근명 — `labels.ui.rowActions`. */
  menuLabel: string;
  /** 메뉴를 연 요소 — 닫혀 있으면 `null`. */
  anchor: HTMLElement | null;
  /** 메뉴 단추 클릭 — 그 요소에 메뉴를 연다. */
  openMenu: (event: MouseEvent<HTMLElement>) => void;
  /** 메뉴를 닫는다. */
  closeMenu: () => void;
}

/** 이 행에 보이는 작업(`show` 가 참인 것) */
export function shownActions<T extends RowData>(row: Row<T>, actions: ReadonlyArray<TableRowAction<T>>): Array<TableRowAction<T>> {
  const ctx = rowContextOf(row);
  return actions.filter((action) => action.show?.(row.original, ctx) ?? true);
}

/**
 * 작업 열(`rowActionsColumn`) 한 칸 — 이 행에 보이는 작업과, 둘을 넘으면 '⋮' 메뉴로 접는 판단 · 메뉴 상태.
 * @param row - 대상 행.
 * @param actions - 작업 목록.
 */
export function useRowActions<T extends RowData>(
  row: Row<T>, actions: ReadonlyArray<TableRowAction<T>>,
): UseRowActionsReturn<T> {
  const labels = useTableLabels();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const ctx: TableRowContext = rowContextOf(row);
  const visible = shownActions(row, actions);
  return {
    visible,
    collapsed: visible.length > ROW_ACTION_BUTTON_LIMIT,
    run: (action) => action.onClick(row.original, ctx),
    menuLabel: labels.ui.rowActions,
    anchor,
    openMenu: (event) => setAnchor(event.currentTarget),
    closeMenu: () => setAnchor(null),
  };
}
