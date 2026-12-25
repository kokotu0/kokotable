import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import type { TableColumnDefs } from "kokotable";
import { contentSource } from "kokotable/engine";
import { SelectionBar, TableContent, type SelectionBarProps } from "#kit";
import { expandColumn, rowNumberColumn, selectionColumn, withDisplayColumns } from "../../../packages/renderers/core/src/view/columns/displayColumns";
import { makeColumns, makeRows, rows, useScreen, type Row } from "./fixture";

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
  type BarOptions = Partial<Pick<SelectionBarProps<Row>, "showDeselect" | "partialAction">>;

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

  it("전부 선택된 상태에서는 partialAction 과 무관하게 해제다", () => {
    render(<Harness partialAction="selectAll" showDeselect={false} />);
    selectFirstRow();
    const bar = () => screen.getByRole("toolbar", { name: "선택 액션" });
    act(() => { fireEvent.click(within(bar()).getByRole("checkbox", { name: "전체 선택" })); });
    expect(screen.getByText("3개 선택")).toBeTruthy();
    act(() => { fireEvent.click(within(bar()).getByRole("checkbox", { name: "전체 해제" })); });
    expect(noneSelected()).toBe(true);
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

describe("표시 전용 열 id", () => {
  it("앱이 준 표시 열 id 에 koko-row- 접두가 없으면 붙인다 — 열 메뉴 · 정렬에서 빠지게", () => {
    expect(rowNumberColumn({ id: "no" }).id).toBe("koko-row-no");
    expect(selectionColumn({ id: "koko-row-pick" }).id).toBe("koko-row-pick");
  });
});

