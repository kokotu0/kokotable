import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { getCoreRowModel, type RowSelectionState, type TableFeature } from "@tanstack/react-table";
import type * as TanStack from "@tanstack/react-table";
import { selectionSourceFromTable } from "../adapters/sources";
import { defineColumns } from "../columns/defineColumns";
import { useKokoTable } from "../options/useKokoTable";
import { toggleAllRows } from "./rowModel";
import type { KokoTableOptions } from "../options/types";

const made = vi.hoisted((): string[] => []);
vi.mock("@tanstack/react-table", async (original) => {
  const real = await original<typeof TanStack>();
  const createRow: typeof real.createRow = (...given) => { made.push(given[1]); return real.createRow(...given); };
  return { ...real, createRow };
});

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
  return { model, selection: () => hook.result.current.selection, table: () => hook.result.current.tanstack, next: (rows: Row[]) => { hook.rerender({ rows }); return model(); } };
}

/** 만든 행 객체를 센다 */
function counted(rows: Row[], options: Partial<KokoTableOptions<Row>> = {}) {
  made.length = 0;
  const at = setup(rows, { select: true, ...options });
  return { ...at, take: () => made.splice(0) };
}

describe("행 객체는 읽을 때 만든다", () => {
  it("표를 열거나 자료를 바꿔도 읽은 행만 만들고, 한 번 만든 것은 그대로 준다", () => {
    const { model, next, take } = counted(make(1000));
    expect(model().rows.length).toBe(1000);
    expect(take()).toEqual([]);
    const row = model().rows[3]!;
    expect([row, model().flatRows[3], model().rowsById["4"], model().rows.slice(3, 4)[0]].every((one) => one === row)).toBe(true);
    expect(take()).toEqual(["4"]);
    const after = next(make(900));
    expect(take()).toEqual([]);
    expect(after.rows[3]).not.toBe(row);
  });

  it("행을 고르고 고른 행을 읽어도 그 행만 만든다", () => {
    const { model, table, selection, take } = counted(make(1000));
    act(() => model().rows[1]!.toggleSelected());
    act(() => table().getRow("500").toggleSelected());
    const source = selectionSourceFromTable(table());
    expect(source.getSelectedRows().map((row) => row.id)).toEqual([2, 500]);
    expect(selection().rows.map((row) => row.id)).toEqual([2, 500]);
    expect([source.isAllSelected(), source.isSomeSelected(), source.countElsewhere?.()]).toEqual([false, true, 0]);
    // 첫 행은 '모두 골랐나' 를 정하려고 고를 수 있는지 묻는다
    expect(take().sort()).toEqual(["1", "2", "500"]);
    act(() => source.selectAll());
    expect([source.isAllSelected(), source.getSelectedRows().length, selection().ids.length]).toEqual([true, 1000, 1000]);
    expect(take()).toEqual([]);
  });

  it("고른 행 · 전체 판정이 TanStack 과 같다 — 고를 수 없는 행, 자료에서 빠진 행, 겹친 id", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const rows = make(6);
    const { table, selection, next } = counted([...rows, rows[2]!], { select: { can: (row) => row.id !== 1 } });
    for (const picked of [{}, { 3: true }, { 2: true, 3: true, 4: true, 5: true, 6: true }, { 1: true, 99: true }] as RowSelectionState[]) {
      act(() => table().setRowSelection(picked));
      // 겹친 id 만 다르다 — TanStack 은 자료에 온 만큼, 우리는 한 번 낸다
      expect(selection().rows).toEqual([...new Set(table().getSelectedRowModel().rows.map((row) => row.original))]);
      const source = selectionSourceFromTable(table());
      expect(source.isAllSelected()).toBe(table().getIsAllPageRowsSelected());
      expect(source.isSomeSelected()).toBe(table().getIsSomePageRowsSelected());
    }
    next(rows.slice(3));
    expect(selection().rows).toEqual([]);
  });

  it.each<[string, KokoTableOptions<Row>["select"]]>([
    ["고를 수 없는 행이 있어도", { can: (row) => row.id !== 1 }],
    ["한 행만 고르는 표에서도", { multi: false }],
    ["모두 고를 수 있을 때도", true],
  ])("%s 전체 선택 · 해제의 결과가 TanStack 과 같다", (_name, select) => {
    const { table } = counted(make(4), { select });
    act(() => table().setRowSelection({ 99: true }));
    act(() => selectionSourceFromTable(table()).selectAll());
    const ours = table().getState().rowSelection;
    act(() => table().setRowSelection({ 99: true }));
    act(() => table().toggleAllPageRowsSelected(true));
    expect(ours).toEqual(table().getState().rowSelection);
    act(() => toggleAllRows(table(), false));
    const cleared = table().getState().rowSelection;
    act(() => table().setRowSelection(ours));
    act(() => table().toggleAllPageRowsSelected(false));
    expect(cleared).toEqual(table().getState().rowSelection);
  });

  it("`rows` 는 보통 배열이다 — 훑고, 펼치고, 제자리에서 차례를 바꿔도 된다", () => {
    const { model } = setup(make(4));
    const { rows } = model();
    expect([Array.isArray(rows), Object.keys(rows), 2 in rows]).toEqual([true, ["0", "1", "2", "3"], true]);
    rows.reverse();
    expect(rows.map((row) => row.id)).toEqual(["4", "3", "2", "1"]);
    expect([...rows].sort((x, y) => x.index - y.index).map((row) => row.id)).toEqual(["1", "2", "3", "4"]);
    expect(rows.sort((x, y) => x.index - y.index)[0]!.id).toBe("1");
  });

  it("`rows` 의 차례를 제자리에서 바꿔도 id 와 `flatRows` 로 찾는 행은 그대로다", () => {
    const { model, table } = setup(make(3));
    model().rows.reverse();
    expect(["1", "2", "3"].map((id) => table().getRow(id).original.id)).toEqual([1, 2, 3]);
    expect(model().flatRows.map((row) => row.id)).toEqual(["1", "2", "3"]);
    expect(model().rows[0]).toBe(table().getRow("3"));
  });

  it("모든 행을 읽고 나면 값만 든 배열이다 — 읽는 도중에 차례를 바꿔도 행이 빠지거나 겹치지 않는다", () => {
    const { model } = setup(make(50));
    const { rows } = model();
    const first = rows[7];
    const walked = rows.map((row) => row.id);
    expect(walked).toEqual(make(50).map((row) => String(row.id)));
    expect([rows.length, rows[7] === first, Object.values(Object.getOwnPropertyDescriptors(rows)).some((slot) => slot.get)]).toEqual([50, true, false]);
    const other = setup(make(50)).model().rows;
    other.splice(3, 2);
    expect(other.map((row) => row.index)).toEqual([0, 1, 2, ...Array.from({ length: 45 }, (_, i) => i + 5)]);
  });

  it.each<[string, (value: object) => unknown]>([["얼린", Object.freeze], ["봉한", Object.seal], ["더할 수 없게 한", Object.preventExtensions]])("앱이 %s 배열 · id 표도 같은 행을 준다", (_name, lock) => {
    const { model } = setup(make(3));
    lock(model().rows);
    lock(model().rowsById);
    lock(model());
    const ids = () => model().rows.map((row) => row.id);
    expect([ids(), ids()]).toEqual([["1", "2", "3"], ["1", "2", "3"]]);
    expect([model().rows[1], model().flatRows[1], model().rowsById["2"]].every((row) => row === model().rows[1])).toBe(true);
    expect(model().flatRows).toBe(model().flatRows);
  });

  // V8 은 접근자를 객체의 모양에 적어 객체가 사라진 뒤에도 남긴다 — 그 함수가 표를 쥐면 닫은 표의 행이 모두 메모리에 남는다
  it("접근자는 제 표를 쥐지 않고 읽는 객체에서 찾는다", () => {
    const [one, other] = [setup(make(3)).model(), setup(make(3)).model()];
    const borrow = (from: object, key: string, to: object): unknown => Object.getOwnPropertyDescriptor(from, key)!.get!.call(to);
    expect(borrow(one.rowsById, "2", other.rowsById)).toBe(other.rows[1]);
    expect(borrow(one.rows, "0", other.rows)).toBe(other.rowsById["1"]);
    expect(borrow(setup(make(3)).model(), "flatRows", other)).toBe(other.flatRows);
  });

  it("하위 행을 켰다가 끄고 같은 배열로 돌아와도 바뀐 열과 하위 행을 읽는다", () => {
    interface Node { id: number; qty: number; left?: Node[]; right?: Node[] }
    const priced = (rate: number) => defineColumns<Node>([{ type: "number", id: "price", header: "금액", value: (row) => row.qty * rate }]);
    const list: Node[] = [{ id: 1, qty: 3, left: [{ id: 2, qty: 1 }], right: [{ id: 3, qty: 1 }] }];
    const other: Node[] = [{ id: 9, qty: 1 }];
    const [twice, tenfold] = [priced(2), priced(10)];
    const hook = renderHook((given: { rows: Node[]; columns: typeof twice; side?: "left" | "right" }) => useKokoTable<Node>({
      key: "tree", rows: given.rows, columns: given.columns, tanstack: { getSubRows: given.side && ((row: Node) => row[given.side!]) },
    } as KokoTableOptions<Node>), { initialProps: { rows: list, columns: twice } as { rows: Node[]; columns: typeof twice; side?: "left" | "right" } });
    const model = () => hook.result.current.tanstack.getCoreRowModel();
    expect(model().rows[0]!.getValue("price")).toBe(6);
    hook.rerender({ rows: other, columns: twice, side: "left" });
    model();
    hook.rerender({ rows: list, columns: tenfold });
    expect(model().rows[0]!.getValue("price")).toBe(30);
    hook.rerender({ rows: list, columns: twice, side: "left" });
    expect(model().flatRows.map((row) => row.id)).toEqual(["1", "2"]);
    hook.rerender({ rows: other, columns: twice });
    model();
    hook.rerender({ rows: list, columns: twice, side: "right" });
    expect(model().flatRows.map((row) => row.id)).toEqual(["1", "3"]);
  });

  it("앱이 넣은 TanStack 기능이 막은 행은 전체 선택에 들지 않는다", () => {
    const locked: TableFeature = { createRow: (row) => { if (row.id === "2") row.getCanSelect = () => false; } };
    const { table } = setup(make(3), { select: true, tanstack: { _features: [locked] } });
    act(() => selectionSourceFromTable(table()).selectAll());
    expect(Object.keys(table().getState().rowSelection)).toEqual(["1", "3"]);
  });

  it("넘긴 배열을 앱이 제자리에서 비워도 이미 받은 행은 그대로다", () => {
    const rows = make(3);
    const { model } = setup(rows);
    const before = model().rows;
    rows.length = 0;
    expect(before.map((row) => row.original.id)).toEqual([1, 2, 3]);
  });

  it("기록을 제자리에서 고치고 새 배열을 넘기면 새 값이 나온다", () => {
    const rows = make(3);
    const { model, next } = setup(rows);
    expect(model().rows[0]!.getValue("qty")).toBe(0);
    rows[0]!.qty = 70;
    expect(next([...rows]).rows[0]!.getValue("qty")).toBe(70);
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
