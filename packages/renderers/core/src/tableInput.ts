import type { RowData, Table } from "@tanstack/react-table";
import { TABLE_BUNDLE, bundleOf } from "../../../core/src/options/instance";
import type { KokoTableInstance } from "../../../core/src/options/types";
import type { TableBundle } from "../../../core/src/definition/types";

/** 훅이 받는 표 — `useKokoTable` 이 준 표 객체, 또는 TanStack 표(키트 안쪽) */
export type TableInput<T extends RowData> = KokoTableInstance<T> | Table<T>;

/** 표 객체면 안쪽 묶음, TanStack 표면 `undefined` */
export function bundleOfInput<T extends RowData>(table: TableInput<T>): TableBundle<T> | undefined {
  return (table as unknown as Record<symbol, unknown>)[TABLE_BUNDLE] !== undefined ? bundleOf(table as KokoTableInstance<T>) : undefined;
}

/** 표 객체면 그 TanStack 표, 아니면 그대로 */
export function tanstackOf<T extends RowData>(table: TableInput<T>): Table<T> {
  return bundleOfInput(table)?.tanstack ?? (table as Table<T>);
}
