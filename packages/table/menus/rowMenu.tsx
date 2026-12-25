'use client';
import type { Row, RowData } from "@tanstack/react-table";
import type { TableRowAction } from "kokotable";
import { resolveRowActionMenuItems, type RowMenuContext, type RowMenuItem } from "kokotable/renderers/core";

/** 행 작업 목록을 해당 행의 메뉴 항목으로 바꾼다. */
export function rowActionMenuItems<T extends RowData>(
  actions: ReadonlyArray<TableRowAction<T>>, row: Row<T>,
): Array<RowMenuItem<T>> {
  return resolveRowActionMenuItems<T, RowMenuContext<T>>(actions, row, label => (
    <span className="text-destructive">{label}</span>
  ));
}
