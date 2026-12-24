/**
 * 컬럼의 필터 타입·연산자·선택지·관계 하위 컬럼을 한 번에 읽는다.
 * `extractColumnMeta` 는 AI 계약 모양(type 7종)으로 좁혀 내보내므로, 연산자 목록이나
 * `dataType` 이 필요한 어댑터(변형 종류별 분기, 연산자
 * 라벨 매핑, 통합 컬럼 정렬 펼침 등)는 이쪽을 쓴다.
 */
import type { RowData } from "@tanstack/react-table";
import { columnValueKind, columnVisibility, flattenColumnDefs, isFilterHidden, selectOptionsOf } from "../columns/read";
import type { ColumnDataType, ColumnVisibility, SelectOption, TableColumnDef, TableColumnDefs } from "../types/column";
import type { FilterOperator, FilterVariant } from "../filters/operators";
import { columnKey, deriveOperators, resolveOperatorOptions, resolveVariant } from "../columnFilters/deriveOperators";
import type { RelationField } from "../columns/defineColumns";
import { relationColumnsOf } from "../columns/relation";
import { sortExpandsToOf } from "../sorting/sortMeta";
import { cascadeLevelsOf } from "../columns/cascade";

/** `describeColumns` 가 돌려주는 컬럼 하나의 요약이다 — 필터 종류·연산자·선택지·관계 하위 컬럼을 한 번에 담는다. */
export interface ColumnDescription {
  /** 컬럼 id (= 서버 요청의 필터·정렬 키) */
  id: string;
  /** 열의 문자열 표시 이름. */
  header: string;
  /** koko 필터 UI 종류 (relation/linear/cascade …) */
  variant: FilterVariant;
  /** 열 값의 데이터 타입. */
  dataType?: ColumnDataType;
  /** 이 컬럼이 허용하는 연산자 */
  operators: readonly FilterOperator[];
  /** 컬럼 정의에서 파생된 기본 연산자 */
  defaultOperator: FilterOperator;
  /** 필터 선택지의 값·표시 이름 목록. */
  selectOptions?: SelectOption[];
  /** 관계 필터의 하위 필드 정의. */
  relationColumns?: readonly RelationField[];
  /** 이 열을 정렬할 때 펼칠 실제 정렬 키 목록. */
  sortExpandsTo?: string[];
  /** 계층 필터의 단계별 필드와 연산자. */
  cascadeFilterLevels?: Array<{ key: string; operator: string; operatorOptions: string[] }>;
  /** 필터 UI 에서 빠지는 컬럼인가 (`filter.hidden` 또는 `visibility: "never"`) */
  filterHidden: boolean;
  /** 컬럼 표시 — `"never"` 는 값 보관 전용(표시·토글·AI 컨텍스트 모두 제외 대상) */
  visibility: ColumnVisibility;
}

function headerText<T extends RowData>(column: TableColumnDef<T, any>, fallback: string): string {
  const header = (column as { header?: unknown }).header;
  if (typeof header === "string") return header;
  const label = column.filterLabel;
  return typeof label === "string" ? label : fallback;
}

/**
 * 선언된 컬럼 전부를 요약한다. display 컬럼(`koko-` 접두)은 제외한다.
 * 필터가 숨겨진 컬럼도 포함하되 `filterHidden` 으로 표시한다 — 걸러내는 기준은 호출부가 정한다.
 */
export function describeColumns<T extends RowData>(columns: TableColumnDefs<T>): ColumnDescription[] {
  const defaults = deriveOperators(columns);
  const result: ColumnDescription[] = [];
  for (const column of flattenColumnDefs(columns)) {
    const id = columnKey(column);
    if (!id || id.startsWith("koko-")) continue;
    const operators = resolveOperatorOptions(column);
    const selectOptions = selectOptionsOf(column);
    const relationColumns = relationColumnsOf(column);
    const sortExpandsTo = sortExpandsToOf(column);
    const cascadeFilterLevels = cascadeLevelsOf(column);
    result.push({
      id,
      header: headerText(column, id),
      variant: resolveVariant(column),
      // 선언값 그대로(미선언은 비운다) — 기본 "text" 를 채우면 함께 내보내는 variant 와 어긋날 수 있다
      dataType: column.meta?.dataType === undefined ? undefined : columnValueKind(column),
      operators,
      defaultOperator: defaults[id] ?? operators[0] ?? "fuzzy",
      ...(selectOptions ? { selectOptions } : {}),
      ...(relationColumns ? { relationColumns } : {}),
      ...(sortExpandsTo ? { sortExpandsTo } : {}),
      ...(cascadeFilterLevels ? { cascadeFilterLevels } : {}),
      filterHidden: isFilterHidden(column),
      visibility: columnVisibility(column),
    });
  }
  return result;
}
