import { describe, expect, it, vi } from "vitest";
import { act, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { type TableColumnDefs } from "kokotable";
import { defineColumns } from "../../packages/core/src/columns/defineColumns";
import { type ContentSource, type FieldErrors } from "kokotable/engine";
import { contentSource, sortSource } from "kokotable/engine";
import { ColumnVisibilityMenu, TableContent } from "#kit";
import { TableErrorState } from "../../packages/table/content/TableErrorFallback";
import { isBadRequestError } from "kokotable/renderers/core";
import { makeColumns, useScreen, type Row } from "./fixture";

// ── 편집 ──

describe("편집 (meta.edit)", () => {
  function editableColumns(): TableColumnDefs<Row> {
    return defineColumns<Row>([
      { type: "text", key: "customer", header: "거래처", edit: true },
      { type: "number", key: "amount", header: "금액", edit: true },
      {
        type: "text", key: "channel", header: "채널",
        options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
        edit: { kind: "select", variant: "chip", options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }] },
      },
    ]);
  }

  it("cell 모드: 더블클릭 → 입력 → Enter 로 onCommit(value, row, columnId)", () => {
    const onCommit = vi.fn();
    function Harness() {
      const columns = useMemo(() => editableColumns(), []);
      const { table, data } = useScreen({ columns });
      return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell", onCommit }} />;
    }
    render(<Harness />);
    expect(screen.queryByRole("textbox", { name: "값 입력" })).toBeNull();
    act(() => { fireEvent.doubleClick(screen.getByText("ACME")); });
    const input = screen.getByRole("textbox", { name: "값 입력" }) as HTMLInputElement;
    expect(input.value).toBe("ACME");
    fireEvent.change(input, { target: { value: "ACME Corp" } });
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0]![0]).toBe("ACME Corp");
    expect(onCommit.mock.calls[0]![1].idx).toBe(2);
    expect(onCommit.mock.calls[0]![2]).toBe("customer");
    // 확정 후 입력이 닫힌다
    expect(screen.queryByRole("textbox", { name: "값 입력" })).toBeNull();
  });

  /**
   * 저장소 사용자 결정(2026-10-02): 한 번 클릭으로 편집에 들어가는 길을 **옵션으로** 연다.
   * 기본은 그대로 더블클릭이다 — 한 번 클릭은 행 선택·글자 끌어 복사와 같은 몸짓이라 읽기 위주 표에서
   * 스쳐 눌러도 편집기가 열린다.
   */
  describe("편집 진입 몸짓 — editing.activate", () => {
    function Harness({ activate }: { activate?: "doubleClick" | "singleClick" }) {
      const columns = useMemo(() => editableColumns(), []);
      const { table, data } = useScreen({ columns });
      return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell", activate }} />;
    }
    const input = () => screen.queryByRole("textbox", { name: "값 입력" });

    it("기본은 더블클릭 — 한 번 눌러서는 안 열린다", () => {
      render(<Harness />);
      act(() => { fireEvent.click(screen.getByText("ACME")); });
      expect(input()).toBeNull();
      act(() => { fireEvent.doubleClick(screen.getByText("ACME")); });
      expect(input()).toBeTruthy();
    });

    it("singleClick 이면 한 번 눌러 열린다", () => {
      render(<Harness activate="singleClick" />);
      act(() => { fireEvent.click(screen.getByText("ACME")); });
      expect(input()).toBeTruthy();
    });
  });

  /** 문서 줄 표 — 편집 칸이 처음부터 입력이다 */
  describe("늘 입력 — editing.activate: \"always\"", () => {
    function Harness({ onCommit }: { onCommit: (value: unknown, row: unknown, columnId: string) => void }) {
      const columns = useMemo(() => editableColumns(), []);
      const { table, data } = useScreen({ columns });
      return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell", activate: "always", onCommit }} />;
    }
    const textboxes = () => screen.getAllByRole("textbox", { name: "값 입력" }) as HTMLInputElement[];

    it("값이 바뀐 때만 확정하고, 확정 뒤에도 입력이 남는다", () => {
      const onCommit = vi.fn();
      render(<Harness onCommit={onCommit} />);
      const input = textboxes().find((el) => el.value === "ACME")!;
      act(() => { fireEvent.blur(input); });
      expect(onCommit).not.toHaveBeenCalled();
      fireEvent.change(input, { target: { value: "ACME Corp" } });
      act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit.mock.calls[0]![0]).toBe("ACME Corp");
      expect(onCommit.mock.calls[0]![2]).toBe("customer");
      expect(input.isConnected).toBe(true);
    });

    it("Escape 는 원래 값으로 되돌린다", () => {
      const onCommit = vi.fn();
      render(<Harness onCommit={onCommit} />);
      const input = textboxes().find((el) => el.value === "ACME")!;
      fireEvent.change(input, { target: { value: "X" } });
      act(() => { fireEvent.keyDown(input, { key: "Escape" }); });
      expect(input.value).toBe("ACME");
      expect(onCommit).not.toHaveBeenCalled();
    });
  });

  it("cell 모드: 숫자 컬럼은 number 로 확정, Escape 는 취소", () => {
    const onCommit = vi.fn();
    function Harness() {
      const columns = useMemo(() => editableColumns(), []);
      const { table, data } = useScreen({ columns });
      return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell", onCommit }} />;
    }
    render(<Harness />);
    act(() => { fireEvent.doubleClick(screen.getByText("5,000")); });
    const input = screen.getByRole("spinbutton", { name: "값 입력" }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "7000" } });
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(onCommit.mock.calls[0]![0]).toBe(7000);

    act(() => { fireEvent.doubleClick(screen.getByText("1,000")); });
    const second = screen.getByRole("spinbutton", { name: "값 입력" });
    act(() => { fireEvent.keyDown(second, { key: "Escape" }); });
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it("select(chip) 편집은 칩 클릭 즉시 확정하고, onCommit 이 없으면 meta.edit.onCommit 으로 간다", () => {
    const metaCommit = vi.fn();
    function Harness() {
      const columns = useMemo(() => defineColumns<Row>([
        { type: "text", key: "customer", header: "거래처" },
        {
          type: "text", key: "channel", header: "채널",
          options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
          edit: { kind: "select", variant: "chip", onCommit: metaCommit, options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }] },
        },
      ]), []);
      const { table, data } = useScreen({ columns });
      return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell" }} />;
    }
    render(<Harness />);
    // 2행(ACME) 의 채널 "네이버" 셀을 더블클릭
    const acmeRow = screen.getByText("ACME").closest("tr")!;
    act(() => { fireEvent.doubleClick(within(acmeRow).getByText("네이버")); });
    // 칩 두 개가 뜬다 — "쿠팡" 을 고른다
    act(() => { fireEvent.click(within(acmeRow).getByText("쿠팡")); });
    // 열의 onCommit 도 세 번째 인자로 열 id 를 받는다
    expect(metaCommit).toHaveBeenCalledWith("쿠팡", expect.objectContaining({ idx: 2 }), "channel");
  });

  it("열의 onCommit 이 표의 onCommit 을 이긴다 — 자기 것이 없는 열만 표의 것으로 간다, 둘 다 부르지 않는다", () => {
    const columnCommit = vi.fn();
    const tableCommit = vi.fn();
    function Harness() {
      const columns = useMemo(() => defineColumns<Row>([
        { type: "text", key: "customer", header: "거래처", edit: true },
        {
          type: "text", key: "channel", header: "채널",
          options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
          edit: { kind: "select", variant: "chip", onCommit: columnCommit, options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }] },
        },
      ]), []);
      const { table, data } = useScreen({ columns });
      return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell", onCommit: tableCommit }} />;
    }
    render(<Harness />);
    const acmeRow = screen.getByText("ACME").closest("tr")!;
    act(() => { fireEvent.doubleClick(within(acmeRow).getByText("네이버")); });
    act(() => { fireEvent.click(within(acmeRow).getByText("쿠팡")); });
    expect(columnCommit).toHaveBeenCalledTimes(1);
    expect(tableCommit).not.toHaveBeenCalled();
    act(() => { fireEvent.doubleClick(within(acmeRow).getByText("ACME")); });
    const input = within(acmeRow).getByRole("textbox", { name: "값 입력" });
    act(() => { fireEvent.change(input, { target: { value: "ACME2" } }); fireEvent.keyDown(input, { key: "Enter" }); });
    expect(tableCommit).toHaveBeenCalledWith("ACME2", expect.anything(), "customer");
    expect(columnCommit).toHaveBeenCalledTimes(1);
  });

  it("row 모드: editingRowId 행의 편집 가능 컬럼이 모두 입력으로 바뀐다", () => {
    function Harness() {
      const columns = useMemo(() => editableColumns(), []);
      const { table, data } = useScreen({ columns, tableOptions: { getRowId: (r) => String(r.idx) } });
      const [editingRowId, setEditingRowId] = useState<string | null>(null);
      return (
        <>
          <button onClick={() => setEditingRowId("3")}>3행 편집</button>
          <TableContent
            table={table}
            content={contentSource(data)}
            editing={{ mode: "row", rowId: editingRowId, onCommit: () => {} }}
          />
        </>
      );
    }
    render(<Harness />);
    expect(screen.queryByRole("textbox")).toBeNull();
    act(() => { fireEvent.click(screen.getByText("3행 편집")); });
    const row = screen.getAllByRole("textbox")[0]!.closest("tr")!;
    expect((within(row).getByRole("textbox") as HTMLInputElement).value).toBe("무진상사");
    expect(within(row).getByRole("spinbutton")).toBeTruthy();
    // 다른 행은 그대로
    expect(screen.getByText("ACME")).toBeTruthy();
  });

  it("modal 모드: 행 더블클릭이 onEditRow 를 부르고 renderEditDialog 를 띄운다", () => {
    const onEditRow = vi.fn();
    function Harness() {
      const columns = useMemo(() => editableColumns(), []);
      const { table, data } = useScreen({ columns });
      return (
        <TableContent
          table={table}
          content={contentSource(data)}
          editing={{ mode: "modal", onEditRow }}
          renderEditDialog={(row, close) => (
            <div role="dialog">
              편집: {row.original.customer}
              <button onClick={close}>닫기</button>
            </div>
          )}
        />
      );
    }
    render(<Harness />);
    act(() => { fireEvent.doubleClick(screen.getByText("ACME")); });
    expect(onEditRow.mock.calls[0]![0].idx).toBe(2);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("편집: ACME")).toBeTruthy();
    act(() => { fireEvent.click(within(dialog).getByText("닫기")); });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

// ── fieldErrors ──

describe("fieldErrors — 셀 단위 에러", () => {
  const fieldErrors: FieldErrors = {
    "1": { amount: { message: "금액은 1만 이상이어야 합니다", type: "min" } },
  };

  it("useDataTable 의 fieldErrors 를 읽어 해당 셀에 aria-invalid 와 툴팁을 붙인다", async () => {
    function Harness() {
      const { table, data } = useScreen({ fieldErrors });
      return <TableContent table={table} content={contentSource(data)} />;
    }
    render(<Harness />);
    const cell = screen.getByText("5,000").closest("td")!;
    expect(cell.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("1,000").closest("td")!.getAttribute("aria-invalid")).toBeNull();
    expect(cell.title).toBe("금액은 1만 이상이어야 합니다");
  });
});

// ── 링크 ──

describe("meta.link 셀", () => {
  function Harness({ onNavigate }: { onNavigate?: (href: string) => void }) {
    const columns = useMemo(() => defineColumns<Row>([
      { type: "text", key: "customer", header: "거래처", cell: { link: { to: (p) => `/customer/${(p.row as Row).idx}` } } },
    ]), []);
    const { table, data } = useScreen({ columns });
    return <TableContent table={table} content={contentSource(data)} onNavigate={onNavigate} />;
  }

  // 수정키 클릭이 SPA 이동으로 먹혀 새 탭을 열 길이 없었다
  /**
   * 막지 않은 클릭은 jsdom 이 실제로 이동을 시도한다("Not implemented: navigation").
   * 해시 링크면 조용히 처리되므로 수정키 테스트는 이쪽 하네스를 쓴다 — 검증 대상은 href 가 아니라
   * `defaultPrevented` 다.
   */
  function HashHarness({ onNavigate, getRowProps }: {
    onNavigate?: (href: string) => void;
    getRowProps?: () => { onClick: () => void };
  }) {
    const columns = useMemo(() => defineColumns<Row>([
      { type: "text", key: "customer", header: "거래처", cell: { link: { to: (p) => `#customer-${(p.row as Row).idx}` } } },
    ]), []);
    const { table, data } = useScreen({ columns });
    return (
      <TableContent
        table={table} content={contentSource(data)} onNavigate={onNavigate}
        getRowProps={getRowProps}
      />
    );
  }

  it("수정키·가운데 버튼 클릭은 브라우저에 맡긴다 — onNavigate 를 부르지 않고 기본 동작도 막지 않는다", () => {
    const onNavigate = vi.fn();
    render(<HashHarness onNavigate={onNavigate} />);
    const link = screen.getByRole("link", { name: "ACME" });

    for (const modifier of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
      onNavigate.mockClear();
      const event = createEvent.click(link, { ...modifier, bubbles: true, cancelable: true });
      act(() => { fireEvent(link, event); });
      expect(onNavigate).not.toHaveBeenCalled();
      // 기본 동작이 남아 있어야 브라우저가 새 탭·새 창을 연다
      expect(event.defaultPrevented).toBe(false);
    }
  });

  it("수정키 클릭도 행으로는 번지지 않는다 — 새 탭을 열면서 현재 탭이 상세로 넘어가면 안 된다", () => {
    const onRowClick = vi.fn();
    render(<HashHarness onNavigate={() => {}} getRowProps={() => ({ onClick: onRowClick })} />);
    act(() => { fireEvent.click(screen.getByRole("link", { name: "ACME" }), { ctrlKey: true }); });
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("수정키 없는 왼쪽 클릭은 그대로 onNavigate", () => {
    const onNavigate = vi.fn();
    render(<Harness onNavigate={onNavigate} />);
    const event = createEvent.click(screen.getByRole("link", { name: "ACME" }), { bubbles: true, cancelable: true });
    act(() => { fireEvent(screen.getByRole("link", { name: "ACME" }), event); });
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });
});

// ── 조회 오류 ──

describe("조회 오류 화면", () => {
  function fakeSource(status: Partial<ReturnType<ContentSource<Row>["getStatus"]>>, refetch = vi.fn()): ContentSource<Row> {
    return {
      getRows: () => [],
      refetch,
      getStatus: () => ({
        isLoading: false, isInitialLoading: false, isError: false, isEmpty: true, ...status,
      }),
    };
  }

  it("에러: 400 이면 '필터를 해석할 수 없습니다', 다시 시도·필터 초기화 버튼", () => {
    const refetch = vi.fn();
    const reset = vi.fn();
    const error = Object.assign(new Error("Item: 해석할 수 없는 컬럼 경로"), { response: { status: 400 } });
    function Harness() {
      const { table } = useScreen({ data: [] });
      return (
        <TableContent
          table={table}
          content={fakeSource({ isError: true, error }, refetch)}
          onResetFilters={reset}
        />
      );
    }
    render(<Harness />);
    expect(screen.getByText("필터를 해석할 수 없습니다")).toBeTruthy();
    expect(screen.getByText("Item: 해석할 수 없는 컬럼 경로")).toBeTruthy();
    act(() => { fireEvent.click(screen.getByText("다시 시도")); });
    expect(refetch).toHaveBeenCalled();
    act(() => { fireEvent.click(screen.getByText("필터 초기화")); });
    expect(reset).toHaveBeenCalled();
  });

  it("TableErrorFallback 단독: 500 은 일반 제목, onResetFilters 없으면 버튼 없음", () => {
    const error = Object.assign(new Error("boom"), { status: 500 });
    expect(isBadRequestError(error)).toBe(false);
    render(<TableErrorState error={error} onRetry={() => {}} />);
    expect(screen.getByText("조회에 실패했습니다")).toBeTruthy();
    expect(screen.queryByText("필터 초기화")).toBeNull();
  });
});

// ── 컬럼 고정 · 순서 · 표시 · 리사이즈 ──

describe("컬럼 메뉴 — 고정 / 이동 / 숨기기", () => {
  function Harness() {
    const { table, data, search } = useScreen();
    return (
      <>
        <TableContent
          table={table}
          content={contentSource(data)}
          sort={sortSource(search)}
        />
        <span data-testid="pinning">{JSON.stringify(table.getState().columnPinning)}</span>
        {/* getVisibleLeafColumns 는 고정 순서를 반영하지 않는다 — 헤더/셀 순서가 실제 화면 순서다 */}
        <span data-testid="order">{table.getHeaderGroups()[0]!.headers.map((h) => h.column.id).join(",")}</span>
      </>
    );
  }

  it("왼쪽 고정 → columnPinning 상태 + 셀이 sticky 가 된다", () => {
    render(<Harness />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "금액 컬럼 메뉴" })); });
    act(() => { fireEvent.click(screen.getByText("왼쪽 고정")); });
    expect(JSON.parse(screen.getByTestId("pinning").textContent!)).toEqual({ left: ["amount"], right: [] });
    // 고정 컬럼이 맨 앞으로 온다
    expect(screen.getByTestId("order").textContent!.startsWith("amount,")).toBe(true);
    const cell = screen.getByText("5,000").closest("td")!;
    expect(getComputedStyle(cell).position).toBe("sticky");
  });

  it("오른쪽으로 이동 → columnOrder 가 바뀐다, 왼쪽 끝 컬럼에는 왼쪽 이동이 없다", () => {
    render(<Harness />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "거래처 컬럼 메뉴" })); });
    expect(screen.queryByRole("menuitem", { name: /왼쪽으로 이동/ })).toBeNull();
    act(() => { fireEvent.click(screen.getByText("오른쪽으로 이동")); });
    expect(screen.getByTestId("order").textContent!.startsWith("channel,customer,")).toBe(true);
  });

  it("숨기기 → 컬럼이 사라지고 ColumnVisibilityMenu 로 되살린다", () => {
    function WithMenu() {
      const { table, data } = useScreen();
      return (
        <>
          <ColumnVisibilityMenu table={table} />
          <TableContent table={table} content={contentSource(data)} />
        </>
      );
    }
    const { container } = render(<WithMenu />);
    const thead = () => within(container.querySelector("thead")!);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "메모 컬럼 메뉴" })); });
    act(() => { fireEvent.click(screen.getByText("숨기기")); });
    expect(thead().queryByText("메모")).toBeNull();

    // 메뉴(Modal)가 열려 있는 동안 바깥은 aria-hidden 이라 role 쿼리 대신 thead 안을 직접 본다
    act(() => { fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" })); });
    act(() => { fireEvent.click(screen.getByRole("option", { name: "memo 표시" })); });
    expect(thead().getByText("메모")).toBeTruthy();
  });

  function openVisibilityMenu(columns: TableColumnDefs<Row>) {
    function Menu() {
      const { table } = useScreen({ columns });
      return <ColumnVisibilityMenu table={table} />;
    }
    render(<Menu />);
    fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" }));
  }

  it("열 표시 메뉴는 같은 이름의 열을 묶음별로 구분하고 숨긴 열도 묶음 이름으로 찾는다", () => {
    const columns = defineColumns<Row>([
      { type: "text", key: "customer", header: "거래처" },
      { header: "주문", columns: [
        { header: "온라인", columns: [
          { type: "text", key: "channel", header: "종류" },
          { type: "number", key: "amount", header: "금액" },
        ] },
      ] },
      { header: "배송", columns: [{ type: "text", key: "memo", header: "종류" }] },
      { type: "date", key: "ordered_at", header: "날짜" },
    ]);
    openVisibilityMenu(columns);
    const list = screen.getByRole("listbox");
    expect(list.textContent).toContain("거래처주문온라인종류금액배송종류날짜");
    expect(within(list).getByRole("option", { name: "주문 / 온라인" }).textContent).toBe("온라인");
    const shipping = () => screen.getByRole("option", { name: "배송 / 종류 표시" });
    fireEvent.click(shipping());
    expect(screen.getByRole("option", { name: "주문 / 온라인 / 종류 표시" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "배송" } });
    expect(screen.queryByRole("option", { name: "주문 / 온라인 / 종류 표시" })).toBeNull();
    expect(shipping().getAttribute("aria-checked")).toBe("false");
    fireEvent.click(shipping());
    expect(shipping().getAttribute("aria-checked")).toBe("true");
  });

  it("상위 그룹은 모든 하위 열을, 안쪽 그룹은 자기 열만 한 번에 바꾼다", () => {
    const columns = defineColumns<Row>([
      { header: "분기별", columns: [
        { header: "1분기", columns: [
          { type: "text", key: "customer", header: "고객" },
          { type: "number", key: "amount", header: "금액" },
          { type: "text", key: "channel", header: "고정", props: { enableHiding: false } },
          { type: "number", key: "idx", header: "내부", hidden: "always" },
        ] },
        { header: "2분기", columns: [{ type: "text", key: "memo", header: "메모" }] },
      ] },
      { type: "date", key: "ordered_at", header: "날짜" },
    ]);
    function Menu() {
      const { table } = useScreen({ columns });
      return <><ColumnVisibilityMenu table={table} /><output>{table.getVisibleLeafColumns().map(c => c.id).join(",")}</output></>;
    }
    const { container } = render(<Menu />);
    const visible = () => container.querySelector("output")!.textContent;
    fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" }));
    const group = (name: string) => screen.getByRole("option", { name });
    const root = () => group("분기별");
    const first = () => group("분기별 / 1분기");
    expect(root().getAttribute("aria-checked")).toBe("true");
    fireEvent.click(first());
    expect(visible()).toBe("channel,memo,ordered_at");
    expect(root().getAttribute("aria-checked")).toBe("mixed");
    expect(first().getAttribute("aria-checked")).toBe("false");
    fireEvent.click(root());
    expect(visible()).toBe("customer,amount,channel,memo,ordered_at");
    fireEvent.click(root());
    expect(visible()).toBe("channel,ordered_at");
    expect(root().getAttribute("aria-checked")).toBe("false");
    fireEvent.click(group("분기별 / 1분기 / 금액 표시"));
    expect(first().getAttribute("aria-checked")).toBe("mixed");
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "1분기" } });
    fireEvent.click(first());
    expect(visible()).toBe("customer,amount,channel,ordered_at");
  });

  it.each(["열 표시", "머리글"])("%s 메뉴는 같은 이름의 다른 연도 분기를 숨기지 않는다", (menu) => {
    const columns = defineColumns<Row>(["2025", "2026"].map(year => ({
      header: year, columns: [{ header: "1분기", columns: [
        { type: "number", id: `qty${year}`, header: "수량", value: (row: Row) => row.amount },
      ] }],
    })));
    function Menu() {
      const { table, data } = useScreen({ columns });
      return <><ColumnVisibilityMenu table={table} /><TableContent table={table} content={contentSource(data)} /></>;
    }
    const { container } = render(<Menu />);
    if (menu === "열 표시") {
      fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" }));
      fireEvent.click(screen.getByRole("option", { name: "2025 / 1분기" }));
    } else {
      fireEvent.click(screen.getAllByRole("button", { name: "1분기 컬럼 메뉴" })[0]!);
      fireEvent.click(screen.getByText("이 그룹 숨기기"));
    }
    expect(container.querySelector('th[data-column-id="qty2025"]')).toBeNull();
    expect(container.querySelector('th[data-column-id="qty2026"]')).toBeTruthy();
  });

  it("그룹 표시를 잠그면 그룹 조작만 막고 숨길 수 있는 열은 따로 둔다", () => {
    function Menu() {
      const table = useReactTable<Row>({ data: [], getCoreRowModel: getCoreRowModel(), columns: [
        { header: "고정", enableHiding: false, columns: [{ header: "이름", id: "customer" }] },
        { header: "보호", columns: [{ header: "내부", id: "memo", enableHiding: false }] },
      ] });
      return <ColumnVisibilityMenu table={table} />;
    }
    render(<Menu />);
    fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" }));
    expect(screen.getByRole("option", { name: "고정" }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.queryByRole("option", { name: "보호" })).toBeNull();
    fireEvent.click(screen.getByRole("option", { name: "고정 / 이름 표시" }));
    expect(screen.getByRole("option", { name: "고정 / 이름 표시" }).getAttribute("aria-checked")).toBe("false");
  });

  it("하위 열이 바뀌어도 명시한 그룹 ID에 키보드 선택을 유지한다", () => {
    function Menu({ swap }: { swap: boolean }) {
      const columns = ["A", "B"].map((id, index) => ({
        id, header: id, columns: [{ id: (index === 0) !== swap ? "x" : "y", header: "수량" }],
      }));
      const table = useReactTable<Row>({ data: [], columns, getCoreRowModel: getCoreRowModel() });
      return <ColumnVisibilityMenu table={table} />;
    }
    const { rerender } = render(<Menu swap={false} />);
    fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" }));
    const input = screen.getByRole("combobox");
    fireEvent.keyDown(input, { key: "Home" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(screen.getByRole("option", { selected: true }).textContent).toBe("A");
    rerender(<Menu swap />);
    expect(screen.getByRole("option", { selected: true }).textContent).toBe("A");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("option", { name: "A / 수량 표시" }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("option", { name: "B / 수량 표시" }).getAttribute("aria-checked")).toBe("true");
  });

  it("같은 이름의 그룹을 재정렬해도 Enter는 선택한 그룹에 적용한다", () => {
    function Menu({ reverse }: { reverse: boolean }) {
      const columns = (reverse ? ["b", "a"] : ["a", "b"]).map(id => ({ header: "매출", columns: [{ id, header: "수량" }] }));
      const table = useReactTable<Row>({ data: [], columns, getCoreRowModel: getCoreRowModel() });
      return <ColumnVisibilityMenu table={table} />;
    }
    const { rerender } = render(<Menu reverse={false} />);
    fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" }));
    const input = screen.getByRole("combobox");
    fireEvent.keyDown(input, { key: "End" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    const selected = screen.getByRole("option", { name: "매출 (b)", selected: true });
    rerender(<Menu reverse />);
    expect(screen.getByRole("option", { selected: true })).toBe(selected);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("option", { name: "매출 (a)" }).getAttribute("aria-checked")).toBe("true");
    expect(selected.getAttribute("aria-checked")).toBe("false");
  });

  it("그룹 경로와 열 id를 이은 글이 같아도 Enter는 선택한 열만 바꾼다", () => {
    const columns = defineColumns<Row>([
      { header: "매출", columns: [
        { type: "number", id: "total", header: "순액 USD", value: (row) => row.amount },
      ] },
      { type: "number", id: "USD total", header: "매출 / 순액", value: (row) => row.amount },
    ]);
    openVisibilityMenu(columns);
    const input = screen.getByRole("combobox");
    fireEvent.keyDown(input, { key: "End" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("option", { name: "USD total 표시" }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("option", { name: "매출 / 순액 USD 표시" }).getAttribute("aria-checked")).toBe("true");
  });

  it("같은 그룹에서 이름이 겹친 열은 읽어 주는 이름에 id를 붙인다", () => {
    const columns = defineColumns<Row>([
      { header: "매출", columns: [
        { type: "number", id: "gross", header: "금액", value: (row) => row.amount },
        { type: "number", id: "net", header: "금액", value: (row) => row.amount },
      ] },
    ]);
    openVisibilityMenu(columns);
    expect(screen.getByRole("option", { name: "매출 / 금액 (gross) 표시" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "매출 / 금액 (net) 표시" })).toBeTruthy();
  });

  it("읽어 주는 이름은 묶음 밖 id와 구별용 id가 이미 들어간 헤더까지 구분한다", () => {
    openVisibilityMenu(defineColumns<Row>([
      { header: "매출", columns: [
        { type: "number", id: "gross", header: "금액", value: (row) => row.amount },
        { type: "number", id: "net", header: "금액", value: (row) => row.amount },
        { type: "number", id: "adjusted", header: "금액 (gross)", value: (row) => row.amount },
        { type: "text", key: "memo", header: "메모" },
      ] },
      { type: "text", id: "매출 /  메모", header: "기타", value: (row) => row.memo },
    ]));
    const names = screen.getAllByRole("option", { name: /^매출/ }).map((option) => option.ariaLabel!.replace(/\s+/g, " "));
    expect(new Set(names).size).toBe(6); // 그룹 하나와 하위·단독 열 다섯 개
    expect(screen.getByRole("option", { name: "매출 / 금액 (gross) 표시" }).textContent).toBe("금액 (gross)");
  });

  it("선택값의 구분자는 검색하지 않고 그룹명 다음에 id를 검색한다", () => {
    openVisibilityMenu(defineColumns<Row>([
      { header: "매출", columns: [{ type: "number", key: "amount", header: "금액" }] },
    ]));
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "매출 amount" } });
    expect(screen.getByRole("option", { name: "매출 / 금액 표시" })).toBeTruthy();
    fireEvent.change(input, { target: { value: ":" } });
    expect(screen.queryByRole("option")).toBeNull();
  });

  it("검색 점수가 높은 열이 전체 숨김보다 먼저 선택된다", () => {
    openVisibilityMenu(defineColumns<Row>([
      { type: "number", key: "amount", header: "Amount" },
      { type: "text", key: "memo", header: "Memo" },
    ]));
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "a" } });
    expect(screen.getByRole("option", { selected: true }).textContent).toBe("Amount");
  });

  it("메뉴가 열린 채 헤더가 바뀌면 현재 검색에도 새 이름을 적용한다", () => {
    function Menu({ header }: { header: string }) {
      const table = useReactTable<Row>({ data: [], columns: [{ id: "amount", header }], getCoreRowModel: getCoreRowModel() });
      return <ColumnVisibilityMenu table={table} />;
    }
    const { rerender } = render(<Menu header="금액" />);
    fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" }));
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "금액" } });
    expect(screen.getByRole("option").textContent).toBe("금액");
    rerender(<Menu header="매출" />);
    expect(screen.queryByRole("option")).toBeNull();
    fireEvent.change(input, { target: { value: "매출" } });
    expect(screen.getByRole("option").textContent).toBe("매출");
  });

  it("검색 결과에 남은 열은 이름이 바뀌어도 키보드 선택과 Enter 대상을 유지한다", () => {
    function Menu({ header }: { header: string }) {
      const table = useReactTable<Row>({
        data: [], columns: [{ id: "a", header: "매출 A" }, { id: "b", header }], getCoreRowModel: getCoreRowModel(),
      });
      return <ColumnVisibilityMenu table={table} />;
    }
    const { rerender } = render(<Menu header="매출 B" />);
    fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" }));
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "매출" } });
    fireEvent.keyDown(input, { key: "End" });
    expect(screen.getByRole("option", { selected: true }).textContent).toBe("매출 B");
    rerender(<Menu header="매출 C" />);
    expect(screen.getByRole("option", { selected: true }).textContent).toBe("매출 C");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("option", { name: "a 표시" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("option", { name: "b 표시" }).getAttribute("aria-checked")).toBe("false");
  });

  it.each(["첫 열", "부모", "저장된 순서의 첫 열"])("%s의 자동 id가 바뀌어도 검색 결과에 남은 열의 키보드 선택을 유지한다", (changed) => {
    function Menu({ header }: { header: string }) {
      const b = { id: "b", header: "매출 B" };
      const table = useReactTable<Row>({
        data: [], getCoreRowModel: getCoreRowModel(),
        initialState: changed === "저장된 순서의 첫 열" ? { columnOrder: ["메모", "a", "b"] } : {},
        columns: [
          { header: "매출", columns: [{ id: "a", header: "매출 A" }] },
          ...(changed === "부모" ? [{ header, columns: [b] }] : [{ accessorFn: (row: Row) => row.memo, header }, b]),
        ],
      });
      return <ColumnVisibilityMenu table={table} />;
    }
    const { rerender } = render(<Menu header="메모" />);
    fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" }));
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "매출" } });
    fireEvent.keyDown(input, { key: "End" });
    const selected = screen.getByRole("option", { selected: true });
    expect(selected.textContent).toBe("매출 B");
    rerender(<Menu header="비고" />);
    expect(screen.getByRole("option", { selected: true })).toBe(selected);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("option", { name: "매출 / 매출 A 표시" }).getAttribute("aria-checked")).toBe("true");
    expect(selected.getAttribute("aria-checked")).toBe("false");
  });

  // 고정 레이아웃에서 한 열만 바꾸면 브라우저가 모든 열을 비례로 다시 나눠 왼쪽 열까지 움직였다
  describe('columnResizeSpill="right" — 끄는 열의 오른쪽만 내준다', () => {
    const START = { customer: 100, channel: 100, amount: 100, ordered_at: 100, memo: 100, ref_idx: 100 };
    function Spill({ spill, minAmount, sizing = START }: { spill?: "right" | "none"; minAmount?: number; sizing?: Record<string, number> }) {
      const columns = useMemo(() => makeColumns().map((c) => c.id === "amount" && minAmount ? { ...c, minSize: minAmount } : c), []);
      const { table, data } = useScreen({
        columns,
        tableOptions: { enableColumnResizing: true, columnResizeMode: "onChange", initialState: { columnSizing: sizing } },
      });
      return (
        <>
          <TableContent table={table} content={contentSource(data)} columnResizeSpill={spill} />
          <span data-testid="sizing">{JSON.stringify(table.getState().columnSizing)}</span>
        </>
      );
    }
    const sizing = () => JSON.parse(screen.getByTestId("sizing").textContent!) as Record<string, number>;
    const handleOf = (id: string) => document.querySelector<HTMLElement>(`th[data-column-id="${id}"] [role="separator"]`)!;
    const drag = (id: string, dx: number) => {
      act(() => { fireEvent.mouseDown(handleOf(id), { clientX: 200, button: 0 }); });
      // 끄는 중의 mousemove 는 왼쪽 버튼이 눌려 있다 — 안 주면 코어가 "이미 뗐다" 로 보고 끝낸다
      act(() => { fireEvent.mouseMove(document, { clientX: 200 + dx, buttons: 1 }); });
    };
    // mouseup 의 clientX 를 TanStack 이 끝점으로 읽는다 — 안 주면 0 이 되어 열이 0 으로 접힌다
    const release = (dx: number) => act(() => { fireEvent.mouseUp(document, { clientX: 200 + dx }); });

    it("폭을 정하지 않은 열은 화면에 그려진 폭에서 끌기 시작한다", () => {
      const drawn = vi.spyOn(HTMLTableCellElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 203 } as DOMRect);
      render(<Spill spill="none" sizing={{}} />);
      drag("channel", 50);
      release(50);
      expect(sizing()).toEqual({ channel: 253 });
      act(() => { fireEvent.keyDown(handleOf("memo"), { key: "ArrowRight" }); });
      expect(sizing()).toEqual({ channel: 253, memo: 219 });
      drawn.mockRestore();
    });

    it("이웃이 minSize 에 닿으면 다음 열이 내준다", () => {
      render(<Spill spill="right" minAmount={80} />);
      drag("channel", 50);
      expect(sizing()).toMatchObject({ channel: 150, amount: 80, ordered_at: 70, memo: 100 });
      release(50);
    });

    it("폭을 정하지 않은 열은 그려진 폭으로 못 박고 오른쪽 이웃만 내준다", () => {
      const drawn = vi.spyOn(HTMLTableCellElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 203 } as DOMRect);
      render(<Spill spill="right" sizing={{}} />);
      drag("channel", 50);
      release(50);
      expect(sizing()).toEqual({ customer: 203, channel: 253, amount: 153, ordered_at: 203, memo: 203, ref_idx: 203 });
      drawn.mockRestore();
    });
  });

  // mouseup 이 오지 않는 두 경우에 폭 조절이 끝난 줄 모르고 굳었다
  describe("폭 조절이 끝났는데 끝난 줄 모르는 경우", () => {
    function Resizable() {
      const { table, data } = useScreen({ tableOptions: { enableColumnResizing: true, columnResizeMode: "onChange" } });
      return (
        <>
          <TableContent table={table} content={contentSource(data)} />
          <span data-testid="resizing">{String(table.getState().columnSizingInfo.isResizingColumn)}</span>
        </>
      );
    }
    const resizing = () => screen.getByTestId("resizing").textContent;
    const grab = () => {
      const handle = screen.getAllByRole("separator", { name: /너비 조절/ })[0]!;
      act(() => { fireEvent.mouseDown(handle, { clientX: 100, button: 0 }); });
    };

    it("창 밖에서 손을 뗀 뒤 움직이면(버튼 안 눌림) 끝으로 본다", () => {
      render(<Resizable />);
      grab();
      expect(resizing()).not.toBe("false");
      // mouseup 없이 버튼이 떼진 상태의 움직임
      act(() => { fireEvent.mouseMove(document, { clientX: 140, buttons: 0 }); });
      expect(resizing()).toBe("false");
    });

    it("창이 포커스를 잃으면 끝으로 본다", () => {
      render(<Resizable />);
      grab();
      expect(resizing()).not.toBe("false");
      act(() => { fireEvent.blur(window); });
      expect(resizing()).toBe("false");
    });
  });

  // 헤더 셀이 draggable 이라 손잡이에서 끌면 폭 조절과 컬럼 순서 드래그가 함께 시작됐다
  /**
   * 전에는 손잡이에 건 `onDragStart` 가 막아 준다고 보고, 손잡이에 `dragStart` 를 **직접** 쏘아 확인했다.
   * 그 단언은 브라우저에서 성립하지 않는다 — HTML5 드래그의 원본은 가장 가까운 `draggable` 조상인 `th` 이고
   * `dragstart` 도 그 `th` 에서 난다. 손잡이의 핸들러는 애초에 불리지 않으므로 초록불이었는데도 화면에서는
   * 폭 조절과 순서 드래그가 함께 시작됐다. 실제로 끊는 자리는 **mousedown 의 `preventDefault()`** 다.
   */
  it("폭 조절 손잡이의 mousedown 이 네이티브 드래그를 끊는다 — 그래야 순서 드래그가 안 뜬다", () => {
    function Resizable() {
      const { table, data } = useScreen({ tableOptions: { enableColumnResizing: true, columnResizeMode: "onChange" } });
      return <TableContent table={table} content={contentSource(data)} />;
    }
    render(<Resizable />);
    const handle = screen.getAllByRole("separator", { name: /너비 조절/ })[0]!;
    const th = handle.closest("th")!;
    // 손잡이 밖에서는 순서 드래그가 그대로 산다
    expect(th.getAttribute("draggable")).toBe("true");
    // 손잡이를 누르면 기본 동작이 막혀 드래그가 시작되지 않는다
    const notPrevented = fireEvent.mouseDown(handle, { clientX: 120, buttons: 1 });
    expect(notPrevented).toBe(false);
    expect(th.getAttribute("data-dragging")).toBeNull();
  });
});
