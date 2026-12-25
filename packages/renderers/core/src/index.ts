"use client";
// kokotable/renderers/core 의 이름 — 표 화면(packages/table) · 키트 · shadcn 레지스트리 · 예제 · 시험이 쓰는 것만 적어 낸다.

// ── 코어 ──
export {
  type ExpressionValidation, validateExpression, type VirtualColumnField, type VirtualColumnType,
} from "../../../core/src/formulaColumns/expression";
export {
  applyPatch, createRegistry, isRegistry, type Registry, type RegistryPatch, toRegistry,
} from "../../../core/src/registry";

// ── body ──
export {
  type CellContentOptions, type CellValueOverride, renderCellContent,
} from "./body/cellValue";
export {
  arrangeGroupedColumns, canExpandRow, rowNumberOf, rowNumberText,
} from "./body/columns";
export {
  resolveAggregateCell,
} from "./body/groupValue";
export {
  useExpandAllControl, useExpandRowControl, useRowActions, useSelectAllControl, useSelectionBar,
  type UseSelectionBarOptions, useSelectRowControl,
} from "./body/selection";
export {
  errorStatus, isBadRequestError, useContentState, useErrorState,
} from "./body/status";
export {
  type CellEditorProps, useCell,
} from "./body/useCell";
export {
  useDateEditInput, useEditInput, type UseEditInputOptions,
} from "./body/useEditInput";
export {
  groupRowState,
} from "./body/useGroupRow";
export {
  type RowDetailPanelState, useRow, type UseRowOptions,
} from "./body/useRow";
export {
  useTableBody, type UseTableBodyReturn,
} from "./body/useTableBody";
export {
  type EditingCellRef, editingOf, type EditingOptions, type UseTableEditingReturn, patchOf, rowButtonsOf, sameEditValue,
} from "./body/useTableEditing";
export {
  editFormColumns, type EditFormField, useEditForm, type UseEditFormOptions, type UseEditFormReturn,
} from "./body/useEditForm";
export {
  columnSizeKey, type VirtualColumns, virtualItemCount, type VirtualRows,
} from "./body/virtual";

// ── cellAlign ──
export {
  type CellAlign, resolveCellAlign,
} from "./cellAlign";

// ── cells ──
export {
  type CellContext, type CellRendererDef, type CellRendererId, defineCellRenderer, isModifiedClick,
  layerRegistry,
} from "./cells";

// ── columnOrder ──
export {
  canDropColumn, canMoveColumn, moveColumn, moveColumnTo, pinColumnGroup, setColumnGroupVisibility,
} from "./columnOrder";

// ── columns ──
export {
  defineHeader,
} from "./columns/defineHeader";
export {
  type HeaderAlign, type HeaderDef, type HeaderRenderContext, type HeaderSlots, type MenuAnchor,
  type MenuPosition,
} from "./columns/headerTypes";
export {
  type BuiltinHeaders, type ColumnMenuItem, type ColumnMenuItemsFn, createRowMenuCtx, defaultColumnMenuItems,
  defaultRowMenuItems, type MenuEntry, resolveMenuEntries, type RowMenuContext, type RowMenuItem,
  type RowMenuItemsFn,
} from "./columns/menuItems";
export {
  columnPinOffset, explicitWidth, headerGroupPinOffset, type PinOffset, type PinOffsets, useColumnPinning, useNarrowPins,
} from "./columns/pinning";
export {
  clampWidth, columnResizeHandlers, type ResizeHandleBinding, useResizeWidth,
} from "./columns/resize";
export {
  useColumnMenu,
} from "./columns/useColumnMenu";
export {
  useColumnVisibility,
} from "./columns/useColumnVisibility";
export {
  useContextMenu, type UseContextMenuReturn, useRowContextMenu,
} from "./columns/useContextMenu";
export {
  COLUMN_DRAG_TYPE, type ColumnDropTarget, headerSortHandlers, type RenderHeaderContext, useHeaderCell,
} from "./columns/useHeaderCell";
export {
  useSortControl, type UseSortControlOptions,
} from "./columns/useSortControl";

// ── config ──
export {
  type GroupCountDisplay, type GroupedColumnMode, type GroupRowLayout, type KokoFilterInputDefaults,
  type KokoPivotDefaults, type KokoProviderDefaults, type KokoTableRegistries, resolvePivotProps, resolveTableProps,
} from "./config";

// ── density ──
export {
  type Density, type DensityLevel, type DensitySpec, resolveSurroundDensity,
} from "./density";

// ── displayColumnIds ──
export {
  DISPLAY_COLUMN_CONTENT_WIDTH, displayColumnId, isDisplayColumnId, ROW_ACTIONS_COLUMN_ID, ROW_EXPAND_COLUMN_ID,
  ROW_NUMBER_COLUMN_ID, ROW_SELECT_COLUMN_ID,
} from "./displayColumnIds";

// ── filters ──
export {
  type GridColCount, type GridColsConfig, resolveFilterGridSize, useFilterArea, type UseFilterAreaOptions,
} from "./filters/area";
export {
  monthGridDays, useMonthCalendar,
} from "./filters/calendar";
export {
  useCompactFilter,
} from "./filters/compact";
export {
  formatDateDigits, parseDateString, type PeriodMode, periodRange, quickRanges, toDateString, useDateField,
  useDateFilter, useDateText, usePeriodFilter, usePopoverAnchor, weekdayLabels,
} from "./filters/date";
export {
  filterFieldName, type FilterInputKind, filterInputKindOfVariant, resolveFilterInputKind, useFilterInput,
  type UseFilterInputReturn,
} from "./filters/filterInput";
export {
  useGlobalSearch, type UseGlobalSearchOptions,
} from "./filters/globalSearch";
export {
  useLinearFilter, type UseLinearFilterReturn, useLinearTargetPicker,
} from "./filters/linear";
export {
  numberFilterMode, useNumberFilter, useNumberListFilter,
} from "./filters/number";
export {
  useOperatorMenu,
} from "./filters/operatorMenu";
export {
  type RangeCalendarBlock, type RangePeriodCell, useRangeCalendar,
} from "./filters/rangeCalendar";
export {
  type RelationValueInput, useRelationFilter,
} from "./filters/relation";
export {
  useMultiSelectFilter, type UseMultiSelectFilterReturn, useSelectFilter,
} from "./filters/select";
export {
  rendererTextInputProps, useTextFilter,
} from "./filters/text";
export {
  type TreeCheckState, useTreeFilter, type UseTreeFilterReturn, useTreePicker,
} from "./filters/tree";

// ── formulaColumns ──
export {
  applyVirtualColumns, describeExpression, evaluateExpression, evaluateTemplate,
} from "./formulaColumns/expression";
export {
  useVirtualColumns, type UseVirtualColumnsReturn, type VirtualColumn, type VirtualColumnInput,
} from "./formulaColumns/useVirtualColumns";
export {
  virtualColumnDefs, virtualColumnFields,
} from "./formulaColumns/virtualColumnDefs";

// ── grouping ──
export {
  AGG_CHIP_COLORS, type AggChipColor, aggIconKey, formatAggValue, useAggregateChip, useAggregations,
} from "./grouping/aggregateChip";
export {
  aggregatableColumns, toggleAggregation,
} from "./grouping/aggregation";
export {
  type PivotBodyRow, type PivotCollapseMode, initialCollapsedKeys, type PivotFormatContext, usePivot, type UsePivotOptions, type UsePivotReturn,
} from "./grouping/pivot";
export {
  useAggregationChips,
} from "./grouping/useAggregationChips";
export {
  GROUP_DRAG_COLUMN_TYPE, GROUP_DRAG_INDEX_TYPE, GROUP_REJECTED_MESSAGE, reorderList, useGroupingBar,
} from "./grouping/useGroupingBar";
export {
  GROUP_BATCH_SIZE_OPTIONS, useGroupingSettings,
} from "./grouping/useGroupingSettings";
export {
  type PivotExecutionMode, usePivotExecution,
} from "./grouping/usePivotExecution";
export {
  pivotAggOptions, pivotFieldsFromColumns, pivotSpecKey, pivotTransformOptions, usePivotConfig,
  type PivotAxisItem, type PivotAxisName, type PivotConfigOption, type PivotField, type PivotFieldType, type PivotHavingItem,
  type PivotValueItem, type UsePivotConfigOptions, type UsePivotConfigReturn,
} from "./grouping/usePivotConfig";
export {
  niceTicks, pivotChartColor, usePivotChartModel,
  type PivotChartModel, type PivotChartSeries, type PivotChartTick, type PivotSeriesColor, type UsePivotChartModelOptions,
} from "./grouping/pivotChart";
export {
  useStepExpand,
} from "./grouping/useStepExpand";

// ── html ──
export {
  htmlComponents, htmlRenderer,
} from "./html/components";
export {
  HtmlPivot,
} from "./html/Pivot";
export {
  HtmlTable, type HtmlTableProps,
} from "./html/Table";

// ── labels.en ──
export {
  EN_LABELS, EN_UI_LABELS,
} from "./labels.en";

// ── labels ──
export {
  DEFAULT_LABELS, DEFAULT_UI_LABELS, type KokoTableLabelsInput, mergeLabels, OPERATOR_LABELS,
} from "./labels";

// ── menus ──
export {
  type ColumnMenuCtx, type ColumnMenuItemDef, type ColumnMenuPatch, columnHeaderText, headlessColumnMenuDefs, withMenuIcons,
} from "./menus/columnMenu";
export {
  copyToClipboard,
} from "./menus/copy";
export {
  type MenuItemSpec,
} from "./menus/menuSpec";
export {
  resolveMenuDefs,
} from "./menus/resolve";
export {
  headlessRowMenuDefs, resolveRowActionMenuItems, rowCopyText, type RowMenuCtx, type RowMenuItemDef,
  type RowMenuPatch,
} from "./menus/rowMenu";

// ── provider ──
export {
  DEFAULT_HEADLESS_CONFIG, type KokoHeadlessConfig, KokoHeadlessProvider, type KokoHeadlessProviderProps,
  mergeHeadlessConfig, useKokoHeadlessConfig, useTableDefaults, useTableLabels,
} from "./provider";

// ── registry ──
export {
  type MenuItemDef, type MenuPatch,
} from "./registry";

// ── renderer ──
export {
  defineRenderer, type Renderer, type RendererAppearance, type RendererBadgeProps, RendererBoundary, type RendererButtonProps,
  type RendererComponents, type RendererFilters, type RendererParts, type RendererPivotStyles, type RendererPrimitives,
  RendererProvider, type RendererProviderProps, type RendererState, type RendererStyles, type RendererTextInputProps,
  resolveRendererFilter, useRenderer,
} from "./renderer";

// ── resizeGuide ──
export {
  useColumnResizeGuide,
} from "./resizeGuide";

// ── resizeSpill ──
export {
  useColumnResizeSafety, useColumnResizeSpill,
} from "./resizeSpill";

// ── stableProps ──
export {
  useStableProps,
} from "./stableProps";

// ── screen ──
export {
  downloadCsvText, type ExportFormat, useExport, type UseExportOptions,
} from "./screen/export";
export {
  type FilterModalSearch, filterStatusLabel, type FilterStatusSearch, useFilterModal, useFilterModalTrigger,
  useFilterStatus, useFilterStatusSummary,
} from "./screen/filterStatus";
export {
  useVirtualColumnCard, useVirtualColumnDialog, useVirtualColumnSection,
} from "./screen/formulaColumns";
export {
  resolveToolbarLayout, useCollapsibleFilter, useFilterPanelWidth, useSearchBar, type UseSearchBarOptions,
} from "./screen/layout";
export {
  type RendererScreenOptions, RendererScreenProvider,
} from "./screen/options";
export {
  pageRangeText, paginationItems, useLoadedText, usePagination, type UsePaginationOptions,
} from "./screen/pagination";
export { ReachEnd } from "./screen/ReachEnd";
export {
  type PresetBarMessages, type PresetMenuItemModel, usePresetBar, usePresetNameForm, useSavePresetForm,
} from "./screen/presets";
export {
  useShareDropdown, type UseShareDropdownOptions,
} from "./screen/share";
export {
  type DisplayColumnOptions, type TableScreenContentWiring, useTableScreen,
} from "./screen/tableScreen";

// ── searchStore ──
export {
  createSearchStore, type SearchStore, useSearchStore, useSearchStoreBridge,
} from "./searchStore";

// ── searchSummary ──
export {
  type ConditionStatus, type ConditionSummary, countActiveConditions, formatConditionValue, summarizeSearch,
} from "./searchSummary";

// ── slots ──
export {
  KOKO_PIVOT_SLOTS, KOKO_SLOT_CLASSES, KOKO_STATE_CLASSES, KOKO_TABLE_SLOTS, type KokoPivotSlot, type KokoSlot,
  type KokoSlotState, type KokoTableSlot, slotClass, slotClassName,
} from "./slots";

// ── stickyHeadOffsets ──
export {
  useStickyHeadOffsets,
} from "./stickyHeadOffsets";

// ── tableMemory ──
export {
  createTableMemoryStore, forgetDisplayColumns, reconcileTableMemory, restoreColumnOrder,
  type TableMemory, type TableMemoryStorage, tableMemoryStore, type TableMemoryStore, useTableMemory,
} from "./tableMemory";

// ── useExportFormatters ──
export {
  useExportFormatters,
} from "./useExportFormatters";
