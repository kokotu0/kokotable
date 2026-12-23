'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Row, RowData, Table } from "@tanstack/react-table";
import type { EditActivate } from "../../../../core/src/defaults";
import type { TableEdit } from "../../../../core/src/options/types";
import { useAppDefaults as useAppTableDefaults } from "../../../../core/src/options/appDefaults";
import { editOf } from "../../../../core/src/columns/editMeta";
import { flattenColumnDefs } from "../../../../core/src/columns/read";
import type { TableDefinition } from "../../../../core/src/definition/types";
import { notifyRowEdited } from "../../../../core/src/client/rowEdits";
import { sourceRowOf } from "../../../../core/src/formulaColumns/evaluate";
import { rowIdField } from "../../../../core/src/rows/rowId";
import { setValue } from "../../../../core/src/utils/getValue";
import { useTableLabels } from "../provider";
import { cellStateKey } from "./cellState";

/** 편집 방식 — `"cell"` 은 칸 하나, `"row"` 는 행 전체를 입력으로, `"modal"` 은 행 더블클릭으로 편집 창을 띄운다. */
export type EditMode = "cell" | "row" | "modal";

/**
 * 편집 설정 — 표 옵션 `edit` 와 같은 꼴(`TableEdit`). 열에 `edit` 가 있으면 빈 설정(`{}`)으로도 칸 편집이 켜진다.
 * 콜백의 행은 원본 행(`T`)이다.
 */
export type EditingOptions<T extends RowData> = TableEdit<T>;

/**
 * 풀어 둔 편집 설정 — 방식 · 몸짓이 정해졌고, 콜백은 TanStack 행을 받는다(안에서 원본 행으로 바꿔 앱에 넘긴다).
 * `useCell` · `useRow` 가 받는다.
 */
export interface ActiveEditing<T extends RowData> {
  /** cell — 칸 하나 · row — `rowId` 행의 편집 칸 전부 · modal — 행 두 번 누름으로 편집 창 */
  mode: EditMode;
  /** 칸 편집 진입 몸짓 — `cell` 방식에만 걸린다 */
  activate: EditActivate;
  /** row 방식에서 편집 중인 행 id (제어형) */
  rowId?: string | null;
  onCommit?: (value: unknown, row: Row<T>, columnId: string) => void | Promise<unknown>;
  onEditRow?: (row: Row<T>) => void;
  onCancel?: (row: Row<T>) => void;
  /** 그 행을 고칠 수 있나 — 표 옵션 `edit.enabled`. 없으면 모든 행 */
  canEdit?: (row: Row<T>) => boolean;
}

const EDIT_ON: TableEdit<never> = {};
const editableColumns = new WeakMap<object, boolean>();

/**
 * 정의의 편집 설정 — 임베드면 없음. 표 옵션 `edit`, 없으면 편집 열(`edit` 가 있는 열)이 하나라도 있을 때 빈 설정(칸 편집). 둘 다 없으면 `undefined`.
 * @param definition - 표 정의(열 · `edit`).
 */
export function editingOf<T extends RowData>(definition: Pick<TableDefinition<T>, "columns" | "edit" | "embed">): EditingOptions<T> | undefined {
  // 임베드는 보기만
  if (definition.embed) return undefined;
  if (definition.edit) return definition.edit;
  let on = editableColumns.get(definition.columns);
  if (on === undefined) {
    on = flattenColumnDefs(definition.columns).some((column) => editOf(column)?.enabled);
    editableColumns.set(definition.columns, on);
  }
  return on ? EDIT_ON : undefined;
}

/** 편집기가 열린 칸 — 행 id 와 열 id */
export interface EditingCellRef {
  /** 편집 중인 행 id. */
  rowId: string;
  /** 편집 중인 열 id. */
  columnId: string;
}

/** `useTableEditing` 의 입력. */
export interface UseTableEditingOptions<T extends RowData> {
  /** 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. */
  table: Table<T>;
  /** 편집 설정 — 없으면 편집을 켜지 않는다. */
  editing?: EditingOptions<T>;
  /** modal 모드의 편집 창 그리기 — 있을 때만 행 두 번 누름이 창을 연다(돌려주는 것은 키트가 그린다). */
  renderEditDialog?: (row: Row<T>, close: () => void) => unknown;
}

/** `useTableEditing` 이 돌려주는 것 — 표 하나의 편집 상태와 확정 함수. */
export interface UseTableEditingReturn<T extends RowData> {
  /** 방식 · 몸짓을 앱 기본값까지 풀어 둔 편집 설정(정체성은 방식 · 몸짓 · 제어 행이 바뀔 때만 바뀐다). 없으면 `undefined`. */
  editing: ActiveEditing<T> | undefined;
  /** cell 모드에서 편집기가 열린 칸. */
  editingCell: EditingCellRef | null;
  /** 편집기를 열 칸을 정한다(`null` 이면 닫는다). */
  setEditingCell: (next: EditingCellRef | null) => void;
  /** row 모드에서 편집 중인 행 id — 제어형이면 `editing.rowId`, 아니면 내부 상태. */
  editingRowId: string | null;
  /** 내부(비제어) 편집 행 id 를 정한다. */
  setInternalEditingRowId: (next: string | null) => void;
  /** modal 모드에서 편집 창이 열린 행 — 없으면 `null`. */
  modalRow: Row<T> | null;
  /** 편집 창을 닫는다. */
  closeModal: () => void;
  /** 저장하지 않고 편집 창을 닫는다 — `onCancel` 을 부른다. */
  cancelModal: () => void;
  /** 값 확정 — 열의 `edit.onCommit` → 표의 `edit.onCommit` → (칸 편집) 표의 `edit.onSave` → 원본에 직접 쓰기 순. Promise 면 기다리는 칸·오류를 기록한다. */
  commit: (value: unknown, row: Row<T>, columnId: string) => void;
  /** 행 편집 진입(row/modal 모드의 행 두 번 누름). 저장하지 않은 값이 모인 다른 행이 목록에 있으면 열지 않는다. */
  enterRowEdit: (row: Row<T>) => void;
  /** 기다리는 확정 중인 칸 → 고친 값. 키는 `cellStateKey(rowId, columnId)`. */
  pendingCells: ReadonlyMap<string, unknown>;
  /** 거부된 확정의 칸 → 오류 문구. 키는 `cellStateKey(rowId, columnId)`. */
  commitErrors: ReadonlyMap<string, string>;
  /** 이 행이 row 모드로 편집 중인가. */
  isRowEditing: (rowId: string) => boolean;
  /**
   * row 방식에서 `onSave` 가 있을 때 모아 둔 값 — 키는 `cellStateKey(rowId, columnId)`. 칸은 이 값을 그리고, '저장'이 바뀐 것만 넘긴다.
   */
  draftCells: ReadonlyMap<string, unknown>;
  /** 행 끝 글자 단추 — 켜졌으면 무엇을 보일지. 꺼졌으면 `undefined` */
  rowButtons: { edit: boolean; delete: boolean } | undefined;
  /** row 방식 '저장' — 모은 값을 `onSave(patch, row)` 로 넘기고 닫는다(`onSave` 가 없으면 이미 칸마다 확정했으니 닫기만). */
  saveRow: (row: Row<T>) => void;
  /** row 방식 '취소' — 모은 값을 버리고 닫는다(`onCancel`). */
  cancelRow: (row: Row<T>) => void;
  /**
   * 바뀐 칸 묶음 저장 — 편집 창이 부른다. `onSave` 가 있으면 그것을 한 번, 없으면 칸마다 `commit`.
   * Promise 를 돌려주면 창이 기다린다.
   */
  saveValues: (row: Row<T>, changes: ReadonlyArray<readonly [columnId: string, value: unknown]>) => void | Promise<unknown>;
  /** 삭제 — `onDelete(row)` 의 결과(Promise 면 확인 창이 기다린다). */
  deleteRow: (row: Row<T>) => void | Promise<unknown>;
  /** row 방식 저장을 기다리는 행 id. */
  savingRowId: string | null;
  /** row 방식 저장이 거부된 행 → 오류 문구. */
  rowErrors: ReadonlyMap<string, string>;
}

/**
 * 바뀐 칸 → `patch` 객체. 열 id 가 점 경로(`customer.name`)면 그 모양대로 중첩한다.
 * @param changes - 열 id 와 새 값.
 */
export function patchOf<T>(changes: ReadonlyArray<readonly [string, unknown]>): Partial<T> {
  const patch = {} as Record<string, unknown>;
  for (const [columnId, value] of changes) setValue(patch, columnId, value);
  return patch as Partial<T>;
}

const blankValue = (value: unknown) => value === null || value === undefined || value === "";

/** 두 편집 값이 같은 뜻인가 — 빈 값(`null` · `undefined` · `""`)끼리 같고, 날짜는 시각으로 본다 */
export function sameEditValue(a: unknown, b: unknown): boolean {
  if (blankValue(a) && blankValue(b)) return true;
  if (a instanceof Date || b instanceof Date) return new Date(a as never).getTime() === new Date(b as never).getTime();
  return Object.is(a, b);
}

/** 오류에서 보일 문구 — 오류의 글, 없으면 `fallback` */
export function errorMessageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message
    : typeof error === "string" && error ? error
      : fallback;
}

/** 행 끝 글자 단추를 켤지 — `edit.actions`, 없으면 `onSave` · `onCreate` · `onDelete` 가운데 하나라도 있을 때 */
export function rowButtonsOf<T>(edit: TableEdit<T> | undefined): { edit: boolean; delete: boolean } | undefined {
  if (!edit) return undefined;
  const on = edit.actions ?? !!(edit.onSave || edit.onCreate || edit.onDelete);
  if (!on) return undefined;
  const mode = edit.mode ?? "cell";
  const buttons = { edit: mode === "row" || mode === "modal", delete: !!edit.onDelete };
  return buttons.edit || buttons.delete ? buttons : undefined;
}

const EMPTY_CELL_STATE: ReadonlyMap<string, any> = new Map<string, never>();

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return !!value && typeof (value as { then?: unknown }).then === "function";
}

/**
 * 자료가 바뀐 뒤 같은 행 id 에 다른 기록이 왔나 — 행 id 가 순번(하위 행은 `부모.순번`)일 때만 그럴 수 있다.
 * 다시 조회하면 같은 기록도 새 객체로 오므로 내용으로 견준다.
 */
function isOtherRecord<T extends RowData>(before: Row<T>, after: Row<T>): boolean {
  if (rowIdField(after.original) === after.id || after.id.split(".").pop() !== String(after.index)) return false;
  try {
    return JSON.stringify(before.original) !== JSON.stringify(after.original);
  } catch {
    // 글로 바꿀 수 없는 값(BigInt · 순환 참조)이 든 행
    return before.original !== after.original;
  }
}

/** 지도에서 키 하나를 바꾼 새 지도 — 값이 `undefined` 면 뺀다. 바뀐 것이 없으면 같은 지도 */
function withKey<V>(map: ReadonlyMap<string, V>, key: string, value: V | undefined): ReadonlyMap<string, V> {
  if (map.get(key) === value) return map;
  const next = new Map(map);
  if (value === undefined) next.delete(key);
  else next.set(key, value);
  return next;
}

/**
 * 표 하나의 인라인 편집 상태 — 열린 칸 · 편집 행 · 편집 창 행 · 기다리는 확정 · 확정 오류와 확정 함수.
 *
 * 확정은 열의 `edit.onCommit`, 없으면 표의 `onCommit`, 칸 편집이면 그다음 `onSave`(고친 칸 하나)로 간다. 셋 다 없으면
 * 원본 행에 직접 쓰고 `notifyRowEdited` 로 다시 계산시킨다. Promise 를 돌려주면 그동안 칸은 고친 값을 흐리게 그리고,
 * 거부되면 칸에 오류 문구(`labels.ui.commitFailed` 또는 오류의 글)를 단다. 자료가 바뀌면(페이지 · 재조회) 비운다.
 * 행 id 가 순번인 표는 고치던 자리에 다른 기록이 오면 모은 값을 버리고 행 편집을 닫는다.
 *
 * @param options - 표 · 편집 설정 · 편집 창 그리기.
 */
export function useTableEditing<T extends RowData>({
  table, editing: editing_, renderEditDialog,
}: UseTableEditingOptions<T>): UseTableEditingReturn<T> {
  const labels = useTableLabels();
  const appActivate = useAppTableDefaults().editActivate;
  // 앱의 `edit` 는 렌더마다 새 객체일 수 있다 — 콜백은 최신 것을 부르고, 정체성은 방식 · 몸짓 · 제어 행이 바뀔 때만 바뀐다(셀 메모)
  const latest = useRef(editing_);
  latest.current = editing_;
  const on = !!editing_;
  const mode: EditMode = editing_?.mode ?? "cell";
  // 진입 몸짓 — 표에 준 값 > 앱 기본값(`<KokoProvider defaults={{ editActivate }}>`) > `"doubleClick"`
  const activate: EditActivate = editing_?.activate ?? appActivate ?? "doubleClick";
  const controlledRowId = editing_?.rowId;
  const hasCommit = !!editing_?.onCommit;
  const hasEditRow = !!editing_?.onEditRow;
  const hasCancel = !!editing_?.onCancel;
  const hasEnabled = !!editing_?.enabled;
  const editing = useMemo((): ActiveEditing<T> | undefined => on ? {
    mode, activate,
    ...(controlledRowId !== undefined ? { rowId: controlledRowId } : {}),
    ...(hasCommit ? { onCommit: (value: unknown, row: Row<T>, columnId: string) => latest.current?.onCommit?.(value, row.original, columnId) } : {}),
    ...(hasEditRow ? { onEditRow: (row: Row<T>) => latest.current?.onEditRow?.(row.original) } : {}),
    ...(hasCancel ? { onCancel: (row: Row<T>) => latest.current?.onCancel?.(row.original) } : {}),
    ...(hasEnabled ? { canEdit: (row: Row<T>) => latest.current?.enabled?.(row.original) ?? true } : {}),
  } : undefined, [on, mode, activate, controlledRowId, hasCommit, hasEditRow, hasCancel, hasEnabled]);

  const [editingCell, setEditingCell] = useState<EditingCellRef | null>(null);
  const [internalEditingRowId, setInternalEditingRowId] = useState<string | null>(null);
  const [modalRow, setModalRow] = useState<Row<T> | null>(null);
  const editingRowId = editing?.rowId !== undefined ? editing.rowId : internalEditingRowId;
  const editingRowRef = useRef(editingRowId);
  editingRowRef.current = editingRowId;

  // ── row 방식 저장 — `onSave` 가 있으면 칸 확정을 모았다가 '저장' 때 한 번에 ──
  const [draftCells, setDraftCells] = useState<ReadonlyMap<string, unknown>>(EMPTY_CELL_STATE);
  /** 단추의 누름보다 입력의 blur 확정이 먼저 온다 — 같은 틱에 읽도록 ref 로도 든다 */
  const draftRef = useRef<ReadonlyMap<string, unknown>>(EMPTY_CELL_STATE);
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<ReadonlyMap<string, string>>(EMPTY_CELL_STATE);
  const setDrafts = (next: ReadonlyMap<string, unknown>) => {
    draftRef.current = next;
    setDraftCells(next);
  };
  // 편집 행이 바뀌면(닫힘 · 다른 행) 모은 값은 버린다
  useEffect(() => {
    if (draftRef.current.size === 0) return;
    draftRef.current = EMPTY_CELL_STATE;
    setDraftCells(EMPTY_CELL_STATE);
  }, [editingRowId]);
  const rowButtons = useMemo(
    () => (on ? rowButtonsOf(editing_) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [on, mode, editing_?.actions, !!editing_?.onSave, !!editing_?.onCreate, !!editing_?.onDelete],
  );

  // ── 기다리는 확정 — 칸마다 고친 값(흐리게)과 거부된 확정의 오류 문구 ──
  const [pendingCells, setPendingCells] = useState<ReadonlyMap<string, unknown>>(EMPTY_CELL_STATE);
  const [commitErrors, setCommitErrors] = useState<ReadonlyMap<string, string>>(EMPTY_CELL_STATE);
  /** 칸마다 마지막 확정의 번호 — 앞선 확정이 늦게 끝나도 뒤의 것을 덮지 않게 */
  const commitSeq = useRef(new Map<string, number>());
  const commitFailedLabel = labels.ui.commitFailed;
  // 칸 상태는 행 id(기본은 순번)로 잡으므로, 자료가 바뀌면(페이지 · 재조회) 다른 기록에 남지 않게 비운다
  const tableData = table.options.data;
  /** 제 칸 편집이 다시 계산시킨 자료 변경 — 다른 칸의 기다리는 확정·오류를 지우지 않는다 */
  const ownEditRecompute = useRef(false);
  useEffect(() => {
    if (ownEditRecompute.current) {
      ownEditRecompute.current = false;
      return;
    }
    commitSeq.current.clear();
    setPendingCells(EMPTY_CELL_STATE);
    setCommitErrors(EMPTY_CELL_STATE);
  }, [tableData]);

  // 정체성이 매 렌더 바뀌면 셀 메모가 무력해진다
  const commit = useCallback((value: unknown, row: Row<T>, columnId: string) => {
    const key = cellStateKey(row.id, columnId);
    // row 방식 + onSave — 칸마다 확정하지 않고 바뀐 값만 모은다('저장' 때 넘긴다)
    if (editing?.mode === "row" && latest.current?.onSave && editingRowRef.current === row.id) {
      setDrafts(withKey(draftRef.current, key, changed(row, columnId, value) ? value : undefined));
      return;
    }
    setCommitErrors((prev) => withKey(prev, key, undefined));
    let result: unknown;
    // 좁은 것이 이긴다 — 열의 onCommit, 없으면 표의 onCommit. 둘을 다 부르지 않는다(두 번 저장하지 않게)
    const editSpec = editOf<T>(row.getAllCells().find((c) => c.column.id === columnId)?.column.columnDef);
    if (editSpec?.onCommit) {
      result = editSpec.onCommit(value, row.original, columnId);
    } else {
      if (editing?.onCommit) result = editing.onCommit(value, row, columnId);
      // 저장 함수를 줬는데 부르지 않고 행만 고치면 저장된 것처럼 보인다
      else if (editing?.mode === "cell" && latest.current?.onSave) result = latest.current.onSave(patchOf<T>([[columnId, value]]), row.original);
      else {
        // 열 id 는 열의 key(`customer.name` 같은 점 경로)라 경로대로 넣는다
        // 식 열 값을 얹은 행(클라이언트 모드)은 복사본이라 원본 행을 고친다
        const source = sourceRowOf(row.original as object);
        setValue(source, columnId, value);
        if (source !== row.original) setValue(row.original as object, columnId, value);
        // 원본 배열 참조가 그대로라 알리지 않으면 거르기·정렬·칸 값이 옛 값에 머문다
        ownEditRecompute.current = true;
        notifyRowEdited(source);
        // 자료를 다시 계산하지 않는 표(원본을 직접 넘긴 표)면 표시가 남아 다음 진짜 변경을 건너뛰지 않게 한다
        setTimeout(() => { ownEditRecompute.current = false; }, 0);
      }
    }
    if (!isPromiseLike(result)) return;
    const seq = (commitSeq.current.get(key) ?? 0) + 1;
    commitSeq.current.set(key, seq);
    setPendingCells((prev) => withKey(prev, key, value));
    const settle = (message: string | undefined) => {
      if (commitSeq.current.get(key) !== seq) return;
      setPendingCells((prev) => withKey(prev, key, undefined));
      if (message !== undefined) setCommitErrors((prev) => withKey(prev, key, message));
    };
    result.then(
      () => settle(undefined),
      (error: unknown) => settle(errorMessageOf(error, commitFailedLabel)),
    );
  }, [editing, commitFailedLabel]);

  /** 칸 값이 지금 값과 다른가 */
  const changed = (row: Row<T>, columnId: string, value: unknown) =>
    !sameEditValue(row.getAllCells().find((c) => c.column.id === columnId)?.getValue(), value);

  const saveValues = useCallback((row: Row<T>, changes: ReadonlyArray<readonly [string, unknown]>) => {
    const onSave = latest.current?.onSave;
    if (onSave) return onSave(patchOf<T>(changes), row.original);
    for (const [columnId, value] of changes) commit(value, row, columnId);
    return undefined;
  }, [commit]);

  const closeRow = useCallback(() => {
    if (editing?.rowId === undefined) setInternalEditingRowId(null);
    setDrafts(EMPTY_CELL_STATE);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const editedRow = useRef<Row<T> | undefined>(undefined);
  // 행 id 가 순번이면 쪽 · 정렬이 바뀔 때 같은 id 에 다른 기록이 온다 — 모은 값이 그 기록에 저장되지 않게 그리기 전에 닫는다
  useLayoutEffect(() => {
    const before = editedRow.current;
    const row = editingRowId === null ? undefined : table.getCoreRowModel().rowsById[editingRowId];
    // 다시 받는 동안처럼 그 자리가 비면 앞 기록을 기억해 둔다
    if (row || editingRowId === null) editedRow.current = row;
    if (!row || before?.id !== row.id || !latest.current?.onSave || !isOtherRecord(before, row)) return;
    setRowErrors((prev) => withKey(prev, row.id, undefined));
    closeRow();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingRowId, tableData]);

  const saveRow = useCallback((row: Row<T>) => {
    const onSave = latest.current?.onSave;
    if (!onSave) return closeRow();
    const changes: Array<readonly [string, unknown]> = [];
    for (const [key, value] of draftRef.current) {
      const columnId = key.slice(key.indexOf("\u0000") + 1);
      if (cellStateKey(row.id, columnId) === key && changed(row, columnId, value)) changes.push([columnId, value]);
    }
    if (changes.length === 0) return closeRow();
    setRowErrors((prev) => withKey(prev, row.id, undefined));
    const saved = draftRef.current;
    const result = onSave(patchOf<T>(changes), row.original);
    if (!isPromiseLike(result)) return closeRow();
    setSavingRowId(row.id);
    result.then(
      () => {
        setSavingRowId(null);
        // 기다리는 동안 다른 행을 열었거나 더 고쳤으면 닫지 않는다 — 닫으면 그 값이 사라진다
        if (draftRef.current === saved) closeRow();
      },
      (error: unknown) => {
        setSavingRowId(null);
        setRowErrors((prev) => withKey(prev, row.id, errorMessageOf(error, commitFailedLabel)));
      },
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeRow, commitFailedLabel]);

  const cancelRow = useCallback((row: Row<T>) => {
    setRowErrors((prev) => withKey(prev, row.id, undefined));
    closeRow();
    editing?.onCancel?.(row);
  }, [closeRow, editing]);

  const deleteRow = useCallback((row: Row<T>) => latest.current?.onDelete?.(row.original), []);

  const enterRowEdit = useCallback((row: Row<T>) => {
    if (editing?.canEdit && !editing.canEdit(row)) return;
    // 다른 행을 열면 모아 둔 값이 사라진다 — 저장이나 취소를 먼저 하게 둔다. 그 행이 목록에서 사라졌으면 할 수 없으니 연다
    if (editing?.mode === "row" && draftRef.current.size > 0 && editingRowRef.current !== row.id
      && table.getCoreRowModel().rowsById[editingRowRef.current ?? ""]) return;
    editing?.onEditRow?.(row);
    if (editing?.mode === "row" && editing.rowId === undefined) setInternalEditingRowId(row.id);
    if (editing?.mode === "modal" && renderEditDialog) setModalRow(row);
  }, [table, editing, renderEditDialog]);

  const closeModal = useCallback(() => setModalRow(null), []);
  const cancelModal = useCallback(() => {
    setModalRow(null);
    if (modalRow) editing?.onCancel?.(modalRow);
  }, [modalRow, editing]);
  const isRowEditing = (rowId: string) => editing?.mode === "row" && editingRowId === rowId;

  return {
    editing, editingCell, setEditingCell, editingRowId, setInternalEditingRowId, modalRow, closeModal, cancelModal,
    commit, enterRowEdit, pendingCells, commitErrors, isRowEditing,
    draftCells, rowButtons, saveRow, cancelRow, saveValues, deleteRow, savingRowId, rowErrors,
  };
}
