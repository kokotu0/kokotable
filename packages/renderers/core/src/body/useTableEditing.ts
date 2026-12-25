'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Row, RowData, Table } from "@tanstack/react-table";
import type { EditActivate } from "../../../../core/src/defaults";
import type { TableEdit } from "../../../../core/src/options/types";
import { useAppDefaults as useAppTableDefaults } from "../../../../core/src/options/appDefaults";
import { editKindOf, editOf } from "../../../../core/src/columns/editMeta";
import { flattenColumnDefs } from "../../../../core/src/columns/read";
import type { TableDefinition } from "../../../../core/src/definition/types";
import { notifyRowEdited } from "../../../../core/src/client/rowEdits";
import { sourceRowOf } from "../../../../core/src/formulaColumns/evaluate";
import type { SearchState } from "../../../../core/src/state/search";
import type { DataTable } from "../../../../core/src/types/table";
import { isPositionalRow } from "../../../../core/src/rows/rowId";
import { setValue } from "../../../../core/src/utils/getValue";
import { useTableLabels } from "../provider";
import { cellStateKey } from "./cellState";
import { editTextOf, type EditDraft, type EditDraftSlot } from "./useEditInput";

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
  /** 칸마다 확정하지 않은 채 치던 글을 두는 자리 */
  draftSlot?: (row: Row<T>, columnId: string) => EditDraftSlot;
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
  /** 행 편집 진입(row/modal 모드의 행 두 번 누름). 저장하지 않은 값이 모인 다른 행이 있으면(다른 쪽이어도) 열지 않는다. */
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
  /** 삭제 — `onDelete(row)` 의 결과(Promise 면 확인 창이 기다린다). 지우고 나면 그 행을 선택에서 뺀다. */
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

/** 마지막으로 본 편집 행 */
interface SeenRow<T extends RowData> {
  row: Row<T>;
  positional: boolean;
  pageIndex: number;
  /** 그때의 검색 조건 · 정렬 · 쪽. 검색 상태 없이 만든 표면 없다 */
  params: SearchState | undefined;
  /** 그때 같은 층의 행 — 다음 자료에서 앞뒤 행이 자리를 옮겼는지 본다 */
  rows: ReadonlyArray<Row<T>>;
  /** 이 행에 확정한 값 — 제 저장으로 바뀐 것을 다른 기록으로 보지 않게 */
  own: ReadonlyArray<readonly [columnId: string, value: unknown]>;
}

function seenRowOf<T extends RowData>(table: Table<T>, row: Row<T>, own: SeenRow<T>["own"]): SeenRow<T> {
  return {
    row,
    positional: isPositionalRow(table, row),
    pageIndex: table.getState().pagination.pageIndex,
    params: paramsOf(table),
    rows: row.getParentRow()?.subRows ?? table.getCoreRowModel().rows,
    own,
  };
}

const paramsOf = <T extends RowData>(table: Table<T>) => (table as Partial<DataTable<T>>).search?.params;

/** 지금 보는 쪽 · 조건 */
const viewKey = <T extends RowData>(table: Table<T>) => JSON.stringify([table.getState().pagination.pageIndex, paramsOf(table)]);

/** 목록에 없는 편집 행이 다른 쪽 · 다른 조건에 있나 — 같은 조건에서 없거나 그 쪽이 없어졌으면 지워진 것이다 */
function isElsewhere<T extends RowData>(table: Table<T>, seen: SeenRow<T> | undefined): boolean {
  return !!seen?.params && JSON.stringify(seen.params) !== JSON.stringify(paramsOf(table)) && seen.pageIndex < Math.max(1, table.getPageCount());
}

const cellValueOf = <T extends RowData>(row: Row<T>, columnId: string) => row.getAllCells().find((c) => c.column.id === columnId)?.getValue();

function sameField(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  const text = (value: unknown) => JSON.stringify(value, (_, inner: unknown) => (typeof inner === "bigint" ? `${inner}n` : inner));
  try {
    return text(a) === text(b);
  } catch {
    // 글로 바꿀 수 없는 값(순환 참조)
    return false;
  }
}

/** 저장한 값이 돌아온 것인가 — 서버가 앞뒤 빈칸이나 숫자의 꼴(`1.5` → `"1.50"`)을 다듬은 것까지 */
function isSavedValue(now: unknown, saved: unknown): boolean {
  if (sameEditValue(now, saved) || sameField(now, saved)) return true;
  if (typeof now === "object" || typeof saved === "object") return false;
  const [a, b] = [String(now ?? "").trim(), String(saved ?? "").trim()];
  return a === b || (a !== "" && b !== "" && Number(a) === Number(b));
}

/** 두 기록의 내용이 같은가 — `except` 의 경로(`customer.name`)는 보지 않는다 */
function sameContent(a: object, b: object, except: ReadonlyArray<string> = []): boolean {
  if (a === b) return true;
  const [x, y] = [a, b] as [Record<string, unknown>, Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((key) => {
    if (except.includes(key) || sameField(x[key], y[key])) return true;
    const inner = except.filter((path) => path.startsWith(`${key}.`)).map((path) => path.slice(key.length + 1));
    return inner.length > 0 && sameContent(Object(x[key] ?? {}), Object(y[key] ?? {}), inner);
  });
}

/**
 * 자료가 바뀐 뒤 같은 행 id 에 다른 기록이 왔나 — 행 id 가 순번일 때만 그럴 수 있다.
 * 다시 조회하면 같은 기록도 새 객체로 오므로 쪽과 내용으로 견준다. 이 행에 확정한 칸은 앞의 값이거나 확정한 값이어야 하고,
 * 확정한 값이 돌아왔으면 다른 칸(고친 시각)도 바뀌었을 수 있어 앞뒤 행이 그대로인지 본다.
 * 가릴 수 없으면 다른 기록으로 본다 — 남의 기록에 저장하는 것보다 낫다.
 */
function isOtherRecord<T extends RowData>(before: SeenRow<T>, after: SeenRow<T>): boolean {
  const [a, b] = [before.row.original, after.row.original] as [object, object];
  if (sourceRowOf(a) === sourceRowOf(b) || !(before.positional || after.positional)) return false;
  if (before.pageIndex !== after.pageIndex) return true;
  if (sameContent(a, b)) return false;
  if (before.own.length === 0) return true;
  let returned = false;
  for (const [columnId, value] of before.own) {
    const now = cellValueOf(after.row, columnId);
    if (isSavedValue(now, value)) returned = true;
    else if (!sameField(cellValueOf(before.row, columnId), now)) return true;
  }
  const columns = before.own.map(([columnId]) => columnId);
  // 모든 행이 아니라 앞뒤 행만 읽는다 — 끼어들거나 지워지면 앞뒤 가운데 하나는 바뀐다
  const near = [-1, 1].map((step) => [before.rows[before.row.index + step], after.rows[after.row.index + step]]
    .map((row) => row?.original as object | undefined) as [object | undefined, object | undefined]);
  // 확정한 칸을 뺀 나머지로 이 기록을 짚을 수 있다
  if (sameContent(a, b, columns) && !near.some(([was]) => was && sameContent(a, was, columns))) return false;
  const moved = before.rows.length !== after.rows.length || near.some(([was, now]) => !was !== !now || (was && now && !sameContent(was, now)));
  // 마지막 줄은 지워지면 다른 행을 밀지 않고 다음 쪽의 기록이 들어온다
  return moved || !returned || !near[1]![1];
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
 * 거부되면 칸에 오류 문구(`labels.ui.commitFailed` 또는 오류의 글)를 단다. 자료가 바뀌면(페이지 · 재조회) 오류 문구를 비운다.
 * 기다리는 확정은 자료가 바뀌어도 이어 간다 — id 가 순번인 행의 것만 다른 기록에 남지 않게 버린다.
 * 행 id 가 순번인 표는 고치던 자리에 다른 기록이 오면 모은 값과 치던 글을 버리고 칸 · 행 편집을 닫는다.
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
  /** 확정하지 않은 채 치던 글 — 칸이 화면 밖으로 나가도 남는다 */
  const typed = useRef(new Map<string, EditDraft & { rowId: string; columnId: string }>()).current;
  /** 고치거나 확정한 행마다 마지막으로 본 기록 — 행 id 가 순번이면 다음 자료의 같은 id 는 다른 기록일 수 있다 */
  const records = useRef(new Map<string, SeenRow<T>>()).current;
  const remember = useCallback((row: Row<T>, own?: SeenRow<T>["own"][number]) => {
    const kept = records.get(row.id)?.own ?? [];
    records.set(row.id, seenRowOf(table, row, own ? [...kept.filter(([columnId]) => columnId !== own[0]), own] : kept));
  }, [records, table]);
  /** 표가 치던 글을 버린 횟수 — 떠 있는 입력이 다시 그려져 그 글을 지운다 */
  const [dropped, setDropped] = useState(0);
  /** 화면 밖의 글을 확정하는 동안 그 칸의 지금 행 — 편집기는 치던 때의 행을 쥐고 있다 */
  const liveRow = useRef<Row<T> | undefined>(undefined);
  /** 화면 밖으로 나간 칸에 남은 글을 확정한다 — 초점이 이미 없어 다른 칸을 눌러도 blur 가 오지 않는다 */
  const commitTyped = useCallback((except?: string) => {
    for (const [key, draft] of [...typed]) {
      if (key === except) continue;
      const row = table.getCoreRowModel().rowsById[draft.rowId];
      // 다른 쪽에 있거나 지워진 행
      if (!row) continue;
      const def = row.getAllCells().find((c) => c.column.id === draft.columnId)?.column.columnDef;
      const value = pendingRef.current.has(key) ? pendingRef.current.get(key)
        : draftRef.current.has(key) ? draftRef.current.get(key) : def && row.getValue(draft.columnId);
      // 그사이 고칠 수 없게 됐거나 값이 바뀌었다 — 화면의 입력이 그 값을 따라가며 치던 글을 버리는 것과 같다
      if (!def || !editOf<T>(def)?.enabled || latest.current?.enabled?.(row.original) === false
        || editTextOf(editKindOf(def), value) !== draft.from) {
        typed.delete(key);
        continue;
      }
      liveRow.current = row;
      try { draft.commit(); } finally { liveRow.current = undefined; }
    }
  }, [typed, table]);
  const editing = useMemo((): ActiveEditing<T> | undefined => on ? {
    mode, activate,
    draftSlot: (row: Row<T>, columnId: string) => {
      const key = cellStateKey(row.id, columnId);
      return {
        read: () => {
          const draft = typed.get(key);
          const before = draft && records.get(row.id);
          // 자리가 비었다 다른 기록이 오면 입력이 새로 생기며 읽는다 — 아래에서 버리기 전이다
          return before && isOtherRecord(before, seenRowOf(table, row, before.own)) ? undefined : draft;
        },
        write: (next) => {
          if (!next) { typed.delete(key); return; }
          // 늘 입력은 여는 동작이 없다 — 이 칸에 치기 시작하면 화면 밖에 남은 다른 칸의 글을 확정한다
          if (!typed.has(key)) commitTyped(key);
          typed.set(key, { ...next, rowId: row.id, columnId });
          remember(row);
        },
      };
    },
    ...(controlledRowId !== undefined ? { rowId: controlledRowId } : {}),
    ...(hasCommit ? { onCommit: (value: unknown, row: Row<T>, columnId: string) => latest.current?.onCommit?.(value, row.original, columnId) } : {}),
    ...(hasEditRow ? { onEditRow: (row: Row<T>) => latest.current?.onEditRow?.(row.original) } : {}),
    ...(hasCancel ? { onCancel: (row: Row<T>) => latest.current?.onCancel?.(row.original) } : {}),
    ...(hasEnabled ? { canEdit: (row: Row<T>) => latest.current?.enabled?.(row.original) ?? true } : {}),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  } : undefined, [on, mode, activate, typed, remember, dropped, records, table, commitTyped, controlledRowId, hasCommit, hasEditRow, hasCancel, hasEnabled]);

  const [editingCell, setOpenCell] = useState<EditingCellRef | null>(null);
  const setEditingCell = useCallback((next: EditingCellRef | null) => {
    if (next) commitTyped();
    const row = next && table.getCoreRowModel().rowsById[next.rowId];
    if (row) remember(row);
    setOpenCell(next);
  }, [commitTyped, remember, table]);
  const [internalEditingRowId, setInternalEditingRowId] = useState<string | null>(null);
  const [modalRow, setModalRow] = useState<Row<T> | null>(null);
  const editingRowId = editing?.rowId !== undefined ? editing.rowId : internalEditingRowId;
  const editingRowRef = useRef(editingRowId);
  editingRowRef.current = editingRowId;

  // ── row 방식 저장 — `onSave` 가 있으면 칸 확정을 모았다가 '저장' 때 한 번에 ──
  const [draftCells, setDraftCells] = useState<ReadonlyMap<string, unknown>>(EMPTY_CELL_STATE);
  /** 단추의 누름보다 입력의 blur 확정이 먼저 온다 — 같은 틱에 읽도록 ref 로도 든다 */
  const draftRef = useRef<ReadonlyMap<string, unknown>>(EMPTY_CELL_STATE);
  /** 마지막 '저장' 이 넘긴 값 — 자료가 아직 옛 값이어도 거기서 되돌린 것을 고친 것으로 본다 */
  const sentRef = useRef<ReadonlyMap<string, unknown>>(EMPTY_CELL_STATE);
  /**
   * 고치기 시작한 기록 — '저장' 이 이 행을 넘긴다. 다시 조회해도 고치던 칸이 그대로면 새 행으로 옮기고, 남이 그 칸을 바꿨으면
   * 앞의 것에 머문다(옛 `version` 이 나가 서버가 409 로 막는다). `acked` — 막 저장한 값이 자료에 돌아올 차례다
   */
  const baseRef = useRef<{ row: Row<T>; acked: boolean } | undefined>(undefined);
  /** 저장을 기다리는 행 — 앞 행의 저장이 끝나기 전에 다른 행도 저장할 수 있다. 같은 틱의 두 번 누름도 막게 ref 로도 든다 */
  const savingRef = useRef<ReadonlyMap<string, true>>(EMPTY_CELL_STATE);
  const [savingRows, setSavingRows] = useState(savingRef.current);
  const setSaving = (rowId: string, value: true | undefined) => setSavingRows(savingRef.current = withKey(savingRef.current, rowId, value));
  const [rowErrors, setRowErrors] = useState<ReadonlyMap<string, string>>(EMPTY_CELL_STATE);
  const setDrafts = (next: ReadonlyMap<string, unknown>) => {
    draftRef.current = next;
    if (next.size === 0) baseRef.current = undefined;
    setDraftCells(next);
  };
  /** 고치던 칸이 그대로거나 제 저장이 돌아온 것이면 지금 행에서 이어 고친다. 저장을 기다리는 동안은 남의 것인지 알 수 없어 미룬다 */
  const rebase = () => {
    const base = baseRef.current;
    const row = base && table.getCoreRowModel().rowsById[base.row.id];
    if (!base || !row || savingRef.current.has(row.id)) return;
    const same = [...draftRef.current.keys()].every((key) => {
      const columnId = key.slice(key.indexOf("\u0000") + 1);
      return sameField(cellValueOf(base.row, columnId), cellValueOf(row, columnId));
    });
    if (same || base.acked) baseRef.current = { row, acked: base.acked && same };
  };
  // 편집 행이 바뀌면(닫힘 · 다른 행) 모은 값은 버린다
  useEffect(() => {
    sentRef.current = EMPTY_CELL_STATE;
    typed.clear();
    if (draftRef.current.size > 0) setDrafts(EMPTY_CELL_STATE);
  }, [editingRowId, typed]);
  const rowButtons = useMemo(
    () => (on ? rowButtonsOf(editing_) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [on, mode, editing_?.actions, !!editing_?.onSave, !!editing_?.onCreate, !!editing_?.onDelete],
  );

  // ── 기다리는 확정 — 칸마다 고친 값(흐리게)과 거부된 확정의 오류 문구 ──
  const [pendingCells, setPendingCells] = useState<ReadonlyMap<string, unknown>>(EMPTY_CELL_STATE);
  const pendingRef = useRef(pendingCells);
  pendingRef.current = pendingCells;
  const [commitErrors, setCommitErrors] = useState<ReadonlyMap<string, string>>(EMPTY_CELL_STATE);
  /** 칸마다 마지막으로 기다리는 확정 — 앞선 확정이 늦게 끝나도 뒤의 것을 덮지 않게 */
  const waiting = useRef(new Map<string, { result: PromiseLike<unknown>; positional: boolean }>());
  /** 앞 화면에 보인 오류 문구 */
  const shownErrors = useRef(commitErrors);
  const commitFailedLabel = labels.ui.commitFailed;
  const tableData = table.options.data;
  /** 제 칸 편집이 다시 계산시킨 자료 변경 — 다른 칸의 기다리는 확정·오류를 지우지 않는다 */
  const ownEditRecompute = useRef(false);
  useEffect(() => {
    if (ownEditRecompute.current) {
      ownEditRecompute.current = false;
      return;
    }
    // 칸 상태는 행 id 로 잡는다 — 순번이면 같은 id 에 다른 기록이 왔을 수 있어 비운다
    const lost = [...waiting.current].filter(([, save]) => save.positional).map(([key]) => key);
    for (const key of lost) waiting.current.delete(key);
    if (lost.length > 0) setPendingCells((prev) => lost.reduce((map, key) => withKey(map, key, undefined), prev));
    // 앱이 거절을 받아 앞 자료로 되돌리면 새 자료와 오류가 한꺼번에 온다 — 그 오류는 남긴다
    for (const key of commitErrors.keys()) {
      const row = table.getCoreRowModel().rowsById[key.slice(0, key.lastIndexOf("\u0000"))];
      if (shownErrors.current.has(key) || (row && isPositionalRow(table, row))) setCommitErrors((prev) => withKey(prev, key, undefined));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableData]);
  useEffect(() => { shownErrors.current = commitErrors; }, [commitErrors]);

  // 정체성이 매 렌더 바뀌면 셀 메모가 무력해진다
  const commit = useCallback((value: unknown, cellRow: Row<T>, columnId: string) => {
    const row = liveRow.current ?? cellRow;
    const key = cellStateKey(row.id, columnId);
    // row 방식 + onSave — 칸마다 확정하지 않고 바뀐 값만 모은다('저장' 때 넘긴다)
    if (editing?.mode === "row" && latest.current?.onSave && editingRowRef.current === row.id) {
      baseRef.current ??= { row, acked: false };
      setDrafts(withKey(draftRef.current, key, changed(row, columnId, value) ? value : undefined));
      return;
    }
    setCommitErrors((prev) => withKey(prev, key, undefined));
    waiting.current.delete(key);
    setPendingCells((prev) => withKey(prev, key, undefined));
    remember(row, [columnId, value]);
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
    waiting.current.set(key, { result, positional: isPositionalRow(table, row) });
    setPendingCells((prev) => withKey(prev, key, value));
    const settle = (message: string | undefined) => {
      if (waiting.current.get(key)?.result !== result) return;
      waiting.current.delete(key);
      setPendingCells((prev) => withKey(prev, key, undefined));
      if (message !== undefined) setCommitErrors((prev) => withKey(prev, key, message));
    };
    result.then(
      () => settle(undefined),
      (error: unknown) => settle(errorMessageOf(error, commitFailedLabel)),
    );
  }, [table, editing, commitFailedLabel, remember]);

  /** 칸 값이 지금 값이나 방금 저장에 넘긴 값과 다른가 */
  const changed = (row: Row<T>, columnId: string, value: unknown) => {
    const key = cellStateKey(row.id, columnId);
    return !sameEditValue(cellValueOf(row, columnId), value)
      || (sentRef.current.has(key) && !sameEditValue(sentRef.current.get(key), value));
  };

  const saveValues = useCallback((row: Row<T>, changes: ReadonlyArray<readonly [string, unknown]>) => {
    const onSave = latest.current?.onSave;
    if (onSave) return onSave(patchOf<T>(changes), row.original);
    for (const [columnId, value] of changes) commit(value, row, columnId);
    return undefined;
  }, [commit]);

  const closeRow = useCallback(() => {
    if (editing?.rowId === undefined) setInternalEditingRowId(null);
    setDrafts(EMPTY_CELL_STATE);
    sentRef.current = EMPTY_CELL_STATE;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  // 행 id 가 순번이면 쪽 · 정렬 · 재조회로 같은 id 에 다른 기록이 온다 — 고치던 값이 그 기록에 저장되지 않게 그리기 전에 닫는다
  useLayoutEffect(() => {
    const { rowsById } = table.getCoreRowModel();
    const active = new Set([editingRowId, editingCell?.rowId, ...[...typed.values()].map((draft) => draft.rowId)]);
    for (const [rowId, before] of records) {
      const isOpen = active.has(rowId);
      // 닫힌 행은 확정한 값을 견줄 일이 있을 때만 기억한다
      if (!isOpen && !(before.positional && before.own.length > 0)) {
        records.delete(rowId);
        continue;
      }
      const row = rowsById[rowId];
      // 다시 받는 동안처럼 그 자리가 비면 앞 기록을 기억해 둔다
      if (!row) continue;
      const after = seenRowOf(table, row, before.own);
      if (!isOtherRecord(before, after)) {
        records.set(rowId, after);
        continue;
      }
      records.delete(rowId);
      if (!isOpen) continue;
      for (const [key, draft] of typed) {
        if (draft.rowId !== rowId) continue;
        typed.delete(key);
        setDropped((count) => count + 1);
      }
      setOpenCell((open) => (open?.rowId === rowId ? null : open));
      if (editingRowId !== rowId) continue;
      setRowErrors((prev) => withKey(prev, rowId, undefined));
      closeRow();
    }
    const editingRow = editingRowId === null ? undefined : rowsById[editingRowId];
    if (editingRow) remember(editingRow);
    rebase();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingRowId, tableData]);

  const saveRow = useCallback((row: Row<T>) => {
    commitTyped();
    const onSave = latest.current?.onSave;
    if (!onSave) return closeRow();
    if (savingRef.current.has(row.id)) return;
    const changes: Array<readonly [string, unknown]> = [];
    for (const [key, value] of draftRef.current) {
      const columnId = key.slice(key.indexOf("\u0000") + 1);
      if (cellStateKey(row.id, columnId) === key && changed(row, columnId, value)) changes.push([columnId, value]);
    }
    if (changes.length === 0) return closeRow();
    setRowErrors((prev) => withKey(prev, row.id, undefined));
    const saved = draftRef.current;
    const result = onSave(patchOf<T>(changes), (baseRef.current?.row ?? row).original);
    if (!isPromiseLike(result)) return closeRow();
    setSaving(row.id, true);
    sentRef.current = saved;
    // 치는 중인 글은 칸을 벗어나야 모인다 — 기다리는 동안 이 행에 친 것이 있는지 따로 본다
    let typed = false;
    const onInput = (event: Event) => {
      if (event.target instanceof Element && event.target.closest("[data-row-id]")?.getAttribute("data-row-id") === row.id) typed = true;
    };
    document.addEventListener("input", onInput, true);
    const settle = () => {
      document.removeEventListener("input", onInput, true);
      setSaving(row.id, undefined);
    };
    result.then(
      () => {
        settle();
        // 기다리는 동안 다른 행을 열었거나 더 고쳤으면 닫지 않는다 — 닫으면 그 값이 사라진다
        if (draftRef.current === saved && !typed) return closeRow();
        if (baseRef.current?.row.id !== row.id) return;
        baseRef.current.acked = true;
        rebase();
      },
      (error: unknown) => {
        settle();
        if (sentRef.current === saved) sentRef.current = EMPTY_CELL_STATE;
        rebase();
        setRowErrors((prev) => withKey(prev, row.id, errorMessageOf(error, commitFailedLabel)));
      },
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeRow, commitFailedLabel, commitTyped]);

  const cancelRow = useCallback((row: Row<T>) => {
    setRowErrors((prev) => withKey(prev, row.id, undefined));
    closeRow();
    editing?.onCancel?.(row);
  }, [closeRow, editing]);

  const deleteRow = useCallback((row: Row<T>) => {
    const view = isPositionalRow(table, row) ? viewKey(table) : undefined;
    const result = latest.current?.onDelete?.(row.original);
    // 지운 행이 고른 채로 남으면 일괄 작업이 그 행을 다시 받는다
    const deselect = () => {
      // 기다리는 동안 쪽 · 조건이 바뀌었으면 같은 순번은 다른 기록이다
      if (view !== undefined && view !== viewKey(table)) return;
      table.setRowSelection((prev) => {
        if (!prev[row.id]) return prev;
        const { [row.id]: _, ...rest } = prev;
        return rest;
      });
    };
    if (!isPromiseLike(result)) return deselect();
    return result.then((value) => { deselect(); return value; });
  }, [table]);

  const enterRowEdit = useCallback((row: Row<T>) => {
    if (editing?.canEdit && !editing.canEdit(row)) return;
    if (editingRowRef.current !== row.id) commitTyped();
    // 다른 행을 열면 모아 둔 값이 사라진다 — 저장이나 취소를 먼저 하게 둔다. 그 행이 지워졌으면 할 수 없으니 연다
    if (editing?.mode === "row" && draftRef.current.size > 0 && editingRowRef.current !== row.id
      && (table.getCoreRowModel().rowsById[editingRowRef.current ?? ""] || isElsewhere(table, records.get(editingRowRef.current ?? "")))) return;
    editing?.onEditRow?.(row);
    if (editing?.mode === "row" && editing.rowId === undefined) setInternalEditingRowId(row.id);
    if (editing?.mode === "modal" && renderEditDialog) setModalRow(row);
  }, [table, editing, renderEditDialog, commitTyped]);

  const closeModal = useCallback(() => setModalRow(null), []);
  const cancelModal = useCallback(() => {
    setModalRow(null);
    if (modalRow) editing?.onCancel?.(modalRow);
  }, [modalRow, editing]);
  const savingRowId = editingRowId !== null && savingRows.has(editingRowId) ? editingRowId : [...savingRows.keys()].at(-1) ?? null;
  const isRowEditing = (rowId: string) => editing?.mode === "row" && editingRowId === rowId;

  return {
    editing, editingCell, setEditingCell, editingRowId, setInternalEditingRowId, modalRow, closeModal, cancelModal,
    commit, enterRowEdit, pendingCells, commitErrors, isRowEditing,
    draftCells, rowButtons, saveRow, cancelRow, saveValues, deleteRow, savingRowId, rowErrors,
  };
}
