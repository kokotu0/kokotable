import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../types/column";
import type { TableRequest } from "../contract";
import type { ClientQueryOptions } from "../client/runClientQuery";
import { columnKey, columnMap } from "../columnFilters/deriveOperators";
import { flattenColumnDefs } from "../columns/read";
import { isReducedId } from "../columns/reduce";
import { isVirtualColumn, resolveDataKind } from "../filters/registry";
import { normalizeSearchText } from "../utils/compare";
import { computedAccessorOf } from "../client/rowValue";
import { isFormulaDisplayColumn } from "../formulaColumns/evaluate";

/**
 * globalFilter 기본 대상 — 선언된 컬럼 중 **텍스트 계열**(`resolveDataKind === "text"`).
 *
 * 서버 자동 탐색이 varchar/text/enum 만 보는 것과 맞춘 것이다. 숫자·날짜·boolean 을
 * 문자열화해 검색하면 `"12"` 가 idx 나 `2024-12-31` 에 걸려 서버와 결과가 갈렸다.
 * 관계·선형 같은 가상 열도 뺀다 (서버는 relationship 을 탐색하지 않는다). 식 열과 목록을 줄인 열(`reduce`)도 서버 자동 탐색에 없어 뺀다.
 */
export function defaultGlobalFilterFields<T extends RowData>(columns: TableColumnDefs<T>): string[] {
  const fields: string[] = [];
  for (const column of flattenColumnDefs(columns)) {
    if (isVirtualColumn(column) || isFormulaDisplayColumn(column)) continue;
    if (resolveDataKind(column) !== "text") continue;
    const key = columnKey(column);
    if (key && !isReducedId(key)) fields.push(key);
  }
  return fields;
}

/**
 * globalFilter 적용 — 백엔드 fuzzy 와 같은 규칙(양쪽 공백 제거 + 소문자 부분일치).
 *
 * @param rows - 처리할 원본 행 목록.
 */
export function applyGlobalFilter<T extends RowData>(
  rows: T[],
  columns: TableColumnDefs<T>,
  request: TableRequest,
  options: ClientQueryOptions<T> = {},
): T[] {
  const needle = normalizeSearchText(String(request.globalFilter ?? ""));
  if (!needle) return rows;

  const fields = options.globalFilterFields ?? defaultGlobalFilterFields(columns);
  if (fields.length === 0) return rows;

  const matches = (value: unknown) => value != null && normalizeSearchText(String(value)).includes(needle);
  const byId = columnMap(columns);
  const tests = fields.map((field) => {
    const computed = computedAccessorOf(byId.get(field));
    // 계산 열의 배열은 셀이 돌려준 값 하나다. 경로로 찾은 배열만 원소별로 본다.
    if (computed) return (row: T) => matches(computed(row));
    const keys = field.split(".");
    return (row: T) => matchesPath(row, keys, matches);
  });

  return rows.filter((row) => tests.some((test) => test(row)));
}

/**
 * 경로의 값들 — 가는 길에 배열(1:N 관계)을 만나면 원소마다 갈라 읽는다. 서버 전역 검색이
 * `items.product.name` 같은 경로를 `items.any(...)` EXISTS 로 접는 것과 같은 뜻(하나라도 맞으면).
 */
function matchesPath(row: unknown, keys: string[], matches: (value: unknown) => boolean): boolean {
  let single = row;
  let branches: unknown[] | undefined;
  for (const key of keys) {
    // 관계를 만나기 전에는 중간 결과를 배열로 감쌀 필요가 없다.
    if (!branches && !Array.isArray(single)) {
      if (single == null) return false;
      single = (single as Record<string, unknown>)[key];
      continue;
    }
    const next: unknown[] = [];
    for (const item of branches ?? [single]) {
      if (item === null || item === undefined) continue;
      // `tags.0` 처럼 번호로 고른 경로는 그 원소 하나 — getValue 와 같은 뜻
      if (Array.isArray(item) && !/^\d+$/.test(key)) {
        for (const element of item) if (element !== null && element !== undefined) next.push((element as Record<string, unknown>)[key]);
      } else {
        next.push((item as Record<string, unknown>)[key]);
      }
    }
    branches = next;
  }
  // 말단 배열은 원소를 먼저 한 겹 펼친 뒤 비교해 값 읽기 순서를 지킨다.
  if (!branches) return Array.isArray(single) ? [single].flat().some(matches) : matches(single);
  return (branches.some(Array.isArray) ? branches.flat() : branches).some(matches);
}
