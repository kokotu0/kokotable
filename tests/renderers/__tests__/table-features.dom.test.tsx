import { describe, expect, it, vi } from "vitest";
import { act, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { configureTableDefaults, getTableDefaults } from "../../../packages/core/src/defaults";
import { type ContentSource, type FieldErrors } from "kokotable/engine";
import { contentSource, sortSource } from "kokotable/engine";
import { ColumnVisibilityMenu, TableContent } from "#kit";
import { TableErrorState } from "../../../packages/renderers/core/src/view/content/TableErrorFallback";
import { isBadRequestError } from "kokotable/renderers/core";
import { helper, makeColumns, rows, useScreen, type Row } from "./fixture";

// ── 편집 ──

describe("편집 (meta.edit)", () => {
  function editableColumns(): TableColumnDefs<Row> {
    return buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처" }).setEdit(true),
      helper.number({ key: "amount", header: "금액" }).setEdit(true),
      helper.text({
        key: "channel", header: "채널",
        options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
      }).setEdit({ kind: "select",
        variant: "chip",
        options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
      }),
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

    it("singleClick 에서도 더블클릭이 같은 자리를 연다 — 두 번 누르는 버릇이 깨지지 않는다", () => {
      render(<Harness activate="singleClick" />);
      act(() => { fireEvent.doubleClick(screen.getByText("ACME")); });
      const el = input() as HTMLInputElement;
      expect(el).toBeTruthy();
      expect(el.value).toBe("ACME");
    });

    it("앱 기본값으로 한 번만 켜면 모든 표가 따른다 — 표가 준 값이 그 위에 덮인다", () => {
      const before = getTableDefaults();
      try {
        configureTableDefaults({ editActivate: "singleClick" });
        const app = render(<Harness />);              // 표는 activate 를 안 줬다
        act(() => { fireEvent.click(screen.getByText("ACME")); });
        expect(input()).toBeTruthy();
        app.unmount();

        // 표가 준 값이 앱 기본값을 덮는다
        render(<Harness activate="doubleClick" />);
        act(() => { fireEvent.click(screen.getByText("ACME")); });
        expect(input()).toBeNull();
      } finally {
        configureTableDefaults({ editActivate: before.editActivate });
      }
    });

    it("커서가 몸짓을 알린다 — 더블클릭은 text, 한 번 클릭은 pointer", () => {
      const plain = render(<Harness />);
      expect(screen.getByText("ACME").closest("td")!.classList.contains("cursor-text")).toBe(true);
      plain.unmount();
      render(<Harness activate="singleClick" />);
      expect(screen.getByText("ACME").closest("td")!.classList.contains("cursor-pointer")).toBe(true);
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

    it("누르지 않아도 편집 칸이 전부 입력이다", () => {
      render(<Harness onCommit={vi.fn()} />);
      expect(textboxes().map((el) => el.value)).toContain("ACME");
      expect(screen.getAllByRole("spinbutton", { name: "값 입력" }).length).toBeGreaterThan(0);
    });

    it("셀 여백을 눌러도 그 칸 입력에 포커스가 간다", () => {
      render(<Harness onCommit={vi.fn()} />);
      const input = textboxes().find((el) => el.value === "ACME")!;
      act(() => { fireEvent.click(input.closest("td")!); });
      expect(document.activeElement).toBe(input);
    });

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
      const columns = useMemo(() => buildColumns<Row>([
        helper.text({ key: "customer", header: "거래처" }),
        helper.text({
          key: "channel", header: "채널",
          options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
        }).setEdit({ kind: "select",
          variant: "chip", onCommit: metaCommit,
          options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
        }),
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
      const columns = useMemo(() => buildColumns<Row>([
        helper.text({ key: "customer", header: "거래처" }).setEdit(true),
        helper.text({
          key: "channel", header: "채널",
          options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
        }).setEdit({ kind: "select", variant: "chip", onCommit: columnCommit,
          options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
        }),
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

  it("prop 으로 넘긴 fieldErrors 가 우선한다", () => {
    function Harness() {
      const { table, data } = useScreen();
      return (
        <TableContent
          table={table}
          content={contentSource(data)}
          fieldErrors={{ "0": { customer: { message: "필수" } } }}
        />
      );
    }
    render(<Harness />);
    expect(screen.getByText("도 담 상사").closest("td")!.getAttribute("aria-invalid")).toBe("true");
  });
});

// ── 링크 · 칩 · 플레이스홀더 ──

describe("meta.link / meta.chip / meta.placeholder 셀", () => {
  function Harness({ onNavigate }: { onNavigate?: (href: string) => void }) {
    const columns = useMemo(() => buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처", cell: { link: { to: (p) => `/customer/${(p.row as Row).idx}` } } }),
      helper.text({ key: "memo", header: "메모" }).setCell({ placeholder: "(없음)" }),
      helper.number({ agg: false, cell: { chip: true }, filter: { operators: ["inArray", "equals"], defaultOperator: "inArray" }, key: "ref_idx", header: "참조", visibility: { filter: "hidden" } }),
    ]), []);
    const { table, data } = useScreen({ columns });
    return <TableContent table={table} content={contentSource(data)} onNavigate={onNavigate} />;
  }

  it("링크는 <a href> 로, onNavigate 가 있으면 기본 이동을 막고 콜백을 부른다", () => {
    const onNavigate = vi.fn();
    render(<Harness onNavigate={onNavigate} />);
    const link = screen.getByRole("link", { name: "ACME" });
    expect(link.getAttribute("href")).toBe("/customer/2");
    act(() => { fireEvent.click(link); });
    expect(onNavigate).toHaveBeenCalledWith("/customer/2", expect.objectContaining({ idx: 2 }), expect.anything());
  });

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
    const columns = useMemo(() => buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처", cell: { link: { to: (p) => `#customer-${(p.row as Row).idx}` } } }),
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

  it("빈 값은 placeholder 로, 칩 컬럼은 Chip 으로 그린다", () => {
    render(<Harness />);
    // memo 가 null 인 행이 2개
    expect(screen.getAllByText("(없음)").length).toBe(2);
    const chip = screen.getByText("77").closest("span.rounded-full");
    expect(chip).not.toBeNull();
    // ref_idx null 은 idx 열의 기본 포맷 그대로(플레이스홀더 없음) — 칩으로 감싸지 않는다
    const acmeRow = screen.getByRole("link", { name: "ACME" }).closest("tr")!;
    expect(acmeRow.querySelectorAll("span.rounded-full").length).toBe(0);
  });
});

// ── 재조회 중 흐림 ──

describe("dimWhileLoading — 재조회 중 표 흐림", () => {
  function Harness({ dim, status, reason }: { dim?: boolean | "request"; status: "first" | "refetch" | "idle"; reason?: "request" | "background" }) {
    const { table, data } = useScreen();
    const content: ContentSource<Row> = {
      getRows: () => data.rows,
      getStatus: () => ({
        isLoading: status !== "idle",
        isInitialLoading: status === "first",
        refetchReason: status === "refetch" ? reason : undefined,
        isError: false,
        isEmpty: false,
      }),
      refetch: () => {},
    };
    return <TableContent table={table} content={content} dimWhileLoading={dim} />;
  }
  const container = (root: HTMLElement) => root.querySelector(".koko-table") as HTMLElement;

  it("기본은 끔 — 진행 막대만 뜨고 표는 그대로다", () => {
    const { container: root } = render(<Harness status="refetch" />);
    expect(root.querySelector("[role=progressbar]")).not.toBeNull();
    expect(container(root).classList.contains("opacity-45")).toBe(false);
  });

  it("켜면 재조회 중에만 흐려지고 클릭이 막힌다", () => {
    const { container: root } = render(<Harness dim status="refetch" />);
    const classes = container(root).classList;
    expect(classes.contains("opacity-45")).toBe(true);
    expect(classes.contains("pointer-events-none")).toBe(true);
    expect(container(root).getAttribute("data-koko-dimmed")).toBe("");
  });

  it("첫 조회(스켈레톤)에는 걸지 않는다 — 스켈레톤이 이미 로딩을 말한다", () => {
    const { container: root } = render(<Harness dim status="first" />);
    expect(screen.getAllByTestId("skeleton-row").length).toBeGreaterThan(0);
    expect(container(root).classList.contains("opacity-45")).toBe(false);
  });

  it("조회가 끝나면 원래대로", () => {
    const { container: root } = render(<Harness dim status="idle" />);
    expect(container(root).classList.contains("opacity-45")).toBe(false);
    expect(root.querySelector("[role=progressbar]")).toBeNull();
  });

  // 상세 패널 저장으로 쿼리가 무효화될 때마다 표가 번쩍이면 손이 끊긴다
  describe('"request" — 조회 조건이 바뀐 재조회에만', () => {
    it("같은 조건의 백그라운드 재조회에는 흐리지 않는다 — 진행 막대만", () => {
      const { container: root } = render(<Harness dim="request" status="refetch" reason="background" />);
      expect(container(root).getAttribute("data-koko-dimmed")).toBeNull();
      expect(container(root).classList.contains("opacity-45")).toBe(false);
      expect(root.querySelector("[role=progressbar]")).not.toBeNull();
    });

    it("조건이 바뀐 재조회는 흐린다", () => {
      const { container: root } = render(<Harness dim="request" status="refetch" reason="request" />);
      expect(container(root).getAttribute("data-koko-dimmed")).toBe("");
    });

    it("이유를 싣지 않는 소스는 조건 변경으로 본다", () => {
      const { container: root } = render(<Harness dim="request" status="refetch" />);
      expect(container(root).getAttribute("data-koko-dimmed")).toBe("");
    });

    it("true 는 둘 다 흐린다 (기존 동작)", () => {
      const { container: root } = render(<Harness dim status="refetch" reason="background" />);
      expect(container(root).getAttribute("data-koko-dimmed")).toBe("");
    });
  });
});

// ── footer · 밀도 · 스켈레톤 · 빈 상태 ──

describe("footer / density / skeleton / renderEmpty", () => {
  it("columnDef.footer 가 하나라도 있으면 TableFooter 를 그린다", () => {
    function Harness() {
      const columns = useMemo(() => buildColumns<Row>([
        helper.text({ key: "customer", header: "거래처" }).setProps({ footer: "합계" }),
        helper.number({ key: "amount", header: "금액" }).setProps({ footer: () => "6,000" }),
      ]), []);
      const { table, data } = useScreen({ columns });
      return <TableContent table={table} content={contentSource(data)} />;
    }
    const { container } = render(<Harness />);
    const footer = container.querySelector("tfoot")!;
    expect(footer).not.toBeNull();
    expect(within(footer).getByText("합계")).toBeTruthy();
    expect(within(footer).getByText("6,000")).toBeTruthy();
  });

  it("footer 가 없으면 tfoot 도 없다", () => {
    function Harness() {
      const { table, data } = useScreen();
      return <TableContent table={table} content={contentSource(data)} />;
    }
    const { container } = render(<Harness />);
    expect(container.querySelector("tfoot")).toBeNull();
  });

  it.each([
    ["compact", "2px", "8px"], ["comfortable", "6px", "12px"], ["spacious", "12px", "16px"],
  ] as const)("density %s에 따라 칸의 세로·가로 여백이 달라진다", (density, vertical, horizontal) => {
    function Harness() {
      const { table, data } = useScreen();
      return <TableContent table={table} content={contentSource(data)} density={density} />;
    }
    const { container } = render(<Harness />);
    const cell = container.querySelector("td")!.style;
    expect(cell.paddingTop).toBe(vertical);
    expect(cell.paddingRight).toBe(`var(--koko-cell-px, ${horizontal})`);
  });

  function fakeSource(status: Partial<ReturnType<ContentSource<Row>["getStatus"]>>, refetch = vi.fn()): ContentSource<Row> {
    return {
      getRows: () => [],
      refetch,
      getStatus: () => ({
        isLoading: false, isInitialLoading: false, isError: false, isEmpty: true, ...status,
      }),
    };
  }

  it("초기 로딩은 skeletonRows 만큼 스켈레톤 행을 그린다", () => {
    function Harness({ skeletonRows }: { skeletonRows?: number }) {
      const { table } = useScreen({ data: [] });
      return (
        <TableContent
          table={table}
          content={fakeSource({ isLoading: true, isInitialLoading: true })}
          skeletonRows={skeletonRows}
        />
      );
    }
    const a = render(<Harness />);
    expect(screen.getAllByTestId("skeleton-row").length).toBe(5);
    a.unmount();
    render(<Harness skeletonRows={0} />);
    expect(screen.getByText("불러오는 중…")).toBeTruthy();
  });

  it("빈 상태는 renderEmpty 슬롯이 우선한다", () => {
    function Harness() {
      const { table, data } = useScreen({ data: [] });
      return (
        <TableContent
          table={table}
          content={contentSource(data)}
          renderEmpty={() => <button>새 항목 추가</button>}
        />
      );
    }
    render(<Harness />);
    expect(screen.getByText("새 항목 추가")).toBeTruthy();
    expect(screen.queryByText("표시할 데이터가 없습니다")).toBeNull();
  });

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
  function Harness({ enableColumnMenu = true }: { enableColumnMenu?: boolean }) {
    const { table, data, search } = useScreen();
    return (
      <>
        <TableContent
          table={table}
          content={contentSource(data)}
          sort={sortSource(search)}
          enableColumnMenu={enableColumnMenu}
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

  it("enableColumnMenu=false 면 메뉴 버튼이 없다", () => {
    render(<Harness enableColumnMenu={false} />);
    expect(screen.queryByRole("button", { name: /컬럼 메뉴/ })).toBeNull();
  });

  it("enableColumnResizing 이면 리사이즈 핸들이 붙는다", () => {
    function Resizable() {
      const { table, data } = useScreen({ tableOptions: { enableColumnResizing: true, columnResizeMode: "onChange" } });
      return <TableContent table={table} content={contentSource(data)} />;
    }
    render(<Resizable />);
    expect(screen.getAllByRole("separator", { name: /너비 조절/ }).length).toBe(makeColumns().length);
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

    it("늘리면 바로 오른쪽 이웃이 내주고 왼쪽 열은 그대로다", () => {
      render(<Spill spill="right" />);
      drag("channel", 30);
      expect(sizing()).toMatchObject({ customer: 100, channel: 130, amount: 70, ordered_at: 100 });
      release(30);
      expect(sizing()).toMatchObject({ customer: 100, channel: 130, amount: 70 });
    });

    it("줄이면 바로 오른쪽 이웃이 받는다", () => {
      render(<Spill spill="right" />);
      drag("channel", -20);
      expect(sizing()).toMatchObject({ customer: 100, channel: 80, amount: 120, ordered_at: 100 });
      release(-20);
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

    it('기본("none")은 지금과 같다 — 끄는 열만 바뀐다', () => {
      render(<Spill />);
      drag("channel", 30);
      expect(sizing()).toMatchObject({ customer: 100, channel: 130, amount: 100, ordered_at: 100 });
      release(30);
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

    it("버튼이 눌려 있으면 계속 끈다", () => {
      render(<Resizable />);
      grab();
      act(() => { fireEvent.mouseMove(document, { clientX: 140, buttons: 1 }); });
      expect(resizing()).not.toBe("false");
      act(() => { fireEvent.mouseUp(document, { clientX: 140 }); });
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

  it("ColumnVisibilityMenu 는 visibility never 컬럼을 목록에서 뺀다 — 필터를 남긴 never 도", () => {
    function Hidden() {
      const columns = useMemo(() => buildColumns<Row>([
        helper.text({ key: "customer", header: "거래처" }),
        helper.text({ key: "memo", header: "메모" }).setVisibility({ column: "never" }),
        helper.text({ key: "channel", header: "채널" }).setVisibility({ column: "never", filter: "visible" }),
      ]), []);
      const { table } = useScreen({ columns });
      return <ColumnVisibilityMenu table={table} />;
    }
    render(<Hidden />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" })); });
    expect(screen.getByRole("option", { name: "customer 표시" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "memo 표시" })).toBeNull();
    expect(screen.queryByRole("option", { name: "channel 표시" })).toBeNull();
  });

  // 숨기고 옮기다 당황한 사용자가 돌아올 문
  it("ColumnVisibilityMenu onReset 이 있으면 '기본값으로 초기화' 항목이 생기고, 없으면 없다", () => {
    const onReset = vi.fn();
    function Menu({ reset }: { reset?: () => void }) {
      const { table } = useScreen();
      return <ColumnVisibilityMenu table={table} onReset={reset} />;
    }
    const plain = render(<Menu />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" })); });
    expect(screen.queryByRole("option", { name: "기본값으로 초기화" })).toBeNull();
    plain.unmount();

    render(<Menu reset={onReset} />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "컬럼 표시/숨김" })); });
    act(() => { fireEvent.click(screen.getByRole("option", { name: "기본값으로 초기화" })); });
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});

void rows;
