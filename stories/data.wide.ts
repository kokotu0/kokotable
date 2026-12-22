import { defineColumns, type TableColumnDefs, type KokoColumn } from "kokotable";

/**
 * 넓은 표 — 열 가상화 스토리용. `idx` + `name` 뒤에 `c01 … cNN` 숫자 열이 붙는다.
 * 폭은 전부 지정한다(열 가상화는 `column.getSize()` 를 그대로 믿는다).
 */
export type WideRow = { idx: number; name: string } & Record<string, number | string>;

export const WIDE_COLUMN_COUNT = 60;

export function wideKey(index: number): string {
  return `c${String(index + 1).padStart(2, "0")}`;
}

export function makeWideColumns(count = WIDE_COLUMN_COUNT): TableColumnDefs<WideRow> {
  return defineColumns<WideRow>([
    { type: "number", key: "idx", header: "참조번호", size: 90, cell: { chip: true }, filter: false },
    { type: "text", key: "name", header: "품목", size: 140 },
    ...Array.from({ length: count }, (_, i) =>
      ({ type: "number", key: wideKey(i), header: `지표 ${i + 1}`, size: 120 } satisfies KokoColumn<WideRow>)),
  ]);
}

export function makeWideRows(rowCount: number, columnCount = WIDE_COLUMN_COUNT): WideRow[] {
  return Array.from({ length: rowCount }, (_, r) => {
    const row: WideRow = { idx: r + 1, name: `품목 ${r + 1}` };
    for (let c = 0; c < columnCount; c += 1) {
      // 결정적 값 — 행·열 좌표가 그대로 보이게 (r+1)*1000 + (c+1)
      row[wideKey(c)] = (r + 1) * 1000 + (c + 1);
    }
    return row;
  });
}
