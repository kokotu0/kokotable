import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo, useState, type ComponentType } from "react";
import type { TableOptions } from "@tanstack/react-table";
import { type TableColumnDefs, type TableEdit } from "@koko-table/core";
import { htmlRenderer } from "kokotable/renderers/core";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { useGrouping } from "kokotable/engine";
import { contentSource, runClientPivot } from "kokotable/engine";
import { VirtualKokoTable, VirtualPivotTable, VirtualTableContent } from "#kit/virtual";
import { KokoProvider, type TableContentProps } from "#kit";
import { makeRows, rows, useScreen, type Row } from "./fixture";

const ROWS = 1000;

describe("VirtualTableContent — 행 가상화", () => {
  // jsdom 은 레이아웃이 없다 — virtual-core 는 컨테이너 크기를 offsetWidth/offsetHeight 로,
  // 행 높이는 getBoundingClientRect 로 읽으므로 둘 다 흉내 낸다
  const originalRect = HTMLElement.prototype.getBoundingClientRect;
  const heightOf = (el: HTMLElement) => (el.classList.contains("koko-table") ? 400 : 37);
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
      configurable: true, get() { return heightOf(this as HTMLElement); },
    });
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
      configurable: true, get() { return 800; },
    });
    HTMLElement.prototype.getBoundingClientRect = function () {
      const h = heightOf(this as HTMLElement);
      return { width: 800, height: h, top: 0, left: 0, right: 800, bottom: h, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    };
  });
  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = originalRect;
    delete (HTMLElement.prototype as { offsetHeight?: unknown }).offsetHeight;
    delete (HTMLElement.prototype as { offsetWidth?: unknown }).offsetWidth;
  });

  it("1,000행 중 보이는 범위(+overscan)만 그리고 위·아래 패딩 행으로 높이를 채운다", () => {
    function Harness() {
      const data = useMemo(() => makeRows(ROWS), []);
      const { table, data: tableData } = useScreen({ data, pageSize: ROWS });
      return (
        <VirtualTableContent
          table={table}
          content={contentSource(tableData)}
          maxHeight={400}
          virtualize={{ estimateRowHeight: 37, overscan: 5 }}
        />
      );
    }
    const { container } = render(<Harness />);
    const dataRows = container.querySelectorAll("tbody tr[data-index]");
    expect(dataRows.length).toBeGreaterThan(5);
    expect(dataRows.length).toBeLessThan(40);
    expect(screen.getByText("거래처 1")).toBeTruthy();
    expect(screen.queryByText("거래처 500")).toBeNull();
    expect(screen.getByTestId("virtual-pad-bottom")).toBeTruthy();
  });

  it("virtualize=false 면 전부 그린다", () => {
    function Harness() {
      const data = useMemo(() => makeRows(60), []);
      const { table, data: tableData } = useScreen({ data, pageSize: 100 });
      return (
        <VirtualTableContent table={table} content={contentSource(tableData)} maxHeight={400} virtualize={false} />
      );
    }
    const { container } = render(<Harness />);
    expect(container.querySelectorAll("tbody tr").length).toBe(60);
  });

  it("그룹핑 항목도 가상화된다", () => {
    function Harness() {
      const data = useMemo(() => makeRows(ROWS), []);
      const { table, data: tableData, columns } = useScreen({ data, pageSize: ROWS });
      const group = useGrouping({ rows: tableData.rows, columns, grouping: ["customer"] });
      return (
        <VirtualTableContent
          table={table}
          content={contentSource(tableData)}
          groupItems={group.items}
          onToggleGroup={(node) => group.expand.toggle(node.path)}
          isGroupExpanded={(node) => group.expand.isExpanded(node.path)}
          maxHeight={400}
        />
      );
    }
    const { container } = render(<Harness />);
    const groupRows = container.querySelectorAll("tbody tr[data-index]");
    expect(groupRows.length).toBeGreaterThan(5);
    expect(groupRows.length).toBeLessThan(ROWS);
  });

  describe("치던 글 — 줄이 창 밖으로 나갔다 돌아와도 남는다", () => {
    const editColumns = defineColumns<Row>([
      { type: "text", key: "customer", header: "거래처", edit: true },
      { type: "number", key: "amount", header: "금액", edit: true },
      { type: "date", key: "ordered_at", header: "주문일", edit: true },
    ]);
    function setup(edit: Partial<TableEdit<Row>>, html = false, tableOptions?: Partial<TableOptions<Row>>) {
      const saved: unknown[] = [];
      let setRows!: (next: (rows: Row[]) => Row[]) => void;
      function Harness() {
        const [shared, set] = useState(() => makeRows(ROWS));
        setRows = set;
        const { table, data } = useScreen({ data: shared, columns: editColumns, pageSize: ROWS, tableOptions });
        const content = (
          <VirtualTableContent
            table={table} content={contentSource(data)} maxHeight={400} virtualize={{ estimateRowHeight: 37, overscan: 5 }}
            editing={{ onCommit: (value, row, columnId) => { saved.push([row.idx, columnId, value]); }, ...edit }}
          />
        );
        return html ? <KokoProvider renderer={htmlRenderer}>{content}</KokoProvider> : content;
      }
      const { container } = render(<Harness />);
      const cell = (idx: number, column: string) => container.querySelector<HTMLElement>(`tr[data-index="${idx - 1}"] [data-column-id="${column}"]`);
      const input = (idx: number, column: string) => cell(idx, column)?.querySelector("input") ?? null;
      const scroll = (top: number) => act(() => {
        const box = container.querySelector<HTMLElement>(".koko-table")!;
        box.scrollTop = top;
        fireEvent.scroll(box);
      });
      const type = (idx: number, column: string, value: string) => act(() => { fireEvent.change(input(idx, column)!, { target: { value } }); });
      return { saved, cell, input, scroll, type, refetch: (next: (rows: Row[]) => Row[]) => act(() => setRows(next)) };
    }

    it.each([[false], [true]])("연 칸의 글이 남고 Enter 로 한 번만 확정한다 — HTML 부품 %s", (html) => {
      const { saved, cell, input, scroll, type } = setup({}, html);
      act(() => { fireEvent.doubleClick(cell(1, "customer")!); });
      type(1, "customer", "치던 글");
      scroll(9000);
      expect(cell(1, "customer")).toBeNull();
      scroll(0);
      expect(input(1, "customer")!.value).toBe("치던 글");
      act(() => { fireEvent.keyDown(input(1, "customer")!, { key: "Enter" }); });
      expect(saved).toEqual([[1, "customer", "치던 글"]]);
      // 확정한 글은 다시 열 때 남아 있지 않다
      act(() => { fireEvent.doubleClick(cell(1, "customer")!); });
      expect(input(1, "customer")!.value).toBe("거래처 1");
    });

    it("날짜 칸도 남고, Escape 로 취소한 글은 다시 나오지 않는다", () => {
      const { saved, cell, input, scroll, type } = setup({});
      act(() => { fireEvent.doubleClick(cell(1, "ordered_at")!); });
      type(1, "ordered_at", "2025-03-04");
      scroll(9000);
      scroll(0);
      expect(input(1, "ordered_at")!.value).toBe("2025-03-04");
      act(() => { fireEvent.keyDown(input(1, "ordered_at")!, { key: "Escape" }); });
      act(() => { fireEvent.doubleClick(cell(1, "ordered_at")!); });
      expect(input(1, "ordered_at")!.value).toBe("2025-01-05");
      expect(saved).toEqual([]);
    });

    it("창 밖에 글을 둔 채 다른 칸을 열면, 칸을 벗어난 것과 같이 확정한다", () => {
      const { saved, cell, input, scroll, type } = setup({});
      act(() => { fireEvent.doubleClick(cell(1, "amount")!); });
      type(1, "amount", "700");
      scroll(9000);
      act(() => { fireEvent.doubleClick(cell(250, "customer")!); });
      expect(saved).toEqual([[1, "amount", 700]]);
      expect(input(250, "customer")).toBeTruthy();
    });

    const byIdx = { getRowId: (row: Row) => String(row.idx) };
    it.each([
      ["다른 칸이 바뀌면 지금 행으로 확정한다", (rows: Row[]) => rows.map((row) => ({ ...row, memo: "남이 고침" })), ["치던 글"]],
      ["그 칸이 바뀌면 확정하지 않는다", (rows: Row[]) => rows.map((row) => ({ ...row, customer: `새 ${row.idx}` })), []],
      ["그 행이 없어지면 확정하지 않는다", (rows: Row[]) => rows.slice(1), []],
    ])("창 밖에 글을 둔 사이 자료가 새로 왔을 때 — %s", (_name, next, expected) => {
      const commits: Array<[unknown, Row]> = [];
      let latest: Row[] = [];
      const { cell, scroll, type, refetch } = setup({ onCommit: (value, row) => { commits.push([value, row]); } }, false, byIdx);
      act(() => { fireEvent.doubleClick(cell(1, "customer")!); });
      type(1, "customer", "치던 글");
      scroll(9000);
      refetch((rows) => (latest = next(rows)));
      act(() => { fireEvent.doubleClick(cell(250, "customer")!); });
      expect(commits.map(([value]) => value)).toEqual(expected);
      for (const [, row] of commits) expect(row).toBe(latest[0]);
    });

    it("늘 입력은 다른 줄에 치기 시작하면 창 밖의 글을 확정하고, 그 줄이 돌아와도 초점을 뺏지 않는다", () => {
      const { saved, input, scroll, type } = setup({ activate: "always" }, false, byIdx);
      act(() => { input(1, "customer")!.focus(); });
      type(1, "customer", "첫 글");
      scroll(600);
      expect(input(1, "customer")).toBeNull();
      act(() => { input(20, "customer")!.focus(); });
      scroll(150);
      expect(input(1, "customer")!.value).toBe("첫 글");
      expect(document.activeElement).toBe(input(20, "customer"));
      scroll(600);
      type(20, "customer", "둘째 글");
      expect(saved).toEqual([[1, "customer", "첫 글"]]);
      expect(document.activeElement).toBe(input(20, "customer"));
    });

    it("읽지 못한 글(숫자 칸의 1-2)은 빈 값으로 남기지 않는다", () => {
      const { saved, cell, input, scroll, type } = setup({});
      act(() => { fireEvent.doubleClick(cell(1, "amount")!); });
      const field = input(1, "amount")!;
      act(() => { fireEvent.keyDown(field, { key: "-" }); });
      Object.defineProperty(field, "validity", { value: { badInput: true } });
      type(1, "amount", "");
      scroll(9000);
      scroll(0);
      expect(input(1, "amount")!.value).toBe("100");
      act(() => { fireEvent.blur(input(1, "amount")!); });
      expect(saved).toEqual([]);
    });

    it("늘 입력은 그 칸에 초점까지 돌려준다 — 그대로 나가도 확정된다", () => {
      const { saved, input, scroll, type } = setup({ activate: "always" });
      const focus = vi.spyOn(HTMLElement.prototype, "focus");
      type(1, "customer", "치던 글");
      scroll(9000);
      scroll(0);
      expect(input(1, "customer")!.value).toBe("치던 글");
      expect(document.activeElement).toBe(input(1, "customer"));
      // 돌아온 줄은 보이는 자리 밖일 수 있다 — 초점이 스크롤을 끌고 가지 않는다
      expect(focus.mock.lastCall).toEqual([{ preventScroll: true }]);
      focus.mockRestore();
      act(() => { input(1, "customer")!.blur(); });
      expect(saved).toEqual([[1, "customer", "치던 글"]]);
    });

    it("줄 편집의 치던 글도 남고, 그 글이 있으면 다른 줄을 열지 않는다", () => {
      const { cell, scroll, type } = setup({ mode: "row", onCommit: undefined, onSave: () => {} });
      act(() => { fireEvent.doubleClick(cell(1, "customer")!); });
      type(1, "customer", "치던 글");
      scroll(9000);
      // 저장하지 않은 줄이 있으면 다른 줄을 열지 않는다
      act(() => { fireEvent.doubleClick(cell(250, "customer")!); });
      expect(cell(250, "customer")!.querySelector("input")).toBeNull();
      scroll(0);
      expect(cell(1, "customer")!.querySelector("input")!.value).toBe("치던 글");
    });
  });

  describe("상세 패널 — 행의 높이에 패널을 더해 잰다", () => {
    // jsdom 에는 크기 관찰이 없다 — 붙일 때와 `resized()` 를 부를 때 알린다
    const observers = new Set<{ notify: () => void }>();
    const originalObserver = window.ResizeObserver;
    let panelHeight = 700;
    beforeEach(() => {
      panelHeight = 700;
      const rowHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!.get!;
      Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
        configurable: true,
        get(this: HTMLElement) { return this.matches(".koko-detail-row, .own-panel") ? panelHeight : rowHeight.call(this); },
      });
      window.ResizeObserver = class {
        targets = new Set<Element>();
        constructor(private callback: ResizeObserverCallback) { observers.add(this); }
        notify() { if (this.targets.size > 0) this.callback([...this.targets].map((target) => ({ target }) as ResizeObserverEntry), this); }
        observe(target: Element) { this.targets.add(target); }
        unobserve(target: Element) { this.targets.delete(target); }
        disconnect() { this.targets.clear(); observers.delete(this); }
      };
    });
    afterEach(() => { observers.clear(); window.ResizeObserver = originalObserver; });
    const resized = () => act(() => { for (const observer of [...observers]) observer.notify(); });

    function setup(own = false, getDetailPanelProps?: TableContentProps<Row>["getDetailPanelProps"]) {
      const initial = makeRows(ROWS);
      let toggle = () => {};
      let collapseAll = () => {};
      let setRows!: (rows: Row[]) => void;
      function Harness() {
        const [shared, set] = useState(initial);
        setRows = set;
        const { table, data } = useScreen({ data: shared, pageSize: ROWS, tableOptions: { getRowId: (row) => String(row.idx) } });
        toggle = () => table.getRowModel().rows[2]!.toggleExpanded();
        collapseAll = () => table.toggleAllRowsExpanded(false);
        return (
          <VirtualTableContent table={table} content={contentSource(data)} maxHeight={400}
            renderDetailPanel={() => "상세"} getDetailPanelProps={getDetailPanelProps} />
        );
      }
      const DetailPanelRow = () => <tr className="own-panel"><td>상세</td></tr>;
      const { container } = render(own ? <KokoProvider components={{ DetailPanelRow }}><Harness /></KokoProvider> : <Harness />);
      resized();
      return {
        toggle: () => { act(() => toggle()); resized(); },
        collapseAll: () => act(async () => collapseAll()),
        reverse: () => act(async () => setRows([...initial].reverse())),
        panel: () => container.querySelector(".koko-detail-row, .own-panel"),
        scroll: (top: number) => {
          act(() => {
            const box = container.querySelector<HTMLElement>(".koko-table")!;
            box.scrollTop = top;
            fireEvent.scroll(box);
          });
          resized();
        },
        // 그린 줄과 위 · 아래 채움을 더한 본문 전체 높이
        height: () => Array.from(container.querySelectorAll<HTMLElement>("tbody > tr")).reduce((sum, tr) =>
          sum + (tr.dataset.testid?.startsWith("virtual-pad") ? parseFloat(tr.querySelector("td")!.style.height) : tr.offsetHeight), 0),
      };
    }

    it.each([[false], [true]])("패널이 화면에 있는 동안 사라지지 않고, 지나가면 빠지고, 접으면 높이가 돌아온다 — 앱의 패널 줄 %s", (own) => {
      const { toggle, panel, scroll, height } = setup(own);
      expect(height()).toBe(ROWS * 37);
      toggle();
      expect(height()).toBe(ROWS * 37 + 700);
      // 패널은 111 ~ 811 에 있다
      for (const top of [400, 500, 800]) {
        scroll(top);
        expect(panel()).toBeTruthy();
      }
      scroll(3000);
      expect(panel()).toBeNull();
      expect(height()).toBe(ROWS * 37 + 700);
      scroll(500);
      expect(panel()).toBeTruthy();
      toggle();
      expect(height()).toBe(ROWS * 37);
    });

    it.each(["collapseAll", "reverse"] as const)("창 밖에 있는 패널이 없어지면 그 높이를 바로 뺀다 — %s", async (change) => {
      const view = setup();
      view.toggle();
      view.scroll(3000);
      expect(view.panel()).toBeNull();
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      await view[change]();
      expect(view.height()).toBe(ROWS * 37);
      expect(error).not.toHaveBeenCalled();
      error.mockRestore();
    });

    it("앱이 패널 줄에 data-index 를 달아도 패널로 잰다", () => {
      const { toggle, panel, scroll, height } = setup(false, () => ({ row: { "data-index": "4" } as never }));
      toggle();
      expect(height()).toBe(ROWS * 37 + 700);
      scroll(500);
      expect(panel()).toBeTruthy();
    });

    it("열린 뒤 내용이 늦게 와 커져도 다시 잰다", () => {
      const { toggle, panel, scroll, height } = setup();
      panelHeight = 50;
      toggle();
      expect(height()).toBe(ROWS * 37 + 50);
      panelHeight = 700;
      resized();
      expect(height()).toBe(ROWS * 37 + 700);
      scroll(700);
      expect(panel()).toBeTruthy();
    });
  });

  // ── 열 가상화 ──

  /** 60개 숫자 열 — 폭 120 씩. 컨테이너 800 이면 7열 정도만 보인다 */
  function wideColumns(count = 60): TableColumnDefs<Row> {
    return defineColumns<Row>([
      { type: "text", key: "customer", header: "거래처", size: 140 },
      ...Array.from({ length: count }, (_, i) =>
        ({ type: "number" as const, key: "amount" as const, header: `지표 ${i + 1}`, size: 120, props: { id: `m${i}` } })),
    ]);
  }

  it("virtualizeColumns: 보이는 가운데 열만 그리고 좌·우 패딩 셀이 폭을 채운다", () => {
    function Harness() {
      const columns = useMemo(() => wideColumns(), []);
      const { table, data: tableData } = useScreen({ columns, data: makeRows(20), pageSize: 100 });
      return (
        <VirtualTableContent
          table={table}
          content={contentSource(tableData)}
          maxHeight={400}
          virtualize={false}
          virtualizeColumns={{ overscan: 2 }}
        />
      );
    }
    const { container } = render(<Harness />);
    const headers = container.querySelectorAll("thead th:not([data-testid])");
    expect(headers.length).toBeGreaterThan(3);
    expect(headers.length).toBeLessThan(61);
    // 첫 열은 그려지고 마지막 열은 아니다
    expect(screen.getByText("거래처")).toBeTruthy();
    expect(screen.getByText("지표 1")).toBeTruthy();
    expect(screen.queryByText("지표 60")).toBeNull();
    // 오른쪽 패딩(헤더·본문) 이 남은 폭을 차지한다
    expect(screen.getByTestId("virtual-pad-head")).toBeTruthy();
    expect(screen.getAllByTestId("virtual-pad-cell").length).toBe(20);
    // 모든 행이 그려진다 (행 가상화는 꺼 둠) — 각 행의 셀 수는 헤더 수와 같다
    const firstRow = container.querySelector("tbody tr[data-row-id]")!;
    expect(firstRow.querySelectorAll("td").length).toBe(container.querySelectorAll("thead th").length);
    // colgroup 이 전체 폭을 못박는다
    expect(container.querySelector("colgroup")).toBeTruthy();
  });

  it("virtualizeColumns: 고정 컬럼은 스크롤 범위 밖이어도 항상 그린다", () => {
    function Harness() {
      const columns = useMemo(() => wideColumns(), []);
      const { table, data: tableData } = useScreen({
        columns, data: makeRows(5), pageSize: 100,
        tableOptions: { initialState: { columnPinning: { left: ["customer"], right: ["m59"] } } },
      });
      return (
        <VirtualTableContent
          table={table}
          content={contentSource(tableData)}
          maxHeight={400}
          virtualizeColumns
        />
      );
    }
    const { container } = render(<Harness />);
    expect(screen.getByText("거래처")).toBeTruthy();
    // 오른쪽 고정 마지막 열 — 가운데 가상 범위 밖이지만 그려진다
    expect(screen.getByText("지표 60")).toBeTruthy();
    expect(screen.queryByText("지표 40")).toBeNull();
    const pinnedRight = container.querySelector('thead th[data-column-id="m59"], tbody td[data-column-id="m59"]');
    expect(pinnedRight).toBeTruthy();
    expect(getComputedStyle(pinnedRight!).position).toBe("sticky");
  });

  it("앞 고정 열을 숨기면 가상화한 본문에서도 다음 고정 열이 맨 앞으로 온다", () => {
    function Harness() {
      const columns = useMemo(() => wideColumns(), []);
      const { table } = useScreen({
        columns, data: rows,
        tableOptions: { initialState: { columnPinning: { left: ["customer", "m0"] } } },
      });
      return <>
        <button onClick={() => table.getColumn("customer")!.toggleVisibility()}>거래처 표시 전환</button>
        <VirtualTableContent table={table} maxHeight={400} virtualizeColumns />
      </>;
    }
    const { container } = render(<Harness />);
    const offset = () => getComputedStyle(container.querySelector('tbody td[data-column-id="m0"]')!).left;
    const toggle = screen.getByText("거래처 표시 전환");
    expect(offset()).toBe("140px");
    fireEvent.click(toggle);
    expect(offset()).toBe("0px");
    fireEvent.click(toggle);
    expect(offset()).toBe("140px");
  });

  it("virtualizeColumns=false 면 열을 전부 그린다", () => {
    function Harness() {
      const columns = useMemo(() => wideColumns(), []);
      const { table, data: tableData } = useScreen({ columns, data: makeRows(5), pageSize: 100 });
      return <VirtualTableContent table={table} content={contentSource(tableData)} maxHeight={400} />;
    }
    const { container } = render(<Harness />);
    expect(container.querySelectorAll("thead th").length).toBe(61);
    expect(container.querySelector("colgroup")).toBeNull();
  });
});

// PivotTable 이 result.rows 를 전부 그려, 그룹 100개가 펼쳐지면 수백 행이 한 번에 DOM 에 섰다
describe("VirtualPivotTable — 피벗 행 가상화", () => {
  const originalRect = HTMLElement.prototype.getBoundingClientRect;
  const heightOf = (el: HTMLElement) => (el.classList.contains("koko-table") ? 400 : 37);
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
      configurable: true, get() { return heightOf(this as HTMLElement); },
    });
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get() { return 800; } });
    HTMLElement.prototype.getBoundingClientRect = function () {
      const h = heightOf(this as HTMLElement);
      return { width: 800, height: h, top: 0, left: 0, right: 800, bottom: h, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    };
  });
  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = originalRect;
    delete (HTMLElement.prototype as { offsetHeight?: unknown }).offsetHeight;
    delete (HTMLElement.prototype as { offsetWidth?: unknown }).offsetWidth;
  });

  /** 행 축 200개 × 열 2개 */
  const wide = () => runClientPivot(
    Array.from({ length: 200 }, (_, i) => ({
      idx: i, customer: `거래처 ${i}`, channel: i % 2 === 0 ? "쿠팡" : "네이버",
      amount: (i + 1) * 100, ordered_at: i % 2 === 0 ? "2025-01-05" : "2025-02-05", memo: null, ref_idx: null,
    })) as Row[],
    {
      axes: [[{ source: "customer" }], [{ source: "ordered_at", transform: "month" }]],
      values: [{ agg: "SUM", source: "amount" }],
      maxPivotValues: 50,
    },
  );

  const dataRows = (container: HTMLElement) => container.querySelectorAll("tbody tr[data-index]");

  it("200행 중 보이는 범위만 그리고 위·아래 패딩 행으로 높이를 채운다", () => {
    const { container } = render(<VirtualPivotTable result={wide()} maxHeight={400} />);
    expect(dataRows(container).length).toBeGreaterThan(5);
    expect(dataRows(container).length).toBeLessThan(60);
    expect(screen.getByText("거래처 0")).toBeTruthy();
    expect(screen.queryByText("거래처 150")).toBeNull();
    expect(screen.getByTestId("virtual-pad-bottom")).toBeTruthy();
  });

  it("합계 행은 가상 목록 밖 바닥에 그대로 남는다 — 스크롤 위치와 무관하다", () => {
    const { container } = render(<VirtualPivotTable result={wide()} maxHeight={400} />);
    const total = container.querySelectorAll("tfoot tr");
    expect(total).toHaveLength(1);
    expect(total[0]!.getAttribute("data-index")).toBeNull();
    expect(total[0]!.textContent).toContain("합계");
  });

  it("virtualize=false 면 전부 그린다 — 일반 PivotTable 과 같다", () => {
    const { container } = render(<VirtualPivotTable result={wide()} maxHeight={400} virtualize={false} />);
    expect(container.querySelectorAll("tbody tr").length).toBe(200);
    expect(screen.queryByTestId("virtual-pad-bottom")).toBeNull();
  });

  it("칸 나눔도 소계를 아래에 두고 단계와 값 수에 맞춰 가상 패딩의 폭을 잡는다", () => {
    const result = runClientPivot(Array.from({ length: 200 }, (_, i) => ({ group: i, name: "회원", amount: 1 })), {
      axes: [[{ source: "group" }, { source: "name" }], []],
      values: [{ agg: "sum", source: "amount" }, { agg: "count", source: "amount" }],
    });
    const { container } = render(<VirtualPivotTable result={result} maxHeight={400} layout="tabular" showAllValues subtotalPosition="bottom" />);
    expect(dataRows(container)[0]?.getAttribute("data-pivot-role")).toBe("data");
    expect(dataRows(container)[1]?.getAttribute("data-pivot-role")).toBe("subtotal");
    expect(screen.getByTestId("virtual-pad-bottom").firstElementChild?.getAttribute("colspan")).toBe("4");
  });

  it("접으면 보이는 행이 줄어든다 — 가상화기가 평탄화된 목록을 센다", () => {
    const result = runClientPivot(rows, {
      axes: [[{ source: "channel" }, { source: "customer" }], [{ source: "ordered_at", transform: "month" }]],
      values: [{ agg: "SUM", source: "amount" }],
    });
    const { container } = render(<VirtualPivotTable result={result} maxHeight={400} />);
    const before = dataRows(container).length;
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "접기" })[0]!); });
    expect(dataRows(container).length).toBeLessThan(before);
  });
});

it.each([false, true])("가상 열(virtualizeColumns=%s)이어도 앱이 components.TableContent 로 바꾼 본문을 그리고 가상 본문을 Default 로 받는다", columns => {
  function Own({ Default, ...props }: TableContentProps<{ product: string }> & { Default: ComponentType<TableContentProps<{ product: string }>> }) {
    return (
      <div>
        <span>{String(props.table.getRowModel().rows[0]?.original.product)} 본문</span>
        <Default {...props} />
      </div>
    );
  }
  render(<VirtualKokoTable options={{ key: "replace-virtual", rows: [{ product: "수건" }], columns: [{ type: "text", key: "product", header: "상품" }] }}
    virtualizeColumns={columns}
    components={{ TableContent: Own as never }}
  />);
  expect(screen.getByText("수건 본문")).toBeTruthy();
  // 감싼 가상 본문도 그려진다
  expect(screen.getByRole("table")).toBeTruthy();
});
