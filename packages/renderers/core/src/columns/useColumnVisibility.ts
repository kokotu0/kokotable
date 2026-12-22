'use client';
import { useState, type ReactNode } from "react";
import { flexRender, type Column, type RowData, type Table } from "@tanstack/react-table";
import { isNeverVisible } from "../../../../core/src/columns/read";
import { isDisplayColumnId } from "../displayColumnIds";

/**
 * 열 목록에 보일 이름 — 헤더가 문자열이면 그것, 없으면 id, 함수면 헤더 문맥으로 그린 것.
 * 숨겨진 열은 헤더 문맥이 없어 id 로 대신한다.
 *
 * @param table - 표 인스턴스.
 * @param column - 대상 열.
 */
export function columnHeaderLabel<T extends RowData>(table: Table<T>, column: Column<T, unknown>): ReactNode {
  const header = column.columnDef.header;
  if (typeof header === "string") return header;
  if (header === undefined) return column.id;
  // 함수 헤더는 헤더 컨텍스트가 필요하다 — 숨겨진 컬럼은 헤더가 없으므로 id 로 대신한다
  const found = table.getFlatHeaders().find((h) => h.column.id === column.id);
  return found ? flexRender(header, found.getContext()) : column.id;
}

/** 표시 토글 목록의 한 줄. */
export interface ColumnVisibilityItem<T extends RowData = any> {
  /** 열 id. */
  id: string;
  /** TanStack 열. */
  column: Column<T, unknown>;
  /** 보일 이름(`columnHeaderLabel`). */
  label: ReactNode;
  /** 지금 보이는가. */
  visible: boolean;
  /** 보임 ↔ 숨김. */
  toggle: () => void;
}

/** `useColumnVisibility` 의 입력 — "기본값으로 초기화" 동작(있을 때만 그 항목을 그린다). */
export interface UseColumnVisibilityOptions {
  /** 표시 · 순서 · 폭 · 고정을 정의 기본값으로 되돌린다 — 있을 때만 초기화 항목이 생긴다. */
  onReset?: () => void;
}

/** `useColumnVisibility` 의 결과 — 토글할 열 목록 · 셈 · 모두 보이기/숨기기 · 초기화 · 메뉴 앵커. */
export interface UseColumnVisibilityReturn<T extends RowData> {
  /** 토글할 수 있는 열(숨길 수 있음 · 표시 전용 아님 · `visibility: "never"` 아님). */
  columns: Array<ColumnVisibilityItem<T>>;
  /** 보이는 열 수. */
  visibleCount: number;
  /** 목록의 열 수. */
  total: number;
  /** 모두 보이는가 — "모두 보이기" 를 끈다. */
  allVisible: boolean;
  /** 하나도 안 보이는가 — "모두 숨기기" 를 끈다. */
  noneVisible: boolean;
  /** 목록의 열을 모두 보이게/숨기게. */
  setAll: (visible: boolean) => void;
  /** 모두 보이기. */
  showAll: () => void;
  /** 모두 숨기기. */
  hideAll: () => void;
  /** 초기화하고 메뉴를 닫는다 — `onReset` 이 없으면 undefined. */
  reset?: () => void;
  /** 메뉴 앵커 요소 — 닫혀 있으면 null. */
  anchorEl: HTMLElement | null;
  /** 열려 있는가. */
  open: boolean;
  /** 메뉴를 연다. */
  openMenu: (element: HTMLElement) => void;
  /** 메뉴를 닫는다. */
  closeMenu: () => void;
}

/**
 * 열 표시 토글 — `visibility: "never"`(값 보관 전용) 과 표시 전용 열은 목록에서 뺀다.
 * 표시 상태는 `useDataTable` 이 제어형으로 들고 있어 토글이 다음 렌더에 되돌아가지 않는다.
 *
 * @param table - 표 인스턴스.
 * @param options - 초기화 동작.
 */
export function useColumnVisibility<T extends RowData>(
  table: Table<T>, options: UseColumnVisibilityOptions = {},
): UseColumnVisibilityReturn<T> {
  const { onReset } = options;
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const leaves = table.getAllLeafColumns().filter((column) =>
    column.getCanHide() && !isDisplayColumnId(column.id) && !isNeverVisible(column.columnDef),
  );
  const visibleCount = leaves.filter((column) => column.getIsVisible()).length;
  const setAll = (visible: boolean) => {
    table.setColumnVisibility((prev) => {
      const next = { ...prev };
      for (const column of leaves) next[column.id] = visible;
      return next;
    });
  };

  return {
    columns: leaves.map((column) => ({
      id: column.id,
      column,
      label: columnHeaderLabel(table, column),
      visible: column.getIsVisible(),
      toggle: () => column.toggleVisibility(),
    })),
    visibleCount,
    total: leaves.length,
    allVisible: visibleCount === leaves.length,
    noneVisible: visibleCount === 0,
    setAll,
    showAll: () => setAll(true),
    hideAll: () => setAll(false),
    reset: onReset ? () => { onReset(); setAnchorEl(null); } : undefined,
    anchorEl,
    open: !!anchorEl,
    openMenu: setAnchorEl,
    closeMenu: () => setAnchorEl(null),
  };
}
