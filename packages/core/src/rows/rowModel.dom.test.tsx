import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { getCoreRowModel, type TableFeature } from "@tanstack/react-table";
import { defineColumns } from "../columns/defineColumns";
import { useKokoTable } from "../options/useKokoTable";
import type { KokoTableOptions } from "../options/types";

interface Row { id: number; name: string; qty: number }
const columns = defineColumns<Row>([
  { type: "text", key: "name", header: "품명" },
  { type: "number", key: "qty", header: "수량" },
]);
const make = (count: number): Row[] => Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `품목 ${i + 1}`, qty: i }));

function setup(first: Row[], options: Partial<KokoTableOptions<Row>> = {}) {
  const hook = renderHook(({ rows }) => useKokoTable<Row>({
    key: "reuse", rows, columns, initial: { pageSize: 1000 }, ...options,
  } as KokoTableOptions<Row>), { initialProps: { rows: first } });
  const model = () => hook.result.current.tanstack.getCoreRowModel();
  return { model, table: () => hook.result.current.tanstack, next: (rows: Row[]) => { hook.rerender({ rows }); return model(); } };
}

describe("자료가 바뀔 때 행 객체", () => {
  it("한 행만 바뀌면 그 행만 새로 만든다", () => {
    const rows = make(50);
    const { model, next } = setup(rows);
    const before = model().rows;
    const after = next(rows.map((row, i) => (i === 3 ? { ...row, qty: 99 } : row))).rows;
    expect(after.filter((row, i) => row !== before[i]).map((row) => row.id)).toEqual(["4"]);
    expect(after[3]!.getValue("qty")).toBe(99);
  });

  it("그렸거나 값을 읽은 행은 새로 만든다 — 기록을 제자리에서 고치고 새 배열을 넘겨도 새 값이 나온다", () => {
    const rows = make(5);
    const { model, next } = setup(rows);
    const before = model().rows;
    expect(before[0]!.getValue("qty")).toBe(0);
    before[1]!.getVisibleCells();
    rows[0]!.qty = 70;
    rows[1]!.qty = 71;
    rows[2]!.qty = 72;
    const after = next([...rows]).rows;
    expect(after.map((row, i) => row === before[i])).toEqual([false, false, true, true, true]);
    expect(after.slice(0, 3).map((row) => row.getValue("qty"))).toEqual([70, 71, 72]);
  });

  it("행 밖의 값을 읽는 열도 새 배열이면 다시 계산한다", () => {
    let rate = 2;
    const priced = defineColumns<Row>([{ type: "number", id: "price", header: "금액", value: (row) => row.qty * rate }]);
    const rows = make(3);
    const { model, next } = setup(rows, { columns: priced });
    expect(model().rows.map((row) => row.getValue("price"))).toEqual([0, 2, 4]);
    rate = 10;
    expect(next([...rows]).rows.map((row) => row.getValue("price"))).toEqual([0, 10, 20]);
  });

  it("행이 빠지거나 끼거나 차례가 바뀌어도 TanStack 의 행 모델과 같다", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {}); // 같은 행이 두 번 든 배열은 id 가 겹친다고 알린다
    const rows = make(6);
    const { model, table, next } = setup(rows);
    const shape = (from: ReturnType<typeof model>) => ({
      rows: from.rows.map((row) => [row.id, row.index, row.depth, row.original]),
      flat: from.flatRows.map((row) => row.id),
      byId: Object.entries(from.rowsById).map(([id, row]) => [id, row.index]),
    });
    for (const changed of [rows.slice(1), [rows[5]!, ...rows.slice(0, 5)], [...rows].reverse(), [...rows, rows[0]!], [], rows]) {
      const got = next(changed);
      expect(shape(got)).toEqual(shape(getCoreRowModel<Row>()(table())()));
    }
  });

  it("앱이 넣은 TanStack 기능도 그대로 돈다", () => {
    let cells = 0;
    const counting: TableFeature = { createCell: () => { cells += 1; } };
    const { model } = setup(make(1), { tanstack: { _features: [counting] } });
    model().rows[0]!.getVisibleCells();
    expect(cells).toBe(2);
  });
});
