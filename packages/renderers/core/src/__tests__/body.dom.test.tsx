import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, type ReactNode } from "react";
import type { Cell, Row as TanRow, Table } from "@tanstack/react-table";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../../core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../../core/src/columns/helper";
import { useDataTable, useTableData, useTableSearch, type TableColumnDef } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import type { FlatItem } from "../../../../core/src/grouping/grouping";
import {
  ROW_EXPAND_COLUMN_ID, ROW_SELECT_COLUMN_ID,
  groupRowState, renderCellContent, rowNumberText, useCell, useEditInput, useExpandRowControl, useRow,
  useSelectAllControl, useSelectionBar, useSelectRowControl, useTableBody,
  type CellEditorProps, type EditingOptions, type UseTableBodyReturn,
} from "kokotable/renderers/core";

// 화면 키트 없이 본문 훅만으로 표를 그려 본다 — 두 번째 키트가 이 훅만 보고 선택 · 펼침 · 편집 · 빈 상태를 낼 수 있는지 확인한다

interface Row {
  idx: number;
  customer: string;
  amount: number;
}

const helper = createColumnHelper<Row>();

function SelectBox({ row, table }: { row: TanRow<Row>; table: Table<Row> }) {
  const control = useSelectRowControl(row, table);
  return (
    <input
      type={control.multi ? "checkbox" : "radio"} aria-label={control.ariaLabel} checked={control.checked}
      disabled={control.disabled} onChange={control.onChange} onClick={control.onClick}
    />
  );
}

function SelectAllBox({ table }: { table: Table<Row> }) {
  const control = useSelectAllControl(table);
  if (!control.visible) return null;
  return <input type="checkbox" aria-label={control.ariaLabel} checked={control.checked} onChange={control.onChange} />;
}

function ExpandButton({ row, table }: { row: TanRow<Row>; table: Table<Row> }) {
  const control = useExpandRowControl(row, table);
  if (!control.canExpand) return null;
  return <button type="button" aria-label={control.ariaLabel} aria-expanded={control.expanded} onClick={control.onClick} />;
}

function makeColumns(): TableColumnDefs<Row> {
  const select: TableColumnDef<Row, unknown> = {
    id: ROW_SELECT_COLUMN_ID, header: ({ table }) => <SelectAllBox table={table} />,
    cell: ({ row, table }) => <SelectBox row={row} table={table} />, size: 40,
  } as TableColumnDef<Row, unknown>;
  const expand: TableColumnDef<Row, unknown> = {
    id: ROW_EXPAND_COLUMN_ID, header: "",
    cell: ({ row, table }) => <ExpandButton row={row} table={table} />, size: 40,
  } as TableColumnDef<Row, unknown>;
  return [
    expand,
    select,
    ...buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처" }),
      helper.number({ key: "amount", header: "금액" }).setEdit({ enabled: true }),
    ]),
  ];
}

const DATA: Row[] = [
  { idx: 1, customer: "가", amount: 300 },
  { idx: 2, customer: "나", amount: 100 },
];

afterEach(cleanup);

function PlainEditor<T>({ editor }: { editor: CellEditorProps<T> }) {
  const input = useEditInput({ ...editor });
  return (
    <input
      aria-label="편집" type={input.inputType} value={input.local} autoFocus={editor.autoFocus}
      onChange={(event) => input.setLocal(event.target.value)} onBlur={input.commit} onKeyDown={input.onKeyDown}
    />
  );
}

function PlainCell({ cell, row, body, rowEditing }: {
  cell: Cell<Row, unknown>; row: TanRow<Row>; body: UseTableBodyReturn<Row>; rowEditing: boolean;
}) {
  const e = body.editing;
  const state = useCell(cell, {
    row, rowEditing, editing: e.editing, editingCell: e.editingCell, setEditingCell: e.setEditingCell,
    setInternalEditingRowId: e.setInternalEditingRowId, commit: e.commit, pendingCells: e.pendingCells,
    commitErrors: e.commitErrors, fieldErrors: body.fieldErrors, cellAlign: body.resolved.cellAlign,
    blankCells: body.blankLeafCells, optionLabels: body.labels.ui,
  });
  return (
    <td
      className={state.className} {...state.attrs} style={{ textAlign: state.align }}
      onClick={state.onClick} onDoubleClick={state.onDoubleClick}
    >
      {state.editor ? <PlainEditor editor={state.editor} /> : state.blank ? null : renderCellContent(cell, {}, state.valueOverride)}
    </td>
  );
}

function PlainRow({ row, table, body, selectOnRowClick, renderDetailPanel }: {
  row: TanRow<Row>; table: Table<Row>; body: UseTableBodyReturn<Row>;
  selectOnRowClick?: boolean; renderDetailPanel?: (row: TanRow<Row>) => ReactNode;
}) {
  const rowEditing = body.editing.isRowEditing(row.id);
  const state = useRow(row, {
    table, rowEditing, editing: body.editing.editing, selectOnRowClick, enterRowEdit: body.editing.enterRowEdit,
    renderDetailPanel: renderDetailPanel ? (r) => renderDetailPanel(r) : undefined,
  });
  return (
    <>
      <tr className={state.className} {...state.rowProps}>
        {body.getRowCells(row, 0).map((slot) => (slot.kind === "cell"
          ? <PlainCell key={slot.cell.id} cell={slot.cell} row={row} body={body} rowEditing={rowEditing} />
          : <td key={`pad-${slot.side}`} />))}
      </tr>
      {state.detailPanel.open && (
        <tr className={state.detailPanel.rowClassName} data-row-id={row.id}>
          <td className={state.detailPanel.className} colSpan={body.columnCount}>{state.detailPanel.render()}</td>
        </tr>
      )}
    </>
  );
}

function SelectionBar({ table }: { table: Table<Row> }) {
  const bar = useSelectionBar<Row>({ source: table });
  if (!bar.visible) return null;
  return (
    <div role="toolbar" aria-label={bar.toolbarLabel}>
      <span data-testid="count">{bar.countText}</span>
      <button type="button" onClick={bar.clear}>{bar.deselectText}</button>
    </div>
  );
}

function PlainTable({ data = DATA, editing, selectOnRowClick, renderDetailPanel }: {
  data?: Row[]; editing?: EditingOptions<Row>; selectOnRowClick?: boolean;
  renderDetailPanel?: (row: TanRow<Row>) => ReactNode;
}) {
  const columns = useMemo(() => makeColumns(), []);
  const searchColumns = useMemo(() => columns.filter((c) => !String(c.id ?? "").startsWith("koko-row-")), [columns]);
  const search = useTableSearch<Row>({ columns: searchColumns, initial: { pagination: { pageIndex: 0, pageSize: 10 } } });
  const tableData = useTableData<Row>({ columns: searchColumns, request: search.request, data });
  const table = useDataTable<Row>({
    columns, search, data: tableData, tableOptions: { enableRowSelection: true },
  });
  const content = useMemo(() => contentSource(tableData), [tableData]);
  const body = useTableBody<Row>({ table, content, editing });
  return (
    <>
      <SelectionBar table={table} />
      <table className={body.classNames.table}>
        <thead>
          <tr>
            {table.getHeaderGroups()[0]!.headers.map((header) => (
              <th key={header.id}>
                {typeof header.column.columnDef.header === "function"
                  ? header.column.columnDef.header(header.getContext())
                  : header.column.columnDef.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.status.view === "empty" && (
            <tr><td className={body.classNames.emptyState} colSpan={body.columnCount}>{body.resolved.emptyMessage}</td></tr>
          )}
          {body.status.view === "rows" && Array.from({ length: body.itemCount }, (_, index) => {
            const item = body.getItem(index);
            if (item.kind !== "leaf") return null;
            return (
              <PlainRow
                key={item.key} row={item.row} table={table} body={body}
                selectOnRowClick={selectOnRowClick} renderDetailPanel={renderDetailPanel}
              />
            );
          })}
        </tbody>
      </table>
    </>
  );
}

const rowOf = (id: string) => document.querySelector<HTMLElement>(`tr.koko-row[data-row-id="${id}"]`)!;

describe("본문 훅 — 평범한 HTML 렌더러", () => {
  it("행 · 칸 · 표에 koko- class 를 붙이고 칸에 data-column-id 를 단다", () => {
    render(<PlainTable />);
    expect(document.querySelector("table.koko-table")).not.toBeNull();
    expect(document.querySelectorAll("tr.koko-row")).toHaveLength(2);
    const cells = rowOf("0").querySelectorAll("td.koko-cell");
    expect(cells).toHaveLength(4);
    expect(Array.from(cells, (cell) => cell.getAttribute("data-column-id")))
      .toEqual([ROW_EXPAND_COLUMN_ID, ROW_SELECT_COLUMN_ID, "customer", "amount"]);
    expect(rowOf("0").textContent).toContain("가");
  });

  it("0건이면 빈 상태 칸에 Provider 기본 문구를 그린다", () => {
    render(<PlainTable data={[]} />);
    const empty = document.querySelector("td.koko-empty-state")!;
    expect(empty.textContent).toBe("표시할 데이터가 없습니다");
    expect(empty.getAttribute("colspan")).toBe("4");
  });

  it("행 선택 체크 상자 → koko-selected · 선택 바 건수 · 해제", () => {
    render(<PlainTable />);
    expect(screen.queryByRole("toolbar")).toBeNull();
    fireEvent.click(within(rowOf("1")).getByLabelText("행 선택"));
    expect(rowOf("1").className).toBe("koko-row koko-selected");
    expect(rowOf("0").className).toBe("koko-row");
    expect(screen.getByTestId("count").textContent).toBe("1개 선택");

    fireEvent.click(screen.getByLabelText("전체 선택"));
    expect(screen.getByTestId("count").textContent).toBe("2개 선택");
    expect(rowOf("0").classList.contains("koko-selected")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "해제" }));
    expect(screen.queryByRole("toolbar")).toBeNull();
    expect(document.querySelectorAll("tr.koko-selected")).toHaveLength(0);
  });

  it("selectOnRowClick 이면 행 클릭이 선택을 뒤집고, 체크 상자 클릭은 두 번 뒤집지 않는다", () => {
    render(<PlainTable selectOnRowClick />);
    fireEvent.click(rowOf("0"));
    expect(rowOf("0").classList.contains("koko-selected")).toBe(true);
    fireEvent.click(within(rowOf("0")).getByLabelText("행 선택"));
    expect(rowOf("0").classList.contains("koko-selected")).toBe(false);
  });

  it("펼침 단추 → 상세 패널 줄(koko-detail-row · koko-detail-panel)", () => {
    render(<PlainTable renderDetailPanel={(row) => <span>상세 {row.original.customer}</span>} />);
    expect(document.querySelector(".koko-detail-row")).toBeNull();
    const button = within(rowOf("1")).getByRole("button", { name: "펼치기" });
    fireEvent.click(button);
    const panel = document.querySelector("tr.koko-detail-row[data-row-id='1'] td.koko-detail-panel")!;
    expect(panel.textContent).toBe("상세 나");
    expect(within(rowOf("1")).getByRole("button", { name: "접기" }).getAttribute("aria-expanded")).toBe("true");
  });

  it("칸 편집 — 두 번 눌러 열고(koko-editing) Enter 로 확정, Escape 로 취소", () => {
    const onCommit = vi.fn();
    const onCancel = vi.fn();
    render(<PlainTable editing={{ mode: "cell", onCommit, onCancel }} />);
    const amount = () => rowOf("0").querySelector<HTMLElement>("td[data-column-id='amount']")!;
    // 편집할 수 없는 칸은 두 번 눌러도 열리지 않는다
    fireEvent.doubleClick(rowOf("0").querySelector("td[data-column-id='customer']")!);
    expect(screen.queryByLabelText("편집")).toBeNull();

    fireEvent.doubleClick(amount());
    expect(amount().className).toBe("koko-cell koko-editing");
    const input = screen.getByLabelText("편집") as HTMLInputElement;
    expect(input.value).toBe("300");
    fireEvent.change(input, { target: { value: "450" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0]![0]).toBe(450);
    expect((onCommit.mock.calls[0]![1] as Row).idx).toBe(1);
    expect(onCommit.mock.calls[0]![2]).toBe("amount");
    expect(screen.queryByLabelText("편집")).toBeNull();
    expect(amount().className).toBe("koko-cell");

    fireEvent.doubleClick(amount());
    fireEvent.keyDown(screen.getByLabelText("편집"), { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText("편집")).toBeNull();
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it("Promise 확정이 거부되면 칸에 koko-error · aria-invalid 를 단다", async () => {
    let reject!: (error: Error) => void;
    const onCommit = vi.fn(() => new Promise<void>((_, no) => { reject = no; }));
    render(<PlainTable editing={{ mode: "cell", onCommit }} />);
    const amount = () => rowOf("1").querySelector<HTMLElement>("td[data-column-id='amount']")!;
    fireEvent.doubleClick(amount());
    const input = screen.getByLabelText("편집");
    fireEvent.change(input, { target: { value: "7" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(amount().getAttribute("aria-busy")).toBe("true");
    expect(amount().textContent).toBe("7");
    await act(async () => { reject(new Error("거부됨")); await Promise.resolve(); });
    expect(amount().className).toBe("koko-cell koko-error");
    expect(amount().getAttribute("aria-invalid")).toBe("true");
    expect(amount().getAttribute("aria-busy")).toBeNull();
  });
});

describe("그룹 행 상태", () => {
  it("그룹값 · 건수 · 칸 종류 · 한 줄 집계 · koko-group-row", () => {
    let captured: ReturnType<typeof groupRowState<Row>> | undefined;
    const onToggleGroup = vi.fn();
    function Probe() {
      const columns = useMemo(() => buildColumns<Row>([
        helper.text({ key: "customer", header: "거래처" }),
        helper.number({ key: "amount", header: "금액" }),
      ]), []);
      const search = useTableSearch<Row>({ columns });
      const tableData = useTableData<Row>({ columns, request: search.request, data: DATA });
      const table = useDataTable<Row>({ columns, search, data: tableData });
      const item: Extract<FlatItem<Row>, { type: "group" }> = {
        type: "group", depth: 0, index: 0,
        node: {
          groupKey: "customer", groupValue: "가", count: 1, depth: 0, path: [{ key: "customer", value: "가" }],
          aggregates: { amount: { sum: 1234.5 } },
        },
      };
      const body = useTableBody<Row>({ table, groupItems: [item], grouping: ["customer"], groupedColumnMode: "reorder" });
      captured = groupRowState(item, {
        table, groupingIds: body.groupingIds, renderedColumns: body.renderedColumns, groupCount: "multiple",
        groupRowLayout: "columns", labels: body.labels, onToggleGroup, isGroupExpanded: () => true,
      }, 3);
      return <span data-testid="group-label">{captured.label}</span>;
    }
    render(<Probe />);
    const group = captured!;
    expect(group.className).toBe("koko-group-row");
    // 그룹 열의 칸 렌더러로 그린 라벨이다
    expect(screen.getByTestId("group-label").textContent).toBe("가");
    expect(group.value).toBe(group.label);
    expect(group.expanded).toBe(true);
    expect(group.toggleLabel).toBe("이 그룹 접기");
    expect(group.showCount).toBe(false);
    expect(group.hostId).toBe("customer");
    expect(group.inline).toBe(false);
    expect(group.key).toBe("group-가");
    expect(group.rowProps["data-index"]).toBe(3);
    expect(group.rowProps.tabIndex).toBe(0);
    expect(group.inlineAggregates).toEqual([
      { key: "amount-sum", columnId: "amount", columnLabel: "금액", fn: "sum", fnLabel: expect.any(String), valueText: "1,234.5" },
    ]);
    group.toggle();
    expect(onToggleGroup).toHaveBeenCalledTimes(1);
  });
});

describe("행 번호", () => {
  it("페이지 오프셋을 더한 지역 숫자 꼴", () => {
    const table = {
      getState: () => ({ pagination: { pageIndex: 2, pageSize: 500 } }),
      options: { manualPagination: true },
    } as unknown as Table<Row>;
    expect(rowNumberText({ index: 233 } as TanRow<Row>, table)).toBe("1,234");
  });
});
