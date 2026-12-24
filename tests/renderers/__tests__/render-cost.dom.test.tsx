// 렌더 비용 하네스
//
// 합격 기준은 "드래그 중 long task 0회 · 놓을 때 50ms 이하" 인데 jsdom 에는 레이아웃도 프로파일러도 없다.
// 그래서 **셀 렌더러 호출 수**를 대리 지표로 쓴다 — 폭 하나를 바꿀 때 몇 개의 셀이 다시 그려지는지가
// 그 시간의 거의 전부이고, 이 수는 jsdom 에서 정확히 셀 수 있다.
//
// 각 단계(② colgroup 일원화 · ③ 행 메모 · ④ 리사이즈 상태 ref)가 이 숫자를 낮추는 것으로 효과를 증명한다.
// 숫자를 상한으로 단언하므로, 뒤 단계가 더 낮추면 테스트는 그대로 통과하고 기준만 조여 간다.
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo, useRef, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useTableData, useTableSearch, type DataTable } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { defineRenderer, htmlRenderer, useTableDefaults } from "kokotable/renderers/core";
import { KokoProvider, KokoTable, TableContent, useKokoTable, type KokoProviderProps, type KokoTableProps } from "#kit";

interface CostRow { idx: number; c0: string; c1: string; c2: string; c3: string; c4: string; c5: string; c6: string; c7: string }

const ROWS = 50;
const DATA_COLUMNS = 8; // idx + c0..c7 = 9 열

const h = createColumnHelper<CostRow>();

/** 셀 렌더러 호출 수를 세는 컬럼 묶음 — 열마다 따로 센다 */
function countingColumns(counter: { calls: number; perColumn: Record<string, number> }): TableColumnDefs<CostRow> {
  const count = (id: string) => {
    counter.calls += 1;
    counter.perColumn[id] = (counter.perColumn[id] ?? 0) + 1;
  };
  return buildColumns<CostRow>([
    h.number({ key: "idx", header: "번호", size: 80 }).setCell((p) => { count("idx"); return String(p.value); }),
    ...Array.from({ length: DATA_COLUMNS }, (_, i) =>
      h.text({ key: `c${i}` as keyof CostRow & string, header: `열 ${i}`, size: 120, edit: true })
        .setCell((p) => { count(`c${i}`); return String(p.value ?? ""); }),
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
  counter: { calls: number; perColumn: Record<string, number> };
  /** 행 렌더 수 — `getRowProps` 는 행마다 한 번 불리므로 행 렌더의 대리 지표다 */
  rowCounter: { calls: number };
  tableRef: { current: DataTable<CostRow> | null };
}

function setup(options: { resizing?: boolean; colgroup?: boolean; editable?: boolean } = {}): Harness {
  const counter = { calls: 0, perColumn: {} as Record<string, number> };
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
    return <TableContent table={table} content={contentSource(tableData)} colgroup={options.colgroup} getRowProps={getRowProps} editing={editing} />;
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
const CELLS = ROWS * COLUMNS; // 450

/**
 * 측정값. 괄호는 2026-10-01 기준선(①단계) — 그때는 **무엇을 바꾸든 450셀 전부**가 다시 그려졌다.
 *
 * ②(폭을 `<colgroup>` 으로) + ③(셀 메모)이 들어간 뒤:
 * - 폭 조절은 셀을 **하나도** 깨우지 않는다 — 폭이 `sx` 가 아니라 `<col>` 에 있고 셀이 메모된다.
 * - 행 하나를 선택하면 **그 행만** 다시 그려진다(9셀 = 열 수). 체크박스가 상태를 읽으므로 그래야 맞다.
 */
const MEASURED = {
  resizeOneColumn: 0,   // (450)
  selectOneRow: COLUMNS, // 9 (450)
  handleDrag: 0,        // (450)
} as const;

/** 행 렌더 — ④a(행 메모) 전에는 무엇을 바꾸든 50행 전부가 다시 그려졌다 */
const MEASURED_ROWS = {
  resizeOneColumn: 0,   // (50)
  selectOneRow: 1,      // (50) — 그 행만
} as const;

describe("렌더 비용 — 셀 렌더러 호출 수", () => {
  it("첫 렌더는 보이는 셀을 한 번씩 그린다", () => {
    const h = setup();
    expect(h.counter.calls).toBe(CELLS);
    expect(screen.getAllByRole("row").length).toBe(ROWS + 1); // 헤더 1
  });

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

  /**
   * 기준선 — 폭 하나를 바꾸면 **표 전체**가 다시 그려진다.
   *
   * 셀이 폭을 자기 `sx` 로 들고 있어 `columnSizing` 이 바뀌면 모든 셀의 `sx` 가 새로 만들어지고,
   * 행이 메모되지 않아 50행 × 9열이 전부 돈다. ②(colgroup 일원화)·③(행 메모)이 이 수를 낮춘다.
   */
  it("열 하나의 폭을 바꿔도 셀은 하나도 다시 그려지지 않는다 — 기준선 450 → 0", () => {
    const h = setup({ resizing: true });
    const redrawn = measure(h, () => { h.tableRef.current!.setColumnSizing({ c0: 200 }); });
    expect(redrawn).toBe(MEASURED.resizeOneColumn);
    // 폭은 <colgroup> 이 든다 — 그래서 셀을 깨우지 않고도 화면 폭이 바뀐다
    const cols = Array.from(document.querySelectorAll("colgroup col")) as HTMLElement[];
    expect(cols.some((c) => c.style.width === "200px")).toBe(true);
  });

  it("폭을 연속으로 바꾸면(드래그 흉내) 호출 수가 바뀐 횟수에 비례한다", () => {
    const h = setup({ resizing: true });
    const perStep: number[] = [];
    for (const width of [140, 160, 180, 200]) {
      perStep.push(measure(h, () => { h.tableRef.current!.setColumnSizing({ c0: width }); }));
    }
    // 드래그 중 매 mousemove 가 셀을 깨우지 않는다 — "드래그 중 long task 0회" 가 이 줄이다
    expect(new Set(perStep).size).toBe(1);
    expect(perStep[0]).toBe(MEASURED.resizeOneColumn);
  });

  it("행 하나를 선택하면 그 행만 다시 그린다 (9셀), 폭 조절은 0셀", () => {
    const h = setup({ resizing: true });
    const onSelect = measure(h, () => { h.tableRef.current!.getRowModel().rows[0]!.toggleSelected(); });
    const onResize = measure(h, () => { h.tableRef.current!.setColumnSizing({ c0: 200 }); });
    // 선택은 체크박스가 상태를 읽으므로 그 행은 다시 그려야 맞다. 나머지 49행은 건드리지 않는다
    expect(onSelect).toBe(MEASURED.selectOneRow);
    expect(onResize).toBe(MEASURED.resizeOneColumn);
  });

  it("colgroup 을 명시로 켠 표도 같다 — 폭 조절이 셀을 깨우지 않는다", () => {
    const h = setup({ resizing: true, colgroup: true });
    expect(document.querySelector("colgroup")).not.toBeNull();
    const redrawn = measure(h, () => { h.tableRef.current!.setColumnSizing({ c0: 200 }); });
    expect(redrawn).toBe(MEASURED.resizeOneColumn);
  });

  // 셀 메모 뒤에도 폭 조절마다 TableRow 50개가 다시 만들어지고 있었다
  it("행도 메모된다 — 폭 조절에 0행, 행 하나 선택에 1행", () => {
    const h = setup({ resizing: true });
    const before = h.rowCounter.calls;
    expect(before).toBe(ROWS);                                   // 첫 렌더는 전부
    h.rowCounter.calls = 0;
    act(() => { h.tableRef.current!.setColumnSizing({ c0: 200 }); });
    expect(h.rowCounter.calls).toBe(MEASURED_ROWS.resizeOneColumn);
    h.rowCounter.calls = 0;
    act(() => { h.tableRef.current!.getRowModel().rows[0]!.toggleSelected(); });
    expect(h.rowCounter.calls).toBe(MEASURED_ROWS.selectOneRow);
  });

  it("손잡이를 끌어도 셀은 다시 그려지지 않는다 (columnSizingInfo 는 아직 React 상태다 — ④)", () => {
    const h = setup({ resizing: true });
    const handle = screen.getAllByRole("separator", { name: /너비 조절/ })[0]!;
    const drawn = measure(h, () => {
      fireEvent.mouseDown(handle, { clientX: 100, button: 0 });
      fireEvent.mouseMove(document, { clientX: 130, buttons: 1 });
    });
    fireEvent.mouseUp(document, { clientX: 130 });
    expect(drawn).toBe(MEASURED.handleDrag);
  });
});

// 문서의 예처럼 모양을 JSX 안에 바로 적으면, 앱이 다시 그려질 때마다 모든 칸이 다시 그려졌다
describe("모양을 JSX 안에 바로 적은 완성 화면", () => {
  type Row = { id: number; code: string };
  const rows: Row[] = Array.from({ length: 20 }, (_, i) => ({ id: i, code: `c${i}` }));
  let drawn = 0;
  const columns = buildColumns<Row>([
    createColumnHelper<Row>().text({ key: "code", header: "코드" }).setCell((p) => { drawn += 1; return String(p.value); }),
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

  const Empty = () => null;
  it.each<[string, Look]>([
    ["classNames", () => ({ table: { classNames: { cell: "x" } } })],
    ["styles", () => ({ table: { styles: { cell: { className: "x", style: { color: "red" } } } } })],
    ["slotProps", () => ({ table: { slotProps: { cell: { className: "x", style: { color: "red" } } } } })],
    ["components", () => ({ table: { components: { EmptyState: Empty } } })],
    ["labels", () => ({ table: { labels: { ui: { selectAll: "x" } } } })],
    ["density", () => ({ table: { density: { cellPx: 1, cellPy: 0.5 } } })],
    ["앱 defaults · classNames · slotProps", () => ({ app: { defaults: { density: "compact" }, classNames: { cell: "x" }, slotProps: { cell: { title: "x" } } } })],
  ])("%s — 처음에 한 번만 그리고, 내용이 같으면 다시 그리지 않는다", (_name, look) => {
    const screen = open(look);
    expect(screen.mount).toBe(rows.length);
    expect(screen.step(1)).toBe(0);
  });

  it("내용이 바뀌면 바뀐 모양이 보인다", () => {
    const { step } = open((n) => ({
      app: { slotProps: { cell: { title: `t${n}` } } },
      table: { classNames: { cell: `k${n}` }, styles: { cell: { style: { opacity: n ? 0.5 : 1 } } } },
    }));
    const cell = () => screen.getByText("c0").closest("td")!;
    expect([cell().className.includes("k0"), cell().title, cell().style.opacity]).toEqual([true, "t0", "1"]);
    step(1);
    expect([cell().className.includes("k1"), cell().className.includes("k0"), cell().title, cell().style.opacity]).toEqual([true, false, "t1", "0.5"]);
  });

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

  it("렌더마다 새로 만든 렌더러를 겹친 두 Provider 에 함께 줘도 바깥 defaults 가 남는다", () => {
    let set!: (n: number) => void;
    const seen: unknown[] = [];
    const Probe = () => { seen.push(useTableDefaults().density); return null; };
    function App() {
      const [, setN] = useState(0);
      set = setN;
      const renderer = defineRenderer(htmlRenderer, { defaults: { density: "compact" } });
      return <KokoProvider renderer={renderer} defaults={{ density: "spacious" }}><KokoProvider renderer={renderer}><Probe /></KokoProvider></KokoProvider>;
    }
    render(<App />);
    act(() => set(1));
    expect(new Set(seen)).toEqual(new Set(["spacious"]));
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
  const columns = buildColumns<Row>([
    createColumnHelper<Row>().text({ key: "code", header: "코드" }).setCell((p) => { drawn += 1; return String(p.value); }),
  ]);
  const heads = () => screen.getAllByRole("columnheader").length;

  it.each<[string, Partial<Parameters<typeof useKokoTable<Row>>[0]>, number]>([
    ["선택 · 번호 · 작업", { select: true, rowNumbers: true, rowActions: { items: [{ id: "x", label: "보기", onClick: () => {} }] } }, 4],
    ["펼침", { detail: () => null }, 2],
  ])("%s — 열 때 칸을 한 번씩만 그린다", (_name, options, count) => {
    drawn = 0;
    const App = () => <KokoTable table={useKokoTable<Row>({ rows, columns, ...options } as Parameters<typeof useKokoTable<Row>>[0])} />;
    render(<App />);
    expect(heads()).toBe(count);
    expect(drawn).toBe(rows.length);
  });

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

  it("표를 만든 부품이 남아 있고 화면만 다시 달려도 한 번씩만 그린다", () => {
    let set!: (on: boolean) => void;
    function App() {
      const [on, setOn] = useState(true);
      set = setOn;
      const table = useKokoTable<Row>({ rows, columns, select: true });
      return on ? <KokoTable table={table} /> : null;
    }
    render(<App />);
    act(() => set(false));
    drawn = 0;
    act(() => set(true));
    expect([heads(), drawn]).toEqual([2, rows.length]);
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
