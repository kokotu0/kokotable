'use client';
import { useRef, type ReactNode } from "react";
import type { Row, RowData, Table } from "@tanstack/react-table";
import type { TableColumnDef, TableColumnDefs } from "../../../../core/src/types/column";
import type { TableRowAction } from "../../../../core/src/definition/types";
import {
  rowNumberText, useExpandAllControl, useExpandRowControl, useRowActions, useSelectAllControl, useSelectRowControl,
} from "../body";
import {
  DISPLAY_COLUMN_CONTENT_WIDTH, displayColumnId, ROW_ACTIONS_COLUMN_ID, ROW_EXPAND_COLUMN_ID, ROW_NUMBER_COLUMN_ID, ROW_SELECT_COLUMN_ID,
} from "../columns/displayColumnIds";
import { useRenderer } from "../renderer";
import type { DisplayColumnOptions } from "../screen";
import { htmlComponents } from "./components";

function SelectAll<T extends RowData>({ table, enabled }: { table: Table<T>; enabled?: boolean }) {
  const control = useSelectAllControl(table, enabled);
  return control.visible ? (
    <input type="checkbox" aria-label={control.ariaLabel} checked={control.checked} onChange={control.onChange}
      ref={(node) => { if (node) node.indeterminate = control.indeterminate; }} />
  ) : null;
}

type RowProps<T extends RowData> = { row: Row<T>; table: Table<T> };

function SelectRow<T extends RowData>({ row, table }: RowProps<T>) {
  const control = useSelectRowControl(row, table);
  return (
    <input type={control.multi ? "checkbox" : "radio"} aria-label={control.ariaLabel}
      checked={control.checked} disabled={control.disabled} onChange={control.onChange} onClick={control.onClick}
      onDoubleClick={(event) => event.stopPropagation()} />
  );
}

function ExpandAll<T extends RowData>({ table, columnId }: { table: Table<T>; columnId: string }) {
  const control = useExpandAllControl(table);
  const anchor = useRef<HTMLButtonElement>(null);
  const { components, slot } = useRenderer();
  const { Button, ColumnMenu } = { ...htmlComponents, ...components };
  return (
    <>
      <Button ref={anchor} aria-label={control.label} aria-expanded={control.all} title={control.label}
        onClick={(event) => { event.stopPropagation(); control.toggle(); }}
        onContextMenu={control.onContextMenu}>↕</Button>
      {control.menuAt && (
        <ColumnMenu {...slot("columnMenu", { columnId })} columnId={columnId} label={control.label}
          anchorElement={anchor.current} anchorPosition={control.menuAt} close={control.closeMenu}
          entries={control.items.map(({ key, label, disabled, run }) => ({ key, label, disabled, onSelect: run }))} />
      )}
    </>
  );
}

function ExpandRow<T extends RowData>({ row, table, iconSize }: RowProps<T> & { iconSize?: number }) {
  const control = useExpandRowControl(row, table);
  const Button = useRenderer().components.Button ?? htmlComponents.Button;
  if (!control.canExpand) return null;
  return (
    <Button aria-label={control.ariaLabel} aria-expanded={control.expanded} style={{ fontSize: iconSize }}
      onClick={control.onClick} onDoubleClick={(event) => event.stopPropagation()}>{control.expanded ? "▾" : "▸"}</Button>
  );
}

function Actions<T extends RowData>({ row, actions, columnId }: {
  row: Row<T>; actions: readonly TableRowAction<T>[]; columnId: string;
}) {
  const control = useRowActions(row, actions);
  const { components, slot } = useRenderer();
  const { Button, ColumnMenu } = { ...htmlComponents, ...components };
  const danger = { color: "var(--koko-danger, #db3947)" };
  if (!control.collapsed) return (
    <>
      {control.visible.map((action) => (
        <Button key={action.id} aria-label={action.label} title={action.label} data-row-action={action.id}
          style={action.danger ? danger : undefined} onClick={() => control.run(action)}>
          {action.icon ?? action.label}
        </Button>
      ))}
    </>
  );
  return (
    <>
      <Button aria-label={control.menuLabel} aria-haspopup="menu" aria-expanded={!!control.anchor}
        onClick={control.openMenu}>⋮</Button>
      {control.anchor && (
        <ColumnMenu {...slot("contextMenu", { columnId, rowId: row.id, original: row.original })}
          columnId={columnId} label={control.menuLabel} anchorElement={control.anchor} anchorPosition={null}
          close={control.closeMenu}
          entries={control.visible.map((action) => ({
            key: action.id, label: <span style={action.danger ? danger : undefined}>{action.label}</span>,
            icon: action.icon, disabled: false,
            onSelect: () => { control.closeMenu(); control.run(action); },
          }))} />
      )}
    </>
  );
}

function display<T extends RowData>(
  id: string, size: number, header: (ctx: { table: Table<T> }) => ReactNode, cell: (ctx: RowProps<T>) => ReactNode,
): TableColumnDef<T, unknown> {
  return {
    id, header, cell, size, minSize: size, maxSize: size,
    enableSorting: false, enableColumnFilter: false, enableGlobalFilter: false,
    enableHiding: false, enableResizing: false, enableGrouping: false,
  };
}

/** 행 설정에서 켠 표시 열만 표에 더한다. 필터와 정렬은 원래 열을 사용한다. */
export function applyDisplayColumns<T extends RowData>(
  columns: TableColumnDefs<T>, options: DisplayColumnOptions<T>,
): TableColumnDefs<T> {
  const leading: TableColumnDefs<T> = [];
  const trailing: TableColumnDefs<T> = [];
  const { rowActions, expand, selection, rowNumber } = options;
  if (rowActions) {
    const { actions, render, header, id: rawId = ROW_ACTIONS_COLUMN_ID, size = 96 } = rowActions;
    const id = displayColumnId(rawId);
    const target = rowActions.position === "first" ? leading : trailing;
    target.push(display<T>(id, size, () => header, ({ row, table }) => (
      <span onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
        {actions ? <Actions row={row} actions={actions} columnId={id} /> : render?.(row, table)}
      </span>
    )));
  }
  if (expand) {
    const { id: rawId = ROW_EXPAND_COLUMN_ID, size = DISPLAY_COLUMN_CONTENT_WIDTH, expandAll = true, iconSize } = expand === true ? {} : expand;
    const id = displayColumnId(rawId);
    leading.push(display<T>(id, size,
      ({ table }) => expandAll && <ExpandAll table={table} columnId={id} />,
      ({ row, table }) => <ExpandRow row={row} table={table} iconSize={iconSize} />,
    ));
  }
  if (selection) {
    const { id: rawId = ROW_SELECT_COLUMN_ID, size = DISPLAY_COLUMN_CONTENT_WIDTH, selectAll } = selection === true ? {} : selection;
    const id = displayColumnId(rawId);
    leading.push(display<T>(id, size,
      ({ table }) => <SelectAll table={table} enabled={selectAll} />,
      ({ row, table }) => <SelectRow row={row} table={table} />,
    ));
  }
  if (rowNumber) {
    const { id: rawId = ROW_NUMBER_COLUMN_ID, size = 56, header = "#" } = rowNumber === true ? {} : rowNumber;
    const id = displayColumnId(rawId);
    leading.push(display<T>(id, size, () => header, ({ row, table }) => rowNumberText(row, table)));
  }
  return [...leading, ...columns, ...trailing];
}
