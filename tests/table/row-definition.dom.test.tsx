import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { useState } from "react";
import { defineColumns, type TableColumnDefs, type TableRowContext } from "kokotable";
import { useKokoTable } from "#kit";
import { configureTableDefaults } from "../../packages/core/src/defaults";
import { tableOptions, type TableDefinition } from "../../packages/core/src/definition/types";
import { useClientTable } from "../../packages/core/src/definition/useDefinition";
import { type TableBundle } from "kokotable/engine";
import { KokoTableScreen } from "../../packages/table/KokoTable";
import { ROW_ACTIONS_COLUMN_ID } from "kokotable/renderers/core";
import { toSelectionSource } from "../../packages/core/src/sources";
import { makeColumns, makeRows, rows, type Row } from "./fixture";

const columns = makeColumns();
type WithId = Row & { id: string };
const withId = (list: Row[]): WithId[] => list.map((row) => ({ ...row, id: `r${row.idx}` }));
const idColumns = columns as unknown as TableColumnDefs<WithId>;
const menuNames = () => screen.getAllByRole("menuitem").map((el) => el.textContent);

function Capture<T extends Row>({ definition, onBundle, ...props }: {
  definition: TableDefinition<T>; onBundle?: (bundle: TableBundle<T>) => void;
} & Omit<Parameters<typeof KokoTableScreen<T>>[0], "bundle">) {
  const bundle = useClientTable(definition);
  onBundle?.(bundle);
  return <KokoTableScreen bundle={bundle} {...props} />;
}

afterEach(() => { configureTableDefaults({ getRowId: undefined }); });

/** id · idx 칸을 뺀 자료 — 행 id 가 순번이 되는 경우 */
const noIdx = <R extends { idx?: unknown }>(list: R[]) => list.map(({ idx: _idx, ...rest }) => rest) as unknown as R[];

describe("행 id 를 고르는 차례", () => {
  it("row.id → tableOptions.getRowId → 앱 기본 → 자료의 id 칸 → 순번", () => {
    const ids = (definition: TableDefinition<WithId> | TableDefinition<Row>) => {
      const { result } = renderHook(() => useClientTable(definition as TableDefinition<Row>));
      return result.current.tanstack.getRowModel().rows.map((r) => r.id);
    };
    expect(ids(tableOptions<Row>({ key: "i0", columns, data: noIdx(rows) }))).toEqual(["0", "1", "2"]);
    // 자료에 id 가 없으면 idx 칸을 쓴다
    expect(ids(tableOptions<Row>({ key: "i0b", columns, data: rows }))).toEqual(rows.map((row) => String(row.idx)));
    expect(ids(tableOptions<WithId>({ key: "i1", columns: idColumns, data: withId(rows) }))).toEqual(["r1", "r2", "r3"]);

    configureTableDefaults({ getRowId: (row: Row) => `app-${row.idx}` });
    expect(ids(tableOptions<WithId>({ key: "i2", columns: idColumns, data: withId(rows) }))).toEqual(["app-1", "app-2", "app-3"]);
    expect(ids(tableOptions<WithId>({
      key: "i3", columns: idColumns, data: withId(rows), tableOptions: { getRowId: (row) => `opt-${row.idx}` },
    }))).toEqual(["opt-1", "opt-2", "opt-3"]);
    expect(ids(tableOptions<WithId>({
      key: "i4", columns: idColumns, data: withId(rows),
      tableOptions: { getRowId: (row) => `opt-${row.idx}` }, row: { id: (row) => `own-${row.idx}` },
    }))).toEqual(["own-1", "own-2", "own-3"]);
  });

  it("순번이 되면 선택·펼침·편집을 켠 표만 클라이언트 모드에서도 한 번 경고한다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const rowIdWarnings = () => warn.mock.calls.filter(([msg]) => /행 id 가 쪽 안 순번/.test(String(msg)));

    renderHook(() => useClientTable(tableOptions<Row>({ key: "w-read", columns, data: noIdx(rows) })));
    renderHook(() => useClientTable(tableOptions<WithId>({ key: "w-idfield", columns: idColumns, data: withId(rows), row: { select: true } })));
    expect(rowIdWarnings()).toHaveLength(0);

    const bare = tableOptions<Row>({ key: "w-bare", columns, data: noIdx(rows), row: { detail: { render: () => null } } });
    renderHook(() => useClientTable(bare));
    renderHook(() => useClientTable(bare));
    expect(rowIdWarnings()).toHaveLength(1);
    renderHook(() => useClientTable(tableOptions<Row>({ key: "w-cell", columns, data: noIdx(rows), edit: {} })));
    renderHook(() => useClientTable(tableOptions<Row>({ key: "w-row", columns, data: noIdx(rows), edit: { mode: "row" } })));
    expect(rowIdWarnings()).toHaveLength(2);
    // 고칠 열이 있는 칸 편집 — 편집 창은 연 행을 쥐고 있어 자리가 바뀌어도 괜찮다
    const editable = columns.map((column) => ({ ...column, meta: { ...column.meta, edit: { enabled: true } } }));
    renderHook(() => useClientTable(tableOptions<Row>({ key: "w-modal", columns: editable, data: noIdx(rows), edit: { mode: "modal" } })));
    expect(rowIdWarnings()).toHaveLength(2);
    renderHook(() => useClientTable(tableOptions<Row>({ key: "w-edit", columns: editable, data: noIdx(rows) })));
    expect(rowIdWarnings()).toHaveLength(3);
    warn.mockRestore();
  });

  it("자료의 id 칸이 겹치면 선택을 켜지 않은 표도 한 번 경고한다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const twins = withId(rows).map((row) => ({ ...row, id: "same" }));
    renderHook(() => useClientTable(tableOptions<WithId>({ key: "w-dup", columns: idColumns, data: twins })));
    expect(warn.mock.calls.filter(([msg]) => /"same" 가 여러 행에/.test(String(msg)))).toHaveLength(1);
    warn.mockRestore();
  });
});

describe("행 콜백은 행 자료와 문맥을 받는다", () => {
  it("select.can · detail.can · detail.render 가 T 와 { id, index, selected, expanded } 를 받는다", () => {
    const seen: Array<[number, TableRowContext]> = [];
    const definition = tableOptions<Row>({
      key: "ctx", columns, data: rows,
      row: {
        id: (row) => String(row.idx),
        select: { can: (row, ctx) => { seen.push([row.idx, ctx]); return row.channel === "쿠팡"; } },
        detail: {
          can: (row) => row.ref_idx !== null,
          render: (row, ctx) => <div data-testid="panel">{`${row.customer}·${ctx.id}·${ctx.expanded}`}</div>,
        },
      },
    });
    render(<Capture definition={definition} />);
    expect(seen.some(([idx, ctx]) => idx === 2 && ctx.id === "2" && ctx.index === 1 && ctx.selected === false)).toBe(true);
    expect((screen.getAllByRole("checkbox", { name: "행 선택" })[1] as HTMLInputElement).disabled).toBe(true);
    // ref_idx 가 없는 ACME 는 펼치기 단추가 없다
    const toggles = screen.getAllByRole("button", { name: "펼치기" });
    expect(toggles).toHaveLength(2);
    act(() => { fireEvent.click(toggles[1]!); });
    expect(screen.getByTestId("panel").textContent).toBe("무진상사·3·true");
  });
});

describe("펼침 열", () => {
  it("row.detail 의 size · iconSize · id 가 펼침 열에 닿는다", () => {
    let bundle: TableBundle<Row> | undefined;
    const definition = tableOptions<Row>({
      key: "detail-column", columns, data: rows,
      row: { id: (row) => String(row.idx), detail: { render: () => null, size: 64, iconSize: 28, id: "koko-row-my-expand", expandAll: false } },
    });
    render(<Capture definition={definition} onBundle={(b) => { bundle = b; }} />);
    const column = bundle!.tanstack.getColumn("koko-row-my-expand")!;
    expect(column.getSize()).toBe(64);
    const icon = screen.getAllByRole("button", { name: "펼치기" })[0]!.querySelector("svg")!;
    expect(icon.getAttribute("width")).toBe("28");
    expect(icon.getAttribute("height")).toBe("28");
    expect(screen.queryByRole("button", { name: "모두 펼치기" })).toBeNull();
  });
});

describe("선택", () => {
  it("row.select 의 size · id 가 선택 열에 닿는다", () => {
    let bundle: TableBundle<Row> | undefined;
    const definition = tableOptions<Row>({
      key: "select-column", columns, data: rows,
      row: { id: (row) => String(row.idx), select: { size: 52, id: "koko-row-my-select" } },
    });
    render(<Capture definition={definition} onBundle={(b) => { bundle = b; }} />);
    expect(bundle!.tanstack.getColumn("koko-row-my-select")!.getSize()).toBe(52);
    expect(bundle!.tanstack.getColumn("koko-row-select")).toBeUndefined();
    expect(screen.getAllByRole("checkbox", { name: "행 선택" }).length).toBeGreaterThan(0);
  });

  it("selected · onSelectedChange 로 앱이 선택을 쥔다", () => {
    const changes: string[][] = [];
    function Controlled() {
      const [selected, setSelected] = useState<string[]>(["3"]);
      const definition = tableOptions<Row>({
        key: "ctl", columns, data: rows,
        row: {
          id: (row) => String(row.idx),
          select: { selected, onSelectedChange: (ids) => { changes.push(ids); setSelected(ids); } },
        },
      });
      return (
        <>
          <button onClick={() => setSelected([])}>밖에서 지움</button>
          <Capture definition={definition} />
        </>
      );
    }
    render(<Controlled />);
    const boxes = () => screen.getAllByRole("checkbox", { name: "행 선택" }) as HTMLInputElement[];
    expect(boxes().map((b) => b.checked)).toEqual([false, false, true]);
    act(() => { fireEvent.click(boxes()[0]!); });
    expect(changes[changes.length - 1]!.sort()).toEqual(["1", "3"]);
    expect(boxes().map((b) => b.checked)).toEqual([true, false, true]);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "밖에서 지움" })); });
    expect(boxes().map((b) => b.checked)).toEqual([false, false, false]);
  });

  it("onSelectedChange 만 주면 표가 선택을 들고 알려만 준다", () => {
    const onSelectedChange = vi.fn();
    const definition = tableOptions<Row>({
      key: "listen", columns, data: rows, row: { id: (row) => String(row.idx), select: { onSelectedChange } },
    });
    render(<Capture definition={definition} />);
    act(() => { fireEvent.click(screen.getAllByRole("checkbox", { name: "행 선택" })[1]!); });
    expect(onSelectedChange).toHaveBeenLastCalledWith(["2"]);
    expect((screen.getAllByRole("checkbox", { name: "행 선택" })[1] as HTMLInputElement).checked).toBe(true);
  });

  it("쪽을 넘겨도 고른 행이 남고, 선택 바의 수와 getSelectedRows() 가 모든 쪽을 낸다", () => {
    const onApprove = vi.fn();
    let bundle: TableBundle<Row> | undefined;
    const definition = tableOptions<Row>({
      key: "pages", columns, data: makeRows(25),
      initial: { pagination: { pageIndex: 0, pageSize: 10 } },
      row: {
        id: (row) => String(row.idx),
        select: { actions: (selected) => <button onClick={() => onApprove(selected.map((r) => r.idx))}>일괄 승인</button> },
      },
    });
    render(<Capture definition={definition} onBundle={(b) => { bundle = b; }} />);
    const boxes = () => screen.getAllByRole("checkbox", { name: "행 선택" });
    act(() => { fireEvent.click(boxes()[0]!); });
    act(() => { fireEvent.click(boxes()[1]!); });
    expect(screen.queryByText(/다른 페이지/)).toBeNull();
    act(() => { bundle!.search.setPageIndex(1); });
    expect(screen.getByText("거래처 11")).toBeTruthy();
    act(() => { fireEvent.click(boxes()[0]!); });

    // 머리글 체크박스는 보이는 쪽만 본다 — 2쪽은 하나만 골라 '일부'
    const header = () => within(screen.getByRole("table")).getByRole("checkbox", { name: "전체 선택" }) as HTMLInputElement;
    expect(header().checked).toBe(false);
    expect(header().indeterminate).toBe(true);
    const bar = screen.getByRole("toolbar", { name: "선택 액션" });
    expect(within(bar).getByText("3개 선택")).toBeTruthy();
    expect(within(bar).getByText("다른 페이지 2건 포함")).toBeTruthy();
    const source = toSelectionSource(bundle!.tanstack);
    expect(source.getSelectedRows().map((r) => r.idx)).toEqual([1, 2, 11]);
    expect(source.countElsewhere?.()).toBe(2);
    fireEvent.click(within(bar).getByRole("button", { name: "일괄 승인" }));
    expect(onApprove).toHaveBeenCalledWith([1, 2, 11]);

    // 바의 해제는 다른 쪽에서 고른 것까지 모두 지운다
    act(() => { fireEvent.click(within(bar).getByRole("button", { name: "해제" })); });
    expect(source.getSelectedRows()).toEqual([]);
    act(() => { bundle!.search.setPageIndex(0); });
    expect((boxes() as HTMLInputElement[]).some((b) => b.checked)).toBe(false);
  });

  it("다른 쪽에만 고른 행이 있으면 이 쪽의 머리글 체크박스는 비어 있고, 누르면 이 쪽만 고른다", () => {
    let bundle: TableBundle<Row> | undefined;
    const definition = tableOptions<Row>({
      key: "pages-header", columns, data: makeRows(25),
      initial: { pagination: { pageIndex: 0, pageSize: 10 } },
      row: { id: (row) => String(row.idx), select: true },
    });
    render(<Capture definition={definition} onBundle={(b) => { bundle = b; }} />);
    act(() => { fireEvent.click(screen.getAllByRole("checkbox", { name: "행 선택" })[0]!); });
    act(() => { bundle!.search.setPageIndex(1); });
    const header = () => within(screen.getByRole("table")).getByRole("checkbox", { name: "전체 선택" }) as HTMLInputElement;
    expect(header().checked).toBe(false);
    expect(header().indeterminate).toBe(false);
    act(() => { fireEvent.click(header()); });
    expect(header().checked).toBe(true);
    expect(toSelectionSource(bundle!.tanstack).getSelectedRows()).toHaveLength(11);
  });

  it("행 id 가 순번인 표는 쪽을 넘길 때 선택을 지운다", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let bundle: TableBundle<Row> | undefined;
    const definition = tableOptions<Row>({
      key: "index-ids", columns, data: noIdx(makeRows(25)),
      initial: { pagination: { pageIndex: 0, pageSize: 10 } },
      row: { select: true },
    });
    render(<Capture definition={definition} onBundle={(b) => { bundle = b; }} />);
    act(() => { fireEvent.click(screen.getAllByRole("checkbox", { name: "행 선택" })[2]!); });
    expect(bundle!.tanstack.getState().rowSelection).toEqual({ "2": true });
    act(() => { bundle!.search.setPageIndex(1); });
    expect(bundle!.tanstack.getState().rowSelection).toEqual({});
    expect((screen.getAllByRole("checkbox", { name: "행 선택" }) as HTMLInputElement[]).some((b) => b.checked)).toBe(false);
    vi.mocked(console.warn).mockRestore();
  });

  it("행 id 가 순번인 표는 정렬·거르기·재조회로 고른 자리에 다른 기록이 오면 그 선택을 지우고, id 가 있으면 지킨다", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    interface Named { id?: number; name: string }
    const nameColumns = defineColumns<Named>([{ type: "text", key: "name", header: "이름" }]);
    const names = (...list: string[]): Named[] => list.map((name) => ({ name }));
    const pick = (rows: Named[], rowId?: (row: Named, index: number) => string) => {
      const { result, rerender } = renderHook((props: { rows: Named[] }) => useKokoTable<Named>({ ...props, columns: nameColumns, select: true, ...(rowId ? { rowId } : {}) }), { initialProps: { rows } });
      act(() => { result.current.selection.set(["0"]); });
      return { picked: () => result.current.selection.rows.map((row) => row.name), table: result, refetch: (next: Named[]) => rerender({ rows: next }) };
    };
    const sorted = pick(names("B", "A"));
    act(() => { sorted.table.current.sort.set("name"); });
    expect(sorted.picked()).toEqual([]);
    const refetched = pick(names("B", "A"));
    refetched.refetch(names("B", "C"));
    expect(refetched.picked()).toEqual(["B"]);
    refetched.refetch([]);
    refetched.refetch(names("새것", "B", "C"));
    expect(refetched.picked()).toEqual([]);
    // 고른 기록에는 id 가 있었는데 그 순번에 id 없는 기록이 온다
    const mixed = pick([{ id: 0, name: "B" }]);
    mixed.refetch(names("C"));
    expect(mixed.picked()).toEqual([]);
    const known = pick([{ id: 0, name: "B" }, { id: 1, name: "A" }]);
    act(() => { known.table.current.sort.set("name"); });
    expect(known.picked()).toEqual(["B"]);
    // 앱의 `rowId` 가 순번을 돌려주면 id 가 없는 것과 같다
    const own = pick(names("B", "A"), (_row, index) => String(index));
    act(() => { own.table.current.sort.set("name"); });
    expect(own.picked()).toEqual([]);
    vi.mocked(console.warn).mockRestore();
  });
});

describe("칸 오류", () => {
  const invalidCustomers = () => Array.from(document.querySelectorAll('tbody td[aria-invalid="true"]'))
    .map((td) => td.closest("tr")!.querySelector('td[data-column-id="customer"]')!.textContent);

  it("행 id 로 찾아 정렬하거나 쪽을 넘겨도 그 행에 남는다", () => {
    let bundle: TableBundle<Row> | undefined;
    const definition = tableOptions<Row>({
      key: "field-errors", columns, data: makeRows(25),
      initial: { pagination: { pageIndex: 0, pageSize: 10 } },
      row: { id: (row) => String(row.idx) },
      fieldErrors: { "3": { amount: { message: "금액 오류" } } },
    });
    render(<Capture definition={definition} onBundle={(b) => { bundle = b; }} />);
    expect(invalidCustomers()).toEqual(["거래처 3"]);

    // 순번 키였다면 2쪽의 세 번째 줄(거래처 13)에 붙었다
    act(() => { bundle!.search.setPageIndex(1); });
    expect(invalidCustomers()).toEqual([]);

    // 금액 내림차순이면 거래처 3 은 3쪽의 세 번째 줄
    act(() => { bundle!.search.setSorting([{ id: "amount", desc: true }]); });
    act(() => { bundle!.search.setPageIndex(0); });
    expect(screen.getByText("거래처 25")).toBeTruthy();
    expect(invalidCustomers()).toEqual([]);
    act(() => { bundle!.search.setPageIndex(2); });
    expect(invalidCustomers()).toEqual(["거래처 3"]);
  });
});

describe("행 작업", () => {
  it("작업 목록이 작업 열의 단추와 오른쪽 클릭 메뉴 항목으로 함께 그려진다", () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    let bundle: TableBundle<Row> | undefined;
    const definition = tableOptions<Row>({
      key: "actions", columns, data: rows,
      row: {
        id: (row) => String(row.idx),
        actions: [
          { id: "edit", label: "수정", onClick: (row) => onEdit(row.idx) },
          { id: "delete", label: "삭제", danger: true, show: (row) => row.channel === "쿠팡", onClick: (row, ctx) => onDelete(row.idx, ctx.id) },
        ],
      },
    });
    render(<Capture definition={definition} onBundle={(b) => { bundle = b; }} />);
    const leaf = bundle!.tanstack.getAllLeafColumns();
    expect(leaf[leaf.length - 1]!.id).toBe(ROW_ACTIONS_COLUMN_ID);

    // 네이버(ACME) 줄에는 삭제가 없다
    expect(screen.getAllByRole("button", { name: "수정" })).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: "삭제" })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "수정" })[1]!);
    expect(onEdit).toHaveBeenCalledWith(2);

    // 오른쪽 클릭 메뉴: 기본 '행 복사' 뒤에 같은 작업
    act(() => { fireEvent.contextMenu(screen.getByText("무진상사").closest("tr")!); });
    expect(menuNames()).toEqual(["행 복사", "수정", "삭제"]);
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "삭제" })); });
    expect(onDelete).toHaveBeenCalledWith(3, "3");
  });

  it("작업이 둘을 넘으면 '⋮' 메뉴 하나로 접힌다", () => {
    const onCopy = vi.fn();
    const definition = tableOptions<Row>({
      key: "actions-more", columns, data: rows.slice(0, 1),
      row: {
        id: (row) => String(row.idx),
        actions: {
          position: "first", header: "작업",
          items: [
            { id: "edit", label: "수정", onClick: () => {} },
            { id: "copy", label: "복제", onClick: (row) => onCopy(row.idx) },
            { id: "delete", label: "삭제", danger: true, onClick: () => {} },
          ],
        },
      },
    });
    render(<Capture definition={definition} />);
    expect(screen.queryByRole("button", { name: "수정" })).toBeNull();
    expect(screen.getByText("작업")).toBeTruthy();
    act(() => { fireEvent.click(screen.getByRole("button", { name: "행 작업" })); });
    expect(menuNames()).toEqual(["수정", "복제", "삭제"]);
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "복제" })); });
    expect(onCopy).toHaveBeenCalledWith(1);
  });

  it("{ render } 꼴은 작업 열만 그리고 오른쪽 클릭 메뉴에는 더하지 않는다", () => {
    const definition = tableOptions<Row>({
      key: "actions-render", columns, data: rows,
      row: { id: (row) => String(row.idx), actions: { render: (row, ctx) => <span>{`act-${row.idx}-${ctx.index}`}</span> } },
    });
    render(<Capture definition={definition} />);
    expect(screen.getByText("act-2-1")).toBeTruthy();
    act(() => { fireEvent.contextMenu(screen.getByText("ACME").closest("tr")!); });
    expect(menuNames()).toEqual(["행 복사"]);
  });

  it("앱의 rowMenuItems 가 있으면 그 뒤에 작업이 붙는다", () => {
    const definition = tableOptions<Row>({
      key: "actions-app-menu", columns, data: rows,
      row: { id: (row) => String(row.idx), actions: [{ id: "edit", label: "수정", onClick: () => {} }] },
    });
    render(
      <Capture
        definition={definition}
        contentProps={{ rowMenuItems: ({ defaultItems }) => [...defaultItems, { key: "app", label: "앱 항목" }] }}
      />,
    );
    act(() => { fireEvent.contextMenu(screen.getByText("ACME").closest("tr")!); });
    expect(menuNames()).toEqual(["행 복사", "앱 항목", "수정"]);
  });
});
