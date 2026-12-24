// kokotable/engine — 자기 렌더러나 프리셋 팩을 만드는 사람의 이름.
// 필터 엔진 함수, 연산자 표, 소스 어댑터, 클라이언트 파이프라인(정렬·그룹·집계·피벗), meta 접근자(`xxxOf`),
// 프리셋 팩 세터(`setLink(builder, …)` 등). 표를 쓰는 앱은 `kokotable` 만으로 충분하다.
export {
  contentSource, contentSourceFromTable, filterSourceFromTable, isContentSource, isFilterSource,
  isPaginationSource, isSelectionSource, isSortSource, paginationSource, paginationSourceFromTable,
  selectionSourceFromTable, sortSource, sortSourceFromTable, toContentSource, toFilterSource,
  toPaginationSource, toSelectionSource, toSortSource,
} from "./adapters/sources";
export {
  BOOLEAN_AGG_KEYS, BUILTIN_AGGREGATIONS, ENUM_AGG_KEYS, NUMERIC_AGG_KEYS, SERVER_AGG_KEYS, aggregateRows,
  aggregateValues, aggregationKeysFor, aggregationLabel, aggregationLabels, deriveAggregation,
  isBuiltinAggregation, isServerAggregation, serverAggregationKeys,
} from "./grouping/aggregate";
export {
  type FooterPage, type FooterTotalContext, type FooterTotalFn, footerTotal, pageTotal,
} from "./grouping/footerTotal";
export {
  type FlattenOptions, type GroupOptions, allGroupPaths, flattenGroups, groupDepth, groupRows, pathsToDepth,
} from "./grouping/groupRows";
export {
  FilterValueError, applyColumnFilters,
} from "./columnFilters/applyColumnFilters";
export { applyGlobalFilter, defaultGlobalFilterFields } from "./globalFilter/applyGlobalFilter";
export { applyPagination, paginateRows } from "./pagination/paginateRows";
export { applySorting } from "./sorting/applySorting";
export {
  type ClientQueryOptions, type ClientQueryResult, filterAndSortRows, runClientQuery,
} from "./client/runClientQuery";
export { type RowValueReader, computedAccessorOf, createRowValueReader } from "./client/rowValue";
export { formatByDataType, inferFilterVariant } from "./columns/ColumnBuilder";
export { type CascadeOptionMap, pruneCascadeValues, resolveCascadeOptions } from "./columnFilters/cascade";
export {
  type CellDecorMeta, cellDecorOf, cellText, numberFormatOf,
} from "./columns/cellDecor";
export { type DateFilterMeta, dateFilterModeOf } from "./columns/dateMeta";
export { applyColumnProps } from "./columns/applyProps";
export { type DependentFilterMeta, type DependentFilterSlice, dependentFilterOf } from "./columnFilters/dependentFilter";
export {
  columnKey, columnMetaOf, deriveOperators, inferVariant, mergeOperators, resolveOperatorOptions,
  resolveVariant,
} from "./columnFilters/deriveOperators";
export { type EditMeta, editKindOf, editOf, editOptionsOf } from "./columns/editMeta";
export { expandSorting } from "./sorting/expandSorting";
export { type HeaderMeta, headerMetaOf } from "./columns/headerMeta";
export { type LabelResolver, createLabelResolver, selectOptionLabel } from "./columns/labels";
export { localizeOptions } from "./columns/optionLabels";
export { type OptionsMeta, optionsLoadingOf } from "./columns/options";
export { type CascadeMeta, cascadeLevelsOf } from "./columns/presets/cascade";
export { type AggRenderMeta, aggRenderOf, setAggRender } from "./columns/presets/composite";
export {
  type LinearMeta, linearConfigOf, linearEditorOf, setLinearConfig, setLinearEditor,
} from "./columns/presets/linear";
export { type LinkMeta, linkOf } from "./columns/presets/link";
export {
  RELATION_CONDITION_OPERATORS, RELATION_OPERATORS_BY_TYPE, type RelationMeta, isValuelessConditionOperator,
  newRelationCondition, relationColumnsOf, relationConditionDefaultValue, relationConditionOperators,
  setRelationColumns,
} from "./columns/presets/relation";
export {
  type ColumnAggregation, type ColumnMetaSource, type CoreMeta, aggregationOf, columnDataType,
  columnValueKind, columnVisibility, defaultAggregationsFor, flattenColumnDefs, hasSelectOptions, isColumnGroupDef,
  isFilterHidden, isGroupableColumn, isNeverVisible, selectOptionsOf,
} from "./columns/read";
export { type SortMeta, sortExpandsToOf } from "./sorting/sortMeta";
export {
  BUILTIN_EXPORT_FORMATTERS, DISPLAY_COLUMN_PREFIXES, exportColumnsOf, extractRowValues, formatExportValue,
  formatRowForExport, isDisplayColumn, resolveExportFormatter,
} from "./addons/exportData";
export { reconcileColumnOrder } from "./addons/preset";
export { decodeFilterValues, encodeFilterValues, filterKindMap } from "./filters/codec";
export {
  PERIODS, PERIOD_TOKENS, type ParsedDate, dayAfter, matchDate, matchDateBetween, matchDateSingle,
  matchInPeriod, parseDateValue, resolvePeriod,
} from "./filters/date";
export {
  type DescribeFilterValueOptions, type DescribeOptions, describeFilter, describeFilterValue, describeLinear,
  describeList, describeRange, describeRelation, describeScalar,
} from "./filters/describe";
export {
  filterKindVariant, isFilterKind, isFilterValueEmpty, operatorTable, resolveFilterKind, resolveFilterKindRef,
  serializeFilterValue, wireOperator,
} from "./filters/kind";
export { ENUM_OPERATORS, matchListOperator } from "./filters/kinds/_list";
export { BUILTIN_FILTER_KINDS, BUILTIN_KIND_BY_VARIANT, builtinKindForVariant } from "./filters/kinds/index";
export { matchLinear } from "./filters/linear";
export { matchList, matchListBetween, toListFilterValue } from "./filters/list";
export { matchIsEmpty, matchNumber, matchRange, toNumber } from "./filters/number";
export {
  type DataKind, type MatchContext, isVirtualColumn, matchColumnFilter, resolveDataKind,
} from "./filters/registry";
export { looseEquals, matchRelation } from "./filters/relation";
export {
  MAX_TEXT_LOGIC_TERMS, OP_SYMBOLS, type ParsedTextLogic, TextLogicError, type TextLogicTerm, hasLogicGlyph, matchText,
  matchTextEmpty, matchTextTerm, parseTextLogic, readTextLogic, textLogicError, trimTerm,
} from "./filters/text";
export { AggregationRegistryContext, useAggregationRegistry } from "./grouping/aggregationRegistry";
export { resolveMode } from "./hooks/useTableData";
export {
  AGG_FUNCS_BY_TYPE, PIVOT_SEPARATOR, axisKeyOf, expandPivotSpec, runClientPivot, transposePivot, valueKeyOf,
} from "./pivot/runClientPivot";
export { TRANSFORMS_BY_TYPE, TRANSFORM_LABELS, applyTransform, formatKoreanAmount, isoWeek } from "./pivot/transforms";
export { pivotCellStages } from "./pivot/cellFilter";
export { decodePivotView, encodePivotView, pivotParamKey, type PivotView } from "./pivot/viewUrl";
// 서버 계약 변환 — 보낼 요청 본문 · 서버 피벗 명세 · 서버 피벗 응답 → 교차표
export { toWireRequest, type WireRequestOptions } from "./server/wire";
export { toServerSpec } from "./server/usePivot";
export {
  serverPivotResult, serverPivotResultFromLong,
  type ServerPivotLongOptions, type ServerPivotLongResponse, type ServerPivotOptions, type ServerPivotResponse,
} from "./server/serverPivot";
export { applyPatch, isRegistry, toRegistry } from "./registry";
export { resolveDefinitionMode } from "./definition/types";
export { isPathWithin, pathKey } from "./grouping/grouping";
export {
  BOOLEAN_OPERATORS, DATE_OPERATORS, LINEAR_OPERATORS, LIST_OPERATORS, LIST_VALUE_OPERATORS, NUMBER_OPERATORS,
  OFFERED_OPERATORS, OPERATORS_BY_VARIANT, RELATION_OPERATORS,
  TEXT_OPERATORS, VALUELESS_OPERATORS, isListValueOperator,
  isValuelessOperator, offeredOperators,
} from "./filters/operators";
export { compareValues, isEmptyBound, normalizeSearchText } from "./utils/compare";
export { getValue, isBlank, isUnsetFilterValue } from "./utils/getValue";
/** @internal 화면 키트 · 애드온 전용 — 표 객체(`KokoTableInstance`)에서 안쪽 묶음을 꺼낸다. 문서에 싣지 않는다 */
export { bundleOf, useTableInstance } from "./options/instance";
/** @internal 화면 키트 전용 — JSON 꼴 `KokoTable options={{ endpoint }}` 의 전송. 앱은 `getRows` 에 자기 조회 함수를 준다 */
export { postRequest } from "./server/transport";
export type { TableBundle } from "./definition/types";

// ── 손으로 조립하는 표 · 상태 · 필터 종류 · 열 props 타입 (예전 kokotable 루트에서 옮김) ──
export {
  type AiColumnMeta, type AiColumnType, type AiInnerColumnMeta, extractColumnMeta, type ExtractColumnMetaOptions, toAiColumnType,
} from "./addons/aiColumnMeta";
export {
  type ColumnDescription,
} from "./addons/describeColumns";
export {
  type CsvOptions, escapeSpreadsheetFormula, type ExportAdapter, type ExportColumn, exportFormatters, type ExportFormatters, type ExtractedTableData, type ExtractExportDataSource, type ExtractTableDataOptions, formatValueForExport, type TableExport, useTableExport, type UseTableExportOptions,
} from "./addons/exportData";
export {
  type ApplyPresetHandlers, applyPresetState, type ExtractPresetExtras, extractPresetState, type PresetDensity, type PresetSearchPart, type PresetState, presetToSearchInitial, presetToSearchState, sanitizePivotSpec,
} from "./addons/preset";
export {
  loadDefaultPreset, type LocalStoragePresetStoreOptions, type MemoryPresetStoreOptions, newPresetId, type PresetInput, type PresetScope,
} from "./addons/presetStore";
export {
  type PresetPatch, type Presets, type SavePresetOptions, type UsePresetsOptions,
} from "./addons/usePresets";
export {
  type ColumnFilterEntry, type FilterField, type FilterLayout, type FilterRender, type FilterSpec, type FilterSpecInput,
} from "./columnFilters/filter";
export {
  type FilterVisibility, type VisibilitySpec,
} from "./columns/ColumnBuilder";
export {
  type CellLink, type CellRender, type CellSpec, type CellTooltip, type NumberFormat,
} from "./columns/cellDecor";
export {
  type HeaderDefRef,
} from "./columns/headerMeta";
export {
  DEFAULT_OPTION_LABELS, type OptionLabels,
} from "./columns/optionLabels";
export {
  type CascadeFilterLevel,
} from "./columns/presets/cascade";
export {
  type CompositeComponent,
} from "./columns/presets/composite";
export {
  type LinearEditorMeta, type LinearTargetOption,
} from "./columns/presets/linear";
export {
  type LinkSpec, type SafeLinkHrefOptions,
} from "./columns/presets/link";
export {
  type RelationConditionOperator, type RelationInnerColumn, type RelationInnerOption,
} from "./columns/presets/relation";
export {
  type AggProp, type AlignProp, type BooleanProps, type CascadeItem, type CascadeItems, type CascadeOptions, type ColumnDataKind, type ColumnProps, type CompositeProps, type DateProps, type DisplayProps, type EditProp, type FilterProps, type HeaderProp, type KindFilterProps, type LinearProps, type NumberProps, type OptionList, type Options, type OptionValue, type PassThroughProps, type RelationProps, type SizingProps, type TextProps,
} from "./columns/props";
export {
  type FilterStage,
} from "./contract";
export {
  DEFAULT_GROUP_BATCH_SIZE, DEFAULT_PAGE_SIZE, DEFAULT_TABLE_STALE_TIME, type EditActivate, formatLocaleDate, formatLocaleNumber,
} from "./defaults";
export {
  DEFAULT_DESCRIBE_LABELS,
} from "./filters/describe";
export {
  type AnyFilterKind, type BuiltinFilterKindMap, type CheckedFilterSpec, type FilterClientContext, type FilterDataKind, type FilterDescribeContext, type FilterDescribeLabels, type FilterKind, type FilterKindCodec, type FilterKindDef, type FilterKindId, type FilterKindInput, type FilterKindOperator, type FilterKindRef, type FilterKindRegistry, type FilterKindValue, type FilterOperatorDef, type FilterSpecCommon, type FilterSpecOf, type FilterSpecOfId, type RegisteredFilterSpec, type UnregisteredFilterSpec,
} from "./filters/filterKind";
export {
  createFilterKindStore, type FilterKindPatch, filterKinds, type FilterKindStore, filterSpec,
} from "./filters/kind";
export {
  type EnumFilterValue, type EnumOperator,
} from "./filters/kinds/_list";
export {
  type BooleanFilterValue, booleanKind,
} from "./filters/kinds/boolean";
export {
  CASCADE_PATH_SEPARATOR, cascadeKind, cascadeTreeKind, joinCascadePath, splitCascadePath, splitCascadePaths,
} from "./filters/kinds/cascade";
export {
  type DateBound, type DateFilterValue, dateKind,
} from "./filters/kinds/date";
export {
  enumKind,
} from "./filters/kinds/enum";
export {
  linearKind,
} from "./filters/kinds/linear";
export {
  type NumberBound, type NumberFilterValue, numberKind,
} from "./filters/kinds/number";
export {
  type PeriodFilterValue, periodKind,
} from "./filters/kinds/period";
export {
  expandRelationTrees, relationKind, type RelationKindValue, relationTreeKind, relationTreeLevels, type RelationTreeLevels,
} from "./filters/kinds/relation";
export {
  type TextFilterValue, textKind,
} from "./filters/kinds/text";
export {
  type LinearFilterTerm, type LinearFilterValue, type LinearOperatorName, type LinearQuantityOp,
} from "./filters/linear";
export {
  ALL_FILTER_VALUE, EMPTY_FILTER_VALUE,
} from "./filters/list";
export {
  type BooleanOperator, type DateOperator, type LinearOperator, type ListOperator, type NumberOperator, type PassOperator, type RelationOperator, type TextOperator, type ValuelessOperator,
} from "./filters/operators";
export {
  type RelationCondition, type RelationConditionGroup, type RelationFilterValue, type RelationOperatorName,
} from "./filters/relation";
export {
  type VirtualColumnSpec,
} from "./formulaColumns/types";
export {
  AGG_LABELS, AGG_SHORT_LABELS, type AggFnKey, type AggregateContext, type AggregateResult, type AggregateValues, aggregations, type AggregationSpec, type BuiltinAggFnKey,
} from "./grouping/aggregate";
export {
  CASCADE_GROUPINGS, type CascadeGrouping, cascadeGroupLabels, cascadeGroupLevels, expandCascadeGrouping,
} from "./grouping/cascade";
export {
  type GroupExpansionRequest, type GroupNode, type GroupPathItem, type GroupsResult,
} from "./grouping/contract";
export {
  type ExpandState, type FlatItem, type GroupPath, type GroupTreeNode,
} from "./grouping/grouping";
export {
  applyGroupingTransform, type BucketLabel, DATE_GROUPING_TRANSFORMS, groupingRangeUnit, type GroupingTransform, groupingTransformLabel, groupingTransformName, type GroupingTransforms, groupingTransformsFor, isGroupingTransform, NUMBER_GROUPING_TRANSFORMS,
} from "./grouping/transforms";
export {
  type GroupingResult, useGrouping, type UseGroupingOptions,
} from "./grouping/useGrouping";
export {
  useDataTable,
} from "./hooks/useDataTable";
export {
  useTableData, type UseTableDataOptions,
} from "./hooks/useTableData";
export {
  KokoAppContext, type KokoAppContextValue, type KokoTableAppDefaults,
} from "./options/appDefaults";
export {
  DEFAULT_MAX_PAGE_SIZE,
} from "./pagination/restore";
export {
  type Pagination,
} from "./pagination/types";
export {
  type HavingOperator, type PivotAxisNode, type PivotHaving, type PivotOptions,
} from "./pivot/runClientPivot";
export {
  type ColumnTransform, type TransformedValue,
} from "./pivot/transforms";
export {
  createRegistry, type Registry, type RegistryPatch,
} from "./registry";
export {
  rowContextOf,
} from "./rows/rowId";
export {
  type ColumnSortState, type SortEntry, type SortSource, type ToggleSortOptions,
} from "./sorting/types";
export {
  sanitizeSearchState, type SanitizeSearchStateOptions,
} from "./state/sanitizeSearchState";
export {
  type SearchState, type SearchStatePatch, type TableSearch, type TableSearchOptions,
} from "./state/search";
export {
  type SearchHistory, useSearchHistory, type UseSearchHistoryOptions,
} from "./state/useSearchHistory";
export {
  useTableSearch,
} from "./state/useTableSearch";
export {
  decodeUrlSearchState, DEFAULT_URL_PARAM_KEY, encodeUrlSearchState, readUrlSearchState, type ReadUrlSearchStateOptions, type UrlSync, useUrlSync, type UseUrlSyncOptions,
} from "./state/useUrlSync";
export {
  type AggRenderFn, type AggRenderValues, type CellAlign, type ColumnDataType, type ColumnKey, type ColumnMeta, type ColumnVisibility, type DateFilterMode, type EditCommit, type EditKind, type EditSpec, type OptionLabelKey, type SelectOption, type TableColumnDef, type ValueOfKey,
} from "./types/column";
export {
  type FieldErrors, type RefetchReason, type TableData, type TableDataOptions, type TableMode,
} from "./types/data";
export {
  type ContentSource, type ContentStatus, type FilterSource, type PaginationInfo, type PaginationSource, type SelectionSource,
} from "./types/sources";
export {
  type AnyContentSource, type AnyFilterSource, type AnyPaginationSource, type AnySelectionSource, type AnySortSource, type DataTable, type DataTableOptions,
} from "./types/table";
export {
  formatLocalDate, ISO_DATETIME, toDateOnly,
} from "./utils/dateText";
export type { PivotShowAs, PivotValueFormat } from "./pivot/runClientPivot";
export { pivotMatrix, pivotToCsv, type PivotCsvOptions } from "./addons/pivotCsv";
