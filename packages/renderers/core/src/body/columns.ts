import type { Column, Row, RowData, Table } from "@tanstack/react-table";
import { formatLocaleNumber } from "../../../../core/src/defaults";
import { tableLocaleOf } from "../../../../core/src/tableLocale";
import type { GroupCountDisplay, GroupedColumnMode } from "../config";
import { isDisplayColumnId, ROW_ACTIONS_COLUMN_ID } from "../columns/displayColumnIds";

/**
 * 그룹 컬럼 배치 — 렌더 순서만 바꾼다.
 * `reorder`: 왼쪽 고정 → **표시 열** → 그룹 컬럼(grouping 순) → 나머지 → 행 액션 → 오른쪽 고정.
 *   선택 체크박스 등 표시 열은 그룹 열 바로 뒤(행 데이터 바로 앞)에 놓는다.
 * `remove`: 그룹 컬럼 제외.
 * `false`: 선언 순서. `declaredRank`(선언 순서 + `columnOrder`, 그룹핑 무시)를 주면 그 순서로 되돌린다 —
 *   TanStack 은 `grouping` 상태가 있으면 자체 `groupedColumnMode`(기본 `reorder`)로 이미 그룹 컬럼을
 *   앞으로 당겨 놓기 때문에, "그대로" 를 그리려면 되돌려야 한다.
 * 고정 컬럼은 sticky 오프셋(`getStart`)이 TanStack 순서 기준이므로 자리를 옮기지 않는다.
 *
 * @param columns - 표의 열 정의 목록.
 * @param grouping - 그룹을 묶는 열 ID 목록. 앞의 열부터 바깥 그룹이 된다.
 * @param mode - 그룹 기준 열의 배치 방식.
 * @param declaredRank - 정의에 적힌 열 ID별 원래 순위.
 */
export function arrangeGroupedColumns<C extends { id: string; getIsPinned: () => false | "left" | "right" }>(
  columns: C[],
  grouping: readonly string[],
  mode: GroupedColumnMode,
  declaredRank?: ReadonlyMap<string, number>,
): C[] {
  if (grouping.length === 0) return columns;
  const groupSet = new Set(grouping);
  if (!mode && !declaredRank) return columns;
  const left: C[] = [];
  const right: C[] = [];
  const rest: C[] = [];
  // 고정되지 않은 표시 열(#·선택·펼침)은 그룹 컬럼 **바로 뒤**(행 데이터 바로 앞), 행 작업만 맨 뒤다.
  // 그룹 열 칸은 잎 행에서 비어 있어, 체크박스·번호가 그 앞에 있으면 행 데이터와 떨어져 보인다.
  // 자리가 아니라 id 로 가른다: 받는 순서는 TanStack 이 그룹 열을 이미 맨 앞으로 당겨 놓은 것이라,
  // 자리로 가르면 "앞으로 모으기" 에서 #·체크박스가 데이터 열 뒤로 밀린다
  const leadingDisplay: C[] = [];
  const trailingDisplay: C[] = [];
  const byId = new Map<string, C>();
  for (const column of columns) {
    const pinned = column.getIsPinned();
    if (pinned === "left") left.push(column);
    else if (pinned === "right") right.push(column);
    else if (isDisplayColumnId(column.id)) (column.id === ROW_ACTIONS_COLUMN_ID ? trailingDisplay : leadingDisplay).push(column);
    else {
      if (mode === "remove" && groupSet.has(column.id)) continue;
      if (mode && groupSet.has(column.id)) byId.set(column.id, column);
      else rest.push(column);
    }
  }
  if (declaredRank) {
    const rank = (column: C) => declaredRank.get(column.id) ?? Number.MAX_SAFE_INTEGER;
    rest.sort((a, b) => rank(a) - rank(b));
  }
  const groupColumns = grouping.map((id) => byId.get(id)).filter((c): c is C => !!c);
  return [...left, ...groupColumns, ...leadingDisplay, ...rest, ...trailingDisplay, ...right];
}

/**
 * 선언 순서(+ `columnOrder` 상태) 기준 리프 컬럼 순위 — TanStack `_getOrderColumnsFn` 과 같은 규칙에서
 * 그룹핑 재배치만 뺀 것. `getAllFlatColumns()` 는 `orderColumns` 를 거치지 않아 선언 순서가 살아 있다.
 *
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 */
export function declaredLeafRank<T extends RowData>(table: Table<T>): Map<string, number> {
  const leaves = table.getAllFlatColumns().filter((column) => !column.columns || column.columns.length === 0);
  const order = table.getState().columnOrder ?? [];
  let ordered = leaves;
  if (order.length > 0) {
    const remaining = [...leaves];
    const picked: typeof leaves = [];
    for (const id of order) {
      const index = remaining.findIndex((column) => column.id === id);
      if (index > -1) picked.push(remaining.splice(index, 1)[0]!);
    }
    ordered = [...picked, ...remaining];
  }
  return new Map(ordered.map((column, index) => [column.id, index] as const));
}

/**
 * 그룹 줄 건수를 그릴까 — `"multiple"` 은 **정확히 1** 일 때만 뺀다. 서버가 아직 모르는 건수(숫자가 아닌 값)는
 * 지금처럼 그린다 — "모름" 을 "한 건" 으로 읽지 않는다.
 *
 * @param mode - 그룹 줄 건수 표시 방식.
 * @param count - 그룹 노드의 건수.
 */
export function showGroupCount(mode: GroupCountDisplay, count: unknown): boolean {
  if (mode === "never") return false;
  if (mode === "multiple") return count !== 1;
  return true;
}

/**
 * 한 줄 그룹 행(`groupRowLayout: "inline"`)의 집계 값 글자 — 정수는 지역 숫자 꼴, 소수는 둘째 자리, 없으면 "-".
 *
 * @param value - 집계 값.
 * @param locale - 숫자 로캘. 안 주면 앱 기본.
 */
export function formatAggregateValue(value: unknown, locale?: string): string {
  if (value === null || value === undefined) return "-";
  if (typeof value === "number") {
    return Number.isInteger(value) ? formatLocaleNumber(value, undefined, locale) : value.toFixed(2);
  }
  return String(value);
}

/** 이 행이 펼쳐질 수 있는가 — `tableOptions.getRowCanExpand` 가 있으면 그 판단을 따른다
 * @param row - 대상 행.
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 */
export function canExpandRow<T extends RowData>(row: Row<T>, table: Table<T>): boolean {
  if (table.options.enableExpanding === false) return false;
  return table.options.getRowCanExpand ? row.getCanExpand() : true;
}

/**
 * 행 번호 — 페이지 오프셋을 반영한다(`pagination.pageIndex * pageSize + row.index + 1`).
 * `useDataTable` 은 페이지가 잘린 행만 TanStack 에 넣으므로 `row.index` 는 페이지 내 순번이다.
 *
 * @param row - 대상 행.
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 */
export function rowNumberOf<T extends RowData>(row: Row<T>, table: Table<T>): number {
  const pagination = table.getState().pagination;
  const offset =
    pagination && pagination.pageSize > 0 && table.options.manualPagination !== false
      ? pagination.pageIndex * pagination.pageSize
      : 0;
  return offset + row.index + 1;
}

/** 행 번호 글자 — `rowNumberOf` 를 지역 숫자 꼴로 (`1,234`)
 * @param row - 대상 행.
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 */
export function rowNumberText<T extends RowData>(row: Row<T>, table: Table<T>): string {
  return formatLocaleNumber(rowNumberOf(row, table), undefined, tableLocaleOf(table));
}

/** 그룹 컬럼의 표시 이름 — 헤더가 문자열이면 그것, 아니면 id
 * @param column - 대상 열.
 */
export function groupColumnLabel<T extends RowData>(column: Column<T, unknown>): string {
  const header = column.columnDef.header;
  return typeof header === "string" ? header : column.id;
}
