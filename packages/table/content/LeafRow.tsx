'use client';
import { replaceable } from "../replaceable";
import { TableRow } from "../ui";
import { useParts } from '../kit';
import { useTableSlots, resolveSlotValue, mergeSlotProps } from "../kit";
import { memo, type MouseEvent, type ReactNode } from "react";
import { type Row, type RowData, type Table } from "@tanstack/react-table";
import { useRenderer, useRow, type EditingCellRef, type RendererState, type RowDetailPanelState, type UseTableEditingReturn } from "kokotable/renderers/core";
import { useSlotClass } from "../kit";
import type { TableContentProps } from "./TableContent";

// ── 말단 행 ──

export interface LeafRowConfig<T extends RowData> {
  table: Table<T>;
  editing: Pick<UseTableEditingReturn<T>, "editing" | "enterRowEdit">;
  selectOnRowClick: boolean;
  getRowProps?: TableContentProps<T>["getRowProps"];
  renderDetailPanel?: (row: Row<T>, table: Table<T>) => ReactNode;
  columnCount: number;
  openRowMenu: (event: MouseEvent<HTMLElement>, target: { row: Row<T>; table: Table<T> }) => void;
  measureElement?: (element: Element | null) => void;
  renderCells: (row: Row<T>, indent: number, rowEditing: boolean, editingCell: EditingCellRef | null, rules: string) => ReactNode;
  getDetailPanelProps?: TableContentProps<T>["getDetailPanelProps"];
  detailPanelBackground: string;
}

interface LeafRowProps<T extends RowData> {
  row: Row<T>;
  indent: number;
  displayIndex: number;
  virtualIndex?: number;
  rowEditing: boolean;
  editingCell: EditingCellRef | null;
  selected: boolean;
  expanded: boolean;
  /** 이 행에 대한 규칙(`select.can` · 작업의 `show`)의 답 — 바뀌면 표시 전용 칸을 다시 그린다 */
  rules: string;
  config: LeafRowConfig<T>;
}

function chain<E>(app: ((event: E) => void) | undefined, ours: (event: E) => void) {
  return app ? (event: E) => { app(event); ours(event); } : ours;
}

function LeafRowInner<T extends RowData>({ row, indent, displayIndex, virtualIndex, rowEditing, editingCell, selected, expanded, rules, config }: LeafRowProps<T>): ReactNode {
  const {
    table, editing, selectOnRowClick, getRowProps, renderDetailPanel, openRowMenu, measureElement,
    renderCells,
  } = config;
  const state = useRow<T>(row, {
    table, selected, expanded, rowEditing, editing: editing.editing, selectOnRowClick, renderDetailPanel,
    enterRowEdit: editing.enterRowEdit, virtualIndex,
    onContextMenu: (event, target) => openRowMenu(event, { row: target, table }),
  });
  const RowElement = useRenderer().components.Row ?? TableRow;
  const rowState = { rowId: row.id, original: row.original, selected, expanded, editing: rowEditing };
  const rowClass = useSlotClass("row", rowState);
  const slot = resolveSlotValue(useTableSlots<T>()?.row, { row, table });
  const { className: appClass, onClick, onDoubleClick, onContextMenu, ...appRest } =
    mergeSlotProps<NonNullable<ReturnType<NonNullable<typeof getRowProps>>>>("row", getRowProps?.(row, table), slot);
  return (
    <>
      <RowElement
        {...appRest}
        style={{
          backgroundImage: displayIndex % 2 === 0
            ? "var(--koko-stripe,linear-gradient(var(--koko-stripe-default),var(--koko-stripe-default)))" : undefined,
          ...rowClass.style, ...appRest.style,
        }}
        ref={measureElement}
        data-index={state.rowProps["data-index"]}
        data-row-id={state.rowProps["data-row-id"]}
        data-state={selected ? "selected" : undefined}
        onClick={chain(onClick, state.rowProps.onClick)}
        onDoubleClick={chain(onDoubleClick, state.rowProps.onDoubleClick)}
        onContextMenu={chain(onContextMenu, state.rowProps.onContextMenu)}
        className={rowClass(state.className, "group/row", state.clickable && "cursor-pointer", rowEditing && "bg-accent/50", appClass)}
      >
        {renderCells(row, indent, rowEditing, editingCell, rules)}
      </RowElement>
      {state.detailPanel.open && (
        <DetailPanel row={row} config={config} panel={state.detailPanel} rowState={rowState} />
      )}
    </>
  );
}

function DetailPanel<T extends RowData>({ row, config, panel, rowState }: {
  row: Row<T>; config: LeafRowConfig<T>; panel: RowDetailPanelState; rowState: RendererState;
}) {
  const { table, columnCount, getDetailPanelProps, detailPanelBackground } = config;
  const panelClass = useSlotClass("detailPanel", rowState);
  const cellClass = useSlotClass("detailPanelCell", rowState);
  const { row: tr, cell } = getDetailPanelProps?.(row, table) ?? {};
  const extra = resolveSlotValue(useTableSlots<T>()?.detailPanel, { row, table });
  const { DetailPanelRow } = useParts();
  if (DetailPanelRow) return <DetailPanelRow row={row} table={table} columnCount={columnCount} content={panel.render()} />;
  const backgroundColor = detailPanelBackground === "background.default" ? "var(--koko-panel-default)"
    : detailPanelBackground === "background.paper" ? "var(--koko-panel-paper, var(--background, var(--color-background)))"
    : detailPanelBackground;
  return (
    <tr {...tr} className={[panel.rowClassName, tr?.className].filter(Boolean).join(" ")} data-row-id={row.id}>
      <td
        {...cell}
        {...extra}
        colSpan={columnCount}
        style={{ backgroundColor, ...panelClass.style, ...cell?.style, ...extra?.style }}
        className={cellClass(panelClass(panel.className, "border-b bg-muted/30 p-0"), cell?.className, extra?.className)}
      >
        <div className="border-t p-4">{panel.render()}</div>
      </td>
    </tr>
  );
}

export const LeafRow = replaceable("LeafRow", memo(LeafRowInner) as typeof LeafRowInner);
