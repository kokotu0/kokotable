import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo } from "react";
import { type TableColumnDefs } from "kokotable";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { useDataTable, useGrouping, useTableData, useTableSearch } from "kokotable/engine";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { useClientTable } from "../../../packages/core/src/definition/useDefinition";
import { columnMetaOf, contentSource, sortSource } from "kokotable/engine";
import { KokoProvider, TableContent, type ColumnMenuItemDef, type RowMenuItemDef } from "#kit";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { makeColumns, rows, useScreen, type Row } from "./fixture";

function Table(props: Partial<Omit<React.ComponentProps<typeof TableContent<Row>>, "table" | "content" | "sort">>) {
  const { table, data, search } = useScreen({ data: rows });
  return <TableContent table={table} content={contentSource(data)} sort={sortSource(search)} {...props} />;
}

const th = (columnId: string) => document.querySelector(`th[data-column-id="${columnId}"]`) as HTMLElement;
const openColumnMenu = (columnId: string) => act(() => { fireEvent.contextMenu(th(columnId), { clientX: 10, clientY: 10 }); });
const menuNames = () => screen.getAllByRole("menuitem").map((el) => el.textContent);
const closeMenu = () => act(() => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });

describe("컬럼 메뉴 — Provider menus.column", () => {
  it("add(when 으로 숫자 컬럼에만) · remove · order 가 Provider 에서 적용되고 columnMenuItems prop 이 마지막이다", () => {
    const run = vi.fn();
    const groupOnly: ColumnMenuItemDef<Row> = {
      id: "group.only", label: (ctx) => `${ctx.column.id} 로만 그룹핑`,
      when: (ctx) => columnMetaOf(ctx.column.columnDef)?.dataType === "number",
      run: (ctx) => run(ctx.column.id, ctx.kind),
    };
    render(
      <KokoProvider menus={{ column: { add: [groupOnly], remove: ["hide"], order: ["group.only"] } }}>
        <Table columnMenuItems={({ defaultItems }) => defaultItems.filter((item) => item.key !== "pin.right")} />
      </KokoProvider>,
    );
    openColumnMenu("amount");
    const names = menuNames();
    expect(names[0]).toBe("amount 로만 그룹핑");
    expect(names).not.toContain("숨기기");
    expect(names).not.toContain("오른쪽 고정");
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "amount 로만 그룹핑" })); });
    expect(run).toHaveBeenCalledWith("amount", "column");
    // 텍스트 컬럼에는 when 이 거짓
    openColumnMenu("customer");
    expect(menuNames()).not.toContain("customer 로만 그룹핑");
  });

  it("replace 로 기본 항목을 바꾸고, disabled 는 상태를 본다", () => {
    const hide = vi.fn();
    render(
      <KokoProvider
        menus={{
          column: {
            replace: [{ id: "hide", label: "치우기", run: (ctx) => hide(ctx.column.id), disabled: (ctx) => ctx.column.id === "customer" }],
          },
        }}
      >
        <Table />
      </KokoProvider>,
    );
    openColumnMenu("customer");
    expect(menuNames()).not.toContain("숨기기");
    expect(screen.getByRole("menuitem", { name: "치우기" }).getAttribute("aria-disabled")).toBe("true");
    closeMenu();
    openColumnMenu("amount");
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "치우기" })); });
    expect(hide).toHaveBeenCalledWith("amount");
  });

  it("filter.open 은 onOpenFilter 가 있을 때만, 중첩 Provider 패치는 쌓인다", () => {
    const openFilter = vi.fn();
    render(
      <KokoProvider menus={{ column: { remove: ["hide"] } }}>
        <KokoProvider menus={{ column: { remove: ["move.left", "move.right"] } }} onOpenFilter={(column) => openFilter(column.id)}>
          <Table />
        </KokoProvider>
      </KokoProvider>,
    );
    openColumnMenu("amount");
    expect(menuNames()).not.toContain("숨기기");
    expect(menuNames()).not.toContain("왼쪽으로 이동");
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "필터 열기" })); });
    expect(openFilter).toHaveBeenCalledWith("amount");
  });
});

// 열 메뉴는 열기 전에는 만들지 않는다 — 그래도 열고 닫는 동작은 그대로여야 한다
describe("컬럼 메뉴 — 키보드", () => {
  const menuButton = (columnId: string) => th(columnId).querySelector<HTMLElement>(".koko-column-menu-button")!;

  it("키보드로 처음 열어도 첫 항목에 초점이 가고, 닫으면 단추로 돌아온다", () => {
    const onFocusCapture = vi.fn();
    render(<Table headerCellProps={() => ({ onFocusCapture })} />);
    const button = menuButton("amount");
    act(() => { button.focus(); });
    expect(onFocusCapture).toHaveBeenCalled();
    // 브라우저는 단추에서 Enter 를 누르면 keydown 뒤에 click 을 낸다
    act(() => { fireEvent.keyDown(button, { key: "Enter" }); });
    act(() => { fireEvent.click(button); });
    expect(document.activeElement).toBe(screen.getAllByRole("menuitem")[0]);
    vi.useFakeTimers();
    closeMenu();
    act(() => { vi.runAllTimers(); });
    vi.useRealTimers();
    expect(document.activeElement).toBe(button);
  });
});

describe("복사와 행 메뉴", () => {
  const writeText = vi.fn(() => Promise.resolve());
  beforeEach(() => { Object.assign(navigator, { clipboard: { writeText } }); writeText.mockClear(); });
  afterEach(() => { Object.assign(navigator, { clipboard: undefined }); });

  it("말단 행 copy.row — 보이는 셀 값을 탭으로 이어 클립보드에 쓴다", () => {
    render(<Table />);
    act(() => { fireEvent.contextMenu(screen.getByText("ACME").closest("tr")!); });
    expect(menuNames()).toEqual(["행 복사"]);
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "행 복사" })); });
    expect(writeText).toHaveBeenCalledWith("ACME\t네이버\t5000\t2025-01-31\tx\t");
  });

  it("copy.header 는 헤더 문자열을 복사한다", () => {
    render(<Table />);
    openColumnMenu("amount");
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "헤더 복사" })); });
    expect(writeText).toHaveBeenCalledWith("금액");
  });

  it("Provider menus.row 로 사용자 항목을 더하고, 그룹 행에는 expand/collapse/expandToDepth 가 뜬다", () => {
    interface GRow { idx: number; channel: string; region: string; amount: number }
    const cols: TableColumnDefs<GRow> = defineColumns<GRow>([
      { type: "text", key: "channel", header: "채널" },
      { type: "text", key: "region", header: "지역" },
      { type: "number", key: "amount", header: "금액" },
    ]);
    const data: GRow[] = [
      { idx: 1, channel: "A", region: "서울", amount: 1 },
      { idx: 2, channel: "A", region: "부산", amount: 2 },
      { idx: 3, channel: "B", region: "서울", amount: 3 },
    ];
    const detail = vi.fn();
    const expandToDepth = vi.fn();
    const detailItem: RowMenuItemDef<GRow> = {
      id: "detail", label: "상세 보기", when: (ctx) => !!ctx.row, run: (ctx) => detail(ctx.row?.original.idx, ctx.kind),
    };
    function Harness() {
      const columns = useMemo(() => cols, []);
      const search = useTableSearch<GRow>({ columns, initial: { pagination: { pageIndex: 0, pageSize: 100 } } });
      const source = useTableData<GRow>({ columns, request: search.request, data });
      const table = useDataTable<GRow>({ columns, search, data: source });
      const group = useGrouping<GRow>({ rows: source.rows, columns, grouping: ["channel", "region"], aggregation: { amount: ["sum"] } });
      return (
        <TableContent
          table={table} content={contentSource(source)} groupItems={group.items} grouping={["channel", "region"]}
          onToggleGroup={(node) => group.expand.toggle(node.path)}
          isGroupExpanded={(node) => group.expand.isExpanded(node.path)}
          onExpandGroupToDepth={(depth) => { expandToDepth(depth); group.expand.expandToDepth(depth); }}
          groupedColumnMode="reorder"
        />
      );
    }
    render(
      <KokoProvider menus={{ row: { add: [detailItem] } }}>
        <Harness />
      </KokoProvider>,
    );
    act(() => { fireEvent.contextMenu(screen.getByText("A").closest("tr")!); });
    expect(menuNames()).toEqual(["이 그룹 펼치기", "1단계까지 펼치기 (지역)", "하위 펼치기"]);
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "이 그룹 펼치기" })); });
    act(() => { fireEvent.contextMenu(screen.getByText("A").closest("tr")!); });
    expect(menuNames()[0]).toBe("이 그룹 접기");
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "1단계까지 펼치기 (지역)" })); });
    expect(expandToDepth).toHaveBeenCalledWith(1);
    act(() => { fireEvent.contextMenu(screen.getByText("A").closest("tr")!); });
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "하위 펼치기" })); });
    expect(expandToDepth).toHaveBeenCalledWith(2);
    // 말단 행: copy.row + 사용자 항목 ("부산" 은 그룹 행에도 있으므로 depth 속성이 없는 행을 고른다)
    const leaf = screen.getAllByText("부산").map((el) => el.closest("tr")!).find((tr) => !tr.hasAttribute("data-group-depth"))!;
    act(() => { fireEvent.contextMenu(leaf); });
    expect(menuNames()).toEqual(["행 복사", "상세 보기"]);
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "상세 보기" })); });
    expect(detail).toHaveBeenCalledWith(2, "row");
  });
});

/**
 * `KokoTableScreen` 경로에서 열 머리 메뉴의 "그룹 기준에 추가".
 *
 * 그룹 바에는 `grouping.setGrouping` 이 바로 갔는데 `TableContent` 에는 안 갔다. 메뉴 항목은
 * `ctx.setGrouping`(= `onGroupingChange`) 이 있을 때만 생기므로, 그룹핑을 켠 표인데도 메뉴에만 항목이 없었다.
 */
describe("TableScreen — 열 머리 메뉴의 그룹 기준", () => {
  function Screen() {
    const definition = useMemo(() => tableOptions<Row>({
      key: "menu-grouping",
      columns: makeColumns(),
      data: rows,
      grouping: { enabled: true },
    }), []);
    return <KokoTableScreen bundle={useClientTable(definition)} />;
  }

  it("그룹핑을 켠 표면 메뉴에 '그룹 기준에 추가' 가 있다", () => {
    render(<Screen />);
    openColumnMenu("channel");
    expect(menuNames()).toContain("그룹 기준에 추가");
    closeMenu();
  });
});
