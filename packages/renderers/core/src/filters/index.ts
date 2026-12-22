// ── 필터 구역 · 필드 공통 ──
export { useFilterArea, resolveFilterGridSize } from "./area";
export type { UseFilterAreaOptions, UseFilterAreaReturn, GridColCount, GridColsConfig, FilterGridSize } from "./area";
export {
  useFilterInput, resolveFilterInputKind, filterInputKindOfVariant, filterFieldName,
} from "./filterInput";
export type { UseFilterInputReturn, FilterInputKind } from "./filterInput";
export { useOperatorMenu } from "./operatorMenu";
export type { UseOperatorMenuOptions, UseOperatorMenuReturn, OperatorMenuItem } from "./operatorMenu";

// ── 요약 필터 ──
export { useCompactFilter, COMPACT_FILTER_VARIANTS, isCompactFilter, summarizeFilterField } from "./compact";
export type { UseCompactFilterReturn } from "./compact";

// ── 입력 종류마다 ──
export {
  rendererTextInputProps, useTextFilter, applyTextLogicShortcuts, insertTextLogicOp, TEXT_LOGIC_SHORTCUTS,
} from "./text";
export type { UseTextFilterReturn, TextLogicOp, TextLogicMenuItem } from "./text";
export {
  useNumberFilter, useNumberListFilter, numberFilterMode, parseNumberText, parseNumberList,
} from "./number";
export type { UseNumberFilterReturn, UseNumberListFilterReturn, NumberFilterMode } from "./number";
export {
  useSelectFilter, useMultiSelectFilter, useFilterOptions, withEmptyOption, hasEmptyFilterValue,
} from "./select";
export type { UseSelectFilterReturn, UseMultiSelectFilterReturn } from "./select";
export { buildTree, collapsePicks, expandPicks, togglePick, useTreeFilter, useTreePicker } from "./tree";
export type { TreeCheckState, TreeNode, UseTreeFilterReturn, UseTreePickerOptions } from "./tree";
export {
  useDateFilter, usePeriodFilter, useDateText, useDateField, usePopoverAnchor,
  toDateString, parseDateString, formatDateDigits, quickRanges, weekdayLabels, periodRange, parsePeriodSelection,
  startOfDay, startOfMonth, addDays, addMonths, sameDay,
} from "./date";
export type {
  UseDateFilterReturn, UsePeriodFilterReturn, UseDateTextOptions, UseDateTextReturn, UseDateFieldReturn,
  UsePopoverAnchorReturn, DateFilterMode, PeriodMode, FilterChoice,
} from "./date";
export { useMonthCalendar, monthGridDays, CALENDAR_YEARS_PER_PAGE } from "./calendar";
export type {
  UseMonthCalendarOptions, UseMonthCalendarReturn, CalendarView, CalendarCell, MonthGridDay, MonthGridOptions,
} from "./calendar";
export { useRangeCalendar, rangePeriodCellState } from "./rangeCalendar";
export type {
  UseRangeCalendarOptions, UseRangeCalendarReturn, RangeUnit, RangeCalendarBlock, RangeDayCell, RangePeriodCell,
  RangeEndChip, RangeNavButton, RangeQuickChip,
} from "./rangeCalendar";
export {
  useRelationFilter, relationValueInput, relationOperatorLabel, describeRelationCondition, committedRelationValue,
} from "./relation";
export type { UseRelationFilterReturn, RelationValueInput } from "./relation";
export {
  useLinearFilter, useLinearTargetPicker, linearTargetLabel, describeLinearTerm, LINEAR_QUANTITY_OPS,
  LINEAR_DEFAULT_TARGET_FK,
} from "./linear";
export type { UseLinearFilterReturn, UseLinearTargetPickerOptions, UseLinearTargetPickerReturn } from "./linear";

// ── 전역 검색 ──
export { useGlobalSearch } from "./globalSearch";
export type { UseGlobalSearchOptions, UseGlobalSearchReturn, GlobalSearchSource } from "./globalSearch";
