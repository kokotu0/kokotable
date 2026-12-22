'use client';
import type { MouseEvent, ReactNode } from "react";
import type { Row, RowData, Table } from "@tanstack/react-table";
import { slotClass, slotClassName } from "../slots";
import { canExpandRow } from "./columns";
import type { ActiveEditing } from "./useTableEditing";
import { tanstackOf, type TableInput } from "../tableInput";

/** `useRow` 의 입력 — 행의 상태(메모 키)와 표의 행 동작 설정. */
export interface UseRowOptions<T extends RowData, E extends Element = HTMLTableRowElement> {
  /** `useKokoTable` 이 준 표(또는 TanStack 표). */
  table: TableInput<T>;
  /** 선택됐나 — 없으면 `row.getIsSelected()`. 메모된 행은 값으로 받아 비교 키로 쓴다. */
  selected?: boolean;
  /** 펼쳐졌나 — 없으면 `row.getIsExpanded()`. */
  expanded?: boolean;
  /** 이 행이 row 모드로 편집 중인가(`useTableEditing().isRowEditing(row.id)`). */
  rowEditing?: boolean;
  /** 편집 설정 — row/modal 모드면 행 두 번 누름이 편집에 들어간다. */
  editing?: ActiveEditing<T>;
  /** 행 클릭으로 선택 토글 (`tableOptions.enableRowSelection` 이 허용하는 행만). */
  selectOnRowClick?: boolean;
  /** 펼친 행 아래 전체 폭 패널 — 있으면 펼친 행에 상세 패널이 열린다. */
  renderDetailPanel?: (row: Row<T>, table: Table<T>) => ReactNode;
  /** 행 편집 진입(`useTableEditing().enterRowEdit`). */
  enterRowEdit?: (row: Row<T>) => void;
  /** 행 오른쪽 클릭 — 행 메뉴를 연다. */
  onContextMenu?: (event: MouseEvent<E>, row: Row<T>) => void;
  /** 가상화 중이면 그 항목 번호 — `data-index` 로 붙는다(측정용). */
  virtualIndex?: number;
}

/** 상세 패널(펼친 행 아래 전체 폭 줄)의 상태. */
export interface RowDetailPanelState {
  /** 지금 패널을 그리는가 — `renderDetailPanel` 이 있고 펼칠 수 있는 행이 펼쳐졌을 때. */
  open: boolean;
  /** 패널 칸의 class — `koko-detail-panel`. */
  className: string;
  /** 패널 줄의 class — `koko-detail-row` (바깥 CSS·시험이 이것과 `data-row-id` 로 줄을 찾는다). */
  rowClassName: string;
  /** 패널 내용 — `renderDetailPanel(row, table)`. 열리지 않으면 부르지 말 것. */
  render: () => ReactNode;
}

/** `useRow` 가 돌려주는 것 — 말단 행 하나의 상태와 class · 핸들러. */
export interface UseRowReturn<E extends Element = HTMLTableRowElement> {
  /** 선택됐나. */
  selected: boolean;
  /** 펼쳐졌나. */
  expanded: boolean;
  /** row 모드로 편집 중인가. */
  editing: boolean;
  /** 펼칠 수 있는 행인가(`canExpandRow`). */
  canExpand: boolean;
  /** 행 클릭이 선택을 바꾸는가 — 커서를 손가락으로 그린다. */
  clickable: boolean;
  /** 선택을 뒤집는다. */
  toggleSelected: () => void;
  /** 펼침을 뒤집는다. */
  toggleExpanded: () => void;
  /** `koko-row` + `koko-selected` · `koko-editing`. */
  className: string;
  /** 행 요소에 그대로 얹을 속성과 핸들러 — 클릭 선택 · 두 번 누름 편집 · 오른쪽 클릭 메뉴. */
  rowProps: {
    "data-index": number | undefined;
    "data-row-id": string;
    onClick: (event: MouseEvent<E>) => void;
    onDoubleClick: (event: MouseEvent<E>) => void;
    onContextMenu: (event: MouseEvent<E>) => void;
  };
  /** 상세 패널. */
  detailPanel: RowDetailPanelState;
}

/**
 * 말단 행 하나 — 선택 · 펼침 · 행 편집 상태와 `koko-row` class, 행 클릭 선택(`selectOnRowClick`) ·
 * 두 번 누름 편집(row/modal 모드) · 오른쪽 클릭 메뉴 핸들러, 상세 패널 열림.
 * 앱 핸들러가 먼저 `event.preventDefault()` 하면 기본 동작(선택 · 편집 진입)을 하지 않는다.
 *
 * @param row - 대상 행.
 * @param options - 표 · 상태 · 행 동작 설정.
 */
export function useRow<T extends RowData, E extends Element = HTMLTableRowElement>(
  row: Row<T>, options: UseRowOptions<T, E>,
): UseRowReturn<E> {
  return rowState(row, options);
}

/**
 * `useRow` 와 같은 계산을 훅 없이 — 행을 반복문 안에서 그리는 렌더러용.
 * @param row - 대상 행.
 * @param options - 표 · 상태 · 행 동작 설정.
 */
export function rowState<T extends RowData, E extends Element = HTMLTableRowElement>(
  row: Row<T>, options: UseRowOptions<T, E>,
): UseRowReturn<E> {
  const {
    selected = row.getIsSelected(), expanded = row.getIsExpanded(), rowEditing = false,
    editing, selectOnRowClick = false, renderDetailPanel, enterRowEdit, onContextMenu, virtualIndex,
  } = options;
  const table = tanstackOf(options.table);
  const canExpand = canExpandRow(row, table);
  const clickable = selectOnRowClick && row.getCanSelect();
  return {
    selected,
    expanded,
    editing: rowEditing,
    canExpand,
    clickable,
    toggleSelected: () => row.toggleSelected(),
    toggleExpanded: () => row.toggleExpanded(),
    className: slotClass("row", { selected, editing: rowEditing }),
    rowProps: {
      "data-index": virtualIndex,
      "data-row-id": row.id,
      onClick: (event) => {
        if (clickable && !event.defaultPrevented) row.toggleSelected();
      },
      onDoubleClick: (event) => {
        if (editing && (editing.mode === "row" || editing.mode === "modal") && !event.defaultPrevented) enterRowEdit?.(row);
      },
      onContextMenu: (event) => onContextMenu?.(event, row),
    },
    detailPanel: {
      open: !!renderDetailPanel && canExpand && expanded,
      className: slotClassName("detailPanel"),
      rowClassName: "koko-detail-row",
      render: () => renderDetailPanel?.(row, table),
    },
  };
}
