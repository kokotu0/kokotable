import type { Row, RowData, Table } from "@tanstack/react-table";
import type { TableRowContext } from "../definition/types";

/** 행 자료의 `id` 칸 — 글자이거나 유한한 숫자일 때만 행 id 로 쓴다 */
export function rowIdField(row: unknown): string | undefined {
  if (!row || typeof row !== "object") return undefined;
  // `id` 가 없으면 `idx` — 백엔드 표의 기본 키 이름이라 `rowId` 를 따로 적지 않아도 된다
  for (const id of [(row as { id?: unknown }).id, (row as { idx?: unknown }).idx]) {
    if (typeof id === "string" && id !== "") return id;
    if (typeof id === "number" && Number.isFinite(id)) return String(id);
  }
  return undefined;
}

/**
 * 앱이 행 id 를 주지 않았을 때의 끝자리 — 자료의 `id` 칸, 없으면 TanStack 기본과 같은 순번(하위 행은 `부모.순번`).
 */
export function idFieldOrIndex<T extends RowData>(row: T, index: number, parent?: Row<T>): string {
  const own = rowIdField(row);
  if (own !== undefined) return own;
  return parent ? `${parent.id}.${index}` : String(index);
}

/** 자료 가운데 `id` 칸이 없는 행이 있나 — 있으면 그 행의 id 는 순번이다 */
export function hasIndexIds(rows: ReadonlyArray<unknown>): boolean {
  return rows.some((row) => rowIdField(row) === undefined);
}

/**
 * 행 id 가 순번인가 — 앱이 준 `rowId` 가 순번을 돌려줘도 가려내게, 다음 자리였다면 id 가 달라지는지 본다.
 * 그런 자리가 없어 앱의 함수가 던지면(`(_, i) => ids[i].id`) 자리를 보는 함수이므로 순번으로 친다.
 */
export function isPositionalRow<T extends RowData>(table: Table<T>, row: Row<T>): boolean {
  const { getRowId } = table.options;
  try {
    return !getRowId || getRowId(row.original, row.index + 1, row.getParentRow()) !== row.id;
  } catch {
    return true;
  }
}

/** TanStack 행 → 정의의 행 콜백이 받는 문맥
 * @param row - 대상 행.
 */
export function rowContextOf<T extends RowData>(row: Row<T>): TableRowContext {
  return {
    id: row.id,
    index: row.index,
    selected: row.getIsSelected(),
    expanded: row.getIsExpanded(),
  };
}
