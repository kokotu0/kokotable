import { cellText, formatNumberText, numberFormatOf } from "../columns/cellDecor";
import { columnDataType, type ColumnMetaSource } from "../columns/read";
import { formatLocaleNumber } from "../defaults";
import { numberForFormat } from "../utils/exact";
import type { Registry } from "../registry";
import { aggregations, type AggregationDef, type AggregationId } from "./aggregate";

/** 정수는 천 단위 구분, 소수는 최대 2자리 */
function plainNumber(value: number | string, locale?: string): string {
  if (!Number.isFinite(Number(value))) return String(value);
  return formatLocaleNumber(value, { maximumFractionDigits: 2 }, locale);
}

/** 열의 칸과 같은 표기 — 숫자 열은 통화 · 단위 · 소수 자릿수, 날짜 열은 날짜, 선택지 열은 라벨 */
function columnText(value: unknown, column: ColumnMetaSource, locale?: string): string {
  const dataType = columnDataType(column);
  if (dataType === "date" || dataType === "datetime" || (typeof value !== "number" && dataType !== "number")) {
    return cellText(column, value, undefined, locale);
  }
  // 서버는 소수를 글자("1200.50")로 주기도 한다 — 칸처럼 숫자로 읽고, 숫자가 아니면 받은 글자 그대로
  const num = value === "" ? Number.NaN : numberForFormat(value);
  if (Number.isNaN(num)) return typeof value === "number" ? "" : String(value);
  const format = numberFormatOf(column);
  // 평균은 끝이 길다 — 열이 자릿수나 통화를 정하지 않았으면 2자리까지만
  return format.decimals !== undefined || format.currency
    ? formatNumberText(num, format, locale)
    : `${plainNumber(num, locale)}${format.unit ?? ""}`;
}

/**
 * 집계 값의 글자 — 그룹 줄의 칩 · 한 줄 그룹 · 합계 줄이 모두 이것을 쓴다.
 *
 * 1. 정의에 `format` 이 있으면 그것(내장 `ratio` 는 퍼센트).
 * 2. 결과가 열의 값과 같은 단위인 함수(`inheritFormat` — 합계 · 평균 · 최소 · 최대 …)는 열의 표기를 따른다.
 *    금액 열의 합계는 `₩46,000`, 날짜 열의 최대는 `2026-11-30`.
 * 3. 그 밖(개수 등)은 숫자 규칙 — 정수는 천 단위 구분, 소수는 최대 2자리. 숫자가 아니면 글자 그대로.
 *
 * @param value - 화면에 표시할 집계 결과 값. 없으면 빈 글자.
 * @param fn - 집계 함수 id.
 * @param registry - 집계 레지스트리. 안 주면 앱 전체 기본(`aggregations`).
 * @param locale - 숫자 로캘. 안 주면 앱 기본.
 * @param column - 집계한 열의 정의(`column.columnDef`). 안 주면 열의 표기를 쓰지 않는다.
 */
export function formatAggValue(
  value: unknown, fn?: AggregationId, registry: Registry<AggregationDef> = aggregations, locale?: string,
  column?: ColumnMetaSource,
): string {
  if (value === null || value === undefined) return "";
  const def = fn ? registry.get(fn) : undefined;
  if (def?.format) return def.format(value, locale);
  if (fn === "ratio" && typeof value === "number" && Number.isFinite(value)) {
    return `${formatLocaleNumber(value * 100, { maximumFractionDigits: 1 }, locale)}%`;
  }
  if (column && def?.inheritFormat) return columnText(value, column, locale);
  return typeof value === "number" ? plainNumber(value, locale) : String(value);
}
