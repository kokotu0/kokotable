// ── 화면 몸통 ──
export {
  useTableScreen, displayColumnOptionsFrom, displayColumnOptionsOfDefinition, displayColumnsKey,
} from "./tableScreen";
export type {
  UseTableScreenOptions, UseTableScreenReturn, TableScreenContentWiring, DisplayColumnOptions,
} from "./tableScreen";

// ── 레이아웃 · 검색 바 · 필터 접기 ──
export {
  useSearchBar, useCollapsibleFilter, useFilterPanelWidth, resolveToolbarLayout, clampPanelWidth,
  readFilterLayout, writeFilterLayout, TOOLBAR_LABEL_GUTTER,
} from "./layout";
export type {
  UseSearchBarOptions, UseSearchBarReturn, UseCollapsibleFilterOptions, UseCollapsibleFilterReturn,
  UseFilterPanelWidthOptions, UseFilterPanelWidthReturn, ToolbarLayoutInput, ToolbarLayout,
} from "./layout";

// ── 페이지네이션 ──
export { usePagination, pageRangeText, paginationItems } from "./pagination";
export type {
  UsePaginationOptions, UsePaginationReturn, PaginationItemModel, PaginationItemType, PaginationItemsOptions,
  PageSizeOption, PaginationJumpState,
} from "./pagination";

// ── 식 열 다이얼로그 · 섹션 · 카드 ──
export {
  useVirtualColumnDialog, useVirtualColumnSection, useVirtualColumnCard, parseExpressionSegments,
  segmentsToExpression, VIRTUAL_COLUMN_OPERATORS, VIRTUAL_NUMBER_OPERATORS,
} from "../formulaColumns/controls";
export type {
  ExpressionSegment, UseVirtualColumnDialogOptions, UseVirtualColumnDialogReturn, VirtualColumnOperatorItem,
  UseVirtualColumnCardOptions, UseVirtualColumnCardReturn, VirtualColumnCardFilter,
  UseVirtualColumnSectionOptions, UseVirtualColumnSectionReturn, VirtualColumnSectionCard,
} from "../formulaColumns/controls";

// ── 내보내기 ──
export { useExport } from "./export";
export type { ExportFormat, UseExportOptions, UseExportReturn } from "./export";

// ── 프리셋 ──
export { usePresetBar, useSavePresetForm, usePresetNameForm, presetMessages } from "./presets";
export type {
  PresetBarMessages, UsePresetBarOptions, UsePresetBarReturn, PresetChipModel, PresetMenuItemModel,
  UseSavePresetFormOptions, UseSavePresetFormReturn, UsePresetNameFormOptions, UsePresetNameFormReturn,
} from "./presets";

// ── 적용 조건 · 필터 모달 ──
export {
  useFilterStatus, useFilterStatusSummary, filterStatusLabel, useFilterModal, useFilterModalTrigger,
} from "./filterStatus";
export type {
  FilterStatusSearch, UseFilterStatusOptions, UseFilterStatusReturn, FilterModalSearch,
  UseFilterModalOptions, UseFilterModalReturn, UseFilterModalTriggerOptions, UseFilterModalTriggerReturn,
} from "./filterStatus";

// ── 공유 ──
export { useShareDropdown } from "./share";
export type { ShareAction, ShareDropdownMessages, UseShareDropdownOptions, UseShareDropdownReturn } from "./share";
export * from "./options";
