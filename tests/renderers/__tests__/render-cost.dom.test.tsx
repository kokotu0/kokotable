// 렌더 비용 하네스
//
// 합격 기준은 "드래그 중 long task 0회 · 놓을 때 50ms 이하" 인데 jsdom 에는 레이아웃도 프로파일러도 없다.
// 그래서 **셀 렌더러 호출 수**를 대리 지표로 쓴다 — 폭 하나를 바꿀 때 몇 개의 셀이 다시 그려지는지가
// 그 시간의 거의 전부이고, 이 수는 jsdom 에서 정확히 셀 수 있다.
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo, useRef, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { type TableColumnDefs } from "kokotable";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { useDataTable, useTableData, useTableSearch, type DataTable } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { KokoProvider, KokoTable, TableContent, useKokoTable, type KokoProviderProps, type KokoTableProps } from "#kit";

interface CostRow { idx: number; c0: string; c1: string; c2: string; c3: string; c4: string; c5: string; c6: string; c7: string }

const ROWS = 50;
const DATA_COLUMNS = 8; // idx + c0..c7 = 9 열

/** 셀 렌더러 호출 수를 세는 컬럼 묶음 */
function countingColumns(counter: { calls: number }): TableColumnDefs<CostRow> {
  return defineColumns<CostRow>([
    { type: "number", key: "idx", header: "번호", size: 80, cell: (p) => { counter.calls += 1; return String(p.value); } },
    ...Array.from({ length: DATA_COLUMNS }, (_, i) =>
      ({
        type: "text" as const, key: `c${i}` as keyof CostRow & string, header: `열 ${i}`, size: 120, edit: true,
        cell: (p: { value: unknown }) => { counter.calls += 1; return String(p.value ?? ""); },
      }),
    ),
  ]);
}

function makeRows(count: number): CostRow[] {
  return Array.from({ length: count }, (_, i) => ({
    idx: i + 1,
    c0: `a${i}`, c1: `b${i}`, c2: `c${i}`, c3: `d${i}`,
    c4: `e${i}`, c5: `f${i}`, c6: `g${i}`, c7: `h${i}`,
  }));
}

interface Harness {
  counter: { calls: number };
  /** 행 렌더 수 — `getRowProps` 는 행마다 한 번 불리므로 행 렌더의 대리 지표다 */
  rowCounter: { calls: number };
  tableRef: { current: DataTable<CostRow> | null };
}

function setup(options: { resizing?: boolean; editable?: boolean } = {}): Harness {
  const counter = { calls: 0 };
  const rowCounter = { calls: 0 };
  const tableRef: Harness["tableRef"] = { current: null };
  // 정체성이 바뀌면 행 메모가 깨진다 — 소비 앱이 인라인으로 주면 그렇게 된다는 뜻이기도 하다
  const getRowProps = () => { rowCounter.calls += 1; return {}; };
  const editing = options.editable ? { mode: "cell" as const } : undefined;

  function Screen() {
    const columns = useMemo(() => countingColumns(counter), []);
    const data = useMemo(() => makeRows(ROWS), []);
    const search = useTableSearch<CostRow>({ columns, initial: { pagination: { pageIndex: 0, pageSize: ROWS } } });
    const tableData = useTableData<CostRow>({ columns, request: search.request, data });
    const table = useDataTable<CostRow>({
      columns, search, data: tableData,
      tableOptions: options.resizing
        ? { enableColumnResizing: true, columnResizeMode: "onChange" }
        : undefined,
    });
    const ref = useRef(table);
    ref.current = table;
    tableRef.current = table;
    return <TableContent table={table} content={contentSource(tableData)} getRowProps={getRowProps} editing={editing} />;
  }

  render(<Screen />);
  return { counter, rowCounter, tableRef };
}

/** 한 동작 동안 늘어난 셀 렌더러 호출 수 */
function measure(h: Harness, action: () => void): number {
  const before = h.counter.calls;
  act(action);
  return h.counter.calls - before;
}

const COLUMNS = DATA_COLUMNS + 1; // 9

/**
 * 측정값. 괄호는 2026-10-01 기준선 — 그때는 **무엇을 바꾸든 450셀 전부**가 다시 그려졌다.
 *
 * 폭을 `<colgroup>` 으로 옮기고 셀을 메모한 뒤:
 * - 폭 조절은 셀을 **하나도** 깨우지 않는다 — 폭이 `sx` 가 아니라 `<col>` 에 있고 셀이 메모된다.
 * - 행 하나를 선택하면 **그 행만** 다시 그려진다(9셀 = 열 수). 체크박스가 상태를 읽으므로 그래야 맞다.
 */
const MEASURED = {
  resizeOneColumn: 0,   // (450)
  selectOneRow: COLUMNS, // 9 (450)
} as const;

describe("렌더 비용 — 셀 렌더러 호출 수", () => {
  it("한 칸을 열고 취소하면 그 행과 칸만 다시 그린다", () => {
    const h = setup({ editable: true });
    h.rowCounter.calls = 0;
    const opened = measure(h, () => { fireEvent.doubleClick(screen.getByText("a0")); });
    expect(opened).toBe(0);
    expect(h.rowCounter.calls).toBe(1);
    const editor = screen.getByDisplayValue("a0");
    fireEvent.change(editor, { target: { value: "수정" } });
    const closed = measure(h, () => { fireEvent.keyDown(editor, { key: "Escape" }); });
    expect(closed).toBe(1);
    expect(h.rowCounter.calls).toBe(2);
    expect(screen.getByText("a0")).toBeTruthy();
  });

  it("행 하나를 선택하면 그 행만 다시 그린다 (9셀), 폭 조절은 0셀", () => {
    const h = setup({ resizing: true });
    const onSelect = measure(h, () => { h.tableRef.current!.getRowModel().rows[0]!.toggleSelected(); });
    const onResize = measure(h, () => { h.tableRef.current!.setColumnSizing({ c0: 200 }); });
    // 선택은 체크박스가 상태를 읽으므로 그 행은 다시 그려야 맞다. 나머지 49행은 건드리지 않는다
    expect(onSelect).toBe(MEASURED.selectOneRow);
    expect(onResize).toBe(MEASURED.resizeOneColumn);
  });
});

// 문서의 예처럼 모양을 JSX 안에 바로 적으면, 앱이 다시 그려질 때마다 모든 칸이 다시 그려졌다
describe("모양을 JSX 안에 바로 적은 완성 화면", () => {
  type Row = { id: number; code: string };
  const rows: Row[] = Array.from({ length: 20 }, (_, i) => ({ id: i, code: `c${i}` }));
  let drawn = 0;
  const columns = defineColumns<Row>([
    { type: "text", key: "code", header: "코드", cell: (p) => { drawn += 1; return String(p.value); } },
  ]);

  type Look = (n: number) => { app?: Partial<KokoProviderProps>; table?: Partial<KokoTableProps<Row>> };
  function open(look: Look) {
    let set!: (n: number) => void;
    function App() {
      const [n, setN] = useState(0);
      set = setN;
      const { app, table: props } = look(n);
      const table = useKokoTable<Row>({ rows, columns });
      return <KokoProvider {...app}><KokoTable {...({ table, ...props } as KokoTableProps<Row>)} /></KokoProvider>;
    }
    drawn = 0;
    render(<App />);
    const mount = drawn;
    return { mount, step: (n: number) => { drawn = 0; act(() => set(n)); return drawn; } };
  }

  it("고를 수 있는지 · 작업을 보일지의 규칙이 바뀌면 그 행의 체크 · 작업만 따라오고, 누른 작업은 지금 그 행의 것이다", () => {
    const ran: number[] = [];
    let set!: (n: number) => void;
    function App() {
      const [n, setN] = useState(0);
      set = setN;
      const table = useKokoTable<Row>({
        rows, columns, select: { can: (row) => row.id === n },
        rowActions: { items: [{ id: "run", label: "실행", show: (row) => row.id === n, onClick: (row) => { ran.push(row.id); } }] },
      });
      return <KokoTable table={table} density={{ cellPx: 1, cellPy: 1 }} />;
    }
    render(<App />);
    const enabled = () => screen.getAllByRole("checkbox").slice(1).flatMap((box, index) => ((box as HTMLInputElement).disabled ? [] : [index]));
    expect(enabled()).toEqual([0]);
    drawn = 0;
    act(() => set(1));
    expect([enabled(), drawn]).toEqual([[1], 0]);
    const buttons = screen.getAllByRole("button", { name: "실행" });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]!);
    expect(ran).toEqual([1]);
  });

  it("자리 하나가 함수여도 나머지 자리 때문에 낡은 함수를 쓰지 않는다", () => {
    const { step } = open((n) => ({ table: { slotProps: { cell: () => ({ title: `f${n}` }) } } }));
    step(1);
    expect(screen.getByText("c0").closest("td")!.title).toBe("f1");
  });
});

// 체크 · 번호 · 펼침 · 작업 열은 표를 만든 뒤에야 끼울 수 있어, 표를 열 때 모든 칸을 그 열 없이 한 번, 있게 또 한 번 그렸다
describe("표시 전용 열이 있는 완성 화면", () => {
  type Row = { id: number; code: string };
  const rows: Row[] = Array.from({ length: 20 }, (_, i) => ({ id: i, code: `c${i}` }));
  let drawn = 0;
  const columns = defineColumns<Row>([
    { type: "text", key: "code", header: "코드", cell: (p) => { drawn += 1; return String(p.value); } },
  ]);
  const heads = () => screen.getAllByRole("columnheader").length;

  it("선택을 나중에 켜고 꺼도 열이 따라오고 칸은 한 번씩만 그린다", () => {
    let set!: (on: boolean) => void;
    function App() {
      const [on, setOn] = useState(false);
      set = setOn;
      return <KokoTable table={useKokoTable<Row>({ rows, columns, select: on ? true : undefined })} />;
    }
    render(<App />);
    expect(heads()).toBe(1);
    drawn = 0;
    act(() => set(true));
    expect([heads(), drawn]).toEqual([2, rows.length]);
    drawn = 0;
    act(() => set(false));
    expect([heads(), drawn]).toEqual([1, rows.length]);
  });

  it("서버가 먼저 그린 화면에도 그 열이 있고 브라우저가 어긋남 없이 이어받는다", async () => {
    const App = () => <KokoTable table={useKokoTable<Row>({ rows, columns, select: true })} />;
    const host = document.createElement("div");
    host.innerHTML = renderToString(<App />);
    expect(host.querySelectorAll("th").length).toBe(2);
    const errors: unknown[] = [];
    const root = await act(async () => hydrateRoot(host, <App />, { onRecoverableError: (error) => errors.push(error) }));
    expect(host.querySelectorAll("th").length).toBe(2);
    expect(errors).toEqual([]);
    act(() => root.unmount());
  });
});
