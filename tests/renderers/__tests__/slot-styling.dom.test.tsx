// 자리 스타일 — 표와 둘레의 자리마다 `slotProps.<자리>` 가 기본 스타일 뒤에 얹히고 `koko-<자리>` class 가 붙는다.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState, type ComponentType } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { defineTable } from "../../../packages/core/src/definition/types";
import { useGrouping, useTableSearch, type ContentSource } from "kokotable/engine";
import { useTableFromDefinition } from "../../../packages/core/src/definition/useDefinition";
import { contentSource, paginationSource, runClientPivot } from "kokotable/engine";
import { FilterArea, KokoProvider, Pagination, PivotTable, TableContent, type KokoTableSlotProps, type PaginationProps as PaginationProps, type TableContentProps } from "#kit";
import { KOKO_SLOT_CLASSES, KOKO_STATE_CLASSES } from "kokotable/renderers/core";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { combineSlotValues, mergeSlotProps, resolveSlotValue } from "../../../packages/renderers/core/src/view/slots";
import { expandColumn } from "../../../packages/renderers/core/src/view/columns/displayColumns";
import { VirtualPivotTable } from "#kit/virtual";
import { renderers } from "../../unit/rendererKits";
import { helper, makeColumns, makeRows, rows, useScreen, type Row } from "./fixture";

// 키트 기본값을 보는 시험은 첫 키트의 렌더러로 감싸 그린다
const { kit, renderer: kitRenderer } = renderers[0]!;
const withKit = (node: React.ReactNode) => <KokoProvider renderer={kitRenderer}>{node}</KokoProvider>;
const PINK = "rgb(252, 231, 243)";
const RED = "rgb(255, 0, 0)";

const bg = (el: Element) => getComputedStyle(el).backgroundColor;
const bodyRows = () => Array.from(document.querySelectorAll("tbody tr.koko-row")) as HTMLElement[];
const amountCell = (rowId: string) =>
  document.querySelector(`tbody tr[data-row-id="${rowId}"] td[data-column-id="amount"]`) as HTMLElement;

function Plain(props: Partial<TableContentProps<Row>> & { data?: Row[] }) {
  const { data: given, ...rest } = props;
  const { table, data } = useScreen({ data: given, tableOptions: { enableRowSelection: true } });
  return <TableContent table={table} content={contentSource(data)} {...rest} />;
}

describe("mergeSlotProps — 자리 값 합치기", () => {
  it("뒤가 이기고, style 는 이어 붙이고, class 는 모두 붙고, 핸들러는 뒤의 것부터 둘 다 부른다", () => {
    const calls: string[] = [];
    const merged = mergeSlotProps<{ style?: import("react").CSSProperties; className?: string; size?: string; onClick?: () => void }>(
      "cell",
      { size: "small", style: { padding: 8 }, className: "a", onClick: () => calls.push("기본") },
      { size: "medium", style: { color: "red" }, className: "b a", onClick: () => calls.push("앱") },
      undefined,
    );
    expect(merged.size).toBe("medium");
    expect(merged.style).toEqual({ padding: 8, color: "red" });
    expect(merged.className).toBe("koko-cell a b");
    merged.onClick!();
    expect(calls).toEqual(["앱", "기본"]);
  });

  it("함수 꼴 값은 자리의 행·열을 받아 풀린다", () => {
    const fn = vi.fn((ctx: { n: number }) => ({ className: `n${ctx.n}` }));
    expect(resolveSlotValue(fn, { n: 3 })).toEqual({ className: "n3" });
    expect(resolveSlotValue({ className: "x" }, { n: 3 })).toEqual({ className: "x" });
    expect(resolveSlotValue(undefined, { n: 3 })).toBeUndefined();
  });
});

describe("표 본체의 자리 — class 와 스타일이 닿는다", () => {
  it("table · headerCell · row · cell 에 class 가 늘 붙는다 (slotProps 없이도)", () => {
    render(<Plain />);
    expect(document.querySelector(`.${KOKO_SLOT_CLASSES.table}`)?.classList.contains("koko-table")).toBe(true);
    expect(document.querySelectorAll(`th.${KOKO_SLOT_CLASSES.headerCell}`).length).toBeGreaterThan(0);
    expect(bodyRows().length).toBe(rows.length);
    expect(document.querySelectorAll(`tbody td.${KOKO_SLOT_CLASSES.cell}`).length).toBe(rows.length * makeColumns().length);
  });

  it("객체 값의 style·className·속성 가 그 자리에 붙는다", () => {
    render(
      <Plain
        slotProps={{
          table: { style: { color: RED }, className: "my-table" },
          headerCell: { style: { backgroundColor: PINK } },
          row: { className: "my-row" },
          cell: { style: { color: RED }, "data-x": "1" } as KokoTableSlotProps<Row>["cell"],
        }}
      />,
    );
    const container = document.querySelector(".koko-table") as HTMLElement;
    expect(container.classList.contains("my-table")).toBe(true);
    expect(getComputedStyle(container).color).toBe(RED);
    const th = screen.getByText("금액").closest("th")!;
    expect(bg(th)).toBe(PINK);
    // 기본 스타일은 남는다 — 같은 속성만 바뀐다
    expect(th.classList.contains("group/header")).toBe(true);
    expect(bodyRows().every((tr) => tr.classList.contains("my-row"))).toBe(true);
    expect(getComputedStyle(amountCell("0")).color).toBe(RED);
    expect(amountCell("0").getAttribute("data-x")).toBe("1");
  });

  it("함수 꼴 cell 값은 행·열을 받는다 — 금액이 큰 칸만 빨갛게", () => {
    render(
      <Plain
        slotProps={{
          cell: ({ row, column }) => column.id === "amount" && (row.original.amount ?? 0) > 3000
            ? { style: { color: RED } } : {},
        }}
      />,
    );
    expect(getComputedStyle(amountCell("1")).color).toBe(RED); // 5000
    expect(getComputedStyle(amountCell("0")).color).not.toBe(RED); // 1000
  });

  it("옛 통로(getRowProps·headerCellProps) 위에 slotProps 가 얹힌다 — 같은 속성이면 slotProps 가 이긴다", () => {
    render(
      <Plain
        getRowProps={() => ({ className: "old", style: { backgroundColor: RED, color: RED } })}
        headerCellProps={() => ({ style: { backgroundColor: RED } })}
        slotProps={{ row: { style: { backgroundColor: PINK } }, headerCell: { style: { backgroundColor: PINK } } }}
      />,
    );
    const tr = bodyRows()[0]!;
    expect(tr.classList.contains("old")).toBe(true);
    expect(bg(tr)).toBe(PINK);
    expect(getComputedStyle(tr).color).toBe(RED);
    expect(bg(screen.getByText("금액").closest("th")!)).toBe(PINK);
  });

  it("row 의 onClick 을 줘도 행 클릭 선택이 그대로 되고, preventDefault 로 막을 수 있다", () => {
    const onClick = vi.fn();
    const { unmount } = render(<Plain selectOnRowClick slotProps={{ row: { onClick } }} />);
    act(() => { fireEvent.click(bodyRows()[0]!); });
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(bodyRows()[0]!.classList.contains("koko-selected")).toBe(true);
    unmount();
    render(<Plain selectOnRowClick slotProps={{ row: { onClick: (event) => event.preventDefault() } }} />);
    act(() => { fireEvent.click(bodyRows()[0]!); });
    expect(bodyRows()[0]!.classList.contains("koko-selected")).toBe(false);
  });

  it("선택한 행은 slotProps.row가 정한 색을 받는다", () => {
    render(<Plain selectOnRowClick slotProps={{ row: ({ row }) => ({ style: { backgroundColor: row.getIsSelected() ? PINK : undefined } }) }} />);
    act(() => { fireEvent.click(bodyRows()[1]!); });
    expect(bg(bodyRows()[1]!)).toBe(PINK);
  });

  it("footerCell", () => {
    function Harness() {
      const columns = useMemo(() => buildColumns<Row>([
        helper.text({ key: "customer", header: "거래처" }).setProps({ footer: "합계" }),
        helper.number({ key: "amount", header: "금액" }),
      ]), []);
      const { table, data } = useScreen({ columns });
      return (
        <TableContent
          table={table} content={contentSource(data)}
          slotProps={{ footerCell: ({ column }) => ({ style: { color: column.id === "customer" ? RED : undefined } }) }}
        />
      );
    }
    render(<Harness />);
    const cell = screen.getByText("합계").closest("td, th") as HTMLElement;
    expect(cell.classList.contains(KOKO_SLOT_CLASSES.footerCell)).toBe(true);
    expect(getComputedStyle(cell).color).toBe(RED);
    expect(cell.classList.contains("font-semibold")).toBe(true);
  });

  it("detailPanel — 패널 칸이 옛 통로 위에 자리 값을 받는다", () => {
    function Harness() {
      const columns = useMemo<TableColumnDefs<Row>>(() => [expandColumn<Row>(), ...makeColumns()], []);
      const { table, data } = useScreen({ columns, tableOptions: { getRowCanExpand: () => true, initialState: { expanded: { "0": true } } } });
      return (
        <TableContent
          table={table} content={contentSource(data)}
          renderDetailPanel={(row) => <div data-testid="panel">상세 {row.original.customer}</div>}
          getDetailPanelProps={() => ({ cell: { className: "old-panel" } })}
          slotProps={{ detailPanel: ({ row }) => ({ style: { backgroundColor: PINK }, "data-panel-of": row.id }) }}
        />
      );
    }
    render(<Harness />);
    const cell = screen.getByTestId("panel").closest("td") as HTMLElement;
    expect(cell.classList.contains(KOKO_SLOT_CLASSES.detailPanel)).toBe(true);
    expect(cell.classList.contains("old-panel")).toBe(true);
    expect(cell.getAttribute("data-panel-of")).toBe("0");
    expect(bg(cell)).toBe(PINK);
  });

  it("detailPanel — 자리 값의 배경이 detailPanelBackground 를 이기고, 안쪽 상자는 배경을 칠하지 않는다", () => {
    function Harness({ slot }: { slot: boolean }) {
      const columns = useMemo<TableColumnDefs<Row>>(() => [expandColumn<Row>(), ...makeColumns()], []);
      const { table, data } = useScreen({ columns, tableOptions: { getRowCanExpand: () => true, initialState: { expanded: { "0": true } } } });
      return (
        <TableContent
          table={table} content={contentSource(data)}
          renderDetailPanel={() => <div data-testid="panel">상세</div>}
          detailPanelBackground={RED}
          slotProps={slot ? { detailPanel: { style: { backgroundColor: PINK } } } : undefined}
        />
      );
    }
    const a = render(<Harness slot={false} />);
    expect(bg(screen.getByTestId("panel").closest("td")!)).toBe(RED);
    a.unmount();
    render(<Harness slot />);
    const cell = screen.getByTestId("panel").closest("td")!;
    expect(bg(cell)).toBe(PINK);
    // 칸과 내용 사이의 상자가 배경을 칠하면 자리 값의 색이 가려진다
    const inner = screen.getByTestId("panel").parentElement!;
    expect(["", "transparent", "rgba(0, 0, 0, 0)"]).toContain(bg(inner));
  });

  it("옛 통로 getDetailPanelProps 의 칸 style 위에 자리 detailPanel 이 이긴다", () => {
    function Harness() {
      const columns = useMemo<TableColumnDefs<Row>>(() => [expandColumn<Row>(), ...makeColumns()], []);
      const { table, data } = useScreen({ columns, tableOptions: { getRowCanExpand: () => true, initialState: { expanded: { "0": true } } } });
      return (
        <TableContent
          table={table} content={contentSource(data)}
          renderDetailPanel={() => <div data-testid="panel">상세</div>}
          getDetailPanelProps={() => ({ cell: { style: { backgroundColor: RED, color: RED } } })}
          slotProps={{ detailPanel: { style: { backgroundColor: PINK } } }}
        />
      );
    }
    render(<Harness />);
    const cell = screen.getByTestId("panel").closest("td")!;
    expect(bg(cell)).toBe(PINK);
    expect(getComputedStyle(cell).color).toBe(RED);
  });

  it("groupRow — 함수 꼴 값이 그룹 노드와 깊이를 받는다", () => {
    function Harness() {
      const { table, data } = useScreen();
      const columns = useMemo(() => makeColumns(), []);
      const group = useGrouping<Row>({ rows: data.rows, columns, grouping: ["channel"] });
      return (
        <TableContent
          table={table} content={contentSource(data)} groupItems={group.items}
          onToggleGroup={(node) => group.expand.toggle(node.path)} isGroupExpanded={() => true}
          slotProps={{ groupRow: ({ depth }) => ({ style: { backgroundColor: depth === 0 ? PINK : RED } }) }}
        />
      );
    }
    render(<Harness />);
    const groups = Array.from(document.querySelectorAll("tr[data-group-depth]")) as HTMLElement[];
    expect(groups.length).toBeGreaterThan(0);
    for (const tr of groups) {
      expect(tr.classList.contains(KOKO_SLOT_CLASSES.groupRow)).toBe(true);
      expect(bg(tr)).toBe(PINK);
    }
  });

  it("groupRow 의 onClick 이 preventDefault 하면 그룹이 펼쳐지거나 접히지 않는다", () => {
    const onToggle = vi.fn();
    function Harness({ block }: { block: boolean }) {
      const { table, data } = useScreen();
      const columns = useMemo(() => makeColumns(), []);
      const group = useGrouping<Row>({ rows: data.rows, columns, grouping: ["channel"] });
      return (
        <TableContent
          table={table} content={contentSource(data)} groupItems={group.items}
          onToggleGroup={onToggle} isGroupExpanded={() => true}
          slotProps={{ groupRow: { onClick: (event) => { if (block) event.preventDefault(); } } }}
        />
      );
    }
    const firstGroup = () => document.querySelector("tr[data-group-depth]") as HTMLElement;
    const a = render(<Harness block />);
    act(() => { fireEvent.click(firstGroup()); });
    expect(onToggle).not.toHaveBeenCalled();
    a.unmount();
    render(<Harness block={false} />);
    act(() => { fireEvent.click(firstGroup()); });
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  function fakeSource(status: Partial<ReturnType<ContentSource<Row>["getStatus"]>>): ContentSource<Row> {
    return {
      getRows: () => [],
      refetch: () => {},
      getStatus: () => ({ isLoading: false, isInitialLoading: false, isError: false, isEmpty: true, ...status }),
    };
  }

  it("emptyState · errorState · loadingRow — 줄 전체를 덮는 칸", () => {
    const slotProps: KokoTableSlotProps<Row> = {
      emptyState: { style: { color: RED } },
      errorState: { style: { color: RED } },
      loadingRow: { style: { color: RED } },
    };
    function Harness({ status, skeletonRows }: { status: Parameters<typeof fakeSource>[0]; skeletonRows?: number }) {
      const { table } = useScreen({ data: [] });
      return <TableContent table={table} content={fakeSource(status)} skeletonRows={skeletonRows} slotProps={slotProps} />;
    }
    const check = (cls: string) => {
      const cells = Array.from(document.querySelectorAll(`tbody td.${cls}`)) as HTMLElement[];
      expect(cells.length, cls).toBeGreaterThan(0);
      for (const cell of cells) expect(getComputedStyle(cell).color).toBe(RED);
    };
    const a = render(<Harness status={{}} />);
    check(KOKO_SLOT_CLASSES.emptyState);
    a.unmount();
    const b = render(<Harness status={{ isError: true, error: new Error("x") }} />);
    check(KOKO_SLOT_CLASSES.errorState);
    b.unmount();
    const c = render(<Harness status={{ isLoading: true, isInitialLoading: true }} />);
    check(KOKO_SLOT_CLASSES.loadingRow);
    c.unmount();
    render(<Harness status={{ isLoading: true, isInitialLoading: true }} skeletonRows={0} />);
    check(KOKO_SLOT_CLASSES.loadingRow);
  });

  it("TableScreen 이 slotProps 를 표 본체에 넘긴다", () => {
    function Screen() {
      const definition = useMemo(() => defineTable<Row>({ key: "slot-screen", columns: makeColumns(), data: rows }), []);
      return <KokoTableScreen bundle={useTableFromDefinition(definition)} slotProps={{ row: { className: "from-screen" } }} />;
    }
    render(<Screen />);
    expect(bodyRows().length).toBeGreaterThan(0);
    expect(bodyRows().every((tr) => tr.classList.contains("from-screen"))).toBe(true);
  });
});

describe("함수 꼴 자리 값과 행 메모 — 바뀌지 않은 행은 다시 그려지지 않는다", () => {
  const COUNT = 20;
  const data = makeRows(COUNT);

  function setup() {
    const rowCalls: Record<string, number> = {};
    const cellCalls: Record<string, number> = {};
    // 자리 값의 정체성이 안정해야 메모가 듣는다 — 바깥에 둔다
    const slotProps: KokoTableSlotProps<Row> = {
      row: ({ row }) => {
        rowCalls[row.id] = (rowCalls[row.id] ?? 0) + 1;
        return { style: { backgroundColor: row.getIsSelected() ? PINK : undefined } };
      },
      cell: ({ row, column }) => {
        if (column.id === "amount") cellCalls[row.id] = (cellCalls[row.id] ?? 0) + 1;
        return {};
      },
    };
    let rerender = () => {};
    function Harness() {
      const [, setTick] = useState(0);
      rerender = () => setTick((n) => n + 1);
      const { table, data: tableData } = useScreen({ data, pageSize: COUNT, tableOptions: { enableRowSelection: true } });
      // 감싸는 객체는 렌더마다 새것이어도 된다 — 메모의 열쇠는 자리 값 하나하나다
      return <TableContent table={table} content={contentSource(tableData)} selectOnRowClick slotProps={{ ...slotProps }} />;
    }
    render(<Harness />);
    return { rowCalls, cellCalls, rerender: () => act(() => rerender()) };
  }

  const snapshot = (calls: Record<string, number>) => ({ ...calls });

  it("행 하나를 선택하면 그 행의 자리 함수만 다시 불린다", () => {
    const { rowCalls, cellCalls } = setup();
    expect(Object.keys(rowCalls).length).toBe(COUNT);
    const rowsBefore = snapshot(rowCalls);
    const cellsBefore = snapshot(cellCalls);
    act(() => { fireEvent.click(bodyRows()[3]!); });
    const changedRows = Object.keys(rowCalls).filter((id) => rowCalls[id] !== rowsBefore[id]);
    const changedCells = Object.keys(cellCalls).filter((id) => cellCalls[id] !== cellsBefore[id]);
    expect(changedRows).toEqual(["3"]);
    expect(changedCells).toEqual(["3"]);
    expect(bg(bodyRows()[3]!)).toBe(PINK);
  });

  it("부모가 다시 그려져도(slotProps 객체만 새것) 행·칸은 다시 그려지지 않는다", () => {
    const { rowCalls, cellCalls, rerender } = setup();
    const rowsBefore = snapshot(rowCalls);
    const cellsBefore = snapshot(cellCalls);
    rerender();
    expect(rowCalls).toEqual(rowsBefore);
    expect(cellCalls).toEqual(cellsBefore);
  });
});

describe("둘레의 자리 — KokoTableScreen 이 모든 자리에 넘긴다", () => {
  const SURROUND = ["root", "toolbar", "globalSearch", "filter", "filterLabel", "searchBar", "groupingBar", "pagination"] as const;

  // 묶기 막대는 묶음이 있을 때만 보인다 — 막대 자리를 보는 시험만 처음 묶기를 준다
  function Screen({ slotProps, grouped = false }: { slotProps: KokoTableSlotProps<Row>; grouped?: boolean }) {
    const definition = useMemo(() => defineTable<Row>({
      key: "slot-surround", columns: makeColumns(), data: rows, grouping: { enabled: true, ...(grouped ? { initial: ["channel"] } : {}) },
    }), [grouped]);
    return <KokoTableScreen bundle={useTableFromDefinition(definition)} title="주문" slotProps={slotProps} />;
  }

  it("slotProps 없이도 둘레의 자리마다 koko-<자리> class 가 붙는다", () => {
    render(<Screen slotProps={{}} grouped />);
    for (const slot of SURROUND) {
      expect(document.querySelectorAll(`.${KOKO_SLOT_CLASSES[slot]}`).length, slot).toBeGreaterThan(0);
    }
    expect(document.querySelectorAll(`.${KOKO_SLOT_CLASSES.filterInput}`).length).toBeGreaterThan(0);
  });

  it("자리마다 className 과 style 가 그 요소에 닿는다", () => {
    const slotProps: KokoTableSlotProps<Row> = {};
    for (const slot of SURROUND) {
      (slotProps as Record<string, unknown>)[slot] = { className: `my-${slot}`, style: { backgroundColor: PINK } };
    }
    render(<Screen slotProps={slotProps} grouped />);
    for (const slot of SURROUND) {
      const els = Array.from(document.querySelectorAll(`.${KOKO_SLOT_CLASSES[slot]}`)) as HTMLElement[];
      expect(els.length, slot).toBeGreaterThan(0);
      for (const el of els) {
        expect(el.classList.contains(`my-${slot}`), slot).toBe(true);
        expect(bg(el), slot).toBe(PINK);
      }
    }
  });

  it("그룹핑 바의 기본 동작(끌어 놓기 받기·data-testid)은 자리 값을 줘도 남는다", () => {
    render(<Screen slotProps={{ groupingBar: { className: "group-target" } }} grouped />);
    const bar = screen.getByTestId("grouping-bar");
    expect(bar.classList.contains(KOKO_SLOT_CLASSES.groupingBar)).toBe(true);
    expect(bar.getAttribute("role")).toBe("group");
  });

  it("filterInput — 모양·크기를 바꾸고 class 가 내장 입력마다 붙는다", () => {
    render(<Screen slotProps={{ filterInput: { variant: "outlined", size: "medium", className: "my-input" } }} />);
    const inputs = Array.from(document.querySelectorAll(`.${KOKO_SLOT_CLASSES.filterInput}`)) as HTMLElement[];
    expect(inputs.length).toBeGreaterThan(0);
    for (const el of inputs) {
      expect(el.classList.contains("my-input")).toBe(true);
      expect(el.closest(".koko-outlined"), el.outerHTML.slice(0, 120)).not.toBeNull();
      expect(el.closest(".koko-small")).toBeNull();
    }
  });

  it("filterInput 을 주지 않으면 키트 기본 모양과 small 크기를 쓴다", () => {
    render(withKit(<Screen slotProps={{}} />));
    const inputs = Array.from(document.querySelectorAll(`.${KOKO_SLOT_CLASSES.filterInput}`)) as HTMLElement[];
    const variant = kit === "mui" ? "standard" : kit === "mantine" ? "filled" : "outlined";
    expect(inputs.length).toBeGreaterThan(0);
    for (const el of inputs) {
      expect(el.closest(".koko-" + variant)).not.toBeNull();
      expect(el.closest(".koko-small")).not.toBeNull();
    }
  });

  it("globalSearch — 자리 값의 모양이 전역 검색 칸에 닿는다", () => {
    render(<Screen slotProps={{ globalSearch: { className: "search-custom", placeholder: "무엇이든" } }} />);
    const field = document.querySelector(`.${KOKO_SLOT_CLASSES.globalSearch}`) as HTMLElement;
    expect(field.classList.contains("search-custom")).toBe(true);
    expect(field.querySelector("input")!.getAttribute("placeholder")).toBe("무엇이든");
  });

  it("contextMenu · columnMenu — 우클릭 메뉴와 열 머리 메뉴에 class 가 닿고, 닫힐 때 onClose가 한 번 호출된다", () => {
    const onContextClose = vi.fn();
    const onColumnClose = vi.fn();
    render(
      <Screen
        slotProps={{
          contextMenu: { className: "my-context", onClose: onContextClose },
          columnMenu: { className: "my-column-menu", onClose: onColumnClose },
        }}
      />,
    );
    act(() => { fireEvent.contextMenu(bodyRows()[0]!); });
    const context = document.querySelector(`.${KOKO_SLOT_CLASSES.contextMenu}`) as HTMLElement;
    expect(context.classList.contains("my-context")).toBe(true);
    act(() => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(onContextClose).toHaveBeenCalledTimes(1);
    expect(onColumnClose).not.toHaveBeenCalled();

    const th = document.querySelector('th[data-column-id="channel"]') as HTMLElement;
    act(() => { fireEvent.contextMenu(th, { clientX: 10, clientY: 10 }); });
    const columnMenu = document.querySelector(`.${KOKO_SLOT_CLASSES.columnMenu}`) as HTMLElement;
    expect(columnMenu.classList.contains("my-column-menu")).toBe(true);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(onContextClose).toHaveBeenCalledTimes(1);
    expect(onColumnClose).toHaveBeenCalledTimes(1);

    fireEvent.contextMenu(th, { clientX: 10, clientY: 10 });
    fireEvent.click(screen.getByRole("menuitem", { name: /숨기기/ }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.querySelector('th[data-column-id="channel"]')).toBeNull();
    expect(onColumnClose).toHaveBeenCalledTimes(2);
  });

  it("paginationProps.style 위에 자리 pagination 이 얹히고, 같은 속성이면 자리 값이 이긴다", () => {
    function Paged() {
      const definition = useMemo(() => defineTable<Row>({ key: "slot-pagination-style", columns: makeColumns(), data: rows }), []);
      return (
        <KokoTableScreen
          bundle={useTableFromDefinition(definition)}
          paginationProps={{ style: { backgroundColor: RED, color: RED } }}
          slotProps={{ pagination: { style: { backgroundColor: PINK } } }}
        />
      );
    }
    render(<Paged />);
    const el = document.querySelector(`.${KOKO_SLOT_CLASSES.pagination}`) as HTMLElement;
    expect(bg(el)).toBe(PINK);
    expect(getComputedStyle(el).color).toBe(RED);
  });

  it("contentProps·paginationProps 의 slotProps 는 화면의 slotProps 를 갈아 끼우지 않고 그 위에 얹힌다", () => {
    function Layered() {
      const definition = useMemo(() => defineTable<Row>({ key: "slot-layered", columns: makeColumns(), data: rows }), []);
      return (
        <KokoTableScreen
          bundle={useTableFromDefinition(definition)}
          slotProps={{ row: { className: "screen-row" }, pagination: { className: "screen-pagination" } }}
          contentProps={{ slotProps: { row: { className: "content-row" } } }}
          paginationProps={{ slotProps: { pagination: { className: "own-pagination" } } }}
        />
      );
    }
    render(<Layered />);
    for (const tr of bodyRows()) {
      expect(tr.classList.contains("screen-row")).toBe(true);
      expect(tr.classList.contains("content-row")).toBe(true);
    }
    const pagination = document.querySelector(`.${KOKO_SLOT_CLASSES.pagination}`) as HTMLElement;
    expect(pagination.classList.contains("screen-pagination")).toBe(true);
    expect(pagination.classList.contains("own-pagination")).toBe(true);
  });

  it("components.Pagination 으로 바꾼 구역은 같은 props 와 기본 부품 Default 를 받아 감싼다 — 자리 값은 Default 에 닿는다", () => {
    function OwnPagination({ Default, ...props }: PaginationProps<Row> & { Default: ComponentType<PaginationProps<Row>> }) {
      return <div data-testid="own-pagination"><Default {...props} /></div>;
    }
    function Swapped() {
      const definition = useMemo(() => defineTable<Row>({ key: "slot-swapped", columns: makeColumns(), data: rows }), []);
      return (
        <KokoTableScreen
          bundle={useTableFromDefinition(definition)}
          components={{ Pagination: OwnPagination as never }}
          slotProps={{ pagination: { className: "my-pagination" } }}
        />
      );
    }
    render(<Swapped />);
    const own = screen.getByTestId("own-pagination");
    expect(own.querySelector(".my-pagination")).not.toBeNull();
    expect(within(own).getByLabelText("페이지당 행 수")).toBeTruthy();
  });
});

describe("Provider defaults.filterInput — 필터 입력 모양 기본값", () => {
  function Screen({ slotProps }: { slotProps?: KokoTableSlotProps<Row> }) {
    const definition = useMemo(() => defineTable<Row>({ key: "filter-input-defaults", columns: makeColumns(), data: rows }), []);
    return <KokoTableScreen bundle={useTableFromDefinition(definition)} slotProps={slotProps} />;
  }
  const filterInputs = () => {
    const inputs = Array.from(document.querySelectorAll(`.${KOKO_SLOT_CLASSES.filterInput}`)) as HTMLElement[];
    expect(inputs.length).toBeGreaterThan(0);
    return inputs;
  };

  it("모양·크기를 주면 내장 필터 입력이 모두 그 모양이다", () => {
    render(
      <KokoProvider defaults={{ filterInput: { variant: "outlined", size: "medium" } }}>
        <Screen />
      </KokoProvider>,
    );
    for (const el of filterInputs()) {
      expect(el.closest(".koko-outlined"), el.outerHTML.slice(0, 120)).not.toBeNull();
      expect(el.closest(".koko-standard")).toBeNull();
      expect(el.closest(".koko-small")).toBeNull();
    }
  });

  it("자리 slotProps.filterInput 이 기본값을 이긴다", () => {
    render(
      <KokoProvider defaults={{ filterInput: { variant: "outlined", size: "medium" } }}>
        <Screen slotProps={{ filterInput: { variant: "filled" } }} />
      </KokoProvider>,
    );
    for (const el of filterInputs()) {
      expect(el.closest(".koko-filled"), el.outerHTML.slice(0, 120)).not.toBeNull();
      expect(el.closest(".koko-outlined")).toBeNull();
      // 자리 값이 주지 않은 크기는 기본값 그대로다
      expect(el.closest(".koko-small")).toBeNull();
    }
  });

  it("선택 상자도 글자 칸과 같은 모양을 받는다 — 밑줄 칸 옆에 상자 칸이 섞이지 않게", () => {
    render(
      <KokoProvider defaults={{ filterInput: { variant: "standard" } }}>
        <Screen />
      </KokoProvider>,
    );
    const channel = document.querySelector('[data-filter-field="channel"]');
    const field = channel?.querySelector(".koko-field");
    expect(field, channel?.outerHTML.slice(0, 200)).not.toBeNull();
    const wrapper = field!.closest(".koko-standard");
    expect(wrapper).not.toBeNull();
    // 모양 class 가 input 만이 아니라 .koko-field(와 MUI 의 fieldset)까지 가리킨다
    expect(wrapper!.className).toContain("[&_:is(input,.koko-field,.koko-field>fieldset)]:border-t-0");
  });

  it("중첩 Provider 는 준 키만 바꾼다", () => {
    render(
      <KokoProvider defaults={{ filterInput: { variant: "outlined" } }}>
        <KokoProvider defaults={{ filterInput: { size: "medium" } }}>
          <Screen />
        </KokoProvider>
      </KokoProvider>,
    );
    for (const el of filterInputs()) {
      expect(el.closest(".koko-outlined")).not.toBeNull();
      expect(el.closest(".koko-small")).toBeNull();
    }
  });
});

describe("filterPopover — 요약 필터의 팝오버", () => {
  const h = createColumnHelper<{ idx: number; planned_process_date: string }>();
  function Area({ slotProps }: { slotProps?: KokoTableSlotProps }) {
    const columns = useMemo(() => {
      return buildColumns([h.date({ key: "planned_process_date", header: "예정일", filter: { layout: "compact" } })]);
    }, []);
    const search = useTableSearch({ columns });
    return <FilterArea source={search} direction="grid" slotProps={slotProps} />;
  }

  // 판의 색은 jsdom 이 규칙 순서로만 이기게 해서 볼 수 없다 — 다른 규칙이 건드리지 않는 폭(440)만 본다
  it("팝오버 뿌리에 class 가 붙고, 판의 기본 폭은 남는다", () => {
    render(<Area slotProps={{ filterPopover: { className: "my-pop" } }} />);
    fireEvent.click(screen.getByRole("textbox", { name: "예정일 조건 편집" }));
    const pop = document.querySelector(`.${KOKO_SLOT_CLASSES.filterPopover}`) as HTMLElement;
    expect(pop.classList.contains("my-pop")).toBe(true);
    const paper = pop;
    expect(paper.classList.contains("w-[27.5rem]")).toBe(true);
  });
});

describe("KokoTableProvider slotProps — 앱 전체 값", () => {
  it("Provider 값 위에 표의 값이 얹히고, 같은 속성이면 표가 이긴다", () => {
    render(
      <KokoProvider slotProps={{ headerCell: { className: "app-head", style: { color: RED, backgroundColor: RED } }, row: { className: "app-row" } }}>
        <Plain slotProps={{ headerCell: { style: { backgroundColor: PINK } }, row: { className: "table-row" } }} />
      </KokoProvider>,
    );
    const th = screen.getByText("금액").closest("th")!;
    expect(th.classList.contains("app-head")).toBe(true);
    expect(getComputedStyle(th).color).toBe(RED);
    expect(bg(th)).toBe(PINK);
    for (const tr of bodyRows()) {
      expect(tr.classList.contains("app-row")).toBe(true);
      expect(tr.classList.contains("table-row")).toBe(true);
    }
  });

  it("중첩 Provider 는 바깥 위에 합쳐진다 — 안쪽이 이기고 바깥에만 있는 것은 남는다", () => {
    render(
      <KokoProvider slotProps={{ headerCell: { className: "outer", style: { color: RED, backgroundColor: RED } }, table: { className: "outer-table" } }}>
        <KokoProvider slotProps={{ headerCell: { className: "inner", style: { backgroundColor: PINK } } }}>
          <Plain />
        </KokoProvider>
      </KokoProvider>,
    );
    const th = screen.getByText("금액").closest("th")!;
    expect(th.classList.contains("outer")).toBe(true);
    expect(th.classList.contains("inner")).toBe(true);
    expect(getComputedStyle(th).color).toBe(RED);
    expect(bg(th)).toBe(PINK);
    expect(document.querySelector(".koko-table")!.classList.contains("outer-table")).toBe(true);
  });

  it("Provider 의 함수 꼴 값도 행·열을 받고, 표의 객체 값과 합쳐진다", () => {
    render(
      <KokoProvider slotProps={{ cell: ({ column }) => (column.id === "amount" ? { style: { color: RED } } : {}) }}>
        <Plain slotProps={{ cell: { className: "t" } }} />
      </KokoProvider>,
    );
    expect(getComputedStyle(amountCell("0")).color).toBe(RED);
    expect(amountCell("0").classList.contains("t")).toBe(true);
    const customer = document.querySelector('tbody tr[data-row-id="0"] td[data-column-id="customer"]') as HTMLElement;
    expect(getComputedStyle(customer).color).not.toBe(RED);
    expect(customer.classList.contains("t")).toBe(true);
  });

  it("Provider 값은 KokoTableScreen 안에서 한 번만 걸린다 — 핸들러가 두 번 불리지 않는다", () => {
    const onRow = vi.fn();
    const onPagination = vi.fn();
    function Screen() {
      const definition = useMemo(() => defineTable<Row>({ key: "slot-provider-once", columns: makeColumns(), data: rows }), []);
      return <KokoTableScreen bundle={useTableFromDefinition(definition)} />;
    }
    render(
      <KokoProvider slotProps={{ row: { onClick: onRow }, pagination: { onClick: onPagination }, filterInput: { className: "app-input" } }}>
        <Screen />
      </KokoProvider>,
    );
    act(() => { fireEvent.click(bodyRows()[0]!); });
    expect(onRow).toHaveBeenCalledTimes(1);
    act(() => { fireEvent.click(document.querySelector(`.${KOKO_SLOT_CLASSES.pagination}`)!); });
    expect(onPagination).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll(".app-input").length).toBeGreaterThan(0);
  });

  it("표 밖에서 그린 부품(FilterArea·Pagination)에도 Provider 값이 닿는다", () => {
    function Parts() {
      const { search, data } = useScreen();
      return (
        <>
          <FilterArea source={search} />
          <Pagination source={paginationSource(search, data)} />
        </>
      );
    }
    render(
      <KokoProvider slotProps={{ filterLabel: { style: { color: RED } }, pagination: { className: "app-pagination" } }}>
        <Parts />
      </KokoProvider>,
    );
    const labels = Array.from(document.querySelectorAll(`.${KOKO_SLOT_CLASSES.filterLabel}`)) as HTMLElement[];
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) expect(getComputedStyle(label).color).toBe(RED);
    expect(document.querySelector(`.${KOKO_SLOT_CLASSES.pagination}`)!.classList.contains("app-pagination")).toBe(true);
  });

  it("Provider 와 표에 함수 꼴 row 를 같이 줘도, 행 하나를 선택하면 그 행만 다시 그려진다", () => {
    const calls: Record<string, number> = {};
    const appRow: KokoTableSlotProps<Row>["row"] = ({ row }) => {
      calls[row.id] = (calls[row.id] ?? 0) + 1;
      return {};
    };
    const appSlots: KokoTableSlotProps<Row> = { row: appRow };
    const tableSlots: KokoTableSlotProps<Row> = { row: () => ({ className: "t" }) };
    const data = makeRows(10);
    function Harness() {
      const { table, data: tableData } = useScreen({ data, pageSize: 10, tableOptions: { enableRowSelection: true } });
      return <TableContent table={table} content={contentSource(tableData)} selectOnRowClick slotProps={{ ...tableSlots }} />;
    }
    render(<KokoProvider slotProps={appSlots}><Harness /></KokoProvider>);
    const before = { ...calls };
    act(() => { fireEvent.click(bodyRows()[2]!); });
    expect(Object.keys(calls).filter((id) => calls[id] !== before[id])).toEqual(["2"]);
    expect(bodyRows()[2]!.classList.contains("t")).toBe(true);
  });
});

describe("combineSlotValues — 두 겹 합치기", () => {
  it("같은 두 값이면 같은 결과를 돌려주고, 한쪽이 없으면 다른 쪽 그대로다", () => {
    const a = { className: "a" };
    const b = { className: "b", style: { padding: 8 } };
    expect(combineSlotValues(a, b)).toBe(combineSlotValues(a, b));
    expect(combineSlotValues(a, undefined)).toBe(a);
    expect(combineSlotValues(undefined, b)).toBe(b);
    expect(combineSlotValues(a, b)).toEqual({ className: "a b", style: { padding: 8 } });
  });

  it("거짓 값(`cond && {...}`)은 빈 값으로 친다", () => {
    const a = { className: "a" };
    expect(combineSlotValues<unknown>(false, a)).toBe(a);
    expect(combineSlotValues<unknown>(a, false)).toBe(a);
  });

  it("어느 한쪽이 함수 꼴이면 결과도 함수 꼴이고, 뒤가 이긴다", () => {
    const outer = (ctx: { n: number }) => ({ className: `o${ctx.n}`, title: "바깥" });
    const inner = { title: "안" };
    const combined = combineSlotValues<unknown>(outer, inner) as (ctx: { n: number }) => Record<string, unknown>;
    expect(typeof combined).toBe("function");
    expect(combined({ n: 2 })).toEqual({ className: "o2", title: "안" });
  });
});

describe("상태 class — koko-selected · koko-editing · koko-error · koko-pinned", () => {
  const editableColumns = () => buildColumns<Row>([
    helper.text({ key: "customer", header: "거래처" }).setEdit(true),
    helper.number({ key: "amount", header: "금액" }).setEdit(true),
  ]);

  it("상수 이름이 정한 그대로다", () => {
    expect(KOKO_STATE_CLASSES).toEqual({
      selected: "koko-selected", editing: "koko-editing", error: "koko-error", pinned: "koko-pinned",
    });
  });

  it("선택한 행에만 koko-selected 가 붙고, 해제하면 빠진다. \"&.koko-selected\" 로 색을 건다", () => {
    render(<Plain selectOnRowClick slotProps={{ row: ({ row }) => ({ style: { backgroundColor: row.getIsSelected() ? PINK : undefined } }) }} />);
    expect(document.querySelectorAll(`tr.${KOKO_STATE_CLASSES.selected}`).length).toBe(0);
    act(() => { fireEvent.click(bodyRows()[1]!); });
    expect(bodyRows().map((tr) => tr.classList.contains(KOKO_STATE_CLASSES.selected))).toEqual([false, true, false]);
    expect(bg(bodyRows()[1]!)).toBe(PINK);
    act(() => { fireEvent.click(bodyRows()[1]!); });
    expect(bodyRows()[1]!.classList.contains(KOKO_STATE_CLASSES.selected)).toBe(false);
  });

  it("칸 편집 중인 칸에 koko-editing 이 붙고, 닫으면 빠진다", () => {
    function Harness() {
      const columns = useMemo(() => editableColumns(), []);
      const { table, data } = useScreen({ columns });
      return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell" }} />;
    }
    render(<Harness />);
    expect(document.querySelectorAll(`.${KOKO_STATE_CLASSES.editing}`).length).toBe(0);
    act(() => { fireEvent.doubleClick(screen.getByText("ACME")); });
    const editingCells = Array.from(document.querySelectorAll(`td.${KOKO_STATE_CLASSES.editing}`));
    expect(editingCells.length).toBe(1);
    expect(editingCells[0]!.getAttribute("data-column-id")).toBe("customer");
    act(() => { fireEvent.keyDown(screen.getByRole("textbox", { name: "값 입력" }), { key: "Escape" }); });
    expect(document.querySelectorAll(`.${KOKO_STATE_CLASSES.editing}`).length).toBe(0);
  });

  it("행 편집 중인 행에 koko-editing 이 붙는다", () => {
    function Harness() {
      const columns = useMemo(() => editableColumns(), []);
      const { table, data } = useScreen({ columns, tableOptions: { getRowId: (r) => String(r.idx) } });
      return <TableContent table={table} content={contentSource(data)} editing={{ mode: "row", rowId: "3", onCommit: () => {} }} />;
    }
    render(<Harness />);
    const rowsEditing = Array.from(document.querySelectorAll(`tr.${KOKO_STATE_CLASSES.editing}`));
    expect(rowsEditing.map((tr) => tr.getAttribute("data-row-id"))).toEqual(["3"]);
  });

  it("검증 오류가 있는 칸에 koko-error 가 붙는다", () => {
    render(<Plain fieldErrors={{ "0": { amount: { message: "금액 오류" } } }} />);
    const errors = Array.from(document.querySelectorAll(`td.${KOKO_STATE_CLASSES.error}`));
    expect(errors.length).toBe(1);
    expect(errors[0]).toBe(amountCell("0"));
  });

  it("고정 열의 본문·헤더 칸에 koko-pinned 가 붙고, 다른 열에는 없다", () => {
    function Harness() {
      const { table, data } = useScreen({ tableOptions: { enableColumnPinning: true, initialState: { columnPinning: { left: ["channel"] } } } });
      return <TableContent table={table} content={contentSource(data)} />;
    }
    render(<Harness />);
    const pinned = Array.from(document.querySelectorAll(`.${KOKO_STATE_CLASSES.pinned}`));
    expect(pinned.length).toBe(rows.length + 1);
    expect(pinned.every((el) => el.getAttribute("data-column-id") === "channel")).toBe(true);
    expect(document.querySelector(`th[data-column-id="channel"]`)!.classList.contains(KOKO_STATE_CLASSES.pinned)).toBe(true);
  });
});

describe("피벗 표의 자리 — headerCell · row · cell · totalRow", () => {
  const result = () => runClientPivot(rows, {
    axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "month" }]],
    values: [{ agg: "SUM", source: "amount" }],
  });
  const bodyRowsOf = (container: HTMLElement) =>
    Array.from(container.querySelectorAll(`tbody tr.${KOKO_SLOT_CLASSES.row}`)) as HTMLElement[];

  it("slotProps 없이도 자리마다 class 가 붙는다", () => {
    const { container } = render(<PivotTable result={result()} />);
    const heads = Array.from(container.querySelectorAll("thead th")) as HTMLElement[];
    expect(heads.length).toBeGreaterThan(0);
    expect(heads.every((th) => th.classList.contains(KOKO_SLOT_CLASSES.headerCell))).toBe(true);
    const body = bodyRowsOf(container);
    expect(body.length).toBeGreaterThan(0);
    for (const tr of body) {
      const cells = Array.from(tr.querySelectorAll("td"));
      expect(cells.every((td) => td.classList.contains(KOKO_SLOT_CLASSES.cell))).toBe(true);
    }
    const total = container.querySelectorAll(`tfoot tr.${KOKO_SLOT_CLASSES.totalRow}`);
    expect(total.length).toBe(1);
    // 합계 줄은 본문 줄 자리가 아니다
    expect(total[0]!.classList.contains(KOKO_SLOT_CLASSES.row)).toBe(false);
  });

  it("자리 값의 style·className 이 기본 스타일 위에 얹힌다", () => {
    const { container } = render(
      <PivotTable
        result={result()}
        slotProps={{
          headerCell: { style: { backgroundColor: PINK }, className: "my-head" },
          row: { className: "my-row" },
          cell: { style: { color: RED } },
          totalRow: { style: { backgroundColor: PINK }, className: "my-total" },
        }}
      />,
    );
    const heads = Array.from(container.querySelectorAll("thead th")) as HTMLElement[];
    for (const th of heads) {
      expect(th.classList.contains("my-head")).toBe(true);
      expect(bg(th)).toBe(PINK);
    }
    // 기본 굵기는 남는다
    expect(heads[1]!.classList.contains("font-semibold")).toBe(true);
    for (const tr of bodyRowsOf(container)) {
      expect(tr.classList.contains("my-row")).toBe(true);
      for (const td of Array.from(tr.querySelectorAll("td"))) expect(getComputedStyle(td).color).toBe(RED);
    }
    const total = container.querySelector(`tfoot tr.${KOKO_SLOT_CLASSES.totalRow}`) as HTMLElement;
    expect(total.classList.contains("my-total")).toBe(true);
    expect(bg(total)).toBe(PINK);
  });

  it("VirtualPivotTable 은 자리 값을 그대로 넘긴다", () => {
    const { container } = render(
      <VirtualPivotTable result={result()} maxHeight={400} virtualize={false} slotProps={{ row: { className: "my-row" } }} />,
    );
    const body = bodyRowsOf(container);
    expect(body.length).toBeGreaterThan(0);
    expect(body.every((tr) => tr.classList.contains("my-row"))).toBe(true);
  });
});

describe("밀도가 표 밖까지 — 필터 구역·페이지네이션 여백", () => {
  function Screen({ density }: { density?: "compact" | "comfortable" | "spacious" }) {
    const definition = useMemo(() => defineTable<Row>({
      key: `surround-density-${density ?? "none"}`, columns: makeColumns(), data: rows,
    }), [density]);
    return <KokoTableScreen bundle={useTableFromDefinition(definition)} title="주문" density={density} />;
  }
  const filterBox = () => document.querySelector(`.${KOKO_SLOT_CLASSES.filter}`) as HTMLElement;
  const paginationBox = () => document.querySelector(`.${KOKO_SLOT_CLASSES.pagination}`) as HTMLElement;

  it("밀도가 없으면 키트의 필터와 페이지네이션 여백을 따른다", () => {
    render(withKit(<Screen />));
    const [filter, page] = kit === "mui" ? [20, 16] : kit === "shadcn" ? [0, 12] : [12, kit === "mantine" ? 12 : 8];
    expect(getComputedStyle(filterBox()).paddingTop).toBe(filter + "px");
    expect(getComputedStyle(paginationBox()).paddingBlock).toBe(page + "px");
  });

  it("화면 density=compact 가 필터 틀과 페이지네이션 여백을 좁힌다", () => {
    render(<Screen density="compact" />);
    expect(getComputedStyle(filterBox()).paddingTop).toBe("8px");
    expect(getComputedStyle(paginationBox()).paddingBlock).toBe("4px");
  });

  it("comfortable 은 그 사이다", () => {
    render(<Screen density="comfortable" />);
    expect(getComputedStyle(filterBox()).paddingTop).toBe("12px");
    expect(getComputedStyle(paginationBox()).paddingBlock).toBe("6px");
  });

  it("Provider defaults.density 가 표 밖에서 그린 부품에도 닿고, 자리 style 가 그 위에서 이긴다", () => {
    function Parts() {
      const { search, data } = useScreen();
      return <Pagination source={paginationSource(search, data)} />;
    }
    const a = render(<KokoProvider defaults={{ density: "compact" }}><Parts /></KokoProvider>);
    expect(getComputedStyle(paginationBox()).paddingBlock).toBe("4px");
    a.unmount();
    render(
      <KokoProvider defaults={{ density: "compact" }} slotProps={{ pagination: { style: { paddingBlock: 24 } } }}>
        <Parts />
      </KokoProvider>,
    );
    expect(getComputedStyle(paginationBox()).paddingBlock).toBe("24px");
  });

  it("PaginationArea dense 는 밀도보다 앞선다", () => {
    function Parts() {
      const { search, data } = useScreen();
      return <Pagination source={paginationSource(search, data)} density="spacious" dense />;
    }
    render(<Parts />);
    expect(getComputedStyle(paginationBox()).paddingBlock).toBe("0");
  });
});

describe("자리마다 — 앞에서 보지 않은 함수 꼴 값과 style 가 닿는 곳", () => {
  it("함수 꼴 headerCell 은 header·column 을, row 는 행 값을, cell 은 칸 값을 받는다", () => {
    render(
      <Plain
        slotProps={{
          headerCell: ({ header, column }) => (column.id === "amount" ? { className: `head-${header.id}` } : {}),
          row: ({ row }) => ({ className: `channel-${row.original.channel}` }),
          cell: ({ cell, column }) => (column.id === "amount" && cell.getValue() === 5000 ? { style: { color: RED } } : {}),
        }}
      />,
    );
    expect(screen.getByText("금액").closest("th")!.classList.contains("head-amount")).toBe(true);
    expect(screen.getByText("거래처").closest("th")!.className).not.toMatch(/head-/);
    // 행 id 는 기본값(행 순번)이라 rows 의 자리와 같다
    for (const tr of bodyRows()) {
      const channel = rows[Number(tr.getAttribute("data-row-id"))]!.channel;
      expect(tr.classList.contains(`channel-${channel}`)).toBe(true);
    }
    expect(getComputedStyle(amountCell("1")).color).toBe(RED); // 5000
    expect(getComputedStyle(amountCell("0")).color).not.toBe(RED); // 1000
  });

  it("filterInput 의 style 가 내장 입력마다 닿는다", () => {
    function Parts() {
      const { search } = useScreen();
      return <FilterArea source={search} direction="grid" slotProps={{ filterInput: { style: { backgroundColor: PINK } } }} />;
    }
    render(<Parts />);
    const inputs = Array.from(document.querySelectorAll(`.${KOKO_SLOT_CLASSES.filterInput}`)) as HTMLElement[];
    expect(inputs.length).toBeGreaterThan(0);
    for (const el of inputs) expect(bg(el), el.outerHTML.slice(0, 120)).toBe(PINK);
  });

  // 판의 색·폭은 jsdom 이 규칙 순서로만 이기게 해서 볼 수 없다 — 뿌리(Modal)에 같은 class 로 합쳐지는 z-index 로 style 가 닿았는지 본다
  it("filterPopover 의 style 가 팝오버 뿌리에 닿는다", () => {
    const h = createColumnHelper<{ idx: number; planned_process_date: string }>();
    function Area() {
      const columns = useMemo(() => {
        return buildColumns([h.date({ key: "planned_process_date", header: "예정일", filter: { layout: "compact" } })]);
      }, []);
      const search = useTableSearch({ columns });
      return <FilterArea source={search} direction="grid" slotProps={{ filterPopover: { style: { zIndex: 1999 } } }} />;
    }
    render(<Area />);
    fireEvent.click(screen.getByRole("textbox", { name: "예정일 조건 편집" }));
    const pop = document.querySelector(`.${KOKO_SLOT_CLASSES.filterPopover}`) as HTMLElement;
    expect(getComputedStyle(pop).zIndex).toBe("1999");
  });

  it("contextMenu · columnMenu 의 style 가 메뉴 뿌리에 닿는다", () => {
    function Screen() {
      const definition = useMemo(() => defineTable<Row>({ key: "slot-menu-style", columns: makeColumns(), data: rows }), []);
      return (
        <KokoTableScreen
          bundle={useTableFromDefinition(definition)}
          slotProps={{ contextMenu: { style: { zIndex: 1998 } }, columnMenu: { style: { zIndex: 1997 } } }}
        />
      );
    }
    render(<Screen />);
    act(() => { fireEvent.contextMenu(bodyRows()[0]!); });
    expect(getComputedStyle(document.querySelector(`.${KOKO_SLOT_CLASSES.contextMenu}`) as HTMLElement).zIndex).toBe("1998");
    act(() => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });
    act(() => { fireEvent.contextMenu(document.querySelector('th[data-column-id="channel"]') as HTMLElement, { clientX: 10, clientY: 10 }); });
    expect(getComputedStyle(document.querySelector(`.${KOKO_SLOT_CLASSES.columnMenu}`) as HTMLElement).zIndex).toBe("1997");
  });
});
