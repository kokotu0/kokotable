// kokotable — 표를 선언하는 데 쓰는 이름만 낸다: 표 훅(rows · getRows), 피벗 훅, 열 정의, 옵션 · 표 객체 타입, 계약, 확장, 부가 기능.
// 손으로 조립하는 훅 · 필터 엔진 · 소스 어댑터 · 상태 codec 은 `kokotable/engine`(./engine.ts) 에 있다.
// 이름을 더하거나 빼면 `npm run api:surface` 로 공개 이름 목록(tests/api/*.txt)도 같이 고친다.
// 내장 kind 의 id(`"text"` 등)를 `BuiltinFilterKindMap` 에 얹는 module augmentation 이 이 모듈에 있다 —
// 이름은 engine 으로 갔어도 `kokotable` 만 쓰는 앱의 타입에 그 augmentation 이 닿아야 한다.
import "./filters/kinds/index";

// ── 표 만들기 ──
export { useKokoTable } from "./options/useKokoTable";
export { invalidateTables } from "./server/invalidate";
export { conditions, type TableConditions } from "./options/conditions";
export type {
  ApplyMode, CellErrors, GetRows, GetRowsResult, GroupByEntry, GroupRow, KokoTableInstance, KokoTableOptions, SortKey,
  TableEdit, TableFeature, TableFilters, TableFormulaColumns, TableGroup, TableInitial, TableSelectOption,
  TableSettings, TableSource, TableState, TableStatus,
} from "./options/types";
export type {
  TableRememberField, TableRememberOption, TableRowAction, TableRowActions, TableRowActionsColumn, TableRowContext,
  TableRowDetail, TableRowNumbers, TableRowSelect, TableUrlSyncOptions,
} from "./definition/types";

export type { TableMore } from "./pagination/infinite";

// ── 열 ──
export {
  defineColumns, type ColumnType, type KokoColumn, type KokoColumnGroup, type KokoColumnInput, type RelationField,
} from "./columns/defineColumns";
export { cascade, load, type CellProp, type LoadedOptions, type OptionItem } from "./columns/props";
export { customOf, type ColumnCustom } from "./columns/read";
export type { CellRenderProps } from "./columns/cellDecor";
export type { EditSpecInput, SortSpec } from "./columns/ColumnBuilder";
export type { Path, TableColumnDefs } from "./types/column";
export type { FilterOperator, FilterVariant } from "./filters/operators";

// ── 계약 ──
export {
  CONTRACT_VERSION, type FilterStage, type TableRequest, type TableResponse, type TableResponseMeta,
} from "./contract";
export { PAGE_SIZE_ALL } from "./defaults";

// ── 확장 ──
export { defineAggregation, type AggregationDef, type AggregationId } from "./grouping/aggregate";
export { defineFilterKind } from "./filters/kind";
// 앱이 `declare module "kokotable" { interface FilterKindRegistry { … } }` 로 자기 kind 를 얹는 자리
export type { FilterKindRegistry } from "./filters/filterKind";
export {
  defineExportFormatter, extractExportData, extractTableData, toCsv, type ExportFormatterDef,
} from "./addons/exportData";

// ── 부가 기능 ──
export { usePresets } from "./addons/usePresets";
export {
  createLocalStoragePresetStore, createMemoryPresetStore, type PresetStore, type TablePreset,
} from "./addons/presetStore";
export { describeColumns } from "./addons/describeColumns";
export { safeLinkHref } from "./columns/presets/link";

// ── 피벗 ──
export { usePivot, type PivotServerFn, type PivotState, type PivotStep, type UsePivotOptions } from "./server/usePivot";
export { planChart, type PivotChartMark, type PivotChartOptions, type PivotChartPlan } from "./pivot/chart";
export type {
  PivotAggFunc, PivotAxisNode, PivotColumnSpec, PivotDepth, PivotPath, PivotResult, PivotRowNode, PivotSpec, PivotValueSpec,
} from "./pivot/runClientPivot";
export type { PivotShowAs, PivotValueFormat } from "./pivot/runClientPivot";
export type { PivotValueFilter, PivotSort, PivotColumnRef } from "./pivot/runClientPivot";
export { orderPivotColumns, pivotColumnRef, pivotColumnRefs, sanitizePivotAnalysis, withPivotColumnOrder } from "./pivot/analysis";
export { usePagedPivot, type PivotPage, type PivotAction, type PagedPivotOptions } from "./server/usePagedPivot";
