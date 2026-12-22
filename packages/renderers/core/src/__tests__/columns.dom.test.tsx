import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState, type ReactNode } from "react";
import type { Header, Row as TanRow, Table } from "@tanstack/react-table";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../../core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../../core/src/columns/helper";
import { useDataTable, useTableData, useTableSearch } from "kokotable/engine";
import { sortSource } from "kokotable/engine";
import type { SortSource } from "../../../../core/src/types/sources";
import {
  COLUMN_DRAG_TYPE, KokoHeadlessProvider, EN_LABELS, DEFAULT_LABELS, headlessColumnMenuDefs, headlessRowMenuDefs, withMenuIcons,
  useColumnMenu, useColumnPinning, useColumnVisibility, useHeaderCell, useRowContextMenu, useSortControl,
  useResizeWidth, clampWidth,
  type MenuEntry,
} from "kokotable/renderers/core";

// 화면 키트 없이 훅만으로 표 머리 · 메뉴를 그려 본다 — 두 번째 키트가 이 훅만 보고 같은 기능을 낼 수 있는지 확인한다

interface Row {
  idx: number;
  customer: string;
  amount: number;
  memo: string;
}

const helper = createColumnHelper<Row>();
function makeColumns(): TableColumnDefs<Row> {
  return buildColumns<Row>([
    helper.text({ key: "customer", header: "거래처" }).setGroup(true),
    helper.number({ key: "amount", header: "금액" }),
    helper.text({ key: "memo", header: "메모" }),
  ]);
}

const data: Row[] = [
  { idx: 1, customer: "가", amount: 300, memo: "a" },
  { idx: 2, customer: "나", amount: 100, memo: "b" },
  { idx: 3, customer: "다", amount: 200, memo: "c" },
];

afterEach(cleanup);

if (typeof (window as unknown as { DragEvent?: unknown }).DragEvent === "undefined") {
  (window as unknown as { DragEvent: unknown }).DragEvent = class DragEvent extends MouseEvent {};
}

function useHarness() {
  const columns = useMemo(() => makeColumns(), []);
  const search = useTableSearch<Row>({ columns, initial: { pagination: { pageIndex: 0, pageSize: 10 } } });
  const tableData = useTableData<Row>({ columns, request: search.request, data });
  const table = useDataTable<Row>({ columns, search, data: tableData, tableOptions: { enableColumnPinning: true } });
  const sort = useMemo(() => sortSource(search), [search]);
  return { columns, search, table, sort };
}

function Entries({ entries }: { entries: MenuEntry[] }) {
  return (
    <ul role="menu">
      {entries.map((entry) => entry.divider
        ? <li key={entry.key} role="separator" />
        : (
          <li key={entry.key} role="menuitem" data-menu-key={entry.key} aria-disabled={entry.disabled || undefined}>
            <button type="button" disabled={entry.disabled} onClick={entry.onSelect}>{entry.label}</button>
          </li>
        ))}
    </ul>
  );
}

function PlainColumnMenu({ table, header, sort, anchor, onClose }: {
  table: Table<Row>; header: Header<Row, unknown>; sort: SortSource; anchor: HTMLElement | { top: number; left: number };
  onClose: () => void;
}) {
  const menu = useColumnMenu({ table, column: header.column, header, sort, anchor, onAnchorClose: onClose });
  if (!menu.open) return null;
  return (
    <div className={menu.className} data-testid={`menu-${header.column.id}`}>
      <Entries entries={menu.entries} />
    </div>
  );
}

function PlainHeader({ header, table, sort, dropTarget, onDropTargetChange }: {
  header: Header<Row, unknown>; table: Table<Row>; sort: SortSource;
  dropTarget: { id: string; side: "before" | "after" } | null;
  onDropTargetChange: (next: { id: string; side: "before" | "after" } | null) => void;
}) {
  const cell = useHeaderCell(header, { table, sort, dropTarget, onDropTargetChange });
  return (
    <th
      className={cell.className}
      data-column-id={header.column.id}
      aria-sort={cell.sortDirection === "asc" ? "ascending" : cell.sortDirection === "desc" ? "descending" : undefined}
      data-drop-side={cell.dropSide ?? undefined}
      {...cell.dragHandlers}
      onContextMenu={cell.onContextMenu}
    >
      {cell.sortable ? (
        <span role="button" tabIndex={0} className="sort" {...cell.sortHandlers}>{cell.content}</span>
      ) : cell.content}
      {cell.multiSortIndex !== null && <sup>{cell.multiSortIndex}</sup>}
      {cell.menu.enabled && (
        <button type="button" aria-label={`menu-${header.column.id}`} onClick={(event) => cell.menu.open(event.currentTarget)}>
          ⋮
        </button>
      )}
      {cell.menu.enabled && cell.menu.anchor && (
        <PlainColumnMenu table={table} header={header} sort={sort} anchor={cell.menu.anchor} onClose={cell.menu.close} />
      )}
    </th>
  );
}

function VisibilityPanel({ table }: { table: Table<Row> }) {
  const visibility = useColumnVisibility(table, { onReset: () => table.resetColumnVisibility() });
  return (
    <div data-testid="visibility">
      <span data-testid="visible-count">{visibility.visibleCount}/{visibility.total}</span>
      <button type="button" onClick={visibility.hideAll} disabled={visibility.noneVisible}>hide-all</button>
      <button type="button" onClick={visibility.showAll} disabled={visibility.allVisible}>show-all</button>
      {visibility.columns.map((column) => (
        <label key={column.id}>
          <input type="checkbox" aria-label={`show-${column.id}`} checked={column.visible} onChange={column.toggle} />
          {column.label}
        </label>
      ))}
    </div>
  );
}

function PinButtons({ table, columnId }: { table: Table<Row>; columnId: string }) {
  const pinning = useColumnPinning(table, table.getColumn(columnId)!);
  return (
    <span data-testid={`pin-${columnId}`} data-pinned={String(pinning.pinned)} data-offset={pinning.offset?.offset ?? ""}>
      <button type="button" onClick={() => pinning.pin("left")}>pin-{columnId}</button>
      <button type="button" onClick={pinning.unpin}>unpin-{columnId}</button>
    </span>
  );
}

function RowMenuBody({ table }: { table: Table<Row> }) {
  const rowMenu = useRowContextMenu({ table });
  return (
    <>
      <tbody>
        {table.getRowModel().rows.map((row: TanRow<Row>) => (
          <tr key={row.id} data-testid={`row-${row.id}`} onContextMenu={(event) => rowMenu.openRowMenu(event, { row, table })}>
            {row.getVisibleCells().map((c) => <td key={c.id}>{String(c.getValue())}</td>)}
          </tr>
        ))}
      </tbody>
      {rowMenu.contextMenu.open && (
        <tfoot>
          <tr>
            <td className={rowMenu.contextMenu.className} data-testid="context-menu"
              data-top={rowMenu.contextMenu.position?.top} data-left={rowMenu.contextMenu.position?.left}>
              <Entries entries={rowMenu.contextMenu.entries} />
            </td>
          </tr>
        </tfoot>
      )}
    </>
  );
}

function PlainTable({ extra }: { extra?: (table: Table<Row>) => ReactNode }) {
  const { table, sort } = useHarness();
  const [dropTarget, setDropTarget] = useState<{ id: string; side: "before" | "after" } | null>(null);
  return (
    <>
      <table>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <PlainHeader
                  key={header.id} header={header} table={table} sort={sort}
                  dropTarget={dropTarget} onDropTargetChange={setDropTarget}
                />
              ))}
            </tr>
          ))}
        </thead>
        <RowMenuBody table={table} />
      </table>
      <span data-testid="sorting">{JSON.stringify(table.getState().sorting)}</span>
      <span data-testid="order">{table.getVisibleLeafColumns().map((c) => c.id).join(",")}</span>
      {extra?.(table)}
    </>
  );
}

const th = (id: string) => document.querySelector(`th[data-column-id="${id}"]`) as HTMLElement;
const sorting = () => JSON.parse(screen.getByTestId("sorting").textContent!);

describe("useHeaderCell — 평범한 <table> 에서", () => {
  it("헤더 칸에 koko-header-cell class 가 붙고 정렬 버튼이 정렬을 돌린다 (Shift 는 다중 정렬)", () => {
    render(<PlainTable />);
    expect(th("amount").className).toBe("koko-header-cell");
    fireEvent.click(th("amount").querySelector(".sort")!);
    expect(sorting()).toEqual([{ id: "amount", desc: false }]);
    expect(th("amount").getAttribute("aria-sort")).toBe("ascending");
    fireEvent.click(th("amount").querySelector(".sort")!);
    expect(sorting()).toEqual([{ id: "amount", desc: true }]);
    fireEvent.click(th("customer").querySelector(".sort")!, { shiftKey: true });
    expect(sorting()).toEqual([{ id: "amount", desc: true }, { id: "customer", desc: false }]);
    expect(th("customer").querySelector("sup")?.textContent).toBe("2");
    fireEvent.keyDown(th("memo").querySelector(".sort")!, { key: "Enter" });
    expect(sorting()).toEqual([{ id: "memo", desc: false }]);
  });

  it("고정한 열의 헤더 칸에는 koko-pinned 가 더 붙는다", () => {
    render(<PlainTable extra={(table) => <PinButtons table={table} columnId="memo" />} />);
    expect(th("memo").classList.contains("koko-pinned")).toBe(false);
    fireEvent.click(screen.getByText("pin-memo"));
    expect(th("memo").className).toBe("koko-header-cell koko-pinned");
    expect(screen.getByTestId("pin-memo").dataset.pinned).toBe("left");
    expect(screen.getByTestId("pin-memo").dataset.offset).toBe("0");
    expect(screen.getByTestId("order").textContent).toBe("customer,amount,memo");
    fireEvent.click(screen.getByText("unpin-memo"));
    expect(th("memo").classList.contains("koko-pinned")).toBe(false);
    expect(screen.getByTestId("pin-memo").dataset.pinned).toBe("false");
  });

  it("헤더를 끌어 다른 헤더 위에 놓으면 열 순서가 바뀐다 (dragHandlers)", () => {
    render(<PlainTable />);
    const store = new Map<string, string>();
    const dataTransfer = {
      effectAllowed: "uninitialized", dropEffect: "none",
      get types() { return Array.from(store.keys()); },
      setData: (type: string, value: string) => { store.set(type, value); },
      getData: (type: string) => store.get(type) ?? "",
    };
    expect(th("memo").getAttribute("draggable")).toBe("true");
    fireEvent.dragStart(th("memo"), { dataTransfer });
    expect(store.get(COLUMN_DRAG_TYPE)).toBe("memo");
    // jsdom 의 사각형은 모두 0 이라 가운데가 0 — 그보다 왼쪽이면 앞(before)
    fireEvent.dragOver(th("customer"), { dataTransfer, clientX: -1 });
    expect(th("customer").dataset.dropSide).toBe("before");
    fireEvent.drop(th("customer"), { dataTransfer });
    fireEvent.dragEnd(th("memo"), { dataTransfer });
    expect(screen.getByTestId("order").textContent).toBe("memo,customer,amount");
    expect(th("customer").dataset.dropSide).toBeUndefined();
  });
});

describe("useColumnMenu — 항목이 풀리고 실행된다", () => {
  it("⋮ 로 열면 koko-column-menu 판에 정렬 · 고정 · 숨기기 항목이 있고, 누르면 동작한 뒤 닫힌다", () => {
    render(<PlainTable />);
    fireEvent.click(screen.getByLabelText("menu-amount"));
    const menu = screen.getByTestId("menu-amount");
    expect(menu.className).toBe("koko-column-menu");
    const keys = Array.from(menu.querySelectorAll("[data-menu-key]")).map((el) => (el as HTMLElement).dataset.menuKey);
    expect(keys).toEqual([
      "sort.asc", "sort.desc", "pin.left", "pin.right", "move.left", "move.right", "hide", "copy.header",
    ]);
    // 구분선은 묶음 사이에만
    expect(menu.querySelectorAll("[role=separator]").length).toBe(4);
    // 지금 할 수 없는 항목은 흐리게 두지 않고 뺀다 — 정렬 전에는 "정렬 해제" 가 없다
    expect(within(menu).queryByText("정렬 해제")).toBeNull();
    fireEvent.click(within(menu).getByText("내림차순 정렬"));
    expect(sorting()).toEqual([{ id: "amount", desc: true }]);
    expect(screen.queryByTestId("menu-amount")).toBeNull();
    // 내림차순이면 내림차순 항목 대신 정렬 해제가 보인다
    fireEvent.click(screen.getByLabelText("menu-amount"));
    const sorted = Array.from(screen.getByTestId("menu-amount").querySelectorAll("[data-menu-key]")).map((el) => (el as HTMLElement).dataset.menuKey);
    expect(sorted.slice(0, 2)).toEqual(["sort.asc", "sort.clear"]);
    fireEvent.click(screen.getByLabelText("menu-amount"));

    fireEvent.click(screen.getByLabelText("menu-amount"));
    fireEvent.click(within(screen.getByTestId("menu-amount")).getByText("왼쪽 고정"));
    expect(th("amount").classList.contains("koko-pinned")).toBe(true);

    fireEvent.click(screen.getByLabelText("menu-memo"));
    fireEvent.click(within(screen.getByTestId("menu-memo")).getByText("숨기기"));
    expect(th("memo")).toBeNull();
    // 고정은 그리는 순서(왼쪽 고정 칸 먼저)를 바꿀 뿐 열 순서 상태는 그대로다
    expect(screen.getByTestId("order").textContent).toBe("customer,amount");
  });

  it("다른 열로 정렬 중이면 정렬을 더할 수 있고, 더한 기준의 방향만 바꿔도 순서가 남는다", () => {
    render(<PlainTable />);
    const pick = (column: string, item: string) => {
      fireEvent.click(screen.getByLabelText(`menu-${column}`));
      fireEvent.click(within(screen.getByTestId(`menu-${column}`)).getByText(item));
    };
    pick("amount", "내림차순 정렬");
    pick("customer", "오름차순 정렬 추가");
    expect(sorting()).toEqual([{ id: "amount", desc: true }, { id: "customer", desc: false }]);
    pick("amount", "오름차순 정렬");
    expect(sorting()).toEqual([{ id: "amount", desc: false }, { id: "customer", desc: false }]);
    // 이미 기준인 열에는 "추가" 가 없다. 더하지 않고 고르면 그 열 하나로 바꾼다
    fireEvent.click(screen.getByLabelText("menu-amount"));
    expect(within(screen.getByTestId("menu-amount")).queryByText(/정렬 추가/)).toBeNull();
    fireEvent.click(screen.getByLabelText("menu-amount"));
    pick("amount", "정렬 해제");
    pick("amount", "내림차순 정렬");
    expect(sorting()).toEqual([{ id: "amount", desc: true }]);
  });

  it("우클릭은 커서 자리에 메뉴를 열고 문구는 Provider labels 를 따른다", () => {
    render(<KokoHeadlessProvider labels={EN_LABELS}><PlainTable /></KokoHeadlessProvider>);
    fireEvent.contextMenu(th("customer"), { clientX: 30, clientY: 40 });
    const menu = screen.getByTestId("menu-customer");
    expect(within(menu).getByText("Sort ascending")).toBeTruthy();
    fireEvent.click(within(menu).getByText("Hide"));
    expect(th("customer")).toBeNull();
  });

  it("Provider menus 패치가 헤드리스 기본 레지스트리 위에 쌓인다", () => {
    const seen: string[] = [];
    render(
      <KokoHeadlessProvider menus={{
        column: { remove: ["copy.header"], add: [{ id: "custom.log", label: "기록", run: (ctx) => seen.push(ctx.column.id) }] },
      }}>
        <PlainTable />
      </KokoHeadlessProvider>,
    );
    fireEvent.click(screen.getByLabelText("menu-memo"));
    const menu = screen.getByTestId("menu-memo");
    expect(menu.querySelector('[data-menu-key="copy.header"]')).toBeNull();
    fireEvent.click(within(menu).getByText("기록"));
    expect(seen).toEqual(["memo"]);
  });
});

describe("useRowContextMenu", () => {
  it("행 우클릭은 koko-context-menu 에 행 복사를 연다", () => {
    render(<PlainTable />);
    fireEvent.contextMenu(screen.getByTestId("row-0"), { clientX: 11, clientY: 22 });
    const menu = screen.getByTestId("context-menu");
    expect(menu.className).toBe("koko-context-menu");
    expect(menu.dataset.top).toBe("22");
    expect(menu.dataset.left).toBe("11");
    expect(Array.from(menu.querySelectorAll("[data-menu-key]")).map((el) => (el as HTMLElement).dataset.menuKey)).toEqual(["copy.row"]);
    act(() => { fireEvent.click(within(menu).getByText("행 복사")); });
    expect(screen.queryByTestId("context-menu")).toBeNull();
  });
});

describe("useColumnVisibility", () => {
  it("열 하나 · 모두를 숨기고 보인다", () => {
    render(<PlainTable extra={(table) => <VisibilityPanel table={table} />} />);
    expect(screen.getByTestId("visible-count").textContent).toBe("3/3");
    expect((screen.getByText("show-all") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("show-amount"));
    expect(screen.getByTestId("visible-count").textContent).toBe("2/3");
    expect(th("amount")).toBeNull();
    fireEvent.click(screen.getByText("hide-all"));
    expect(screen.getByTestId("visible-count").textContent).toBe("0/3");
    fireEvent.click(screen.getByText("show-all"));
    expect(screen.getByTestId("order").textContent).toBe("customer,amount,memo");
  });
});

function SortPanel() {
  const { columns, sort } = useHarness();
  const control = useSortControl({ source: sort, columns });
  return (
    <div>
      <span data-testid="placeholder">{control.current.length === 0 ? control.placeholder : ""}</span>
      {control.current.map((entry) => (
        <button key={entry.id} type="button" data-testid={`chip-${entry.id}`} onClick={entry.toggleDirection}>
          {entry.chipLabel}{entry.desc ? "↓" : "↑"}
        </button>
      ))}
      {control.remaining.map((candidate) => (
        <button key={candidate.id} type="button" onClick={() => control.add(candidate.id)}>add-{candidate.id}</button>
      ))}
      <button type="button" onClick={control.clearAll}>clear</button>
    </div>
  );
}

describe("useSortControl", () => {
  it("후보를 더하고 방향을 뒤집고 모두 푼다", () => {
    render(<SortPanel />);
    expect(screen.getByTestId("placeholder").textContent).toBe("정렬 없음");
    fireEvent.click(screen.getByText("add-amount"));
    expect(screen.getByTestId("chip-amount").textContent).toBe("금액↑");
    fireEvent.click(screen.getByText("add-customer"));
    expect(screen.getByTestId("chip-amount").textContent).toBe("1. 금액↑");
    fireEvent.click(screen.getByTestId("chip-amount"));
    // 방향을 뒤집어도 순서는 그대로다
    expect(screen.getByTestId("chip-amount").textContent).toBe("1. 금액↓");
    expect(screen.getByTestId("chip-customer").textContent).toBe("2. 거래처↑");
    fireEvent.click(screen.getByText("clear"));
    expect(screen.queryByTestId("chip-amount")).toBeNull();
  });
});

function ResizePanel({ onEnd }: { onEnd: (width: number) => void }) {
  const [width, setWidth] = useState(300);
  const handle = useResizeWidth({ width, min: 200, max: 400, onChange: setWidth, onDragEnd: onEnd });
  return <div role="separator" tabIndex={0} aria-valuenow={width} onKeyDown={handle.onKeyDown} />;
}

describe("폭 · 고정 계산", () => {
  it("useResizeWidth 는 화살표 키로 범위 안에서 폭을 바꾼다", () => {
    const ends: number[] = [];
    render(<ResizePanel onEnd={(w) => ends.push(w)} />);
    const handle = screen.getByRole("separator");
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(handle.getAttribute("aria-valuenow")).toBe("316");
    expect(ends).toEqual([316]);
    expect(clampWidth(999.6, 200, 400)).toBe(400);
  });
});

describe("아이콘 없는 기본 메뉴 정의", () => {
  it("아이콘이 없고, withMenuIcons 는 id 로 아이콘만 더한다(펼친 항목 포함)", () => {
    expect(headlessColumnMenuDefs.every((def) => def.icon === undefined)).toBe(true);
    expect(headlessRowMenuDefs.every((def) => def.icon === undefined)).toBe(true);
    const withIcons = withMenuIcons(headlessRowMenuDefs, (id) => (id.startsWith("expandToDepth.") || id === "copy.row" ? "★" : undefined));
    expect(withIcons[0]!.icon).toBe("★");
    expect(withIcons[0]!.run).toBe(headlessRowMenuDefs[0]!.run);
    expect(withIcons[1]).toBe(headlessRowMenuDefs[1]);
    const depth = withIcons.find((def) => def.id === "expandToDepth")!;
    expect(depth.icon).toBeUndefined();
    const table = { getColumn: () => undefined } as unknown as Table<Row>;
    const children = depth.items!({
      kind: "row", table, labels: DEFAULT_LABELS, copy: () => {},
      group: { node: {} as never, depth: 0, expanded: false, toggle: () => {}, subLevels: ["customer"], expandToDepth: () => {} },
    });
    expect(children.map((child) => [child.id, child.icon])).toEqual([["expandToDepth.1", "★"], ["expandToDepth.all", "★"]]);
  });
});
