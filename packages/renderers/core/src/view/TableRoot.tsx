'use client';
import { useMemo, type ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { useKokoTable } from "kokotable";
import type { KokoTableInstance, KokoTableOptions } from "kokotable";
import { bundleOf } from "kokotable/engine";
import { useTableScreen } from "kokotable/renderers/core";
import { withDisplayColumns } from "./columns/displayColumns";
import { TableRootContext, type TableRootValue } from "./rootContext";

/** `TableRoot` 의 props — 이미 만든 표(`table`)나, 안에서 만들 옵션(`options`) 가운데 하나 */
export type TableRootProps<T extends RowData> = { children?: ReactNode } & (
  | { /** `useKokoTable` 로 만든 표. 표 바깥에서도 손댈 때 */ table: KokoTableInstance<T>; options?: never }
  | { /** 표 옵션 — Root 가 안에서 `useKokoTable` 을 부른다 */ options: KokoTableOptions<T>; table?: never }
);

/**
 * 부품을 원하는 자리에 놓는 표 — 안의 부품이 prop 없이 이 표를 쓴다. 넘긴 prop 이 이긴다.
 *
 * ```tsx
 * <TableRoot options={{ key: "orders", columns, rows: orders }}>
 *   <aside><FilterArea /></aside>
 *   <main><TableContent /><Pagination /></main>
 * </TableRoot>
 * ```
 *
 * 기본 props 를 받는 부품: `FilterArea` · `TableContent` · `Pagination` · `SelectionBar` · `GroupingBar` ·
 * `GroupingSettingsButton` · `FormulaColumnSection`(식 열 구역) · `ColumnVisibilityMenu` · `AppliedFiltersButton` · `FilterModalButton` · `SortControl` ·
 * `CardContent` · `ExportButtons` · `ShareMenu` · `SearchField` · `SearchBar`. 표 자체는 `useTableRoot()` 로 읽는다.
 * 완성 화면이 필요하면 `KokoTable` 을 쓴다 — `KokoTable` 도 자기 표로 Root 문맥을 깔아(바깥 Root 의 표가 아니다) 그 안의 부품은 props 없이 놓인다.
 */
export function TableRoot<T extends RowData>(props: TableRootProps<T>) {
  if (props.table) return <RootValue table={props.table}>{props.children}</RootValue>;
  return <RootFromOptions options={props.options!}>{props.children}</RootFromOptions>;
}

function RootFromOptions<T extends RowData>({ options, children }: { options: KokoTableOptions<T>; children?: ReactNode }) {
  const table = useKokoTable(options);
  return <RootValue table={table}>{children}</RootValue>;
}

function RootValue<T extends RowData>({ table: instance, children }: { table: KokoTableInstance<T>; children?: ReactNode }) {
  const bundle = bundleOf(instance);
  const screen = useTableScreen({ bundle, applyDisplayColumns: withDisplayColumns });
  const { definition, search, tanstack: table, grouping, urlSync, mode } = bundle;
  const vc = screen.virtualColumns;
  const value = useMemo((): TableRootValue => ({
    table: instance as unknown as KokoTableInstance<RowData>,
    // KokoTable 화면이 각 부품에 넘기는 것과 같은 값
    parts: {
      FilterArea: { source: search, density: screen.density, direction: screen.filter.direction, collapseDetail: true },
      TableContent: { table, ...screen.content },
      Pagination: { source: screen.pagination.source, density: screen.density, unit: screen.pagination.unit, more: screen.pagination.more },
      SelectionBar: { source: table, renderActions: screen.selection?.actions },
      GroupingBar: grouping && definition.features?.group !== false ? {
        grouping: grouping.grouping, onChange: grouping.setGrouping, columns: definition.columns, transforms: search.groupingTransforms,
      } : undefined,
      GroupingSettingsButton: grouping && definition.features?.group !== false ? {
        value: screen.groupingBar.aggregation, onChange: screen.groupingBar.onAggregationChange, columns: definition.columns,
        serverOnly: mode === "server", groupedColumnMode: screen.groupedColumnMode,
        onGroupedColumnModeChange: screen.setGroupedColumnMode, batchSize: grouping.batchSize, onBatchSizeChange: grouping.setBatchSize,
        transforms: search.groupingTransforms, onTransformChange: search.setGroupingTransform,
        cascade: search.groupingCascade, onCascadeChange: search.setGroupingCascade,
      } : undefined,
      FormulaColumnSection: vc.enabled ? { virtualColumns: vc.state, enableFilter: vc.enableFilter } : undefined,
      ColumnVisibilityMenu: { table, onReset: screen.resetColumns },
      AppliedFiltersButton: { search, onApply: search.apply },
      FilterModalButton: { search },
      SortControl: { source: table, columns: definition.columns },
      CardContent: { source: table, more: bundle.more },
      ExportButtons: { table, fetchAll: bundle.fetchAllRows },
      ShareMenu: urlSync && { urlSync },
      SearchField: { search },
      SearchBar: { search },
    },
  }), [instance, screen, search, table, grouping, definition.columns, definition.features?.group, urlSync, mode, vc, bundle.more, bundle.fetchAllRows]);
  return <TableRootContext.Provider value={value}>{children}</TableRootContext.Provider>;
}
