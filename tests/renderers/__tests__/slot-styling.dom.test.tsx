// 자리 값(`slotProps`) — 겹친 값의 합치기 순서, 함수 꼴 값이 받는 행 · 열, 클릭 막기, 행 메모
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState, type ComponentType } from "react";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { useGrouping } from "kokotable/engine";
import { useClientTable } from "../../../packages/core/src/definition/useDefinition";
import { contentSource } from "kokotable/engine";
import { KokoProvider, TableContent, type KokoTableSlotProps, type PaginationProps, type TableContentProps } from "#kit";
import { KOKO_SLOT_CLASSES } from "kokotable/renderers/core";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { mergeSlotProps } from "../../../packages/renderers/core/src/view/slots";
import { makeColumns, makeRows, rows, useScreen, type Row } from "./fixture";

const PINK = "rgb(252, 231, 243)";
const RED = "rgb(255, 0, 0)";

const bg = (el: Element) => getComputedStyle(el).backgroundColor;
const bodyRows = () => Array.from(document.querySelectorAll("tbody tr.koko-row")) as HTMLElement[];
const amountCell = (rowId: string) =>
  document.querySelector(`tbody tr[data-row-id="${rowId}"] td[data-column-id="amount"]`) as HTMLElement;

function Plain(props: Partial<TableContentProps<Row>>) {
  const { table, data } = useScreen({ tableOptions: { enableRowSelection: true } });
  return <TableContent table={table} content={contentSource(data)} {...props} />;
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
});

describe("행의 onClick — 기본 동작과 preventDefault", () => {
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

describe("KokoTableScreen — 겹친 자리 값과 바꾼 구역", () => {
  it("contentProps·paginationProps 의 slotProps 는 화면의 slotProps 를 갈아 끼우지 않고 그 위에 얹힌다", () => {
    function Layered() {
      const definition = useMemo(() => tableOptions<Row>({ key: "slot-layered", columns: makeColumns(), data: rows }), []);
      return (
        <KokoTableScreen
          bundle={useClientTable(definition)}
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
      const definition = useMemo(() => tableOptions<Row>({ key: "slot-swapped", columns: makeColumns(), data: rows }), []);
      return (
        <KokoTableScreen
          bundle={useClientTable(definition)}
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

  it("Provider 값은 KokoTableScreen 안에서 한 번만 걸린다 — 핸들러가 두 번 불리지 않는다", () => {
    const onRow = vi.fn();
    const onPagination = vi.fn();
    function Screen() {
      const definition = useMemo(() => tableOptions<Row>({ key: "slot-provider-once", columns: makeColumns(), data: rows }), []);
      return <KokoTableScreen bundle={useClientTable(definition)} />;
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

describe("함수 꼴 자리 값", () => {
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
});
