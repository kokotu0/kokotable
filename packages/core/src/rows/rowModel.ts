import {
  createRow, getCoreRowModel, getMemoOptions, memo,
  type Row, type RowData, type RowModel, type Table, type TableFeature,
} from "@tanstack/react-table";

/** 칸을 만든 적이 있는 행 — 화면에 그린 행이다 */
const drawn = new WeakSet<object>();

/** 행이 칸을 만들 때 적어 둔다 — `tableOptions._features` 로 넘긴다 */
export const markDrawnRows: TableFeature = {
  createCell: (_cell, _column, row) => { drawn.add(row); },
};

function isEmpty(cache: object | undefined): boolean {
  for (const _ in cache) return false;
  return true;
}

/** 그리지도 값을 읽지도 않은 행인가 — 기억한 값이 없어 새로 만든 행과 다르지 않다 */
function isUntouched(row: Row<any>): boolean {
  return !drawn.has(row) && isEmpty(row._valuesCache) && isEmpty(row._uniqueValuesCache) && isEmpty(row._groupingValuesCache);
}

/**
 * TanStack 의 `getCoreRowModel` 과 같은 답을 내되, 자료가 바뀌어도 기록 · 자리 · id 가 그대로인 행은 앞의 행 객체를 다시 쓴다.
 * 10만 행에서 하나만 바뀌어도 행 객체(하나에 4KB 남짓)를 모두 새로 만들던 것을 막는다.
 *
 * 그렸거나 값을 읽은 행은 늘 새로 만든다 — 앱이 기록을 제자리에서 고치고 새 배열을 넘겨도 화면이 새 값을 그려야 한다.
 * 하위 행이 있는 표(`getSubRows`)는 TanStack 의 것을 그대로 쓴다.
 */
export function getReusedRowModel<T extends RowData>(): (table: Table<T>) => () => RowModel<T> {
  return (table) => {
    const nested = getCoreRowModel<T>()(table);
    let last: Row<T>[] = [];
    const flat = memo(
      () => [table.options.data],
      (data: T[]) => {
        const model: RowModel<T> = { rows: [], flatRows: [], rowsById: {} };
        for (let index = 0; index < data.length; index += 1) {
          const original = data[index]!;
          const id = table._getRowId(original, index);
          const before = last[index];
          const row = before?.original === original && before.id === id && isUntouched(before)
            ? before : createRow(table, id, original, index, 0);
          model.rows.push(row);
          model.flatRows.push(row);
          model.rowsById[row.id] = row;
        }
        last = model.rows;
        return model;
      },
      getMemoOptions(table.options, "debugTable", "getRowModel", () => table._autoResetPageIndex()),
    );
    return () => (table.options.getSubRows ? nested() : flat());
  };
}
