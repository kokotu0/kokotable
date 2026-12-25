'use client';
import { replaceable } from "../replaceable";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Label } from "../ui";
// 기본 편집 창 — 열 선언으로 만든 폼(라벨 위, 입력 아래, 한 줄에 하나). 칸 목록 · 값 · 저장 규칙은 kokotable/renderers/core.
import { createContext, useContext, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import type { Row, RowData, Table } from "@tanstack/react-table";
import { patchOf, useEditForm, useTableLabels, type CellEditorProps, type RendererAppearance } from "kokotable/renderers/core";
import { EditCell } from "./EditCell";

/** 기본 편집 창의 props. */
export interface EditFormDialogProps<T extends RowData> {
  /** 열을 읽을 표. */
  table: Table<T>;
  /** 고칠 행 — 없으면 새 행. */
  row?: Row<T> | null;
  /** 제목 — 없으면 `labels.ui.editDialogTitle` · `createDialogTitle`. */
  title?: string;
  /** 저장 — 바뀐 칸(새 행이면 입력한 칸)을 받는다. Promise 면 기다린다. */
  onSubmit: (changes: ReadonlyArray<readonly [columnId: string, value: unknown]>) => void | Promise<unknown>;
  /** 닫기 — 저장이 끝났거나 바뀐 것이 없을 때. */
  onClose: () => void;
  /** 저장하지 않고 닫기 — '취소' · Escape · 창 밖 누르기. 없으면 `onClose`. */
  onCancel?: () => void;
  /** 칸 편집기를 바꿔 끼운다 — 표의 `EditCellComponent` 와 같다. */
  EditCellComponent?: ComponentType<CellEditorProps<T>>;
}

const noop = () => {};

/** 열 선언으로 만든 편집 창 — 수정과 새 행이 같은 창을 쓴다. */
export const EditFormDialog = replaceable("EditFormDialog", function EditFormDialog<T extends RowData>({
  table, row, title, onSubmit, onClose, onCancel = onClose, EditCellComponent,
}: EditFormDialogProps<T>) {
  const labels = useTableLabels().ui;
  const form = useEditForm({ table, row, onSubmit, onClose, optionLabels: labels });
  const Editor = (EditCellComponent ?? EditCell) as ComponentType<CellEditorProps<T> & RendererAppearance>;
  const heading = title ?? (form.creating ? labels.createDialogTitle : labels.editDialogTitle);
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !form.saving) onCancel(); }}>
      <DialogContent className="sm:max-w-md" data-koko-edit-form={form.creating ? "create" : "edit"}>
        <DialogHeader>
          <DialogTitle>{heading}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-4 overflow-y-auto"
          onSubmit={(event) => { event.preventDefault(); form.submit(); }}
        >
          {form.fields.map((field) => {
            const inputId = `koko-edit-${field.id}`;
            return (
              <div key={field.id} className="flex flex-col gap-1.5" data-koko-edit-field={field.id}>
                <Label htmlFor={inputId} className="text-sm font-medium">{field.label}</Label>
                <Editor
                  spec={{ ...field.spec, inputProps: { ...field.spec.inputProps, id: inputId, "aria-label": field.label } }}
                  value={field.value}
                  row={(row?.original ?? {}) as T}
                  onCommit={field.setValue}
                  onCancel={noop}
                  // 읽지 못한 글을 되돌리지 않고 남긴다 — 저장을 폼이 막고 그 칸을 알린다
                  persistent={false}
                  autoFocus={false}
                  cancelOnClickAway={false}
                  className="h-9 w-full"
                />
              </div>
            );
          })}
          {form.error && <p role="alert" className="text-sm text-destructive">{form.error}</p>}
          <DialogFooter className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={form.saving} onClick={onCancel}>{labels.rowCancel}</Button>
            <Button type="submit" disabled={form.saving} data-koko-edit-save="">
              {form.saving ? labels.saving : labels.rowSave}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
});

/** 삭제 확인 창의 props. */
export interface DeleteConfirmDialogProps {
  /** 지우기 — Promise 면 기다린다. */
  onConfirm: () => void | Promise<unknown>;
  /** 닫기. */
  onClose: () => void;
}

/** 삭제 확인 — 되돌릴 수 없는 일이라 한 번 묻는다. */
export const DeleteConfirmDialog = replaceable("DeleteConfirmDialog", function DeleteConfirmDialog({ onConfirm, onClose }: DeleteConfirmDialogProps) {
  const labels = useTableLabels().ui;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const confirm = () => {
    setError(undefined);
    let result: unknown;
    try { result = onConfirm(); } catch (thrown) { setError(thrown instanceof Error && thrown.message ? thrown.message : labels.commitFailed); return; }
    if (!result || typeof (result as PromiseLike<unknown>).then !== "function") return onClose();
    setBusy(true);
    (result as PromiseLike<unknown>).then(
      () => { setBusy(false); onClose(); },
      (thrown: unknown) => { setBusy(false); setError(thrown instanceof Error && thrown.message ? thrown.message : labels.commitFailed); },
    );
  };
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-sm" data-koko-delete-confirm="">
        <DialogHeader>
          <DialogTitle>{labels.deleteConfirmTitle}</DialogTitle>
          <DialogDescription>{labels.deleteConfirmMessage}</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>{labels.rowCancel}</Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={confirm} data-koko-delete-ok="">{labels.rowDelete}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
});

// ── 행 끝 글자 단추 ──

/** 행 끝 단추가 읽는 편집 상태 — `TableContent` 가 내려 준다(표시 열의 칸은 함수라 props 로 받을 수 없다). */
export interface RowEditActionsValue<T extends RowData = any> {
  /** 보일 단추. */
  buttons: { edit: boolean; delete: boolean };
  /** 편집 방식. */
  mode: "cell" | "row" | "modal";
  /** 그 행을 고칠 수 있나. */
  canEdit: (row: Row<T>) => boolean;
  /** 이 행이 row 방식으로 편집 중인가. */
  isRowEditing: (rowId: string) => boolean;
  /** 다른 행이 편집 중인가(그동안 '수정'을 막는다). */
  editingRowId: string | null;
  /** 저장을 기다리는 행. */
  savingRowId: string | null;
  /** 저장이 거부된 행 → 문구. */
  rowErrors: ReadonlyMap<string, string>;
  enterRowEdit: (row: Row<T>) => void;
  saveRow: (row: Row<T>) => void;
  cancelRow: (row: Row<T>) => void;
  /** 삭제 확인 창을 연다. */
  requestDelete: (row: Row<T>) => void;
}

export const RowEditActionsContext = createContext<RowEditActionsValue | null>(null);

/** 행 끝 '수정' · '삭제', row 방식 편집 중에는 '저장' · '취소' — 아이콘만 두지 않고 글자로 쓴다. */
export function RowEditActions<T extends RowData>({ row }: { row: Row<T> }) {
  const ctx = useContext(RowEditActionsContext) as RowEditActionsValue<T> | null;
  const labels = useTableLabels().ui;
  const rowEditing = !!ctx && ctx.mode === "row" && ctx.isRowEditing(row.id);
  // '저장' · '취소'가 사라지며 초점이 문서로 떨어지면 그 행의 '수정'으로 돌려준다
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useLayoutEffect(() => {
    if (wasEditing.current && !rowEditing && document.activeElement === document.body) editButton.current?.focus({ preventScroll: true });
    wasEditing.current = rowEditing;
  }, [rowEditing]);
  if (!ctx) return null;
  const size = "h-8 px-2.5";
  if (rowEditing) {
    const saving = ctx.savingRowId === row.id;
    const error = ctx.rowErrors.get(row.id);
    return (
      <>
        <Button size="sm" className={size} disabled={saving} data-row-edit="save"
          // 입력의 blur 확정이 먼저 돌도록 누름은 click 에서 받는다
          onClick={(event) => {
            // 숫자나 날짜로 읽지 못한 글은 저장할 값에 없다 — 닫아 버리지 않고 그 칸을 알린다
            const unreadable = Array.from(event.currentTarget.closest("tr")?.querySelectorAll("input") ?? []).find((input) => input.validity.badInput);
            if (unreadable) unreadable.reportValidity();
            else ctx.saveRow(row);
          }}
        >
          {saving ? labels.saving : labels.rowSave}
        </Button>
        <Button size="sm" variant="outline" className={size} disabled={saving} data-row-edit="cancel" onClick={() => ctx.cancelRow(row)}>
          {labels.rowCancel}
        </Button>
        {error && <span role="alert" className="text-xs text-destructive" title={error}>{error}</span>}
      </>
    );
  }
  const locked = !ctx.canEdit(row);
  const busyElsewhere = ctx.mode === "row" && ctx.editingRowId !== null && ctx.editingRowId !== row.id;
  return (
    <>
      {ctx.buttons.edit && (
        <Button ref={editButton} size="sm" variant="outline" className={size} disabled={locked || busyElsewhere} data-row-edit="edit"
          onClick={() => ctx.enterRowEdit(row)}
        >
          {labels.rowEdit}
        </Button>
      )}
      {ctx.buttons.delete && (
        <Button size="sm" variant="outline" className={`${size} text-destructive hover:text-destructive`} disabled={busyElsewhere} data-row-edit="delete"
          onClick={() => ctx.requestDelete(row)}
        >
          {labels.rowDelete}
        </Button>
      )}
    </>
  );
}

// ── 표 위 '추가' ──

/** '추가' 단추의 props. */
export interface AddRowButtonProps<T extends RowData> {
  /** 열을 읽을 표. */
  table: Table<T>;
  /** 새 행 — 입력한 칸만 담긴 값. 넣는 것은 앱 몫이다. */
  onCreate: (values: Partial<T>) => void | Promise<unknown>;
}

/** 표 위 '추가' — 편집 창을 빈 값으로 연다. */
export const AddRowButton = replaceable("AddRowButton", function AddRowButton<T extends RowData>({ table, onCreate }: AddRowButtonProps<T>) {
  const labels = useTableLabels().ui;
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" className="h-8 px-3" data-koko-add-row="" onClick={() => setOpen(true)}>{labels.rowAdd}</Button>
      {open && (
        <EditFormDialog table={table} row={null} onClose={() => setOpen(false)}
          onSubmit={(changes) => onCreate(patchOf<T>(changes))}
        />
      )}
    </>
  );
});
