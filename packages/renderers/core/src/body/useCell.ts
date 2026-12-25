'use client';
import type { MouseEvent } from "react";
import type { Cell, Column, Row, RowData } from "@tanstack/react-table";
import { cellDecorOf, cellText } from "../../../../core/src/columns/cellDecor";
import { tableLocaleOf } from "../../../../core/src/tableLocale";
import { editKindOf, editOf, editOptionsOf } from "../../../../core/src/columns/editMeta";
import type { OptionLabels } from "../../../../core/src/columns/optionLabels";
import { columnDataType } from "../../../../core/src/columns/read";
import type { EditKind, EditSpec } from "../../../../core/src/types/column";
import type { FieldErrors } from "../../../../core/src/types/data";
import { resolveCellAlign, type CellAlign } from "../cellAlign";
import { isDisplayColumnId } from "../columns/displayColumnIds";
import { slotClass } from "../slots";
import { cellStateKey, getCellError, type CellErrorInfo } from "./cellState";
import type { EditDraftSlot } from "./useEditInput";
import type { ActiveEditing, EditingCellRef } from "./useTableEditing";

/** `useCell` 의 입력 — 표 하나의 편집 상태(`useTableEditing`)와 셀 그리기 설정. */
export interface UseCellOptions<T extends RowData> {
  /** 셀의 행 — 없으면 `cell.row`. */
  row?: Row<T>;
  /** 이 행이 row 모드로 편집 중인가. */
  rowEditing?: boolean;
  /** `activate` 를 푼 편집 설정(`useTableEditing().editing`). 없으면 편집을 켜지 않는다. */
  editing?: ActiveEditing<T>;
  /** cell 모드에서 편집기가 열린 칸. */
  editingCell?: EditingCellRef | null;
  /** 편집기를 열 칸을 정한다. */
  setEditingCell?: (next: EditingCellRef | null) => void;
  /** 내부(비제어) 편집 행 id 를 정한다 — row 모드 취소에 쓴다. */
  setInternalEditingRowId?: (next: string | null) => void;
  /** 값 확정(`useTableEditing().commit`). */
  commit?: (value: unknown, row: Row<T>, columnId: string) => void;
  /** 기다리는 확정 중인 칸 → 고친 값. */
  pendingCells?: ReadonlyMap<string, unknown>;
  /** 거부된 확정의 칸 → 오류 문구. */
  commitErrors?: ReadonlyMap<string, string>;
  /** row 방식 `onSave` 가 모아 둔 값(`useTableEditing().draftCells`) — 칸은 이 값을 그린다. */
  draftCells?: ReadonlyMap<string, unknown>;
  /** 셀 단위 검증 오류 — `fieldErrors[rowId][columnId]`. */
  fieldErrors?: FieldErrors;
  /** 표 전체 셀 정렬(열의 `align` 이 우선). */
  cellAlign?: CellAlign;
  /** 값을 그리지 않을 열 — 그룹 모드에서 묶인 열의 말단 칸(`groupedLeafCells: "hide"`). */
  blankCells?: ReadonlySet<string>;
  /** 선택지 문구(Provider `labels.ui`) — 고르기 편집 목록과 툴팁 글이 쓴다. */
  optionLabels?: Partial<OptionLabels>;
}

/** 편집기(`EditCell`)에 넘길 것 — 편집기가 열린 칸에서만 있다. */
export interface CellEditorProps<T extends RowData> {
  /** 이 칸의 편집 명세 — 종류(`kind`)와 고르기 목록(`options`)이 풀려 있다. */
  spec: EditSpec<T>;
  /** 편집할 값 — 기다리는 확정 중이면 고친 값. */
  value: unknown;
  /** 원본 행. */
  row: T;
  /** 늘 떠 있는 입력(`activate: "always"` 또는 참거짓 칸) — 값이 그대로면 확정하지 않는다. */
  persistent: boolean;
  /** 열릴 때 입력에 초점을 맞출지. 치던 글이 남은 칸이면 늘 떠 있는 입력도 참이다. */
  autoFocus: boolean;
  /** 편집기 바깥을 누르면 취소할지(칸 편집의 칩·단추 고르기, 바뀌지 않은 채 나간 날짜 칸). 줄 편집은 `false`. */
  cancelOnClickAway: boolean;
  /** 값 확정 — 숫자 열의 고르기 값은 숫자로 되돌린 뒤 표의 확정으로 간다. */
  onCommit: (value: unknown) => void;
  /** 편집 취소. */
  onCancel: () => void;
  /** 치던 글을 두는 자리 — `useEditInput` · `useDateEditInput` 에 넘기면, 가상화로 칸이 사라졌다 다시 그려져도 글이 남는다. */
  draft?: EditDraftSlot;
}

/** `useCell` 이 돌려주는 것 — 본문 칸 하나의 값 · 정렬 · 편집 · 오류 상태와 class · 핸들러. */
export interface UseCellReturn<T extends RowData> {
  /** 셀의 열. */
  column: Column<T, unknown>;
  /** 셀의 행. */
  row: Row<T>;
  /** 표시 전용 열(#·선택·펼침·작업)의 칸인가. */
  isDisplay: boolean;
  /** 칸 정렬 — 표시 열은 늘 가운데. */
  align: CellAlign;
  /** 고정 열이면 그 쪽. */
  pinned: false | "left" | "right";
  /** 편집할 수 있는 칸인가(편집 설정 + 열의 `edit.enabled` + 표시 열 아님). */
  editable: boolean;
  /** 편집 입력의 종류. 편집할 수 없으면 `undefined`. */
  editKind: EditKind | undefined;
  /** 늘 떠 있는 입력인가. */
  persistent: boolean;
  /** 지금 편집기를 그리는가. */
  isEditing: boolean;
  /** 기다리는 확정 중인가 — 칸을 흐리게 그린다. */
  pending: boolean;
  /** 기다리는 확정 중이면 그 고친 값으로 그리라는 덮어쓰기(`renderCellContent` 의 `override`). */
  valueOverride: { value: unknown } | undefined;
  /** 검증 오류 · 거부된 확정 — 거부된 확정이 앞선다. */
  error: CellErrorInfo;
  /** 값을 비울 칸인가(편집기는 그대로 그린다). */
  blank: boolean;
  /** 열이 말줄임을 선언했나(`cell: { ellipsis }`). */
  ellipsis: boolean;
  /** 칸 툴팁 글 — 오류가 없고 편집 중이 아니고 비운 칸이 아닐 때만 부른다. 없으면 `undefined`. */
  getTooltipText: () => string | undefined;
  /** `koko-cell` + `koko-editing` · `koko-error` · `koko-pinned`. */
  className: string;
  /** 편집기 props — 편집기를 그릴 때만. */
  editor: CellEditorProps<T> | null;
  /** 편집기를 여는 동작 — 열 수 없으면 `undefined`. */
  openEditor: (() => void) | undefined;
  /** 칸 클릭 — 늘 입력이면 입력에 초점, 한 번 클릭 편집이면 편집기를 연다. 할 일이 없으면 `undefined`. */
  onClick: ((event: MouseEvent<HTMLElement>) => void) | undefined;
  /** 칸 두 번 누름 — 편집기를 연다. 할 일이 없으면 `undefined`. */
  onDoubleClick: ((event: MouseEvent<HTMLElement>) => void) | undefined;
  /** 칸 요소에 그대로 얹을 속성 — `data-column-id` · `aria-invalid` · `aria-busy`. */
  attrs: { "data-column-id": string; "aria-invalid": true | undefined; "aria-busy": true | undefined };
}

const NO_ERROR: CellErrorInfo = { hasError: false };
const EMPTY_SET: ReadonlySet<string> = new Set();
const EMPTY_MAP: ReadonlyMap<string, any> = new Map();

/**
 * 본문 칸 하나의 상태 — 정렬 · 고정 · 편집(열림 · 늘 입력 · 기다리는 확정) · 오류 · 툴팁과 `koko-cell` class.
 *
 * 편집 진입은 기본 두 번 누름, `editing.activate: "singleClick"` 이면 한 번 클릭(두 번 누름도 같이 둔다),
 * `"always"` 와 참거짓 칸은 처음부터 입력이다. 칸 안의 입력을 누른 것이 아니면 클릭이 입력에 초점을 옮긴다.
 *
 * @param cell - 대상 TanStack 셀.
 * @param options - 편집 상태와 그리기 설정.
 */
export function useCell<T extends RowData>(cell: Cell<T, unknown>, options: UseCellOptions<T> = {}): UseCellReturn<T> {
  return cellState(cell, options);
}

/**
 * `useCell` 과 같은 계산을 훅 없이 — 칸을 반복문 안에서 그리는 렌더러용.
 * @param cell - 대상 TanStack 셀.
 * @param options - 편집 상태와 그리기 설정.
 */
export function cellState<T extends RowData>(cell: Cell<T, unknown>, options: UseCellOptions<T> = {}): UseCellReturn<T> {
  const {
    row = cell.row, rowEditing = false, editing, editingCell = null, setEditingCell, setInternalEditingRowId, commit,
    pendingCells = EMPTY_MAP, commitErrors = EMPTY_MAP, draftCells = EMPTY_MAP, fieldErrors, cellAlign, blankCells = EMPTY_SET, optionLabels,
  } = options;
  const column = cell.column;
  const isDisplay = isDisplayColumnId(column.id);
  const editSpec = editOf<T>(column.columnDef);
  const { ellipsis, tooltip } = cellDecorOf(column.columnDef);
  const editable = !!editing && !!editSpec?.enabled && !isDisplay && (editing.canEdit?.(row) ?? true);
  const editKind = editable ? editKindOf(column.columnDef) : undefined;
  /**
   * 늘 입력 — 편집 칸은 처음부터 입력이고, 셀 전체가 그 입력의 눌림 영역이다.
   * 참거짓 칸은 `activate` 와 상관없이 늘 스위치다 — 누르는 것이 곧 고치는 것이라 두 번 눌러 열 까닭이 없다
   */
  const persistent = editable && editing!.mode === "cell" && (editing!.activate === "always" || editKind === "boolean");
  const isEditing = editable && (
    persistent ||
    (editing!.mode === "cell"
      ? editingCell?.rowId === row.id && editingCell.columnId === column.id
      : editing!.mode === "row" && rowEditing)
  );
  const stateKey = cellStateKey(row.id, column.id);
  const pending = pendingCells.has(stateKey);
  const commitError = commitErrors.get(stateKey);
  const fieldError = fieldErrors ? getCellError(fieldErrors, row.id, column.id) : NO_ERROR;
  const error: CellErrorInfo = commitError !== undefined ? { hasError: true, message: commitError } : fieldError;
  const blank = blankCells.has(column.id);
  const pinned = column.getIsPinned();

  /** 편집기를 여는 동작 — 열 수 없으면 `undefined` 라 핸들러 자체를 안 단다 */
  const openEditor = editable && editing!.mode === "cell" && !isEditing && setEditingCell
    ? () => setEditingCell({ rowId: row.id, columnId: column.id })
    : undefined;

  const slot = isEditing ? editing!.draftSlot?.(row, column.id) : undefined;
  const draft = slot && { ...slot, saving: pending };
  const editor: CellEditorProps<T> | null = isEditing ? {
    spec: {
      ...editSpec!,
      kind: editKind,
      options: editKind === "select"
        ? editOptionsOf(column.columnDef, row.original, optionLabels, cell.getValue())
        : editSpec!.options,
    },
    value: pending ? pendingCells.get(stateKey) : draftCells.has(stateKey) ? draftCells.get(stateKey) : cell.getValue(),
    row: row.original,
    persistent,
    // 치던 칸으로 돌아오면 초점도 잇는다 — 초점이 없으면 벗어나도 확정되지 않는다. 다른 입력에서 치는 중이면 뺏지 않는다
    autoFocus: !persistent || (!!draft?.read() && !document.activeElement?.closest("input, textarea, select, [contenteditable]")),
    cancelOnClickAway: editing!.mode === "cell" && !persistent,
    onCommit: (value) => {
      // 고르기는 선택지의 글자 값을 내므로, 숫자 열이면 숫자로 되돌려 데이터의 종류를 지킨다
      if (editKind === "select" && typeof value === "string" && value !== "" && columnDataType(column.columnDef) === "number") {
        const num = Number(value);
        if (!Number.isNaN(num)) value = num;
      }
      commit?.(value, row, column.id);
      if (editing!.mode === "cell" && !persistent) setEditingCell?.(null);
    },
    onCancel: () => {
      if (persistent) return editing!.onCancel?.(row);
      if (editing!.mode === "cell") setEditingCell?.(null);
      else if (editing!.rowId === undefined) setInternalEditingRowId?.(null);
      editing!.onCancel?.(row);
    },
    ...(draft ? { draft } : {}),
  } : null;

  /**
   * 편집 진입 — 기본은 더블클릭, `editing.activate: "singleClick"` 이면 한 번.
   * 한 번 클릭 모드에서도 `onDoubleClick` 을 같이 둔다: 두 번 누르는 버릇이 남은 사람이
   * 두 번 눌러도 같은 자리에 들어가고, 두 번째 클릭이 열린 입력으로 새 나가지 않는다.
   */
  const onClick = persistent
    ? (event: MouseEvent<HTMLElement>) => {
        if (event.defaultPrevented) return;
        event.stopPropagation();
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest("input, textarea, [role='combobox'], button")) return;
        event.currentTarget.querySelector<HTMLElement>("input, textarea, [role='combobox']")?.focus();
      }
    : openEditor && editing!.activate === "singleClick"
      ? (event: MouseEvent<HTMLElement>) => { if (event.defaultPrevented) return; event.stopPropagation(); openEditor(); }
      : undefined;
  const onDoubleClick = openEditor
    ? (event: MouseEvent<HTMLElement>) => { if (event.defaultPrevented) return; event.stopPropagation(); openEditor(); }
    : undefined;

  const getTooltipText = (): string | undefined => {
    if (tooltip === undefined || isEditing || blank) return undefined;
    const value = cell.getValue();
    const text = cellText(column.columnDef, value, optionLabels, tableLocaleOf(cell.getContext().table));
    const tip = tooltip === true
      ? text
      : tooltip({ value, row: row.original, rowIndex: row.index, columnId: column.id, renderedValue: text });
    return tip ? tip : undefined;
  };

  return {
    column,
    row,
    isDisplay,
    align: isDisplay ? "center" : resolveCellAlign(column.columnDef, cellAlign),
    pinned,
    editable,
    editKind,
    persistent,
    isEditing,
    pending,
    valueOverride: pending ? { value: pendingCells.get(stateKey) } : undefined,
    error,
    blank,
    ellipsis: !!ellipsis,
    getTooltipText,
    className: slotClass("cell", { editing: isEditing, error: error.hasError, pinned: !!pinned }),
    editor,
    openEditor,
    onClick,
    onDoubleClick,
    attrs: {
      "data-column-id": column.id,
      "aria-invalid": error.hasError || undefined,
      "aria-busy": pending || undefined,
    },
  };
}
