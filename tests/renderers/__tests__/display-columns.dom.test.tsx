import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import type { TableColumnDefs } from "@koko-table/core";
import { contentSource } from "kokotable/engine";
import { KokoProvider, SelectionBar, TableContent, type SelectionBarProps } from "#kit";
import { expandColumn, rowActionsColumn, rowNumberColumn, selectionColumn, withDisplayColumns } from "../../../packages/renderers/core/src/view/columns/displayColumns";
import { ROW_ACTIONS_COLUMN_ID, ROW_EXPAND_COLUMN_ID, ROW_NUMBER_COLUMN_ID, ROW_SELECT_COLUMN_ID } from "kokotable/renderers/core";
import { makeColumns, makeRows, rows, useScreen, type Row } from "./fixture";

describe("withDisplayColumns — 표시 전용 컬럼 합성", () => {
  it("MRT 와 같은 순서로 끼운다: actions(first) → expand → select → number → 데이터 → actions(last)", () => {
    const base = makeColumns();
    const first = withDisplayColumns(base, {
      rowNumber: true, selection: true, expand: true,
      rowActions: { render: () => null, position: "first" },
    });
    expect(first.slice(0, 4).map((c) => c.id)).toEqual([
      ROW_ACTIONS_COLUMN_ID, ROW_EXPAND_COLUMN_ID, ROW_SELECT_COLUMN_ID, ROW_NUMBER_COLUMN_ID,
    ]);
    expect(first.length).toBe(base.length + 4);

    const last = withDisplayColumns(base, { rowActions: { render: () => null } });
    expect(last[last.length - 1]!.id).toBe(ROW_ACTIONS_COLUMN_ID);
  });
});

describe("selectionColumn — 행 선택", () => {
  function Harness({ multi = true, onRowClick = false }: { multi?: boolean; onRowClick?: boolean }) {
    const columns = useMemo<TableColumnDefs<Row>>(
      () => [selectionColumn<Row>(), ...makeColumns()], [],
    );
    const { table, data } = useScreen({
      columns, tableOptions: { enableRowSelection: true, enableMultiRowSelection: multi },
    });
    return (
      <>
        <TableContent table={table} content={contentSource(data)} selectOnRowClick={onRowClick} />
        <span data-testid="selected">{table.getSelectedRowModel().rows.map((r) => r.original.idx).join(",")}</span>
      </>
    );
  }

  it("헤더 전체 선택은 indeterminate 를 거쳐 전체로 간다", () => {
    render(<Harness />);
    const cells = screen.getAllByRole("checkbox", { name: "행 선택" });
    expect(cells.length).toBe(3);
    act(() => { fireEvent.click(cells[0]!); });
    expect(screen.getByTestId("selected").textContent).toBe("1");
    const all = screen.getByRole("checkbox", { name: "전체 선택" }) as HTMLInputElement;
    expect(all.indeterminate).toBe(true);
    act(() => { fireEvent.click(all); });
    expect(screen.getByTestId("selected").textContent).toBe("1,2,3");
    act(() => { fireEvent.click(all); });
    expect(screen.getByTestId("selected").textContent).toBe("");
  });

  it("단일 선택이면 라디오로 그리고 헤더 전체 선택이 없다", () => {
    render(<Harness multi={false} />);
    expect(screen.queryByRole("checkbox", { name: "전체 선택" })).toBeNull();
    const radios = screen.getAllByRole("radio", { name: "행 선택" });
    act(() => { fireEvent.click(radios[0]!); });
    act(() => { fireEvent.click(radios[1]!); });
    expect(screen.getByTestId("selected").textContent).toBe("2");
  });

  it("selectOnRowClick 이면 행 클릭이 선택을 토글하고 체크박스 클릭은 두 번 토글되지 않는다", () => {
    render(<Harness onRowClick />);
    act(() => { fireEvent.click(screen.getByText("ACME")); });
    expect(screen.getByTestId("selected").textContent).toBe("2");
    const cells = screen.getAllByRole("checkbox", { name: "행 선택" });
    act(() => { fireEvent.click(cells[0]!); });
    expect(screen.getByTestId("selected").textContent).toBe("1,2");
    act(() => { fireEvent.click(screen.getByText("ACME")); });
    expect(screen.getByTestId("selected").textContent).toBe("1");
  });
});

describe("SelectionActionBar", () => {
  type BarOptions = Partial<Pick<SelectionBarProps<Row>, "showDeselect" | "actionsAlign" | "partialAction">>;

  function Harness(options: BarOptions = {}) {
    const columns = useMemo<TableColumnDefs<Row>>(() => [selectionColumn<Row>(), ...makeColumns()], []);
    const { table, data } = useScreen({ columns, tableOptions: { enableRowSelection: true } });
    return (
      <>
        <SelectionBar
          source={table}
          renderActions={(selected) => <button>{selected.length}건 삭제</button>}
          {...options}
        />
        <TableContent table={table} content={contentSource(data)} />
      </>
    );
  }

  /** 첫 행만 고른다 — 바는 부분 선택(indeterminate) 상태가 된다 */
  const selectFirstRow = () => {
    act(() => { fireEvent.click(screen.getAllByRole("checkbox", { name: "행 선택" })[0]!); });
    return screen.getByRole("toolbar", { name: "선택 액션" });
  };
  const noneSelected = () =>
    screen.getAllByRole("checkbox", { name: "행 선택" }).every((c) => !(c as HTMLInputElement).checked);

  it("선택하면 나타나고 해제하면 사라진다", () => {
    render(<Harness />);
    expect(screen.queryByRole("toolbar", { name: "선택 액션" })).toBeNull();
    act(() => { fireEvent.click(screen.getAllByRole("checkbox", { name: "행 선택" })[0]!); });
    const bar = screen.getByRole("toolbar", { name: "선택 액션" });
    expect(within(bar).getByText("1개 선택")).toBeTruthy();
    expect(within(bar).getByText("1건 삭제")).toBeTruthy();
    act(() => { fireEvent.click(within(bar).getByRole("checkbox", { name: "전체 선택" })); });
    expect(screen.getByText("3개 선택")).toBeTruthy();
    act(() => { fireEvent.click(within(bar).getByText("해제")); });
    expect(noneSelected()).toBe(true);
  });

  // 해제 버튼을 aria-label 셀렉터로 숨기고 있었다(문구가 바뀌면 깨진다)
  it("showDeselect: false 면 해제 버튼이 없고, 체크박스가 한 번에 해제한다", () => {
    render(<Harness showDeselect={false} />);
    const bar = selectFirstRow();
    expect(within(bar).queryByText("해제")).toBeNull();
    // 해제 버튼이 없으니 부분 선택 체크박스가 해제를 맡는다 — 라벨도 그렇게 읽힌다
    const box = within(bar).getByRole("checkbox", { name: "전체 해제" });
    expect((box as HTMLInputElement).indeterminate).toBe(true);
    expect(within(bar).getByText("1개 선택")).toBeTruthy();
    act(() => { fireEvent.click(box); });
    expect(noneSelected()).toBe(true);
  });

  it("기본은 지금 동작 그대로 — 부분 선택에서 체크박스는 전체 선택이다", () => {
    render(<Harness />);
    const bar = selectFirstRow();
    expect(within(bar).getByText("해제")).toBeTruthy();
    act(() => { fireEvent.click(within(bar).getByRole("checkbox", { name: "전체 선택" })); });
    expect(screen.getByText("3개 선택")).toBeTruthy();
  });

  it("partialAction 으로 해제 버튼을 둔 채 체크박스만 해제로 바꾼다", () => {
    render(<Harness partialAction="deselectAll" />);
    const bar = selectFirstRow();
    expect(within(bar).getByText("해제")).toBeTruthy();
    act(() => { fireEvent.click(within(bar).getByRole("checkbox", { name: "전체 해제" })); });
    expect(noneSelected()).toBe(true);
  });

  it("전부 선택된 상태에서는 partialAction 과 무관하게 해제다", () => {
    render(<Harness partialAction="selectAll" showDeselect={false} />);
    selectFirstRow();
    const bar = () => screen.getByRole("toolbar", { name: "선택 액션" });
    act(() => { fireEvent.click(within(bar()).getByRole("checkbox", { name: "전체 선택" })); });
    expect(screen.getByText("3개 선택")).toBeTruthy();
    act(() => { fireEvent.click(within(bar()).getByRole("checkbox", { name: "전체 해제" })); });
    expect(noneSelected()).toBe(true);
  });

  // 액션 슬롯이 flex:1 스페이서를 겸해 버튼이 늘 왼쪽 끝에 섰다
  it("actionsAlign: end 면 액션이 오른쪽 끝에 붙는다 (기본은 start)", () => {
    /** 액션 슬롯 = 액션 버튼을 감싼 Box */
    const actionSlot = () => screen.getByText("1건 삭제").closest("div") as HTMLElement;
    const first = render(<Harness />);
    selectFirstRow();
    expect(actionSlot().classList.contains("flex")).toBe(true);
    expect(Array.from(actionSlot().classList).filter(name => name.startsWith("justify-"))).toEqual([]);
    first.unmount();

    render(<Harness actionsAlign="end" />);
    selectFirstRow();
    const slot = actionSlot();
    expect(slot.classList.contains("justify-end")).toBe(true);
    // 스페이서 역할은 그대로 — 슬롯이 남는 폭을 먹는다
    expect(slot.classList.contains("flex-1")).toBe(true);
  });
});

describe("expandColumn + renderDetailPanel — 행 확장", () => {
  function Harness({ canExpand, pageSize }: { canExpand?: (row: Row) => boolean; pageSize?: number }) {
    const columns = useMemo<TableColumnDefs<Row>>(() => [expandColumn<Row>(), ...makeColumns()], []);
    const { table, data } = useScreen({
      columns, pageSize,
      tableOptions: canExpand ? { getRowCanExpand: (row) => canExpand(row.original) } : undefined,
    });
    return (
      <>
        <TableContent
          table={table}
          content={contentSource(data)}
          renderDetailPanel={(row) => <div data-testid="panel">상세: {row.original.customer}</div>}
        />
        <span data-testid="expanded">{JSON.stringify(table.getState().expanded)}</span>
      </>
    );
  }
  const openHeaderMenu = () => act(() => {
    fireEvent.contextMenu(screen.getByRole("button", { name: /모두 (펼치기|접기)/ }), { clientX: 10, clientY: 10 });
  });
  const menuNames = () => screen.getAllByRole("menuitem").map((el) => el.textContent);
  const pickMenu = (name: string) => act(() => { fireEvent.click(screen.getByRole("menuitem", { name })); });

  it("펼치면 colSpan 전체 행으로 패널이 열리고, 전체 펼치기 헤더 버튼이 동작한다", () => {
    render(<Harness />);
    expect(screen.queryByTestId("panel")).toBeNull();
    const toggles = screen.getAllByRole("button", { name: "펼치기" });
    expect(toggles.length).toBe(3);
    act(() => { fireEvent.click(toggles[1]!); });
    expect(screen.getByText("상세: ACME")).toBeTruthy();
    const panelCell = screen.getByText("상세: ACME").closest("td")!;
    expect(panelCell.getAttribute("colspan")).toBe(String(makeColumns().length + 1));

    act(() => { fireEvent.click(screen.getByRole("button", { name: "모두 펼치기" })); });
    expect(screen.getAllByTestId("panel").length).toBe(3);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "모두 접기" })); });
    expect(screen.queryByTestId("panel")).toBeNull();
  });

  it("tableOptions.getRowCanExpand 가 있으면 그 판단을 따른다", () => {
    render(<Harness canExpand={(row) => row.idx !== 2} />);
    expect(screen.getAllByRole("button", { name: "펼치기" }).length).toBe(2);
  });

  // 트리 그리드 헤더처럼 우클릭이 반응해야 한다. 좌클릭 토글은 그대로다.
  it("헤더 버튼 우클릭 메뉴: 모두 펼치기 / 현재 페이지만 펼치기 / 모두 접기 — 페이지만 펼치기는 기록으로 남아 다음 페이지에 번지지 않는다", () => {
    render(<Harness pageSize={2} />);
    openHeaderMenu();
    expect(menuNames()).toEqual(["모두 펼치기", "현재 페이지만 펼치기", "모두 접기"]);
    expect(screen.getByRole("menuitem", { name: "모두 접기" }).getAttribute("aria-disabled")).toBe("true");

    pickMenu("현재 페이지만 펼치기");
    expect(screen.getAllByTestId("panel").length).toBe(2);
    expect(JSON.parse(screen.getByTestId("expanded").textContent!)).toEqual({ "0": true, "1": true });

    openHeaderMenu();
    pickMenu("모두 펼치기");
    expect(JSON.parse(screen.getByTestId("expanded").textContent!)).toBe(true);
    expect(screen.getByRole("button", { name: "모두 접기" })).toBeTruthy();

    openHeaderMenu();
    expect(screen.getByRole("menuitem", { name: "모두 펼치기" }).getAttribute("aria-disabled")).toBe("true");
    pickMenu("모두 접기");
    expect(screen.queryByTestId("panel")).toBeNull();
    expect(JSON.parse(screen.getByTestId("expanded").textContent!)).toEqual({});
  });

  it("페이지가 하나면 '현재 페이지만 펼치기' 는 숨긴다 — 모두 펼치기와 같은 뜻이라", () => {
    render(<Harness />);
    openHeaderMenu();
    expect(menuNames()).toEqual(["모두 펼치기", "모두 접기"]);
  });
});

describe("rowActionsColumn / rowNumberColumn", () => {
  it("행 액션이 그려지고 클릭이 행 클릭으로 번지지 않는다", () => {
    const onEdit = vi.fn();
    const rowClick = vi.fn();
    function Harness() {
      const columns = useMemo<TableColumnDefs<Row>>(
        () => withDisplayColumns(makeColumns(), {
          rowActions: { header: "액션", render: (row) => <button onClick={() => onEdit(row.original.idx)}>수정</button> },
        }),
        [],
      );
      const { table, data } = useScreen({ columns });
      return <TableContent table={table} content={contentSource(data)} getRowProps={() => ({ onClick: rowClick })} />;
    }
    render(<Harness />);
    expect(screen.getByRole("columnheader", { name: "액션" })).toBeTruthy();
    act(() => { fireEvent.click(screen.getAllByText("수정")[1]!); });
    expect(onEdit).toHaveBeenCalledWith(2);
    expect(rowClick).not.toHaveBeenCalled();
  });

  it("행 번호는 페이지 오프셋을 반영한다", () => {
    function Harness() {
      const columns = useMemo<TableColumnDefs<Row>>(() => [rowNumberColumn<Row>(), ...makeColumns()], []);
      const { table, data } = useScreen({ columns, data: makeRows(25), pageSize: 10, pageIndex: 2 });
      return <TableContent table={table} content={contentSource(data)} />;
    }
    render(<Harness />);
    expect(screen.getByRole("columnheader", { name: "#" })).toBeTruthy();
    expect(screen.getByText("21")).toBeTruthy();
    expect(screen.getByText("25")).toBeTruthy();
    expect(screen.queryByText("1")).toBeNull();
  });
});

describe("getRowProps — 행 props", () => {
  it("onClick과 행별 className이 적용된다", () => {
    const clicked: number[] = [];
    function Harness() {
      const { table, data } = useScreen();
      return (
        <TableContent
          table={table}
          content={contentSource(data)}
          getRowProps={(row) => ({
            className: row.original.amount === null ? "no-amount" : row.original.idx === 1 ? "app-selected" : undefined,
            onClick: () => clicked.push(row.original.idx),
          })}
        />
      );
    }
    render(<Harness />);
    const noAmount = screen.getByText("무진상사").closest("tr")!;
    expect(noAmount.classList.contains("no-amount")).toBe(true);
    const first = screen.getByText("도 담 상사").closest("tr")!;
    expect(first.classList.contains("app-selected")).toBe(true);
    act(() => { fireEvent.click(screen.getByText("ACME")); });
    expect(clicked).toEqual([2]);
  });
});

describe("행 선택 상태 외부 제어", () => {
  it("onRowSelectionChange 로 상태를 밖에서 들 수 있다", () => {
    function Harness() {
      const [selection, setSelection] = useState<Record<string, boolean>>({});
      const columns = useMemo<TableColumnDefs<Row>>(() => [selectionColumn<Row>(), ...makeColumns()], []);
      const { table, data } = useScreen({
        columns,
        tableOptions: {
          enableRowSelection: true,
          state: { rowSelection: selection },
          onRowSelectionChange: setSelection,
          getRowId: (row) => String(row.idx),
        },
      });
      return (
        <>
          <TableContent table={table} content={contentSource(data)} />
          <span data-testid="ext">{Object.keys(selection).join(",")}</span>
        </>
      );
    }
    render(<Harness />);
    act(() => { fireEvent.click(screen.getAllByRole("checkbox", { name: "행 선택" })[2]!); });
    expect(screen.getByTestId("ext").textContent).toBe(String(rows[2]!.idx));
  });
});

describe("표시 전용 열 접근명은 Provider labels.ui 에서 온다", () => {
  it("expand/collapse·selectRow·expandAll 을 Provider 로 바꾸면 행 확장·선택·전체 펼침 버튼 이름이 따라간다", () => {
    const columns = withDisplayColumns(makeColumns(), { selection: true, expand: true });
    function Harness() {
      const { table, data } = useScreen({ columns, tableOptions: { enableRowSelection: true, getRowCanExpand: () => true } });
      return <TableContent table={table} content={contentSource(data)} renderDetailPanel={() => <div>panel</div>} />;
    }
    render(
      <KokoProvider labels={{ ui: { expand: "행 확장", collapse: "행 접기", selectRow: "이 행 선택", expandAll: "전부 펼치기" } }}>
        <Harness />
      </KokoProvider>,
    );
    expect(screen.getAllByRole("button", { name: "행 확장" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("checkbox", { name: "이 행 선택" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "전부 펼치기" })).toBeTruthy();
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "행 확장" })[0]!); });
    expect(screen.getAllByRole("button", { name: "행 접기" }).length).toBe(1);
  });
});

// 펼침 열이 48px(min=max)인데 버튼 34px + 본문 셀 패딩 24px = 58 이라 버튼이 잘렸다.
// 헤더는 MUI 기본 패딩(16px×2)이라 내용 폭이 26px 뿐이었고, 라벨 span 의 overflow:hidden 이 왼쪽부터 잘랐다.
describe("표시 전용 열 폭·헤더 여백", () => {
  function Harness() {
    const columns = useMemo<TableColumnDefs<Row>>(
      () => [expandColumn<Row>(), selectionColumn<Row>(), ...makeColumns()], [],
    );
    const { table, data } = useScreen({ columns, tableOptions: { enableRowSelection: true } });
    return <TableContent table={table} content={contentSource(data)} renderDetailPanel={() => <div>패널</div>} />;
  }
  const th = (id: string) => document.querySelector(`th[data-column-id="${id}"]`) as HTMLElement;
  const firstBodyCell = (id: string) =>
    document.querySelector(`tbody tr td:nth-child(${id === ROW_EXPAND_COLUMN_ID ? 1 : 2})`) as HTMLElement;

  it("펼침·선택 열의 선언 폭이 내용 폭(버튼 + 셀 패딩)이다", () => {
    expect(expandColumn()).toMatchObject({ size: 58, minSize: 58, maxSize: 58 });
    expect(selectionColumn()).toMatchObject({ size: 58, minSize: 58, maxSize: 58 });
    // 명시하면 그 값이 이긴다
    expect(expandColumn({ size: 40 })).toMatchObject({ size: 40, minSize: 40, maxSize: 40 });
  });

  it("앱이 준 표시 열 id 에 koko-row- 접두가 없으면 붙인다 — 열 메뉴 · 정렬에서 빠지게", () => {
    expect(rowNumberColumn({ id: "no" }).id).toBe("koko-row-no");
    expect(selectionColumn({ id: "koko-row-pick" }).id).toBe("koko-row-pick");
  });

  it("표시 열 헤더의 좌우 여백이 본문 셀과 같다 — MUI 기본(16px)이면 버튼이 잘린다", () => {
    render(<Harness />);
    const head = getComputedStyle(th(ROW_EXPAND_COLUMN_ID));
    const body = getComputedStyle(firstBodyCell(ROW_EXPAND_COLUMN_ID));
    expect(head.paddingLeft).toBe(body.paddingLeft);
    expect(head.paddingRight).toBe(body.paddingRight);
  });

  it("데이터 열 헤더 여백은 그대로 둔다 — 표시 열에만 건다", () => {
    render(<Harness />);
    const display = getComputedStyle(th(ROW_EXPAND_COLUMN_ID)).paddingLeft;
    const dataCol = getComputedStyle(th("customer")).paddingLeft;
    expect(dataCol).not.toBe(display);
  });

  it("표시 열 헤더는 말줄임으로 자르지 않는다 — 자르면 왼쪽부터 잘려 아이콘이 밀린다", () => {
    render(<Harness />);
    const label = th(ROW_EXPAND_COLUMN_ID).querySelector("span")!;
    expect(getComputedStyle(label).overflow).not.toBe("hidden");
    // 데이터 열 라벨은 그대로 말줄임이다
    const dataLabel = th("customer").querySelector("span") as HTMLElement;
    expect(dataLabel.closest(".truncate, .overflow-hidden")).toBeTruthy();
  });
});

// 표 기본 스타일 넷. 전부 기본값이 지금 동작이다.
describe("표 기본 스타일 셋", () => {
  function Harness(props: {
    cellOverflow?: "visible" | "hidden";
    detailPanelBackground?: string;
    resizeHandleVisibility?: "hover" | "always";
    resizing?: boolean;
  }) {
    const { resizing, ...contentProps } = props;
    const columns = useMemo<TableColumnDefs<Row>>(() => [expandColumn<Row>(), ...makeColumns()], []);
    const { table, data } = useScreen({ columns, tableOptions: { enableColumnResizing: resizing } });
    return (
      <TableContent
        table={table} content={contentSource(data)}
        renderDetailPanel={() => <div>패널</div>}
        {...contentProps}
      />
    );
  }
  const bodyCell = () => document.querySelector("tbody tr td:nth-child(2)") as HTMLElement;
  const th = (id: string) => document.querySelector(`th[data-column-id="${id}"]`) as HTMLElement;

  it("cellOverflow 기본은 visible — 켜면 본문 셀이 내용을 자른다", () => {
    const a = render(<Harness />);
    expect(bodyCell().classList.contains("overflow-hidden")).toBe(false);
    a.unmount();
    render(<Harness cellOverflow="hidden" />);
    expect(bodyCell().classList.contains("overflow-hidden")).toBe(true);
  });

  it("상세 패널 배경을 바꿀 수 있다", () => {
    render(<Harness detailPanelBackground="rgb(1, 2, 3)" />);
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "펼치기" })[0]!); });
    // 패널 칸(td)이 배경을 든다 — 자리 `detailPanel` 의 sx 가 같은 칸에 얹혀 이길 수 있게
    const panel = screen.getByText("패널").closest("td")!;
    expect(getComputedStyle(panel).backgroundColor).toBe("rgb(1, 2, 3)");
  });

  /**
   * jsdom 은 의사요소 계산값을 돌려주지 않는다(`getComputedStyle(el, "::before")` 가 늘 빈 값) —
   * emotion 이 넣은 규칙 텍스트에서 이 요소의 클래스에 붙은 `::before` 를 찾는다.
   */
  const hasHandleLine = (el: HTMLElement) => el.classList.contains("after:absolute");

  it("resizeHandleVisibility: always 면 조절 가능한 열에 구분선이 선다 — 기본은 없다", () => {
    const a = render(<Harness resizing />);
    expect(hasHandleLine(th("customer"))).toBe(false);
    a.unmount();

    render(<Harness resizing resizeHandleVisibility="always" />);
    expect(hasHandleLine(th("customer"))).toBe(true);
    // 조절할 수 없는 표시 전용 열에는 안 붙는다
    expect(hasHandleLine(th(ROW_EXPAND_COLUMN_ID))).toBe(false);
  });

  it("펼침 아이콘 크기를 올릴 수 있다 — 기본은 MUI small 그대로", () => {
    const a = render(<Harness />);
    const base = screen.getAllByRole("button", { name: "펼치기" })[0]!.querySelector("svg")!;
    expect(base.getAttribute("width")).not.toBe("24");
    a.unmount();

    const columns = [expandColumn<Row>({ iconSize: 24 }), ...makeColumns()];
    function Bigger() {
      const cols = useMemo<TableColumnDefs<Row>>(() => columns, []);
      const { table, data } = useScreen({ columns: cols });
      return <TableContent table={table} content={contentSource(data)} renderDetailPanel={() => <div>패널</div>} />;
    }
    render(<Bigger />);
    const big = screen.getAllByRole("button", { name: "펼치기" })[0]!.querySelector("svg")!;
    expect(big.getAttribute("width")).toBe("24");
  });
});
