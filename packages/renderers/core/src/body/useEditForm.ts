'use client';
import { useRef, useState } from "react";
import type { Column, Row, RowData, Table } from "@tanstack/react-table";
import { editKindOf, editOf, editOptionsOf } from "../../../../core/src/columns/editMeta";
import type { OptionLabels } from "../../../../core/src/columns/optionLabels";
import { columnDataType } from "../../../../core/src/columns/read";
import type { EditSpec } from "../../../../core/src/types/column";
import { getValue } from "../../../../core/src/utils/getValue";
import { isDisplayColumnId } from "../columns/displayColumnIds";
import { useTableLabels } from "../provider";
import { errorMessageOf, sameEditValue } from "./useTableEditing";

/** 편집 창의 칸 하나 — 라벨 위, 입력 아래로 그린다. */
export interface EditFormField<T extends RowData> {
  /** 열 id(점 경로일 수 있다). */
  id: string;
  /** 라벨 — 열 머리글(글자가 아니면 열 id). */
  label: string;
  /** 편집 명세 — 종류(`kind`)와 고르기 목록(`options`)이 지금 입력한 값으로 풀려 있다. */
  spec: EditSpec<T>;
  /** 지금 값. */
  value: unknown;
  /** 처음 값과 다른가. */
  changed: boolean;
  /** 값을 바꾼다 — 칸 편집기(`EditCell`)의 `onCommit` 에 그대로 단다. */
  setValue: (value: unknown) => void;
}

/** `useEditForm` 의 입력. */
export interface UseEditFormOptions<T extends RowData> {
  /** 열을 읽을 표. */
  table: Table<T>;
  /** 고칠 행 — 없으면 새 행(빈 값). */
  row?: Row<T> | null;
  /**
   * 저장 — 고칠 때는 바뀐 칸만, 새 행이면 입력한 칸만 `[열 id, 값]` 으로 받는다.
   * Promise 면 기다리는 동안 `saving`, 거부되면 창을 닫지 않고 `error`.
   */
  onSubmit: (changes: ReadonlyArray<readonly [columnId: string, value: unknown]>) => void | Promise<unknown>;
  /** 저장이 끝나면 부른다(창 닫기). */
  onClose: () => void;
  /** 선택지 문구(Provider `labels.ui`). */
  optionLabels?: Partial<OptionLabels>;
}

/** `useEditForm` 이 돌려주는 것. */
export interface UseEditFormReturn<T extends RowData> {
  /** 편집 칸 — 열 순서대로, 편집(`edit`)이 켜진 열만. */
  fields: ReadonlyArray<EditFormField<T>>;
  /** 새 행 창인가. */
  creating: boolean;
  /** 바꾼 칸이 있나(새 행이면 입력한 칸이 있나). */
  dirty: boolean;
  /** 저장을 기다리는 중. */
  saving: boolean;
  /** 거부된 저장의 문구. */
  error: string | undefined;
  /** 저장 — 바뀐 것이 없으면 그냥 닫는다. */
  submit: () => void;
}

const blank = (value: unknown) => value === null || value === undefined || value === "";

/** 원본을 건드리지 않고 경로마다 값을 얹은 복사본 — 행마다 좁히는 고르기 목록(`edit.options(row)`)이 입력 중인 값을 보게 */
function overlay<T>(base: T | undefined, values: ReadonlyMap<string, unknown>): T {
  const root: Record<string, unknown> = { ...(base as object) };
  for (const [path, value] of values) {
    const keys = path.split(".");
    let node = root;
    keys.forEach((key, index) => {
      if (index === keys.length - 1) { node[key] = value; return; }
      const child = node[key];
      node[key] = child && typeof child === "object" ? { ...(child as object) } : {};
      node = node[key] as Record<string, unknown>;
    });
  }
  return root as T;
}

/** 편집 창에 놓을 열 — 표시 전용 열을 빼고 `edit` 가 켜진 말단 열 */
export function editFormColumns<T extends RowData>(table: Table<T>): Array<Column<T, unknown>> {
  return table.getAllLeafColumns().filter((column) => !isDisplayColumnId(column.id) && !!editOf(column.columnDef)?.enabled);
}

/**
 * 열 선언으로 만든 기본 편집 창의 상태 — 칸 목록 · 값 · 저장. 그리기는 키트가 칸 편집기(`EditCell`)로 한다.
 *
 * 고칠 때는 처음 값과 다른 칸만, 새 행이면 입력한 칸만 `onSubmit` 에 넘긴다. 고르기 목록이 행으로 좁혀지는 열(`edit.options` 함수)은
 * 입력 중인 값으로 다시 좁히고, 지금 값이 목록에서 빠지면 비운다(상위를 바꾸면 하위를 비운다).
 *
 * @param options - 표 · 행 · 저장 · 닫기.
 */
export function useEditForm<T extends RowData>({ table, row, onSubmit, onClose, optionLabels }: UseEditFormOptions<T>): UseEditFormReturn<T> {
  const labels = useTableLabels();
  const columns = editFormColumns(table);
  const initialOf = (id: string) => (row ? getValue(row.original, id) ?? row.getValue(id) : undefined);
  const [edits, setEdits] = useState<ReadonlyMap<string, unknown>>(() => new Map());
  /** 단추의 누름보다 입력의 blur 확정이 먼저 온다 — 같은 틱에 읽는다 */
  const editsRef = useRef(edits);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const valueOf = (id: string) => (edits.has(id) ? edits.get(id) : initialOf(id));
  const draftRow = overlay<T>(row?.original, edits);

  const setField = (column: Column<T, unknown>, raw: unknown) => {
    let value = raw;
    // 고르기는 선택지의 글자 값을 내므로, 숫자 열이면 숫자로 되돌려 데이터의 종류를 지킨다 (칸 편집과 같다)
    if (editKindOf(column.columnDef) === "select" && typeof value === "string" && value !== "" && columnDataType(column.columnDef) === "number") {
      const num = Number(value);
      if (!Number.isNaN(num)) value = num;
    }
    const next = new Map(editsRef.current);
    next.set(column.id, value);
    // 행으로 좁히는 고르기 — 새 값으로 다시 좁혀 빠진 값은 비운다
    const nextRow = overlay<T>(row?.original, next);
    for (const other of columns) {
      if (other.id === column.id || typeof editOf(other.columnDef)?.options !== "function") continue;
      const current = next.has(other.id) ? next.get(other.id) : initialOf(other.id);
      if (blank(current)) continue;
      const list = editOptionsOf(other.columnDef, nextRow, optionLabels);
      if (!list.some((option) => option.value === String(current))) next.set(other.id, null);
    }
    editsRef.current = next;
    setEdits(next);
    setError(undefined);
  };

  const fields = columns.map((column): EditFormField<T> => {
    const spec = editOf<T>(column.columnDef)!;
    const kind = editKindOf(column.columnDef);
    const value = valueOf(column.id);
    const header = column.columnDef.header;
    return {
      id: column.id,
      label: typeof header === "string" ? header : column.id,
      spec: { ...spec, kind, options: kind === "select" ? editOptionsOf(column.columnDef, draftRow, optionLabels, value) : spec.options },
      value,
      changed: !sameEditValue(value, initialOf(column.id)),
      setValue: (next) => setField(column, next),
    };
  });

  const changesOf = () => {
    const current = editsRef.current;
    return columns
      .filter((column) => current.has(column.id) && !sameEditValue(current.get(column.id), initialOf(column.id)))
      .map((column) => [column.id, current.get(column.id)] as const);
  };

  const submit = () => {
    if (saving) return;
    const changes = changesOf();
    if (changes.length === 0) return onClose();
    setError(undefined);
    let result: unknown;
    try {
      result = onSubmit(changes);
    } catch (thrown) {
      setError(errorMessageOf(thrown, labels.ui.commitFailed));
      return;
    }
    if (!result || typeof (result as PromiseLike<unknown>).then !== "function") return onClose();
    setSaving(true);
    (result as PromiseLike<unknown>).then(
      () => { setSaving(false); onClose(); },
      (thrown: unknown) => { setSaving(false); setError(errorMessageOf(thrown, labels.ui.commitFailed)); },
    );
  };

  return { fields, creating: !row, dirty: fields.some((field) => field.changed), saving, error, submit };
}
