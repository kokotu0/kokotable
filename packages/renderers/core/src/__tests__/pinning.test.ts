// 공통 헤더(여러 열을 덮는 머리)를 고정하면 자기 열 바로 위에 붙는다
import { createTable, getCoreRowModel, type ColumnPinningState } from "@tanstack/react-table";
import { expect, it } from "vitest";
import { columnPinOffset, headerGroupPinOffset } from "kokotable/renderers/core";

type Row = Record<string, number>;
const group = (id: string) => ({ id, columns: ["a", "b"].map(leaf => ({ id: id + leaf, accessorFn: (row: Row) => row[leaf], size: 100 })) });

function heads(columnPinning: ColumnPinningState) {
  const table = createTable<Row>({
    data: [], columns: [group("x"), group("y"), { id: "z", accessorFn: row => row.z, size: 50 }],
    getCoreRowModel: getCoreRowModel(), state: { columnPinning }, onStateChange: () => {}, renderFallbackValue: null,
  });
  table.setOptions(old => ({ ...old, state: { ...table.initialState, columnPinning } }));
  return Object.fromEntries(table.getHeaderGroups()[0]!.headers.map(header => [header.column.id, columnPinOffset(header.column) ?? headerGroupPinOffset(header)]));
}

it("오른쪽에 고정한 그룹은 뒤에 남은 고정 열의 너비만큼만 떨어진다", () => {
  expect(heads({ right: ["xa", "xb"] }).x).toEqual({ side: "right", offset: 0 });
  expect(heads({ right: ["xa", "xb", "z"] }).x).toEqual({ side: "right", offset: 50 });
});

it("왼쪽에 고정한 그룹은 앞에 놓인 고정 열의 너비만큼 떨어진다", () => {
  const { x, y } = heads({ left: ["xa", "xb", "ya", "yb"] });
  expect([x, y]).toEqual([{ side: "left", offset: 0 }, { side: "left", offset: 200 }]);
});
