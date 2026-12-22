/**
 * AI 검색 연동용 컬럼 메타 계약.
 * `extractColumnMeta(table.options.columns)` 로 컬럼 정의에서 검색 가능한 열과 선택지를 추출한다.
 */
import type { RowData } from "@tanstack/react-table";
import { columnDataType, flattenColumnDefs, isFilterHidden, isNeverVisible, selectOptionsOf } from "../columns/read";
import type { SelectOption, TableColumnDef, TableColumnDefs } from "../types/column";
import { columnKey, resolveVariant } from "../columnFilters/deriveOperators";
import { relationColumnsOf } from "../columns/presets/relation";
import { cascadeLevelsOf } from "../columns/presets/cascade";
import { ALL_FILTER_VALUE, EMPTY_FILTER_VALUE } from "../filters/list";

// ─────────────────────────────────────────────────────────────
// AI 계약 타입
// ─────────────────────────────────────────────────────────────

/** AI 검색 계약의 컬럼 타입이다 — 컬럼의 `filter.variant`(없으면 dataType)에서 `toAiColumnType` 이 고른다. */
export type AiColumnType =
  | "text" | "number" | "date" | "select" | "multiSelect" | "boolean" | "relation";

/** 관계(1:N) 컬럼 안쪽 필드 — 구성품·주문상세처럼 자식 행을 가진 컬럼용 */
export interface AiInnerColumnMeta {
  /** 관계 데이터 안의 필드 키. */
  key: string;
  /** 하위 필드의 표시 이름. */
  header: string;
  /** 하위 필드의 값 타입. */
  type: "text" | "number" | "date";
}

/** AI 에 전달할 컬럼 메타데이터 */
export interface AiColumnMeta {
  /** 검색 조건에서 사용할 열 키. */
  key: string;
  /** 열의 표시 이름. */
  header: string;
  /** AI에 제공할 열 타입. */
  type: AiColumnType;
  /** 선택 가능한 값과 표시 이름 목록. */
  options?: Array<{ value: string; label: string }>;
  /** relation 타입일 때의 하위 컬럼 — groups 조건의 column 으로 쓸 수 있는 것들 */
  inner?: AiInnerColumnMeta[];
}

/** `extractColumnMeta` 의 옵션이다 — 선택지에서 센티널 값을 뺄지 정한다. */
export interface ExtractColumnMetaOptions {
  /**
   * "전체"(`_ALL_SELECTED`) / "(비어있음)"(`EMPTY`) 센티널을 옵션에서 뺀다.
   * 기본 false.
   */
  stripSentinels?: boolean;
}

// ─────────────────────────────────────────────────────────────
// koko 컬럼 → AI 계약
// ─────────────────────────────────────────────────────────────

/**
 * 값을 가진 데이터 컬럼인가.
 *
 * 기존 함수는 `accessorKey` 유무로 display 컬럼을 걸렀다. koko 는 `id` + `accessorFn`
 * 이므로 접근자가 하나라도 있으면 데이터 컬럼이고, 접근자가 없어도 필터/타입 선언이
 * 있으면(필터 전용 컬럼) 데이터 컬럼으로 본다. `koko-` 접두 id 는 합성 display 컬럼.
 */
export function isDataColumnDef<T extends RowData>(column: TableColumnDef<T, any>, key: string): boolean {
  if (key.startsWith("koko-")) return false;
  const withAccessor = column as { accessorFn?: unknown; accessorKey?: unknown };
  if (typeof withAccessor.accessorFn === "function" || withAccessor.accessorKey != null) return true;
  // "선언됐는가" 가 기준이라 기본값을 채우는 `columnDataType` 은 쓰지 않는다
  return column.filter !== undefined || column.meta?.dataType !== undefined;
}

function headerText<T extends RowData>(column: TableColumnDef<T, any>, fallback: string): string {
  const header = (column as { header?: unknown }).header;
  return typeof header === "string" ? header : fallback;
}

/** meta.selectOptions → AI 용 {value,label} */
function toAiOptions(
  options: SelectOption[] | undefined,
  stripSentinels: boolean,
): AiColumnMeta["options"] {
  if (!Array.isArray(options)) return undefined;
  const list = stripSentinels
    ? options.filter((o) => o.value !== ALL_FILTER_VALUE && o.value !== EMPTY_FILTER_VALUE)
    : options;
  return list.map((o) => ({ value: String(o.value), label: o.label ?? String(o.value) }));
}

/** true/false 두 개짜리 선택지는 boolean 으로 본다 */
function isBooleanOptions(options: SelectOption[] | undefined): boolean {
  if (!Array.isArray(options)) return false;
  const values = options
    .map((o) => String(o.value))
    .filter((v) => v !== ALL_FILTER_VALUE && v !== EMPTY_FILTER_VALUE);
  return values.length === 2 && values.includes("true") && values.includes("false");
}

/** `filter.variant`(없으면 dataType 유추) → AI 계약 타입 */
export function toAiColumnType<T extends RowData>(column: TableColumnDef<T, any>): AiColumnType {
  if (relationColumnsOf(column)?.length) return "relation";
  const variant = resolveVariant(column);
  const dataType = columnDataType(column);
  switch (variant) {
    case "number": return "number";
    case "date":
    case "datetime": return "date";
    case "boolean": return "boolean";
    case "multiSelect": return "multiSelect";
    case "select":
      if (dataType === "boolean" || isBooleanOptions(selectOptionsOf(column))) {
        return "boolean";
      }
      return "select";
    case "relation": return "relation";
    default:
      // text / linear / custom — 자유 텍스트로 취급
      return dataType === "number" ? "number"
        : dataType === "date" || dataType === "datetime" ? "date"
        : dataType === "boolean" ? "boolean"
        : "text";
  }
}

function innerType(type: string | undefined): AiInnerColumnMeta["type"] {
  return type === "number" ? "number" : type === "date" || type === "datetime" ? "date" : "text";
}

/**
 * koko 컬럼 정의에서 AI 용 메타데이터를 추출한다.
 *
 * 다음 규칙으로 추출한다:
 * - 키가 없는 컬럼(display 등)은 건너뛴다
 * - `visibility: "never"` 는 값 보관 전용이라 AI 컨텍스트에 올리지 않는다
 * - 통합 cascade 는 가상 열 대신 `cascadeFilterLevels` 의 실제 레벨 키를 올린다
 *   (연산자가 equals/notEquals 면 select, 아니면 multiSelect)
 * - `relationColumnsOf(column)` 이 있으면 relation + inner
 * - 그 외는 `filter.variant`/`meta.dataType` 으로 타입, select/multiSelect 는 옵션 동봉
 */
export function extractColumnMeta<T extends RowData>(
  columns: TableColumnDefs<T>,
  options: ExtractColumnMetaOptions = {},
): AiColumnMeta[] {
  const stripSentinels = options.stripSentinels ?? false;
  const result: AiColumnMeta[] = [];

  // 다단 헤더의 그룹 안 컬럼도 AI 컨텍스트에 올린다
  for (const column of flattenColumnDefs(columns)) {
    const key = columnKey(column);
    if (!key || !isDataColumnDef(column, key)) continue;
    // never 라도 필터가 남아 있으면(setVisibility({ column: "never", filter: "visible" })) AI 가 조건을 걸 수 있다 — 필터도 없는 never 만 뺀다
    if (isNeverVisible(column) && isFilterHidden(column)) continue;

    const cascadeLevels = cascadeLevelsOf(column);
    if (cascadeLevels?.length) {
      const header = (column as { header?: unknown }).header;
      for (const level of cascadeLevels) {
        result.push({
          key: level.key,
          header: typeof header === "string" ? `${header}:${level.key}` : level.key,
          type: level.operator === "equals" || level.operator === "notEquals" ? "select" : "multiSelect",
        });
      }
      continue;
    }

    const header = headerText(column, key);

    const relationColumns = relationColumnsOf(column);
    if (relationColumns?.length) {
      const inner: AiInnerColumnMeta[] = relationColumns.map((c) => ({
        key: c.key,
        header: c.label,
        type: innerType(c.type),
      }));
      result.push({ key, header, type: "relation", inner });
      continue;
    }

    const type = toAiColumnType(column);
    const aiOptions = type === "select" || type === "multiSelect"
      ? toAiOptions(selectOptionsOf(column), stripSentinels)
      : undefined;

    result.push({ key, header, type, options: aiOptions });
  }

  return result;
}
