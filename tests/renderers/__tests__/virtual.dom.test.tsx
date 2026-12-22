import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo, type ComponentType } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { useGrouping } from "kokotable/engine";
import { contentSource, runClientPivot } from "kokotable/engine";
import { VirtualKokoTable, VirtualPivotTable, VirtualTableContent } from "#kit/virtual";
import type { TableContentProps } from "#kit";
import { helper, makeRows, rows, useScreen, type Row } from "./fixture";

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

  // ── 열 가상화 ──

  /** 60개 숫자 열 — 폭 120 씩. 컨테이너 800 이면 7열 정도만 보인다 */
  function wideColumns(count = 60): TableColumnDefs<Row> {
    return buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처", size: 140 }),
      ...Array.from({ length: count }, (_, i) =>
        helper.number({ key: `amount`, header: `지표 ${i + 1}`, size: 120 }).setProps({ id: `m${i}` })),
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
