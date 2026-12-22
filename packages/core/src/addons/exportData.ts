/**
 * 내보내기 데이터 계약. XLSX/PDF 변환은 소비 앱이 맡는다.
 *
 * - `extractTableData(table, options)` — TanStack `Table` 기준. 기존과 같은 반환 모양.
 * - `extractExportData({ columns, rows })` — 인스턴스 없이 컬럼 정의 + 행 배열로.
 *   서버 모드에서는 `getPrePaginationRowModel()` 이 현재 페이지뿐이라, 전체를 따로
 *   조회한 뒤 이 오버로드(또는 `options.rows`)로 넘긴다.
 * - `extractRowValues` / `formatValueForExport` — 기존과 같은 규칙.
 * - `toCsv(data)` — RFC 4180 CSV 문자열. `useTableExport(table)` 훅이 셋을 묶는다.
 *   글자 셀·헤더는 기본으로 `escapeSpreadsheetFormula` 를 거친다(수식 주입 방어, `escapeFormulas: false` 로 끈다).
 * - `exportFormatters` — 값 → 문자열 포맷터 레지스트리(설계 문서 4절). dataType 별 내장 세트가 들어 있고,
 *   `when(column)` 이 참인 정의가 먼저, 그다음 `id === dataType`, 없으면 `formatValueForExport` 다.
 *   `toCsv`/`useTableExport` 는 `formatters` 옵션(배열·레지스트리)으로 받는다 — mui `useExportFormatters()` 가 Provider 것을 준다.
 */
import { useCallback, useMemo } from "react";
import { columnValueKind, columnVisibility as columnVisibilityOf, flattenColumnDefs, isNeverVisible } from "../columns/read";
import type { Column, Row, RowData, Table } from "@tanstack/react-table";
import type { ColumnDataType, ColumnMeta, TableColumnDefs } from "../types/column";
import type { DataTable } from "../types/table";
import type { KokoTableInstance } from "../options/types";
import { TABLE_BUNDLE } from "../options/instance";
import { columnKey, columnMetaOf } from "../columnFilters/deriveOperators";
import { getValue } from "../utils/getValue";
import { createRowValueReader } from "../client/rowValue";
import { formatLocaleDate } from "../defaults";
import { tableLocaleOf } from "../tableLocale";
import { formatNumberText, numberFormatOf, valueOptionsOf } from "../columns/cellDecor";
import type { OptionLabels } from "../columns/optionLabels";
import { createRegistry, toRegistry, type Registry } from "../registry";
import { toSelectionSource } from "../adapters/sources";

/** 포맷터가 보는 컬럼 — TanStack 인스턴스·컬럼 정의 어느 쪽에서 왔든 같은 모양 */
export interface ExportColumn {
  /** 내보낼 열의 ID. */
  id: string;
  /** 내보낸 파일의 머리글 문자열. */
  header: string;
  /** 열 값의 데이터 타입. */
  dataType?: ColumnDataType;
  /** 열의 필터·표시·편집 메타데이터. */
  meta?: ColumnMeta;
  /**
   * 선택지 문구("참"·"거짓" 등) — 있으면 정의의 기본 문구 대신 이것. mui `useExportFormatters()` 가 Provider `labels.ui` 를
   * 실어 칸과 같은 문구로 내보낸다(`withOptionLabels`)
   */
  optionLabels?: Partial<OptionLabels>;
  /** 숫자·날짜 로캘(BCP 47) — 없으면 앱 기본. `extractTableData` 는 표의 로캘(Provider `defaults.locale`)을 싣는다 */
  locale?: string;
}

/** 내보내기 대상 머리글·열 키·원본 행과 포맷터용 열 정보. */
export interface ExtractedTableData<T> {
  /** 내보내기 순서대로 나열한 머리글. */
  headers: string[];
  /** 내보내기 순서대로 나열한 열 키. */
  columnKeys: string[];
  /** 내보내기 대상 원본 행. */
  rows: T[];
  /** `columnKeys` 순서의 컬럼 설명 — 포맷터 해석용. 직접 만든 데이터에는 없을 수 있다 */
  columns?: ExportColumn[];
  /**
   * 행에서 열 값을 읽는 함수 — 계산 열(앱이 `accessorFn` 으로 값을 만드는 열)은 그 함수로, 나머지는 경로로 읽는다.
   * 없으면 경로 읽기. `extractRowValues(row, data.columnKeys, data.readValue)` 로 쓴다
   */
  readValue?: (row: unknown, key: string) => unknown;
}

/** `extractTableData` 의 옵션이다 — 내보낼 행(선택 행·원본 행)과 컬럼 범위(보이는 것만·display 제외)를 정한다. */
export interface ExtractTableDataOptions<T extends RowData> {
  /** 선택된 행 — 있으면 이 행들만 내보낸다 (기존 두 번째 인자) */
  selectedRows?: Row<T>[];
  /** 행 모델 대신 쓸 원본 행 — 서버 모드에서 전체 조회 결과를 넘길 때 */
  rows?: T[];
  /**
   * 보이는 컬럼만 (기본 true). false 면 숨김 컬럼도 포함
   * @default true
   */
  visibleOnly?: boolean;
  /**
   * 행 번호·선택·액션 같은 display 컬럼 제외 (기본 true)
   * @default true
   */
  excludeDisplayColumns?: boolean;
  /** 숫자·날짜 로캘 — 미지정이면 표에 실린 로캘(Provider `defaults.locale`), 그것도 없으면 앱 기본 */
  locale?: string;
}

/** 표 객체(`useKokoTable`)면 그 TanStack 표, 아니면 그대로 */
function tanstackOf<T extends RowData>(source: KokoTableInstance<T> | Table<T>): Table<T> {
  return (source as unknown as Record<symbol, unknown>)[TABLE_BUNDLE] !== undefined ? (source as KokoTableInstance<T>).tanstack : source as Table<T>;
}

/** koko 가 합성하는 display 컬럼 id 접두사 */
export const DISPLAY_COLUMN_PREFIXES = ["koko-"] as const;

/**
 * display 컬럼인가 — id 가 `koko-` 로 시작하거나 accessor 가 없는 컬럼.
 * 값이 없으니 내보내기에서 뺀다.
 *
 * @param column - 대상 열.
 */
export function isDisplayColumn<T extends RowData>(column: Column<T, unknown>): boolean {
  if (DISPLAY_COLUMN_PREFIXES.some((prefix) => column.id.startsWith(prefix))) return true;
  return typeof column.accessorFn !== "function";
}

function headerOf(header: unknown, id: string): string {
  return (typeof header === "string" ? header : id) || id;
}

/**
 * TanStack 테이블에서 내보내기용 데이터를 추출한다.
 *
 * 기본: 열은 보이는 leaf 컬럼 중 display 컬럼을 뺀 것, 행은 `options.rows` → `options.selectedRows`(비지 않았으면)
 * → `getPrePaginationRowModel().rows` 순. `useDataTable` 은 지금 쪽 행만 싣으므로 마지막 것은 두 모드 모두 지금 쪽이다.
 *
 * @see demo-site/docs/guides/export.md#파일에-들어가는-값
 *
 * @param source - `useKokoTable` 이 준 표(또는 TanStack 표).
 */
export function extractTableData<T extends RowData>(
  source: KokoTableInstance<T> | Table<T>,
  options: ExtractTableDataOptions<T> = {},
): ExtractedTableData<T> {
  const table = tanstackOf(source);
  const { selectedRows, rows: rowsOverride, visibleOnly = true, excludeDisplayColumns = true } = options;
  const locale = options.locale ?? tableLocaleOf(table);

  const leafColumns = visibleOnly ? table.getVisibleLeafColumns() : table.getAllLeafColumns();
  const columns = excludeDisplayColumns ? leafColumns.filter((c) => !isDisplayColumn(c)) : leafColumns;

  const headers = columns.map((c) => headerOf(c.columnDef.header, c.id));
  const columnKeys = columns.map((c) => c.id);
  const exportColumns: ExportColumn[] = columns.map((c, i) => {
    const meta = columnMetaOf(c.columnDef);
    return { id: c.id, header: headers[i]!, dataType: columnValueKind(c.columnDef), meta, ...(locale ? { locale } : {}) };
  });

  const rows = rowsOverride
    ? rowsOverride
    : selectedRows?.length
      ? selectedRows.map((r) => r.original)
      : table.getPrePaginationRowModel().rows.map((r) => r.original);

  return { headers, columnKeys, rows, columns: exportColumns, readValue: createRowValueReader(columns.map((c) => c.columnDef)) };
}

/** `extractExportData` 에 넘기는 입력이다 — 표 인스턴스 없이 컬럼 정의와 행 배열(선택으로 표시·순서 상태)을 담는다. */
export interface ExtractExportDataSource<T extends RowData> {
  /** 표의 열 정의 목록. */
  columns: TableColumnDefs<T>;
  /** 처리할 원본 행 목록. */
  rows: T[];
  /** `table.getState().columnVisibility` — 주면 false 인 컬럼을 뺀다 */
  columnVisibility?: Record<string, boolean>;
  /** `table.getState().columnOrder` — 주면 이 순서로 정렬(없는 id 는 정의 순서로 뒤에) */
  columnOrder?: string[];
  /** 숫자·날짜 로캘 — 미지정이면 앱 기본 */
  locale?: string;
}

/**
 * 인스턴스 없이 컬럼 정의 + 행 배열로 추출한다.
 *
 * 서버 모드에서 "전체 내보내기"는 별도 조회(예: `pageSize: PAGE_SIZE_ALL`)로 받은
 * 행을 여기에 넘긴다. `visibility: "never"` 컬럼과 키 없는 컬럼은 항상 뺀다.
 *
 * @see demo-site/docs/guides/export.md#파일에-들어가는-값
 */
export function extractExportData<T extends RowData>(
  source: ExtractExportDataSource<T>,
): ExtractedTableData<T> {
  const { columns, rows, columnVisibility, columnOrder, locale } = source;

  const entries: ExportColumn[] = [];
  for (const column of flattenColumnDefs(columns)) {
    const id = columnKey(column);
    if (!id) continue;
    if (isNeverVisible(column)) continue;
    // 그리기만 하는 열(`display`) — 읽을 값이 없다. TanStack 인스턴스 쪽 `isDisplayColumn` 과 같은 규칙
    if (typeof (column as { accessorFn?: unknown }).accessorFn !== "function" && (column as { accessorKey?: unknown }).accessorKey == null) continue;
    if (DISPLAY_COLUMN_PREFIXES.some((prefix) => id.startsWith(prefix))) continue;
    if (columnVisibility && columnVisibility[id] === false) continue;
    if (!columnVisibility && columnVisibilityOf(column) !== "visible") continue;
    entries.push({
      id, header: headerOf((column as { header?: unknown }).header, id),
      dataType: columnValueKind(column), meta: column.meta, ...(locale ? { locale } : {}),
    });
  }

  if (columnOrder?.length) {
    const rank = new Map(columnOrder.map((id, i) => [id, i]));
    entries.sort((a, b) => {
      const ra = rank.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const rb = rank.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });
  }

  return {
    headers: entries.map((e) => e.header),
    columnKeys: entries.map((e) => e.id),
    rows,
    columns: entries,
    readValue: createRowValueReader(columns),
  };
}

/** 행에서 컬럼 키 순서대로 값을 뽑는다 — 점 경로(`item.name`) 지원
 * @param row - 대상 행.
 * @param columnKeys - 값을 읽을 열 키의 순서.
 * @param read - 값을 읽는 함수. 계산 열까지 읽으려면 `ExtractedTableData.readValue` 를 넘긴다. 기본은 경로 읽기.
 */
export function extractRowValues<T>(
  row: T,
  columnKeys: string[],
  read: (row: unknown, key: string) => unknown = getValue,
): unknown[] {
  return columnKeys.map((key) => read(row, key));
}

/** 값을 내보내기용 문자열로 — 포맷터가 없을 때의 기본
 * @param value - 내보내기 문자열로 바꿀 셀 값.
 * @param locale - 날짜 로캘. 안 주면 앱 기본.
 */
export function formatValueForExport(value: unknown, locale?: string): string {
  if (value == null) return "";
  if (value instanceof Date) return formatLocaleDate(value, false, locale);
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

// ─────────────────────────────────────────────────────────────
// 포맷터 레지스트리 — 설계 문서 4절
// ─────────────────────────────────────────────────────────────

/**
 * export 포맷터 정의. `id` 가 dataType 과 같으면 그 타입 컬럼에 쓰이고,
 * `when(column)` 을 주면 타입과 무관하게 조건이 참인 컬럼에 먼저 쓰인다 (등록 순서).
 */
export interface ExportFormatterDef {
  /** 연결할 데이터 타입 또는 사용자 포맷터 ID. */
  id: ColumnDataType | (string & {});
  /** 이 열에 포맷터를 적용할지 판정한다. */
  when?: (column: ExportColumn) => boolean;
  /** 셀 값과 내보내기 열 정보로 문자열을 만든다. */
  format: (value: unknown, column: ExportColumn) => string;
}

/** 정의 헬퍼 — 타입만 고정한다 */
export function defineExportFormatter(def: ExportFormatterDef): ExportFormatterDef {
  return def;
}

/** 배열·레지스트리 어느 쪽으로도 받는다 */
export type ExportFormatters = ExportFormatterDef[] | Registry<ExportFormatterDef>;

const toDate = (value: unknown): Date | undefined => {
  if (value instanceof Date) return value;
  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }
  return undefined;
};

/**
 * 선택지가 있는 열의 라벨 — 칸과 같은 글(배열 값은 쉼표로 이음). 선택지가 없거나 값이 목록에 없으면 `undefined`.
 * 참거짓 열은 `column.optionLabels` 의 문구, 없으면 정의의 "참"·"거짓" 이다.
 */
function optionLabelForExport(value: unknown, column: ExportColumn): string | undefined {
  if (value === null || value === undefined) return undefined;
  const options = valueOptionsOf(column, column.optionLabels);
  if (!options || options.length === 0) return undefined;
  const labelOf = (item: unknown) => options.find((option) => option.value === String(item))?.label;
  if (Array.isArray(value)) {
    const labels = value.map((item) => labelOf(item));
    return labels.some((label) => label !== undefined)
      ? value.map((item, i) => labels[i] ?? formatValueForExport(item, column.locale)).join(", ")
      : undefined;
  }
  return labelOf(value);
}

/** 라벨이 있으면 라벨, 없으면 기존 규칙 */
const labelOrValue = (value: unknown, column: ExportColumn): string =>
  optionLabelForExport(value, column) ?? formatValueForExport(value, column.locale);

/**
 * 내장 포맷터 — dataType별 기본 문자열 변환.
 * 선택지가 있는 열은 칸과 같은 **라벨**을 쓴다(셀 정의: 내보내기가 라벨을 씀). 그 밖의 값은 다음과 같이 문자열로 바꾼다:
 * 문자열 날짜는 그대로, `Date` 객체만 앱 로캘(`<KokoProvider defaults={{ locale }}>`, 기본 ko-KR)로. `select` 는 `enum` 별칭.
 */
export const BUILTIN_EXPORT_FORMATTERS: readonly ExportFormatterDef[] = [
  defineExportFormatter({ id: "text", format: labelOrValue }),
  defineExportFormatter({
    id: "number",
    // 통화·단위를 준 열은 칸과 같은 글자(₩1,000 · 1,000개). 소수 자릿수만 준 열은 스프레드시트가 숫자로 읽게 날값 그대로
    format: (value, column) => {
      const label = optionLabelForExport(value, column);
      if (label !== undefined) return label;
      const format = numberFormatOf(column);
      return format.currency || format.unit ? formatNumberText(value, format, column.locale) : formatValueForExport(value, column.locale);
    },
  }),
  defineExportFormatter({
    id: "date",
    format: (value, column) => (value instanceof Date ? formatLocaleDate(value, false, column.locale) : formatValueForExport(value, column.locale)),
  }),
  defineExportFormatter({
    id: "datetime",
    format: (value, column) => (value instanceof Date ? formatLocaleDate(value, true, column.locale) : formatValueForExport(value, column.locale)),
  }),
  defineExportFormatter({ id: "boolean", format: labelOrValue }),
  defineExportFormatter({ id: "enum", format: labelOrValue }),
  defineExportFormatter({ id: "select", format: labelOrValue }),
];

/**
 * 전역 기본 레지스트리. `exportFormatters.register(def)` 로 앱 전체에 추가하고,
 * 화면 단위는 `exportFormatters.with({ add })` 나 mui `KokoProvider exportFormatters` 로.
 */
export const exportFormatters: Registry<ExportFormatterDef> = createRegistry([...BUILTIN_EXPORT_FORMATTERS]);

/**
 * 컬럼에 쓸 포맷터. `when` 이 참인 정의(등록 순서) → `id === dataType` → 없음(`undefined`).
 * `id` 가 dataType 과 같아도 `when` 이 있으면 조건으로만 판단한다.
 */
export function resolveExportFormatter(
  column: ExportColumn,
  registry: Registry<ExportFormatterDef> = exportFormatters,
): ExportFormatterDef | undefined {
  const defs = registry.list();
  for (const def of defs) if (def.when && def.when(column)) return def;
  if (column.dataType) {
    const byType = defs.find((def) => def.id === column.dataType && !def.when);
    if (byType) return byType;
  }
  return undefined;
}

/**
 * 포맷터마다 받는 컬럼에 선택지 문구를 실어 주는 레지스트리 — 내보내기는 Provider 밖이라 정의의 기본 문구("참"·"거짓")를
 * 쓰는데, 렌더러 패키지가 자기 문구 꾸러미를 이것으로 넘긴다. 바탕 레지스트리를 그때그때 읽으므로 뒤에 `register` 한 것도 보인다.
 */
export function withOptionLabels(
  registry: Registry<ExportFormatterDef>,
  labels: Partial<OptionLabels> | undefined,
): Registry<ExportFormatterDef> {
  if (!labels) return registry;
  const wrapped = new WeakMap<ExportFormatterDef, ExportFormatterDef>();
  const columns = new WeakMap<ExportColumn, ExportColumn>();
  const labeled = (column: ExportColumn): ExportColumn => {
    if (column.optionLabels) return column;
    let next = columns.get(column);
    if (!next) columns.set(column, (next = { ...column, optionLabels: labels }));
    return next;
  };
  const wrap = (def: ExportFormatterDef): ExportFormatterDef => {
    let next = wrapped.get(def);
    if (!next) wrapped.set(def, (next = { ...def, format: (value, column) => def.format(value, labeled(column)) }));
    return next;
  };
  return {
    register: (def) => registry.register(def),
    unregister: (id) => registry.unregister(id),
    get: (id) => {
      const def = registry.get(id);
      return def && wrap(def);
    },
    has: (id) => registry.has(id),
    list: () => registry.list().map(wrap),
    with: (overrides) => withOptionLabels(registry.with(overrides), labels),
  };
}

/** 값 하나를 포맷한다 — 포맷터가 없으면 `formatValueForExport`
 * @param value - 열별 포맷터로 변환할 셀 값.
 */
export function formatExportValue(
  value: unknown,
  column: ExportColumn,
  registry: Registry<ExportFormatterDef> = exportFormatters,
): string {
  const def = resolveExportFormatter(column, registry);
  return def ? def.format(value, column) : formatValueForExport(value, column.locale);
}

/** `data.columns` 가 없으면 키만 있는 컬럼으로 (dataType 없음 → 기본 규칙) */
export function exportColumnsOf<T>(data: ExtractedTableData<T>): ExportColumn[] {
  if (data.columns && data.columns.length === data.columnKeys.length) return data.columns;
  return data.columnKeys.map((id, i) => ({ id, header: data.headers[i] ?? id }));
}

/** 행 하나를 컬럼 순서의 문자열 배열로 — XLSX/PDF 어댑터가 셀 값을 만들 때 쓴다
 * @param row - 대상 행.
 */
export function formatRowForExport<T>(
  row: T,
  data: ExtractedTableData<T>,
  formatters?: ExportFormatters,
): string[] {
  const registry = formatters ? toRegistry(formatters, [...BUILTIN_EXPORT_FORMATTERS]) : exportFormatters;
  const columns = exportColumnsOf(data);
  return extractRowValues(row, data.columnKeys, data.readValue).map((value, i) => formatExportValue(value, columns[i]!, registry));
}

// ─────────────────────────────────────────────────────────────
// CSV — 라이브러리 없이
// ─────────────────────────────────────────────────────────────

/** `toCsv` 의 옵션이다 — 구분자·따옴표·헤더·BOM·줄바꿈·값 포맷터·수식 주입 방어를 정한다. */
export interface CsvOptions {
  /**
   * 구분자 (기본 `,`)
   * @default ","
   */
  fieldSeparator?: string;
  /**
   * 모든 필드를 따옴표로 감싼다 (기본 true)
   * @default true
   */
  quoteStrings?: boolean;
  /**
   * 헤더 행 포함 (기본 true)
   * @default true
   */
  showColumnHeaders?: boolean;
  /**
   * UTF-8 BOM 접두 — Excel 이 한글을 바로 읽게 (기본 true)
   * @default true
   */
  bom?: boolean;
  /**
   * 줄바꿈 (기본 `\r\n`)
   * @default "\r\n"
   */
  lineEnding?: string;
  /**
   * 값 포맷터 — 주면 `formatters` 보다 우선한다 (기본은 포맷터 레지스트리 → `formatValueForExport`)
   * @default 포맷터 레지스트리 → formatValueForExport
   */
  format?: (value: unknown, columnKey: string) => string;
  /**
   * 포맷터 레지스트리 또는 정의 배열(내장 세트 위에 add). 미지정 시 전역 `exportFormatters`
   * @default exportFormatters
   */
  formatters?: ExportFormatters;
  /**
   * 수식 주입 방어 (기본 true) — 글자 셀·헤더가 `=` `+` `-` `@` 탭·CR 로 시작하면 앞에 `'` 를 붙인다
   * (`escapeSpreadsheetFormula`). 숫자 값과 숫자처럼 생긴 글자(`-1,234.5`)는 건드리지 않는다.
   * 서버 데이터(거래처명·메모 등)에 `=HYPERLINK(…)`·`=cmd|…` 가 들어 있어도 Excel 이 실행하지 않게 한다.
   * @default true
   */
  escapeFormulas?: boolean;
  /** 숫자·날짜 로캘 — 주면 `data.columns` 에 실린 로캘보다 우선한다. 미지정이면 그 로캘, 없으면 앱 기본 */
  locale?: string;
}

/** 스프레드시트가 수식으로 읽기 시작하는 첫 글자 — `=` `+` `-` `@` 와 탭·CR (OWASP CSV Injection) */
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;
/** 숫자처럼 생긴 글자 — `-1,234.5` · `+3` · `-12%` · `-1e-3`. 수식이 될 수 없으므로 그대로 둔다 */
const NUMERIC_TEXT = /^[+-]?(?:\d[\d,]*(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?%?$/;

/**
 * CSV·스프레드시트 수식 주입 방어 — 글자가 `=` `+` `-` `@` 탭·CR 로 시작하면 앞에 `'` 를 붙여
 * Excel·LibreOffice·Google Sheets 가 수식(`=HYPERLINK(…)`, DDE `=cmd|' /C calc'!A0`)으로 실행하지 않게 한다.
 * 숫자처럼 생긴 글자(`-1,234`·`+3.5`·`-12%`)와 부호 한 글자(`-`·`+`)는 수식이 될 수 없어 그대로 둔다.
 *
 * `toCsv` 는 기본으로 거친다(`escapeFormulas: false` 로 끈다). XLSX 라이브러리(exceljs·SheetJS)는 문자열을
 * 글자 셀로 쓰므로 `formatRow` 결과를 그대로 넣어도 수식이 되지 않지만, 어댑터가 CSV·TSV 를 직접 만들거나
 * 셀 타입을 추측하게 하면 이것을 거친다.
 *
 * @param text - 스프레드시트 수식으로 실행되지 않게 보호할 셀 문자열.
 */
export function escapeSpreadsheetFormula(text: string): string {
  if (typeof text !== "string" || !FORMULA_TRIGGER.test(text)) return text;
  if (text === "-" || text === "+" || NUMERIC_TEXT.test(text)) return text;
  return `'${text}`;
}

function csvField(text: string, separator: string, quoteAll: boolean): string {
  const needsQuote = quoteAll || text.includes(separator) || /["\r\n]/.test(text);
  return needsQuote ? `"${text.replace(/"/g, '""')}"` : text;
}

/** `ExtractedTableData` → CSV 문자열 */
export function toCsv<T>(data: ExtractedTableData<T>, options: CsvOptions = {}): string {
  const {
    fieldSeparator = ",",
    quoteStrings = true,
    showColumnHeaders = true,
    bom = true,
    lineEnding = "\r\n",
    format,
    formatters,
    escapeFormulas = true,
    locale,
  } = options;

  const registry = formatters ? toRegistry(formatters, [...BUILTIN_EXPORT_FORMATTERS]) : exportFormatters;
  const columns = locale ? exportColumnsOf(data).map((column) => ({ ...column, locale })) : exportColumnsOf(data);
  const formatCell = format
    ? (value: unknown, i: number) => format(value, data.columnKeys[i]!)
    : (value: unknown, i: number) => formatExportValue(value, columns[i]!, registry);
  const escape = escapeFormulas ? escapeSpreadsheetFormula : (text: string) => text;

  const lines: string[] = [];
  if (showColumnHeaders) {
    // 헤더도 사용자 입력일 수 있다 — 식 열 이름 등
    lines.push(data.headers.map((h) => csvField(escape(h), fieldSeparator, quoteStrings)).join(fieldSeparator));
  }
  for (const row of data.rows) {
    const values = extractRowValues(row, data.columnKeys, data.readValue);
    lines.push(
      values
        .map((v, i) => {
          const text = formatCell(v, i);
          // 숫자 값은 수식이 될 수 없다 — 포맷터가 `-1,000원` 처럼 찍어도 그대로 둔다
          const numeric = typeof v === "number" || typeof v === "bigint";
          return csvField(numeric ? text : escape(text), fieldSeparator, quoteStrings);
        })
        .join(fieldSeparator),
    );
  }
  return (bom ? "\uFEFF" : "") + lines.join(lineEnding);
}

// ─────────────────────────────────────────────────────────────
// 어댑터 인터페이스 — XLSX/PDF/print 는 소비 앱이 구현한다
// ─────────────────────────────────────────────────────────────

/**
 * XLSX·PDF·인쇄 내보내기를 앱이 직접 구현해 넘기는 어댑터다 — koko 는 변환 라이브러리를 들고 있지 않다.
 * `useTableExport(table, adapter)` 로 넘기면 `exp.adapter` 로 그대로 돌려받는다. 필요한 것만 채운다.
 */
export interface ExportAdapter<T> {
  /** exceljs 등으로 워크북을 만들어 저장/반환 */
  toXlsx?: (data: ExtractedTableData<T>, options?: Record<string, unknown>) => Promise<unknown>;
  /** jspdf 등 */
  toPdf?: (data: ExtractedTableData<T>, options?: Record<string, unknown>) => Promise<unknown>;
  /** 새 창 인쇄 */
  print?: (data: ExtractedTableData<T>, options?: Record<string, unknown>) => void | Promise<void>;
}

/** `useTableExport` 가 돌려주는 내보내기 도구 묶음이다 — 데이터 추출·CSV 만들기·행 포맷·어댑터를 표에 묶어 준다. */
export interface TableExport<T extends RowData> {
  /** 행·컬럼 추출 — 기본은 보이는 컬럼 + 현재 행 모델 */
  getData: (options?: ExtractTableDataOptions<T>) => ExtractedTableData<T>;
  /** 선택된 행만 — 다른 쪽에서 고른 행까지(선택 바의 수와 같은 행). 고른 행이 없으면 `getData()` 와 같다 */
  getSelectedData: (options?: Omit<ExtractTableDataOptions<T>, "selectedRows">) => ExtractedTableData<T>;
  /** CSV 문자열. `data` 미지정이면 `getData()`. 훅의 `formatters` 가 기본으로 들어간다 */
  toCsv: (data?: ExtractedTableData<T>, options?: CsvOptions) => string;
  /** 행 하나를 문자열 배열로 — 훅의 `formatters` 로 포맷한다 (XLSX/PDF 어댑터용) */
  formatRow: (row: T, data: ExtractedTableData<T>) => string[];
  /** 주입된 어댑터 (없으면 빈 객체) */
  adapter: ExportAdapter<T>;
  /** 이 훅이 쓰는 포맷터 레지스트리 */
  formatters: Registry<ExportFormatterDef>;
}

/** `useTableExport` 의 세 번째 인자다 — 값 포맷터를 바꿀 때 쓴다(없으면 전역 `exportFormatters`). */
export interface UseTableExportOptions {
  /** 포맷터 레지스트리 또는 정의 배열. mui 는 `useExportFormatters()` 결과를 넣는다 */
  formatters?: ExportFormatters;
}

/**
 * 내보내기 훅 — 계약을 테이블 인스턴스에 묶어 준다.
 *
 * ```ts
 * const exp = useTableExport(table, { toXlsx: (d) => import("./xlsx").then(m => m.write(d)) });
 * download("a.csv", exp.toCsv());
 * exp.adapter.toXlsx?.(exp.getSelectedData());
 * ```
 *
 * @param source - `useKokoTable` 이 준 표(또는 TanStack 표).
 */
export function useTableExport<T extends RowData>(
  source: KokoTableInstance<T> | Table<T> | DataTable<T>,
  adapter: ExportAdapter<T> = {},
  options: UseTableExportOptions = {},
): TableExport<T> {
  // 표 객체는 렌더마다 새것이다 — 고정된 TanStack 표를 의존성으로 쓴다
  const table = tanstackOf(source);
  const { formatters: given } = options;
  const formatters = useMemo(
    () => (given ? toRegistry(given, [...BUILTIN_EXPORT_FORMATTERS]) : exportFormatters),
    [given],
  );
  const getData = useCallback(
    (options?: ExtractTableDataOptions<T>) => extractTableData(table, options),
    [table],
  );
  const getSelectedData = useCallback(
    (options?: Omit<ExtractTableDataOptions<T>, "selectedRows">) => {
      // 지금 쪽의 행 모델만 보면 다른 쪽에서 고른 행이 빠진다 — 선택 바와 같은 기억을 쓴다
      const selected = toSelectionSource(table).getSelectedRows();
      return extractTableData(table, selected.length ? { rows: selected, ...options } : { ...options });
    },
    [table],
  );
  const csv = useCallback(
    (data?: ExtractedTableData<T>, csvOptions?: CsvOptions) =>
      toCsv(data ?? getData(), { formatters, ...csvOptions }),
    [getData, formatters],
  );
  const formatRow = useCallback(
    (row: T, data: ExtractedTableData<T>) => formatRowForExport(row, data, formatters),
    [formatters],
  );
  return useMemo(
    () => ({ getData, getSelectedData, toCsv: csv, formatRow, adapter, formatters }),
    [getData, getSelectedData, csv, formatRow, adapter, formatters],
  );
}
