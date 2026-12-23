// 계획 doc-found-bugs 차례 10 의 되살아남 시험: 칩·단추 편집기 닫기, 행 작업 단추의 두 번 누름,
// 오류 칸의 접근 이름, 확정 콜백 없는 표의 다시 계산(식 열 포함)
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useTableData, useTableSearch, type FieldErrors, type SearchState } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { TableContent } from "#kit";
import { withDisplayColumns } from "../../../packages/renderers/core/src/view/columns/displayColumns";
import { virtualColumnDefs } from "kokotable/renderers/core";
import { helper, makeColumns, makeRows, useScreen, type Row } from "./fixture";

const CHANNELS = [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }];

/** ClickAwayListener 는 열린 다음 틱부터 바깥 누름을 받는다 — 여는 누름이 곧바로 닫지 않게 */
const nextTick = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

describe("칩·단추 고르기 편집기 닫기", () => {
  function Harness({ variant, onCommit }: { variant: "chip" | "button"; onCommit: () => void }) {
    const columns = useMemo(() => buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처" }),
      helper.text({ key: "channel", header: "채널", options: CHANNELS })
        .setEdit({ kind: "select", variant, options: CHANNELS }),
    ]), []);
    const { table, data } = useScreen({ columns });
    return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell", onCommit }} />;
  }

  const acmeRow = () => screen.getByText("ACME").closest("tr")!;
  const open = () => {
    act(() => { fireEvent.doubleClick(within(acmeRow()).getByText("네이버")); });
    expect(within(acmeRow()).getAllByRole("button")).toHaveLength(2);
  };

  it("칩 편집기가 Escape 로 닫히고 값은 그대로", () => {
    const onCommit = vi.fn();
    render(<Harness variant="chip" onCommit={onCommit} />);
    open();
    // 열릴 때 고른 칩에 포커스가 가야 키보드만으로 닫을 수 있다
    expect(document.activeElement?.textContent).toBe("네이버");
    act(() => { fireEvent.keyDown(document.activeElement!, { key: "Escape" }); });
    expect(within(acmeRow()).queryAllByRole("button")).toHaveLength(0);
    expect(within(acmeRow()).getByText("네이버")).toBeTruthy();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("칩 편집기가 같은 표의 다른 칸을 누르면 닫히고 값은 그대로", async () => {
    const onCommit = vi.fn();
    render(<Harness variant="chip" onCommit={onCommit} />);
    open();
    await nextTick();
    act(() => { fireEvent.pointerDown(screen.getByText("도 담 상사")); });
    expect(within(acmeRow()).queryAllByRole("button")).toHaveLength(0);
    expect(within(acmeRow()).getByText("네이버")).toBeTruthy();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("단추 편집기도 바깥 누름과 Escape 로 닫힘", async () => {
    const onCommit = vi.fn();
    render(<Harness variant="button" onCommit={onCommit} />);
    open();
    await nextTick();
    act(() => { fireEvent.pointerDown(document.body); });
    expect(within(acmeRow()).queryAllByRole("button")).toHaveLength(0);
    open();
    act(() => { fireEvent.keyDown(within(acmeRow()).getAllByRole("button")[0]!, { key: "Escape" }); });
    expect(within(acmeRow()).queryAllByRole("button")).toHaveLength(0);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("편집기 안의 칩을 누르면 바깥 누름으로 치지 않고 그 값을 확정", async () => {
    const onCommit = vi.fn();
    render(<Harness variant="chip" onCommit={onCommit} />);
    open();
    await nextTick();
    act(() => { fireEvent.click(within(acmeRow()).getByRole("button", { name: "쿠팡" })); });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0]![0]).toBe("쿠팡");
  });
});

describe("행 작업 단추의 두 번 누름", () => {
  it("작업 단추를 두 번 눌러도 편집 창이 열리지 않음 — 행의 다른 칸은 그대로 엶", () => {
    const onEditRow = vi.fn();
    const onAction = vi.fn();
    function Harness() {
      const columns = useMemo<TableColumnDefs<Row>>(
        () => withDisplayColumns(makeColumns(), {
          rowActions: { actions: [{ id: "copy", label: "복사", onClick: (row: Row) => onAction(row.idx) }] },
        }),
        [],
      );
      const { table, data } = useScreen({ columns });
      return (
        <TableContent
          table={table}
          content={contentSource(data)}
          editing={{ mode: "modal", onEditRow }}
          renderEditDialog={(row) => <div role="dialog">편집: {row.original.customer}</div>}
        />
      );
    }
    render(<Harness />);
    const acmeRow = screen.getByText("ACME").closest("tr")!;
    const button = within(acmeRow).getByRole("button", { name: "복사" });
    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
      fireEvent.doubleClick(button);
    });
    expect(onAction).toHaveBeenCalledWith(2);
    expect(onEditRow).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => { fireEvent.doubleClick(within(acmeRow).getByText("ACME")); });
    expect(onEditRow).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("칸 오류의 접근 이름", () => {
  it("늘 입력에서 Enter로 거절된 값과 수정한 값을 확정할 때 초점을 잃지 않는다", async () => {
    const message = "수량은 1 이상이어야 합니다";
    const columns = buildColumns<Row>([
      helper.number({ key: "amount", header: "수량" }).setEdit(true),
    ]);
    function Harness() {
      const [rows, setRows] = useState(() => [{ ...makeRows(1)[0]!, amount: 2 }]);
      const { table, data } = useScreen({ columns, data: rows });
      return (
        <TableContent
          table={table}
          content={contentSource(data)}
          editing={{
            mode: "cell",
            activate: "always",
            onCommit: async (value) => {
              if (typeof value !== "number" || value < 1) throw new Error(message);
              setRows([{ ...rows[0]!, amount: value }]);
            },
          }}
        />
      );
    }
    render(<><Harness /><button>다음</button></>);
    const input = screen.getByRole("spinbutton") as HTMLInputElement;
    act(() => { input.focus(); });
    fireEvent.change(input, { target: { value: "0" } });
    // 거절은 비동기 확정 뒤 effect 에서 값을 되돌린다 — act 안에서 그 effect 까지 기다린다
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    const cell = await screen.findByRole("cell", { description: message });
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("2");

    fireEvent.change(input, { target: { value: "0" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("2");
    expect(screen.getByRole("cell", { description: message })).toBe(cell);

    fireEvent.change(input, { target: { value: "4" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("4");
    expect(cell.getAttribute("aria-invalid")).toBeNull();

    const next = screen.getByRole("button", { name: "다음" });
    fireEvent.change(input, { target: { value: "0" } });
    await act(async () => { next.focus(); });
    await screen.findByRole("cell", { description: message });
    expect(document.activeElement).toBe(next);
    expect(input.value).toBe("4");
  });

  it("오류 칸의 이름은 값이고 오류 문구는 설명", async () => {
    const message = "금액은 1만 이상이어야 합니다";
    const fieldErrors: FieldErrors = { "1": { amount: { message, type: "min" } } };
    function Harness() {
      const { table, data } = useScreen({ fieldErrors });
      return <TableContent table={table} content={contentSource(data)} />;
    }
    render(<Harness />);
    const cell = screen.getByRole("cell", { name: "5,000" });
    expect(cell.getAttribute("aria-invalid")).toBe("true");
    expect(cell.getAttribute("aria-label")).toBeNull();

    fireEvent.mouseOver(cell);
    expect(cell.getAttribute("title")).toBe(message);
    expect(screen.getByRole("cell", { name: "5,000", description: message })).toBe(cell);
  });
});

describe("브라우저가 읽지 못한 글", () => {
  function Harness({ onCommit }: { onCommit: (value: unknown) => void }) {
    const columns = useMemo(() => buildColumns<Row>([
      helper.number({ key: "amount", header: "금액" }).setEdit(true),
      helper.date({ key: "ordered_at", header: "주문일" }).setEdit(true),
    ]), []);
    const { table, data } = useScreen({ columns, data: makeRows(1) });
    return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell", onCommit }} />;
  }

  /** 브라우저는 숫자 칸의 `1-2` 와 덜 채운 날짜를 빈 글자로 넘기고 badInput 으로만 알린다 — jsdom 에는 그런 글을 칠 수 없다 */
  const empty = (input: HTMLElement, badInput: boolean) => {
    fireEvent.change(input, { target: { value: "" } });
    Object.defineProperty(input, "validity", { configurable: true, value: { badInput } });
  };

  it.each([
    ["숫자", "100", "값 입력"],
    ["날짜", "2025-01-05", "날짜 입력"],
  ])("%s 칸은 지운 것으로 보지 않는다 — 저장하지 않고 연 채로 알린다", (_kind, shown, label) => {
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    const open = () => {
      act(() => { fireEvent.doubleClick(screen.getByText(shown)); });
      return screen.getByLabelText<HTMLInputElement>(label);
    };
    let input = open();
    const report = vi.spyOn(input, "reportValidity");
    empty(input, true);
    fireEvent.blur(input);
    expect(onCommit).not.toHaveBeenCalled();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(report).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommit).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input, { key: "Escape" });

    // 정말 비운 칸은 null 로 저장한다
    input = open();
    empty(input, false);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommit.mock.calls.map(([value]) => value)).toEqual([null]);
  });
});

describe("확정 콜백 없는 표", () => {
  /** 콜백 없이 칸 편집만 켠 클라이언트 표 — 행 배열은 처음 한 번 만든 것을 그대로 쓴다 */
  function Harness({ initial }: { initial: Partial<SearchState> }) {
    const columns = useMemo(() => buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처" }),
      helper.number({ key: "amount", header: "금액" }).setEdit(true),
    ]), []);
    const [rows] = useState(() => makeRows(3));
    const search = useTableSearch<Row>({ columns, initial: { pagination: { pageIndex: 0, pageSize: 10 }, ...initial } });
    const data = useTableData<Row>({ columns, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns, search, data, tableOptions: { getRowId: (row) => String(row.idx) } });
    return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell" }} />;
  }

  const customers = () => screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0]!.textContent);

  const edit = (from: string, to: string) => {
    act(() => { fireEvent.doubleClick(screen.getByText(from)); });
    const input = screen.getByRole("spinbutton", { name: "값 입력" });
    fireEvent.change(input, { target: { value: to } });
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
  };

  it("고친 값이 칸에 남고 정렬이 그 값으로 다시 됨", () => {
    render(<Harness initial={{ sorting: [{ id: "amount", desc: false }] }} />);
    expect(customers()).toEqual(["거래처 1", "거래처 2", "거래처 3"]);
    edit("100", "500");
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(screen.getByText("500")).toBeTruthy();
    expect(screen.queryByText("100")).toBeNull();
    expect(customers()).toEqual(["거래처 2", "거래처 3", "거래처 1"]);
  });

  it("고친 값으로 거르기가 다시 됨", () => {
    render(<Harness initial={{
      columnFilters: [{ id: "amount", value: [150, 1000] }],
      columnFilterFns: { amount: "betweenInclusive" },
    }} />);
    expect(customers()).toEqual(["거래처 2", "거래처 3"]);
    edit("300", "50");
    expect(customers()).toEqual(["거래처 2"]);
    edit("200", "250");
    expect(screen.getByText("250")).toBeTruthy();
    expect(customers()).toEqual(["거래처 2"]);
  });
});

describe("확정 콜백 없는 표의 점 경로 열", () => {
  interface Nested { idx: number; customer: { name: string; grade: string } }
  const h = createColumnHelper<Nested>();

  function Harness({ rows }: { rows: Nested[] }) {
    const columns = useMemo(() => buildColumns<Nested>([
      h.text({ key: "customer.grade", header: "등급" }),
      h.text({ key: "customer.name", header: "고객", edit: true }),
    ]), []);
    const search = useTableSearch<Nested>({ columns, initial: { pagination: { pageIndex: 0, pageSize: 10 } } });
    const data = useTableData<Nested>({ columns, request: search.request, data: rows });
    const table = useDataTable<Nested>({ columns, search, data, tableOptions: { getRowId: (row) => String(row.idx) } });
    return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell" }} />;
  }

  it("customer.name 을 고치면 중첩 객체가 바뀌고 'customer.name' 이라는 칸은 생기지 않음", () => {
    const rows: Nested[] = [{ idx: 1, customer: { name: "김하늘", grade: "VIP" } }];
    render(<Harness rows={rows} />);
    act(() => { fireEvent.doubleClick(screen.getByText("김하늘")); });
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "김바다" } });
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(rows[0]!.customer.name).toBe("김바다");
    expect(Object.keys(rows[0]!)).toEqual(["idx", "customer"]);
    expect(screen.getByText("김바다")).toBeTruthy();
  });
});

describe("확정 콜백 없는 표의 식 열", () => {
  /** 클라이언트 표 — 엔진이 식 열 값을 얹은 복사본을 보여 준다. 편집은 원본 행을 고치고 식 값을 다시 계산해야 한다 */
  function Harness({ rows }: { rows: Row[] }) {
    const spec = useMemo(() => ({ vc_1: { expr: "{amount} * 2" } }), []);
    const columns = useMemo(() => buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처" }),
      helper.number({ key: "amount", header: "금액" }).setEdit(true),
      ...virtualColumnDefs<Row>(spec, { names: { vc_1: "두 배" } }),
    ]), [spec]);
    const search = useTableSearch<Row>({
      columns, initial: { pagination: { pageIndex: 0, pageSize: 10 }, virtualColumns: spec, sorting: [{ id: "vc_1", desc: false }] },
    });
    const data = useTableData<Row>({ columns, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns, search, data, tableOptions: { getRowId: (row) => String(row.idx) } });
    return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell" }} />;
  }

  const cellsOf = (customer: string) => within(screen.getByText(customer).closest("tr")!).getAllByRole("cell").map((cell) => cell.textContent);
  const customers = () => screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0]!.textContent);

  it("원본 행이 새 값을 받고, 칸과 식 값 · 식 열 정렬이 다시 계산됨", () => {
    const rows = makeRows(3);
    const original = rows[0]!;
    render(<Harness rows={rows} />);
    expect(cellsOf("거래처 1")).toEqual(["거래처 1", "100", "200"]);
    expect(customers()).toEqual(["거래처 1", "거래처 2", "거래처 3"]);

    act(() => { fireEvent.doubleClick(within(screen.getByText("거래처 1").closest("tr")!).getByText("100")); });
    const input = screen.getByRole("spinbutton", { name: "값 입력" });
    fireEvent.change(input, { target: { value: "500" } });
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });

    expect(rows[0]).toBe(original);
    expect(original.amount).toBe(500);
    expect(original).not.toHaveProperty("vc_1");
    expect(cellsOf("거래처 1")).toEqual(["거래처 1", "500", "1,000"]);
    expect(customers()).toEqual(["거래처 2", "거래처 3", "거래처 1"]);
  });
});

describe("줄 편집과 날짜 칸", () => {
  function Harness({ onCancel }: { onCancel: () => void }) {
    const columns = useMemo(() => buildColumns<Row>([
      helper.date({ key: "ordered_at", header: "주문일" }).setEdit({ kind: "date" }),
      helper.text({ key: "customer", header: "거래처" }).setEdit(true),
    ]), []);
    const { table, data } = useScreen({ columns });
    return (
      <TableContent
        table={table}
        content={contentSource(data)}
        editing={{ mode: "row", rowId: "1", onCommit: () => {}, onCancel }}
      />
    );
  }

  it("다른 칸으로 초점이 옮겨 가도 바뀌지 않은 날짜 칸이 줄 편집을 닫지 않는다", () => {
    const onCancel = vi.fn();
    render(<Harness onCancel={onCancel} />);
    const row = screen.getByDisplayValue("ACME").closest("tr")!;
    const date = within(row).getByLabelText("날짜 입력");
    const customer = within(row).getByDisplayValue("ACME");
    act(() => { date!.focus(); });
    act(() => { fireEvent.focusOut(date!, { relatedTarget: customer }); });
    act(() => { customer!.focus(); });
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("ACME")).toBeTruthy();
  });

  it("Escape 는 여전히 줄 편집을 취소한다", () => {
    const onCancel = vi.fn();
    render(<Harness onCancel={onCancel} />);
    const row = screen.getByDisplayValue("ACME").closest("tr")!;
    const date = within(row).getByLabelText("날짜 입력");
    act(() => { fireEvent.keyDown(date!, { key: "Escape" }); });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe("onSave 없는 줄 편집 — 칸마다 onCommit", () => {
  /** 고친 값을 모으기만 하고 표에 되돌려 주지 않는 앱 */
  function Harness({ onCommit }: { onCommit: (value: unknown, row: Row, columnId: string) => void }) {
    const columns = useMemo(() => buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처" }).setEdit(true),
      helper.text({ key: "memo", header: "메모" }).setEdit(true),
      helper.number({ key: "amount", header: "금액" }).setEdit(true),
    ]), []);
    const { table, data } = useScreen({ columns, data: makeRows(1) });
    return <TableContent table={table} content={contentSource(data)} editing={{ mode: "row", onCommit }} />;
  }

  const type = (from: string, to: string) => {
    const input = screen.getByDisplayValue(from);
    fireEvent.change(input, { target: { value: to } });
    fireEvent.blur(input);
  };

  it("고치지 않은 칸은 확정하지 않는다 — 빈 칸이 \"\" 로 바뀌지 않는다", () => {
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    act(() => { fireEvent.doubleClick(screen.getByText("거래처 1")); });
    const inputs = [...screen.getAllByRole("textbox"), screen.getByRole("spinbutton")];
    expect(inputs).toHaveLength(3);
    for (const input of inputs) act(() => { input.focus(); });
    fireEvent.keyDown(inputs[1]!, { key: "Enter" });
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("고친 값은 알리고, 원래 값으로 되돌린 것도 알린다", () => {
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    act(() => { fireEvent.doubleClick(screen.getByText("거래처 1")); });
    type("거래처 1", "거래처 9");
    type("거래처 9", "거래처 1");
    fireEvent.blur(screen.getByDisplayValue("거래처 1"));
    expect(onCommit.mock.calls.map(([value, , columnId]) => [columnId, value])).toEqual([["customer", "거래처 9"], ["customer", "거래처 1"]]);
  });
});
