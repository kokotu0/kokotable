'use client';
import { replaceable } from "../replaceable";
import { TableCell } from "../ui";
import { titleWhenCut, useTableSlots, resolveSlotValue } from "../kit";
import { memo, useLayoutEffect, useRef, type ComponentPropsWithRef, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { type Cell, type Column, type Row, type RowData, type Table } from "@tanstack/react-table";
import type { FieldErrors } from "kokotable/engine";
import {
  columnPinOffset,
  explicitWidth,
  renderCellContent,
  useRenderer,
  useCell,
  useTableBody,
  type CellContentOptions,
  type CellEditorProps,
  type DensitySpec,
  type EditingCellRef,
  type PinOffsets,
  type UseTableEditingReturn,
} from "kokotable/renderers/core";
import { useSlotClass } from "../kit";

export const UNIT = 8;
export const ALIGN = { left: "text-left", center: "text-center", right: "text-right" } as const;
export const JUSTIFY = { left: "justify-start", center: "justify-center", right: "justify-end" } as const;

export function padding(spec: DensitySpec, indent = 0): CSSProperties {
  const px = `var(--koko-cell-px, ${(spec.cellPx ?? 2) * UNIT}px)`;
  return {
    ...(spec.cellPy !== undefined ? { paddingTop: spec.cellPy * UNIT, paddingBottom: spec.cellPy * UNIT } : null),
    paddingLeft: indent ? `calc(${px} + ${indent * 2 * UNIT}px)` : px,
    paddingRight: px,
  };
}

/** 고정한 칸의 sticky 자리. `pins` 를 주면 거기 있는 열만 붙인다(좁은 화면에서 고정을 푼 표) */
export function pinStyle<T extends RowData>(column: Column<T, unknown>, zIndex: number, pins?: PinOffsets): CSSProperties | undefined {
  const pin = pins ? pins.get(column.id) : columnPinOffset(column);
  if (!pin) return undefined;
  return {
    position: "sticky", zIndex, [pin.side]: pin.offset,
    ...(pin.boundary ? { boxShadow: `inset ${pin.side === "left" ? -1 : 1}px 0 0 var(--border,var(--color-border))` } : null),
  };
}

/** 열 가상화에서 비어 있는 좌 · 우 폭을 채우는 칸 */
export const PadCell = replaceable("PadCell", function PadCell({ width, head = false }: { width: number; head?: boolean }) {
  const Tag = head ? "th" : "td";
  return <Tag aria-hidden="true" data-testid={`virtual-pad-${head ? "head" : "cell"}`} style={{ padding: 0, border: 0, width, minWidth: width, maxWidth: width }} />;
});

// ── 칸 ──

export interface BodyCellConfig<T extends RowData> {
  table: Table<T>;
  editing: Pick<UseTableEditingReturn<T>, "editing" | "setEditingCell" | "setInternalEditingRowId" | "commit" | "pendingCells" | "commitErrors" | "draftCells" | "enterRowEdit" | "rowButtons">;
  fieldErrors?: FieldErrors;
  spec: DensitySpec;
  cellAlign: ReturnType<typeof useTableBody<T>>["resolved"]["cellAlign"];
  cellOverflow: "visible" | "hidden";
  widthsFromColgroup: boolean;
  resizingEnabled: boolean;
  EditCellComponent: ComponentType<CellEditorProps<T>>;
  cellOptions: CellContentOptions<T>;
  baseRegistry: CellContentOptions<T>["registry"];
  pinLayoutKey: string;
  /** 좁은 자리에서 붙여 둘 고정 열 — 없으면 고정한 그대로 */
  pins?: PinOffsets;
  boundaryLeaf: ReadonlySet<string>;
  boundaryColor: string | null;
  blankCells: ReadonlySet<string>;
}

interface BodyCellProps<T extends RowData> {
  cell: Cell<T, unknown>;
  row: Row<T>;
  indent: number;
  rowEditing: boolean;
  editingCell: EditingCellRef | null;
  /** 메모 비교에만 쓴다 — 선택 · 펼침이 바뀌면 체크 · 화살표 칸도 다시 그린다 */
  selected: boolean;
  expanded: boolean;
  /** 메모 비교에만 쓴다 — 표시 전용 열이 묻는 규칙(`select.can` · 작업의 `show`)의 답 */
  rules?: string;
  config: BodyCellConfig<T>;
}

function BodyCellInner<T extends RowData>({ cell, row, indent, rowEditing, editingCell, config }: BodyCellProps<T>): ReactNode {
  const {
    table, editing, fieldErrors, spec, cellAlign, cellOverflow, widthsFromColgroup, resizingEnabled, EditCellComponent,
    cellOptions, baseRegistry, boundaryLeaf, boundaryColor, blankCells,
  } = config;
  const state = useCell(cell, {
    row, rowEditing, editing: editing.editing, editingCell, setEditingCell: editing.setEditingCell,
    setInternalEditingRowId: editing.setInternalEditingRowId, commit: editing.commit, pendingCells: editing.pendingCells,
    commitErrors: editing.commitErrors, draftCells: editing.draftCells, fieldErrors, cellAlign, blankCells, optionLabels: cellOptions.optionLabels,
  });
  const { column, editable, persistent, pending, error, ellipsis } = state;
  // 행 편집에 '수정' 단추가 없으면 두 번 누르기뿐이다 — 키보드로는 칸에서 Enter 로 연다
  const openByKey = state.openEditor ?? (editable && editing.editing?.mode === "row" && !rowEditing && !editing.rowButtons?.edit
    ? () => editing.enterRowEdit(row) : undefined);
  // 편집기가 사라지며 초점이 문서로 떨어지면 그 칸으로 돌려준다 — 이어서 Enter · Tab 을 쓸 수 있게
  const cellRef = useRef<HTMLTableCellElement>(null);
  const wasEditing = useRef(false);
  /** 다른 곳을 누르거나 Tab 으로 칸을 떠나는 중 — 초점이 옮겨 가는 사이에도 문서에 있어, 돌려주면 누른 곳의 초점을 뺏는다 */
  const leaving = useRef(false);
  useLayoutEffect(() => {
    if (wasEditing.current && !state.isEditing && !leaving.current && document.activeElement === document.body) cellRef.current?.focus({ preventScroll: true });
    wasEditing.current = state.isEditing;
    leaving.current = false;
  }, [state.isEditing]);
  // 폭은 `<colgroup>` 이 들 때 칸에 박지 않는다 — 폭 조절마다 모든 칸의 style 이 바뀌지 않게
  const width = widthsFromColgroup ? undefined : explicitWidth(column, table);
  const renderer = useRenderer();
  const cellState = {
    rowId: row.id, columnId: column.id, original: row.original, value: cell.getValue(),
    selected: row.getIsSelected(), expanded: row.getIsExpanded(), editing: state.isEditing,
    pinned: !!state.pinned, error: error.hasError, disabled: pending,
  };
  const slotClass = useSlotClass("cell", cellState);
  const { className, style: cellStyle, onClick, title, ...attrs } =
    resolveSlotValue(useTableSlots<T>()?.cell, { row, cell, column, table }) ?? {};
  const Editor = renderer.components.EditInput ?? EditCellComponent;
  const CellElement = renderer.components.Cell ?? DefaultCell;
  const mode = editing.editing?.mode;
  const style: CSSProperties = {
    textAlign: state.align,
    ...padding(spec, indent),
    ...(width !== undefined ? { width, minWidth: width, ...(resizingEnabled ? { maxWidth: width } : null) } : null),
    ...(ellipsis && !widthsFromColgroup ? { maxWidth: width ?? 200 } : null),
    ...pinStyle(column, 1, config.pins),
    ...(boundaryColor && boundaryLeaf.has(column.id) ? { borderRightWidth: 1, borderRightStyle: "solid", borderRightColor: boundaryColor } : null),
  };
  const inner = state.editor
    ? <Editor {...state.editor} {...renderer.slot("editInput", cellState)} />
    : state.blank ? null : renderCellContent(cell, cellOptions, state.valueOverride, baseRegistry);
  // 폭을 끌어 조절하는 표는 칸 폭이 정해져 있어 긴 글이 옆 칸 위로 넘어간다 — 말줄임으로 자른다
  const clipped = ellipsis || (!state.editor && !state.isDisplay && (cellOverflow === "hidden" || resizingEnabled));
  const tip = error.hasError ? error.message : state.isEditing || state.blank ? undefined : state.getTooltipText();
  return (
    <CellElement state={cellState} ref={cellRef}
      {...state.attrs}
      {...attrs}
      title={title ?? (tip || undefined)}
      tabIndex={openByKey ? 0 : undefined}
      onKeyDown={event => {
        if (event.target !== event.currentTarget || event.key !== "Enter" || !openByKey) return;
        // 막지 않으면 같은 Enter 가 막 열린 고르기 단추까지 눌러 편집이 바로 닫힌다
        event.preventDefault();
        openByKey();
      }}
      // 잘린 글은 올려 보면 다 읽힌다
      onMouseEnter={event => { if (clipped && !title && !tip) titleWhenCut(event.currentTarget); }}
      onClick={event => { onClick?.(event); if (!event.defaultPrevented) state.onClick?.(event); }}
      onDoubleClick={state.onDoubleClick}
      // 창을 바꿀 때의 blur 는 초점이 입력에 그대로 있다. 편집기가 연 목록으로 간 초점은 다시 칸 안의 일이다
      onBlurCapture={event => { leaving.current = document.activeElement !== event.target; }}
      onFocusCapture={() => { leaving.current = false; }}
      // 초점을 받지 못하는 항목(Safari 의 단추, 앱이 만든 목록)을 누르면 blur 만 온다 — 편집기 안을 눌렀으니 떠난 것이 아니다
      onClickCapture={() => { leaving.current = false; }}
      style={{ ...style, ...slotClass.style, ...cellStyle }}
      className={slotClass(
        state.className, className,
        ALIGN[state.align],
        clipped && "overflow-hidden text-ellipsis",
        ellipsis && "whitespace-nowrap",
        state.pinned && "bg-background group-hover/row:bg-muted group-data-[state=selected]/row:bg-muted",
        // 편집할 수 있는 칸 표시 — 한 번 눌러 여는 칸은 손가락, 두 번 눌러 글을 고치는 칸은 글 커서
        editable && mode === "cell" && !state.isEditing && (editing.editing?.activate === "singleClick" ? "cursor-pointer" : "cursor-text"),
        editable && mode === "cell" && !state.isEditing && !error.hasError && "hover:bg-accent/60",
        state.isEditing && "py-0.5",
        persistent && (state.editKind === "boolean" ? "cursor-default" : "cursor-text"),
        pending && "opacity-45",
        // 저장이 거부된 칸으로 초점이 돌아온다 — 브라우저의 초점 테두리가 오류 테두리를 덮지 않게 같은 색으로 굵게 그린다
        error.hasError && "bg-destructive/10 ring-1 ring-destructive ring-inset focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-destructive",
      )}
    >
      {inner}
      {/* 마우스가 없으면 올려 볼 수 없다 — 손가락으로 쓰는 기기에서만 보인다(touch.css). 읽기 프로그램은 title 로 읽는다 */}
      {error.hasError && error.message && <span aria-hidden="true" className="koko-cell-error hidden text-xs leading-tight whitespace-normal text-destructive pointer-coarse:block">{error.message}</span>}
    </CellElement>
  );
}

function DefaultCell({ state: _state, ...props }: ComponentPropsWithRef<"td"> & { state: unknown }) {
  return <TableCell {...props} />;
}

export const BodyCell = replaceable("BodyCell", memo(BodyCellInner) as typeof BodyCellInner);
