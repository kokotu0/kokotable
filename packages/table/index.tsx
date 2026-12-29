'use client';
// kokotable/table — 앱 코드가 한 import 줄로 쓰는 이름: 표 만들기 · Provider · 표 · 자리에 놓는 부품.
// 렌더러를 만들거나 화면을 직접 조립하는 이름은 `kokotable/renderers/core` · `kokotable/engine` 에 있다.

// ── 표 만들기 (kokotable 과 같은 선언) ──
export { defineColumns, load, cascade, conditions, useKokoTable, usePivot, invalidateTables, planChart } from "kokotable";
export type {
  KokoColumn, KokoTableOptions, KokoTableInstance, TableSource, GetRows, GetRowsResult, GroupRow, PivotServerFn, PivotSpec,
  TableRequest, TableResponse,
} from "kokotable";

// ── Provider · 표 ──
export { KokoProvider, type KokoProviderProps } from "./provider/KokoProvider";
export {
  KokoTable, type KokoTableProps, type KokoTableJsonOptions, type KokoColumnJson,
  type KokoRegionProps, type KokoRegionPropsMap,
} from "./KokoTable";
export { TableRoot, type TableRootProps } from "./TableRoot";
export { useTableRoot } from "./rootContext";
// 앱 글이 부르는 엔진 도구 — 포맷 전 값 읽기 · 피벗 축 맞바꾸기
export { extractRowValues, transposePivot } from "kokotable/engine";
export type {
  KokoTableComponents, KokoClassNames, EmptyStateProps, LoadingFallbackProps, GroupRowRenderContext, DetailPanelRowContext, AggregateChipProps,
} from "./kit";
export type { KokoTableSlotProps } from "./slots";
export {
  HtmlTable, defineCellRenderer, defineHeader, copyToClipboard,
  type HtmlTableProps, type RendererStyles, type KokoProviderDefaults, type KokoTableLabelsInput,
  type CellRendererDef, type CellContext, type HeaderDef, type ColumnMenuItemDef, type RowMenuItemDef,
} from "kokotable/renderers/core";

// ── 자리에 놓는 부품 ──
export { TopFilterLayout, SideFilterLayout, type TopFilterLayoutProps, type SideFilterLayoutProps } from "./TableLayout";
export { FilterArea, type FilterAreaProps } from "./filter/FilterArea";
export { FilterInput } from "./filter/FilterInput";
export { MultiSelectFilterInput } from "./filter/inputs/SelectFilterInput";
export { DateField, DateRangeField } from "./filter/inputs/DateInput";
export { OperatorMenu, type OperatorMenuProps } from "./filter/inputs/OperatorMenu";
export { SearchField, SearchBar, type SearchFieldProps, type SearchBarProps } from "./toolbar/SearchField";
export { TableContent, type TableContentProps } from "./content/TableContent";
export { CardContent, type CardContentProps } from "./content/CardContent";
export { useIsNarrow } from "./TableLayout";
export {
  AddRowButton, DeleteConfirmDialog, EditFormDialog, RowEditActions,
  type AddRowButtonProps, type DeleteConfirmDialogProps, type EditFormDialogProps,
} from "./content/EditFormDialog";
export { SortControl, type SortControlProps } from "./content/SortControl";
export { SelectionBar, type SelectionBarProps } from "./content/SelectionBar";
export { ColumnVisibilityMenu, type ColumnVisibilityMenuProps } from "./content/ColumnVisibilityMenu";
export { Pagination, type PaginationProps } from "./pagination/Pagination";
export { GroupingBar, type GroupingBarProps } from "./grouping/GroupingBar";
export { GroupingSettingsButton, type GroupingSettingsButtonProps } from "./grouping/GroupingSettingsButton";
export {
  AppliedFiltersButton, FilterStatusContent, type AppliedFiltersButtonProps, type FilterStatusContentProps,
} from "./addons/FilterStatusModal";
export { FilterModalButton, type FilterModalButtonProps } from "./addons/FilterModal";
export { FormulaColumnSection, type FormulaColumnSectionProps } from "./formulaColumns/FormulaColumnSection";
export { ExportButtons, type ExportButtonsProps } from "./exporters/ExportButtons";
export { ShareMenu, type ShareMenuProps } from "./addons/ShareMenu";
export { PresetBar, type PresetBarProps } from "./addons/PresetBar";
export { PivotTable, type PivotCellClick, type PivotHeaderContext, type PivotTableBodyProps, type PivotTableProps } from "./pivot/PivotTable";
export { PivotChart, type PivotChartProps } from "./pivot/PivotChart";
export { PivotConfigPanel, type PivotConfigPanelProps } from "./pivot/PivotConfigPanel";
export { PivotView, type PivotViewMode, type PivotViewProps } from "./pivot/PivotView";
export type { PivotField, PivotSeriesColor } from "kokotable/renderers/core";
export type { PivotDocument, PivotOutputOptions } from "./pivot/PivotOutput";
export { PivotResultConditions, type PivotResultConditionsProps } from "./pivot/PivotResultConditions";
export { PivotCriteria, type PivotCriteriaProps } from "./pivot/PivotCriteria";
