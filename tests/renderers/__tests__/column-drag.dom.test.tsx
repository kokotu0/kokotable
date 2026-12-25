// 헤더를 끌어 다른 헤더 위에 놓으면 컬럼 순서가 바뀐다 — 라이브러리 없이 HTML5 DnD
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { useDataTable, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { TableContent } from "#kit";
import { ROW_ACTIONS_COLUMN_ID, ROW_NUMBER_COLUMN_ID, ROW_SELECT_COLUMN_ID } from "kokotable/renderers/core";
import { withDisplayColumns } from "../../../packages/renderers/core/src/view/columns/displayColumns";
import { canDropColumn, canMoveColumn, moveColumn, moveColumnTo, pinColumnGroup, setColumnGroupVisibility } from "kokotable/renderers/core";

interface Row { idx: number; a: string; b: string; c: string }
const base = defineColumns<Row>([
  { type: "text", key: "a", header: "가" },
  { type: "text", key: "b", header: "나" },
  { type: "text", key: "c", header: "다" },
]);
const rows: Row[] = [{ idx: 1, a: "1", b: "2", c: "3" }];

function fakeDataTransfer() {
  const store = new Map<string, string>();
  return {
    effectAllowed: "uninitialized", dropEffect: "none",
    get types() { return Array.from(store.keys()); },
    setData(type: string, value: string) { store.set(type, value); },
    getData(type: string) { return store.get(type) ?? ""; },
    clearData() { store.clear(); },
  };
}
if (typeof (window as unknown as { DragEvent?: unknown }).DragEvent === "undefined") {
  (window as unknown as { DragEvent: unknown }).DragEvent = class DragEvent extends MouseEvent {};
}

function Harness({ enableColumnDrag, pinned, grouping }: { enableColumnDrag?: boolean; pinned?: boolean; grouping?: string[] } = {}) {
  const columns = withDisplayColumns(base, { rowNumber: true });
  const search = useTableSearch<Row>({ columns: base, initial: grouping ? { grouping } : undefined });
  const data = useTableData<Row>({ columns: base, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns, search, data, tableOptions: pinned ? { initialState: { columnPinning: { left: ["a"] } } } : undefined });
  return (
    <>
      <TableContent table={table} content={contentSource(data)} enableColumnDrag={enableColumnDrag} grouping={grouping} />
      <span data-testid="order">{table.getVisibleLeafColumns().map((c) => c.id).join(",")}</span>
    </>
  );
}

const headerOf = (label: string) => screen.getAllByRole("columnheader").find((el) => el.textContent?.includes(label))!;

function dragTo(fromLabel: string, toLabel: string, side: "before" | "after") {
  const dt = fakeDataTransfer();
  const from = headerOf(fromLabel);
  const to = headerOf(toLabel);
  fireEvent.dragStart(from, { dataTransfer: dt });
  // jsdom 은 크기가 0 — getBoundingClientRect 를 채워 좌/우 절반을 흉내낸다
  to.getBoundingClientRect = () => ({ left: 100, width: 100, right: 200, top: 0, bottom: 20, height: 20, x: 100, y: 0, toJSON: () => ({}) });
  fireEvent.dragOver(to, { dataTransfer: dt, clientX: side === "before" ? 110 : 190 });
  fireEvent.drop(to, { dataTransfer: dt });
  fireEvent.dragEnd(from, { dataTransfer: dt });
  return { from, to, dt };
}

describe("헤더 드래그 순서 변경", () => {
  it("'가' 를 '다' 의 오른쪽 절반에 놓으면 나,다,가 순서가 된다", () => {
    render(<Harness />);
    const { dt } = dragTo("가", "다", "after");
    expect(dt.getData("text/koko-column")).toBe("a");
    expect(screen.getByTestId("order").textContent).toBe("koko-row-number,b,c,a");
  });

  it("'다' 를 '가' 의 왼쪽 절반에 놓으면 다,가,나", () => {
    render(<Harness />);
    dragTo("다", "가", "before");
    expect(screen.getByTestId("order").textContent).toBe("koko-row-number,c,a,b");
  });

  it("고정 컬럼과 고정 아닌 컬럼 사이로는 옮기지 않는다", () => {
    render(<Harness pinned />);
    expect(headerOf("가").getAttribute("data-column-id")).toBe("a");
    // getVisibleLeafColumns 는 고정을 반영하지 않는 선언 순서다 — 바뀌지 않음만 본다
    dragTo("나", "가", "before");
    expect(screen.getByTestId("order").textContent).toBe("koko-row-number,a,b,c");
    // 고정 아닌 열끼리는 여전히 된다
    dragTo("다", "나", "before");
    expect(screen.getByTestId("order").textContent).toBe("koko-row-number,a,c,b");
  });

  it("그룹핑 중인 컬럼은 끌지도, 그 자리에 놓지도 않는다", () => {
    render(<Harness grouping={["a"]} />);
    expect(headerOf("가").getAttribute("draggable")).toBeNull();
    // TanStack 은 그룹 열을 맨 앞에 둔다 — 드롭해도 그 순서가 유지된다
    const before = screen.getByTestId("order").textContent;
    dragTo("다", "가", "before");
    expect(screen.getByTestId("order").textContent).toBe(before);
  });

  it("enableColumnDrag=false 면 헤더가 draggable 이 아니고 (그룹핑 없음) 놓아도 그대로다", () => {
    render(<Harness enableColumnDrag={false} />);
    expect(headerOf("가").getAttribute("draggable")).toBeNull();
    dragTo("가", "다", "after");
    expect(screen.getByTestId("order").textContent).toBe("koko-row-number,a,b,c");
  });
});

describe("moveColumnTo / canDropColumn", () => {
  it("자기 자신·표시 전용 열은 거부한다", () => {
    let captured: Parameters<typeof canDropColumn<Row>>[0] | null = null;
    function Probe() {
      const columns = withDisplayColumns(base, { rowNumber: true });
      const search = useTableSearch<Row>({ columns: base });
      const data = useTableData<Row>({ columns: base, request: search.request, data: rows });
      const table = useDataTable<Row>({ columns, search, data });
      captured = table;
      return null;
    }
    render(<Probe />);
    const table = captured!;
    expect(canDropColumn(table, "a", "a")).toBe(false);
    expect(canDropColumn(table, "a", "koko-row-number")).toBe(false);
    expect(canDropColumn(table, "a", "b")).toBe(true);
    expect(moveColumnTo(table, "a", "b", "after")).toBe(true);
  });
});

// columnOrder.ts 가 leaf 평탄 배열만 봐서 컬럼 그룹을 몰랐다. 그룹 A 의 열을 그룹 B 사이로
// 끌면 TanStack 이 같은 그룹 헤더를 placeholder 로 두 번 그려 헤더가 `A | B | A` 로 쪼개진다.
describe("컬럼 그룹(다단 헤더) 순서·고정", () => {
  const grpA = defineColumns<Row>([
    { type: "text", key: "a", header: "가" },
    { type: "text", key: "b", header: "나" },
  ]);
  const grpB = defineColumns<Row>([
    { type: "text", key: "c", header: "다" },
    { type: "text", key: "idx", header: "라" },
  ]);
  const leaves = [...grpA, ...grpB];
  const grouped = [
    { id: "grpA", header: "묶음A", columns: grpA },
    { id: "grpB", header: "묶음B", columns: grpB },
  ] as unknown as typeof leaves;

  let api: ReturnType<typeof useDataTable<Row>> | undefined;
  function Grouped() {
    const search = useTableSearch<Row>({ columns: leaves });
    const data = useTableData<Row>({ columns: leaves, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns: grouped, search, data });
    api = table;
    return (
      <>
        <TableContent table={table} content={contentSource(data)} />
        <span data-testid="order">{table.getVisibleLeafColumns().map((c) => c.id).join(",")}</span>
      </>
    );
  }
  const order = () => screen.getByTestId("order").textContent;
  /** 0줄(그룹 줄) 헤더 셀 수 — placeholder 가 생기면 늘어난다 */
  const groupHeaderCount = () => api!.getHeaderGroups()[0]!.headers.length;

  it("같은 그룹 안에서는 그대로 움직인다", () => {
    render(<Grouped />);
    expect(canDropColumn(api!, "a", "b")).toBe(true);
    dragTo("가", "나", "after");
    expect(order()).toBe("b,a,c,idx");
    expect(groupHeaderCount()).toBe(2);
  });

  it("고정한 그룹끼리도 통째로 자리를 바꾼다", () => {
    render(<Grouped />);
    act(() => { api!.setColumnPinning({ left: ["a", "b", "c", "idx"], right: [] }); });
    act(() => { moveColumn(api!, "grpB", "left"); });
    expect(api!.getState().columnPinning.left).toEqual(["c", "idx", "a", "b"]);
    expect(groupHeaderCount()).toBe(2);
    expect(canMoveColumn(api!, "grpB", "left")).toBe(false);
  });

  it("그룹 끝 열에서 move.right 는 그룹 안에서 멈춘다", () => {
    render(<Grouped />);
    // 묶음A 의 끝은 "나"
    expect(canMoveColumn(api!, "b", "right")).toBe(false);
    expect(canMoveColumn(api!, "b", "left")).toBe(true);
    // 묶음B 의 시작은 "다" — 왼쪽으로 못 나간다
    expect(canMoveColumn(api!, "c", "left")).toBe(false);
    expect(canMoveColumn(api!, "c", "right")).toBe(true);

    act(() => { moveColumn(api!, "b", "right"); });
    expect(order()).toBe("a,b,c,idx");
  });

  it("그룹 헤더를 끌면 leaf 블록이 통째로 움직이고 헤더가 쪼개지지 않는다", () => {
    render(<Grouped />);
    expect(headerOf("묶음A").getAttribute("draggable")).toBe("true");
    expect(canDropColumn(api!, "grpA", "grpB")).toBe(true);
    dragTo("묶음A", "묶음B", "after");
    expect(order()).toBe("c,idx,a,b");
    // placeholder 가 새로 생기지 않았다
    expect(groupHeaderCount()).toBe(2);
  });

  it("그룹 안의 열에 pin 을 걸면 그룹 leaf 전체가 고정된다 — 부분 pin 은 없다", () => {
    render(<Grouped />);
    act(() => { pinColumnGroup(api!, "a", "left"); });
    expect(api!.getColumn("a")!.getIsPinned()).toBe("left");
    expect(api!.getColumn("b")!.getIsPinned()).toBe("left");
    expect(api!.getColumn("c")!.getIsPinned()).toBe(false);

    act(() => { pinColumnGroup(api!, "b", false); });
    expect(api!.getColumn("a")!.getIsPinned()).toBe(false);
    expect(api!.getColumn("b")!.getIsPinned()).toBe(false);
  });
});

// 열 고정이 표시 열을 몰랐다.
describe("열 고정 — 표시 열 자동 고정", () => {
  let api: ReturnType<typeof useDataTable<Row>> | undefined;
  function Screen() {
    const columns = withDisplayColumns(base, { rowNumber: true, selection: true });
    const search = useTableSearch<Row>({ columns: base });
    const data = useTableData<Row>({ columns: base, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns, search, data, tableOptions: { enableRowSelection: true } });
    api = table;
    return <TableContent table={table} content={contentSource(data)} />;
  }
  const pinning = () => api!.getState().columnPinning;

  it("데이터 열을 고정하면 앞쪽 표시 열(#·선택)이 고정 구역 맨 앞에 같이 들어간다", () => {
    render(<Screen />);
    act(() => { api!.getColumn("a")!.pin("left"); });
    expect(pinning().left).toEqual([ROW_SELECT_COLUMN_ID, ROW_NUMBER_COLUMN_ID, "a"]);
    // 표시 열이 구역 안에 있으므로 데이터 열의 왼쪽 오프셋이 0 이 아니다
    expect(api!.getColumn("a")!.getStart("left")).toBeGreaterThan(0);
  });

  // 고정한 열은 columnOrder 가 아니라 고정 목록의 차례로 그려진다
  it("고정한 열끼리도 끌기와 메뉴의 이동으로 보이는 순서가 바뀐다", () => {
    render(<Screen />);
    act(() => { api!.setColumnPinning({ left: ["a", "b"], right: [] }); });
    const drawn = () => screen.getAllByRole("columnheader").map((th) => th.getAttribute("data-column-id")).filter((id) => id!.length === 1);
    expect(drawn()).toEqual(["a", "b", "c"]);
    dragTo("가", "나", "after");
    expect(drawn()).toEqual(["b", "a", "c"]);
    act(() => { moveColumn(api!, "a", "left"); });
    expect(drawn()).toEqual(["a", "b", "c"]);
  });

  it("고정 구역의 끝에서는 옆 구역으로 못 옮긴다 — 눌러도 그대로인 메뉴를 켜 두지 않는다", () => {
    render(<Screen />);
    act(() => { api!.setColumnPinning({ left: ["a"], right: [] }); });
    expect(canMoveColumn(api!, "a", "right")).toBe(false);
    expect(canMoveColumn(api!, "b", "left")).toBe(false);
    expect(canMoveColumn(api!, "b", "right")).toBe(true);
  });

  it("고정을 다 풀면 표시 열도 함께 빠진다", () => {
    render(<Screen />);
    act(() => { api!.getColumn("a")!.pin("left"); });
    expect(pinning().left!.length).toBe(3);
    act(() => { api!.getColumn("a")!.pin(false); });
    expect(pinning().left).toEqual([]);
  });

  // 행 액션 열만 오른쪽에 고정해 두는 화면
  it("직접 고정한 표시 열은 데이터 열 고정이 없어도 남는다", () => {
    function WithPinnedActions() {
      const columns = withDisplayColumns(base, {
        rowNumber: true,
        rowActions: { render: () => <button type="button">수정</button> },
      });
      const search = useTableSearch<Row>({ columns: base });
      const data = useTableData<Row>({ columns: base, request: search.request, data: rows });
      const table = useDataTable<Row>({
        columns, search, data,
        tableOptions: { initialState: { columnPinning: { right: [ROW_ACTIONS_COLUMN_ID] } } },
      });
      api = table;
      return <TableContent table={table} content={contentSource(data)} />;
    }
    render(<WithPinnedActions />);
    expect(api!.getState().columnPinning.right).toEqual([ROW_ACTIONS_COLUMN_ID]);
    // 행 액션 셀이 sticky 로 선다
    const cell = document.querySelector(`tbody td[data-column-id="${ROW_ACTIONS_COLUMN_ID}"]`) as HTMLElement;
    expect(getComputedStyle(cell).position).toBe("sticky");
  });
});

/**
 * 머리만 묶은 선언을 `tableOptions.columns` 로 주면 그것이 `columns` 를 **통째로** 덮어
 * 표시 전용 열(번호·선택·확장·행 액션)이 조용히 사라졌다. 화면에서는 "묶음 머리를 켰더니
 * 체크박스와 행 액션이 없다" 로 나타난다 — 저장소 사용자가 스토리에서 잡았다.
 */
describe("묶음 선언이 표시 전용 열을 밀어내지 않는다", () => {
  const grp = defineColumns<Row>([
    { type: "text", key: "a", header: "가" },
    { type: "text", key: "b", header: "나" },
  ]);
  const loose = defineColumns<Row>([{ type: "text", key: "c", header: "다" }]);
  const leaves = [...grp, ...loose];
  const declared = [{ id: "grp", header: "묶음", columns: grp }, ...loose] as unknown as typeof leaves;

  function Grouped({ withDeclared }: { withDeclared: boolean }) {
    const withDisplay = withDisplayColumns(leaves, {
      rowNumber: true, selection: true, rowActions: { render: () => <button type="button">수정</button> },
    });
    const search = useTableSearch<Row>({ columns: leaves });
    const data = useTableData<Row>({ columns: leaves, request: search.request, data: rows });
    const table = useDataTable<Row>({
      columns: withDisplay, search, data,
      tableOptions: withDeclared ? { columns: declared as never } : undefined,
    });
    return (
      <>
        <TableContent table={table} content={contentSource(data)} />
        <span data-testid="order">{table.getVisibleLeafColumns().map((c) => c.id).join(",")}</span>
      </>
    );
  }

  const order = () => screen.getByTestId("order").textContent!.split(",");

  it("묶음 선언을 줘도 표시 열이 그대로 있고 자리도 같다", () => {
    const plain = render(<Grouped withDeclared={false} />);
    const before = order();
    plain.unmount();
    render(<Grouped withDeclared />);
    const after = order();

    // 묶음 선언은 **머리만** 묶는다 — 보이는 잎 목록은 묶지 않았을 때와 완전히 같아야 한다
    expect(after).toEqual(before);
    for (const id of [ROW_NUMBER_COLUMN_ID, ROW_SELECT_COLUMN_ID, ROW_ACTIONS_COLUMN_ID]) {
      expect(after).toContain(id);
    }
    expect(after.indexOf(ROW_NUMBER_COLUMN_ID)).toBeLessThan(after.indexOf("a"));
    expect(after.indexOf(ROW_ACTIONS_COLUMN_ID)).toBe(after.length - 1);
    expect(after.indexOf("a")).toBeLessThan(after.indexOf("b"));
    expect(after.indexOf("b")).toBeLessThan(after.indexOf("c"));
  });

  it("묶음 머리는 그대로 그려진다 — 끼워 넣은 표시 열이 묶음을 쪼개지 않는다", () => {
    const { container } = render(<Grouped withDeclared />);
    expect(container.querySelectorAll("thead tr").length).toBe(2);
    const groupCell = screen.getByText("묶음").closest("th") as HTMLElement;
    expect(groupCell.getAttribute("colspan")).toBe("2");
  });
});

/**
 * `<colgroup>` 이 그려지는 순서를 안 따르면 `table-layout: fixed` 에서 **열마다 남의 폭을 쓴다.**
 * 고정이 걸린 순간에만 어긋난다 — `getVisibleLeafColumns()` 는 고정을 반영하지 않는데
 * 본문 셀과 머리는 반영하기 때문이다. 저장소 사용자가 묶음 머리에서 품목을 고정하다 잡았다.
 */
describe("colgroup 은 그려지는 순서를 따른다 — 고정이 걸렸을 때", () => {
  const g1 = defineColumns<Row>([
    { type: "text", key: "a", header: "가", size: 100 },
    { type: "text", key: "b", header: "나", size: 200 },
  ]);
  const g2 = defineColumns<Row>([{ type: "text", key: "c", header: "다", size: 300 }]);
  const leaves = [...g1, ...g2];
  const declared = [
    { id: "g1", header: "묶음1", columns: g1 },
    { id: "g2", header: "묶음2", columns: g2 },
  ] as unknown as typeof leaves;

  let api: ReturnType<typeof useDataTable<Row>> | null = null;
  function Pinned() {
    const search = useTableSearch<Row>({ columns: leaves });
    const data = useTableData<Row>({ columns: leaves, request: search.request, data: rows });
    const table = useDataTable<Row>({
      columns: leaves, search, data,
      tableOptions: { columns: declared as never, enableColumnResizing: true, columnResizeMode: "onChange" },
    });
    api = table;
    return <TableContent table={table} content={contentSource(data)} />;
  }

  it("다를 왼쪽에 고정하면 colgroup 도 다 · 가 · 나 순이 된다", () => {
    const { container } = render(<Pinned />);
    const colWidths = () =>
      Array.from(container.querySelectorAll("colgroup col")).map((c) => (c as HTMLElement).style.width);
    const colIds = () =>
      Array.from(container.querySelectorAll("colgroup col")).map((c) => c.getAttribute("data-column-id"));
    const leafRow = () => {
      const rows = container.querySelectorAll("thead tr");
      return Array.from(rows[rows.length - 1]!.querySelectorAll("th"))
        .map((th) => th.getAttribute("data-column-id"));
    };

    expect(leafRow()).toEqual(["a", "b", "c"]);
    expect(colWidths()).toEqual(["100px", "200px", "300px"]);

    act(() => { api!.setColumnPinning({ left: ["c"], right: [] }); });

    // 머리와 본문은 고정 순서로 움직인다
    expect(leafRow()).toEqual(["c", "a", "b"]);
    const bodyIds = Array.from(container.querySelectorAll("tbody tr:first-of-type td"))
      .map((td) => td.getAttribute("data-column-id"));
    expect(bodyIds).toEqual(["c", "a", "b"]);
    // colgroup 도 같이 움직여야 한다 — 안 그러면 다(300)가 가(100)의 폭을 쓴다
    expect(colWidths()).toEqual(["300px", "100px", "200px"]);
    // `<col>` 에 열 id 가 붙어 있어 폭 비율로 짐작하지 않고 바로 대조할 수 있다
    expect(colIds()).toEqual(leafRow());
  });
});

/**
 * 손잡이를 잡으면 폭 조절과 **컬럼 순서 드래그가 함께** 시작됐다. 네이티브 HTML5 드래그는 mousedown 에서
 * 시작하므로 거기서 `preventDefault()` 해야 끊긴다 — 손잡이에 `draggable={false}` 나 `onDragStart` 를
 * 다는 것으로는 안 된다(드래그 원본은 가장 가까운 draggable 조상인 th 다). 저장소 사용자가 잡았다.
 */
describe("폭 조절 손잡이를 잡아도 컬럼 순서 드래그는 시작되지 않는다", () => {
  function Resizable() {
    const columns = withDisplayColumns(base, { rowNumber: true });
    const search = useTableSearch<Row>({ columns: base });
    const data = useTableData<Row>({ columns: base, request: search.request, data: rows });
    const table = useDataTable<Row>({
      columns, search, data,
      tableOptions: { enableColumnResizing: true, columnResizeMode: "onChange" },
    });
    return <TableContent table={table} content={contentSource(data)} enableColumnDrag />;
  }

  it("손잡이의 mousedown 은 preventDefault 된다 — 그래야 th 의 드래그가 안 뜬다", () => {
    render(<Resizable />);
    const handle = screen.getByText("가").closest("th")!.querySelector('[role="separator"]') as HTMLElement;
    expect(handle).toBeTruthy();
    // fireEvent 는 preventDefault 가 불리면 false 를 돌려준다
    const notPrevented = fireEvent.mouseDown(handle, { clientX: 100, buttons: 1 });
    expect(notPrevented).toBe(false);
  });
});

// 드롭 가능 여부를 놓을 때가 아니라 **끄는 동안** 판정한다.
// 놓을 수 없는 자리에서도 안내선이 뜨고 손을 뗀 뒤에야 거부를 알던 것을 고친 것.
describe("드롭 판정 시점 · 상위를 끌 때 하위 칸", () => {
  const grpA = defineColumns<Row>([
    { type: "text", key: "a", header: "가" },
    { type: "text", key: "b", header: "나" },
  ]);
  const grpB = defineColumns<Row>([
    { type: "text", key: "c", header: "다" },
    { type: "text", key: "idx", header: "라" },
  ]);
  const leaves = [...grpA, ...grpB];
  const grouped = [
    { id: "grpA", header: "묶음A", columns: grpA },
    { id: "grpB", header: "묶음B", columns: grpB },
  ] as unknown as typeof leaves;

  function Grouped() {
    const search = useTableSearch<Row>({ columns: leaves });
    const data = useTableData<Row>({ columns: leaves, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns: grouped, search, data });
    return (
      <>
        <TableContent table={table} content={contentSource(data)} />
        <span data-testid="order">{table.getVisibleLeafColumns().map((c) => c.id).join(",")}</span>
      </>
    );
  }
  const order = () => screen.getByTestId("order").textContent;
  const th = (label: string) => screen.getByText(label).closest("th") as HTMLElement;
  const rect = (el: HTMLElement, left: number, width: number) => {
    el.getBoundingClientRect = () => ({
      left, width, right: left + width, top: 0, bottom: 20, height: 20, x: left, y: 0, toJSON: () => ({}),
    }) as DOMRect;
  };

  /** 끌기 시작 → 지나가기. `prevented` 가 true 면 "놓을 수 있다" 는 뜻이다 */
  function hover(fromLabel: string, toLabel: string, clientX: number) {
    const dt = fakeDataTransfer();
    const from = th(fromLabel);
    const to = th(toLabel);
    fireEvent.dragStart(from, { dataTransfer: dt });
    const prevented = !fireEvent.dragOver(to, { dataTransfer: dt, clientX });
    return { dt, from, to, prevented };
  }

  it("다른 그룹의 잎 위에서는 끄는 동안 이미 거부된다 — 안내선도 없다", () => {
    render(<Grouped />);
    const { from, to, dt, prevented } = hover("가", "다", 150);
    expect(prevented).toBe(false);                       // preventDefault 안 함 = not-allowed 커서
    expect(to.getAttribute("data-drop-side")).toBeNull(); // 안내선 없음
    fireEvent.drop(to, { dataTransfer: dt });
    fireEvent.dragEnd(from, { dataTransfer: dt });
    expect(order()).toBe("a,b,c,idx");
  });

  it("잎을 그룹 헤더 위로 끌어도 거부된다", () => {
    render(<Grouped />);
    const { to, prevented } = hover("가", "묶음B", 150);
    expect(prevented).toBe(false);
    expect(to.getAttribute("data-drop-side")).toBeNull();
  });

  // 핵심 — 아래 줄에 대도 위 칸에 댄 것과 같아야 한다. 두 줄이 세로로 같은 블록이다
  it("그룹 헤더를 다른 그룹의 잎 위로 끌면 그 그룹이 대상이 되고, 놓으면 그룹째 움직인다", () => {
    render(<Grouped />);
    const groupB = th("묶음B");
    rect(groupB, 200, 200);          // 블록 가운데는 300
    const leafIdx = th("라");         // 묶음B 의 오른쪽 잎
    rect(leafIdx, 300, 100);
    const dt = fakeDataTransfer();
    const from = th("묶음A");
    fireEvent.dragStart(from, { dataTransfer: dt });
    // 포인터는 아래 줄 잎(라) 위지만 x 가 블록 가운데(300)보다 오른쪽이라 "뒤" 다
    const prevented = !fireEvent.dragOver(leafIdx, { dataTransfer: dt, clientX: 380 });
    expect(prevented).toBe(true);
    // 안내선은 블록 가장자리에 걸린다 — 그룹 칸과 가장자리 잎 둘 다
    expect(groupB.getAttribute("data-drop-side")).toBe("after");
    expect(leafIdx.getAttribute("data-drop-side")).toBe("after");
    fireEvent.drop(leafIdx, { dataTransfer: dt });
    fireEvent.dragEnd(from, { dataTransfer: dt });
    expect(order()).toBe("c,idx,a,b");
  });
});

// 선언 배열을 읽는 쪽이 한 겹만 돌아서 그룹 안 컬럼이 필터 패널에서 사라졌다.
describe("다단 헤더 선언 — 필터·그룹 숨기기", () => {
  const leavesA = defineColumns<Row>([{ type: "text", key: "a", header: "가" }]);
  /** 중첩 선언 — 그룹 안에 열을 그대로 적는다 */
  const grouped = defineColumns<Row>([
    ...leavesA,
    { header: "묶음B", id: "grpB", columns: [{ type: "text", key: "b", header: "나" }, { type: "text", key: "c", header: "다" }] },
  ]);

  let api: ReturnType<typeof useDataTable<Row>> | undefined;
  function Grouped() {
    const search = useTableSearch<Row>({ columns: grouped });
    const data = useTableData<Row>({ columns: grouped, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns: grouped, search, data });
    api = table;
    return (
      <>
        <TableContent table={table} content={contentSource(data)} />
        <span data-testid="fields">{search.getFilterFields().map((f) => f.id).join(",")}</span>
        <span data-testid="visible">{table.getVisibleLeafColumns().map((c) => c.id).join(",")}</span>
      </>
    );
  }

  it("그룹 안 컬럼이 필터 패널에 뜬다 — 선언이 중첩이어도 빠지지 않는다", () => {
    render(<Grouped />);
    expect(screen.getByTestId("fields").textContent).toBe("a,b,c");
  });

  it("그룹 숨기기로 그 그룹의 leaf 가 전부 사라지고, 되살리면 제자리에 돌아온다", () => {
    render(<Grouped />);
    expect(screen.getByTestId("visible").textContent).toBe("a,b,c");

    act(() => { setColumnGroupVisibility(api!, "grpB", false); });
    expect(screen.getByTestId("visible").textContent).toBe("a");

    act(() => { setColumnGroupVisibility(api!, "grpB", true); });
    expect(screen.getByTestId("visible").textContent).toBe("a,b,c");
  });
});
