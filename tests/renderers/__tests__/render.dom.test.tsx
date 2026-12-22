import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo } from "react";
import { type PivotResult, type PivotState, type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useGrouping, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource, paginationSource, runClientPivot, sortSource } from "kokotable/engine";
import {
  CardContent, FilterArea, KokoProvider, Pagination, PivotTable, SortControl, TableContent,
} from "#kit";

interface Row {
  idx: number;
  customer: string;
  channel: string;
  amount: number | null;
  ordered_at: string;
  memo: string | null;
}

const helper = createColumnHelper<Row>();

const columns: TableColumnDefs<Row> = buildColumns<Row>([
  helper.text({ key: "customer", header: "거래처" }),
  helper.text({
    key: "channel", header: "채널",
    options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
  }),
  helper.number({ key: "amount", header: "금액" }),
  helper.date({ key: "ordered_at", header: "주문일" }),
  helper.text({ key: "memo", header: "메모" }).setVisibility({ column: "hidden" }),
]);

const rows: Row[] = [
  { idx: 1, customer: "도 담 상사", channel: "쿠팡", amount: 1000, ordered_at: "2025-01-05", memo: null },
  { idx: 2, customer: "ACME", channel: "네이버", amount: 5000, ordered_at: "2025-01-31", memo: "x" },
  { idx: 3, customer: "무진상사", channel: "쿠팡", amount: null, ordered_at: "2025-02-01", memo: null },
];

function useScreen(pageSize = 10) {
  const memoColumns = useMemo(() => columns, []);
  const search = useTableSearch<Row>({
    columns: memoColumns,
    initial: { pagination: { pageIndex: 0, pageSize } },
  });
  const data = useTableData<Row>({ columns: memoColumns, request: search.request, data: rows });
  return { columns: memoColumns, search, data };
}

describe("FilterArea — 필터 구역", () => {
  function Harness({ collapseDetail = false }: { collapseDetail?: boolean }) {
    const { search } = useScreen();
    return <FilterArea source={search} collapseDetail={collapseDetail} />;
  }

  it("테이블 없이 컬럼별 필터가 그려진다", () => {
    render(<Harness />);
    expect(screen.getByText("거래처")).toBeTruthy();
    expect(screen.getByText("채널")).toBeTruthy();
    expect(screen.getByText("금액")).toBeTruthy();
    expect(screen.getByText("주문일")).toBeTruthy();
  });

  it("표시를 끈 컬럼의 필터도 다른 필터와 같은 자리에 그려진다 (상세 조건 그룹 없음)", () => {
    render(<Harness collapseDetail />);
    expect(screen.queryByText("상세 조건")).toBeNull();
    expect(screen.getByText("메모")).toBeTruthy();
  });

  it("텍스트 입력이 검색 조건으로 이어진다", () => {
    function Probe() {
      const { search, data } = useScreen();
      return (
        <>
          <FilterArea source={search} />
          <button onClick={search.apply}>검색</button>
          <span data-testid="total">{data.total}</span>
        </>
      );
    }
    render(<Probe />);
    const input = screen.getAllByPlaceholderText("검색어")[0]!;
    fireEvent.change(input, { target: { value: "도담" } });
    fireEvent.blur(input);
    act(() => { fireEvent.click(screen.getByText("검색")); });
    // fuzzy 기본값이라 공백을 무시하고 "도 담 상사" 를 잡는다
    expect(screen.getByTestId("total").textContent).toBe("1");
  });

  it("숫자 범위는 두 칸으로 그려진다", () => {
    render(<Harness />);
    expect(screen.getByPlaceholderText("최소")).toBeTruthy();
    expect(screen.getByPlaceholderText("최대")).toBeTruthy();
  });
});

describe("TableContent — 콘텐츠 구역", () => {
  function Harness() {
    const { columns: cols, search, data } = useScreen();
    const table = useDataTable<Row>({ columns: cols, search, data });
    return (
      <>
        <TableContent table={table} content={contentSource(data)} sort={sortSource(search)} />
        <span data-testid="sorting">{JSON.stringify(search.params.sorting)}</span>
      </>
    );
  }

  it("헤더와 행을 그린다", () => {
    render(<Harness />);
    expect(screen.getByRole("columnheader", { name: /거래처/ })).toBeTruthy();
    expect(screen.getByText("도 담 상사")).toBeTruthy();
    expect(screen.getByText("5,000")).toBeTruthy();
  });

  it("표시를 끈 컬럼은 테이블에 나오지 않는다 (필터에는 남는다)", () => {
    render(<Harness />);
    expect(screen.queryByRole("columnheader", { name: /메모/ })).toBeNull();
  });

  it("헤더 클릭이 검색 상태의 정렬로 이어진다", () => {
    render(<Harness />);
    act(() => { fireEvent.click(screen.getByText("금액")); });
    expect(screen.getByTestId("sorting").textContent).toBe(JSON.stringify([{ id: "amount", desc: false }]));
  });

  it("빈 결과를 알린다", () => {
    function Empty() {
      const cols = useMemo(() => columns, []);
      const search = useTableSearch<Row>({ columns: cols });
      const data = useTableData<Row>({ columns: cols, request: search.request, data: [] });
      const table = useDataTable<Row>({ columns: cols, search, data });
      return <TableContent table={table} content={contentSource(data)} />;
    }
    render(<Empty />);
    expect(screen.getByText("표시할 데이터가 없습니다")).toBeTruthy();
  });
});

describe("PaginationArea — 페이지네이션 구역", () => {
  it("총 건수와 페이지를 보여준다", () => {
    function Harness() {
      const { search, data } = useScreen(2);
      return <Pagination source={paginationSource(search, data)} />;
    }
    render(<Harness />);
    expect(screen.getByText("1–2 / 3건")).toBeTruthy();
  });

  it("페이지를 넘기면 표시 범위가 바뀐다", () => {
    function Harness() {
      const { search, data } = useScreen(2);
      return <Pagination source={paginationSource(search, data)} />;
    }
    render(<Harness />);
    act(() => { fireEvent.click(screen.getByText("2", { selector: "button" })); });
    expect(screen.getByText("3–3 / 3건")).toBeTruthy();
  });

  // 행 수 선택 폭 90 과 py:1 이 박혀 있어 CSS 로 덮어야 했다
  describe("세로 밀도", () => {
    const area = (container: HTMLElement) => within(container).getByRole("navigation");
    const sizeField = () =>
      screen.getByLabelText("페이지당 행 수").closest<HTMLElement>("[style*=width]")!;

    function Area(props: { pageSizeWidth?: number; dense?: boolean; style?: import("react").CSSProperties }) {
      const { search, data } = useScreen(2);
      return <Pagination source={paginationSource(search, data)} {...props} />;
    }

    it("기본 폭은 90, 세로 여백은 키트 기본값", () => {
      const { container } = render(<Area />);
      expect(getComputedStyle(sizeField()).width).toBe("90px");
      const trigger = screen.getByLabelText("페이지당 행 수");
      const padding = trigger.classList.contains("MuiSelect-select") ? "16px"
        : trigger.getAttribute("aria-haspopup") === "menu" ? "8px" : "12px";
      expect(getComputedStyle(area(container)).paddingBlock).toBe(padding);
    });

    it("pageSizeWidth 로 행 수 선택 폭을 줄인다", () => {
      render(<Area pageSizeWidth={64} />);
      expect(getComputedStyle(sizeField()).width).toBe("64px");
    });

    it("dense 면 위아래 패딩이 사라진다", () => {
      const { container } = render(<Area dense />);
      expect(getComputedStyle(area(container)).paddingBlock).toBe("0");
    });

    it("style 로 덮을 수 있다 — 기본값 위에 얹힌다", () => {
      const { container } = render(<Area style={{ paddingTop: "3px" }} />);
      expect(getComputedStyle(area(container)).paddingTop).toBe("3px");
    });
  });

  // 페이지가 수십 장인 목록에서 화살표로 한 장씩 넘고 있었다
  describe("페이지로 이동 (묶음 5)", () => {
    function Area(props: { jumpTo?: boolean }) {
      const { search, data } = useScreen(1);
      return <Pagination source={paginationSource(search, data)} {...props} />;
    }

    it("기본은 없다 — 기존 화면의 페이지 바 모양이 그대로여야 한다", () => {
      render(<Area />);
      expect(screen.queryByRole("button", { name: "페이지로 이동" })).toBeNull();
    });

    it("jumpTo 면 아이콘이 생기고, 번호를 넣고 Enter 로 이동한다", () => {
      render(<Area jumpTo />);
      act(() => { fireEvent.click(screen.getByRole("button", { name: "페이지로 이동" })); });
      const input = screen.getByRole("spinbutton", { name: "이동할 페이지" }) as HTMLInputElement;
      // 열 때 현재 페이지가 들어 있다 (1페이지)
      expect(input.value).toBe("1");
      expect(screen.getByText("/ 3")).toBeTruthy();
      act(() => { fireEvent.change(input, { target: { value: "3" } }); });
      act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
      expect(screen.getByText("3–3 / 3건")).toBeTruthy();
    });

    it("범위를 벗어난 번호는 조용히 버린다 — 1 로 튀거나 마지막 장으로 끌려가지 않는다", () => {
      render(<Area jumpTo />);
      act(() => { fireEvent.click(screen.getByRole("button", { name: "페이지로 이동" })); });
      const input = screen.getByRole("spinbutton", { name: "이동할 페이지" });
      act(() => { fireEvent.change(input, { target: { value: "99" } }); });
      act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
      expect(screen.getByText("1–1 / 3건")).toBeTruthy();
    });
  });

  // 범위는 늘 볼 숫자가 아니라 툴바가 길어진다. 총 건수만 두고 범위는 페이지 번호 툴팁으로
  it('total="count" 는 총 건수만, pageTooltip 은 페이지 번호에 행 범위 툴팁 — 접근명은 그대로', async () => {
    function Harness() {
      const { search, data } = useScreen(2);
      return <Pagination source={paginationSource(search, data)} total="count" pageTooltip />;
    }
    render(<Harness />);
    expect(screen.getByText("3건")).toBeTruthy();
    expect(screen.queryByText(/–/)).toBeNull();
    const page2 = screen.getByText("2", { selector: "button" });
    expect(page2.getAttribute("title")).toBe("3–3");
  });

  it("Provider defaults.paginationTotal 이 기본을 정하고 prop 이 우선한다", () => {
    function Harness({ total }: { total?: "range" | "count" }) {
      const { search, data } = useScreen(2);
      return (
        <KokoProvider defaults={{ paginationTotal: "count" }}>
          <Pagination source={paginationSource(search, data)} total={total} />
        </KokoProvider>
      );
    }
    const first = render(<Harness />);
    expect(screen.getByText("3건")).toBeTruthy();
    first.unmount();
    render(<Harness total="range" />);
    expect(screen.getByText("1–2 / 3건")).toBeTruthy();
  });
});

describe("SortControl — 헤더 없이 정렬", () => {
  function Harness() {
    const { columns: cols, search, data } = useScreen();
    return (
      <>
        <SortControl source={sortSource(search)} columns={cols} />
        <span data-testid="order">{data.rows.map((r) => r.idx).join(",")}</span>
      </>
    );
  }

  it("정렬이 없으면 그렇게 알린다", () => {
    render(<Harness />);
    expect(screen.getByText("정렬 없음")).toBeTruthy();
  });

  it("정렬을 추가하면 데이터 순서가 바뀐다", () => {
    render(<Harness />);
    act(() => { fireEvent.keyDown(screen.getByText("정렬 추가"), { key: "Enter" }); });
    act(() => { fireEvent.click(screen.getByText("금액")); });
    // 오름차순 + NULL 은 뒤 (PostgreSQL 기본)
    expect(screen.getByTestId("order").textContent).toBe("1,2,3");
    expect(screen.getByText("금액")).toBeTruthy();
  });

  it("칩을 누르면 방향이 뒤집힌다", () => {
    render(<Harness />);
    act(() => { fireEvent.keyDown(screen.getByText("정렬 추가"), { key: "Enter" }); });
    act(() => { fireEvent.click(screen.getByText("금액")); });
    act(() => { fireEvent.click(screen.getByText("금액")); });
    // 내림차순 + NULL 은 뒤(서버와 같음)
    expect(screen.getByTestId("order").textContent).toBe("2,1,3");
  });

  it("해제하면 원래 순서로 돌아온다", () => {
    render(<Harness />);
    act(() => { fireEvent.keyDown(screen.getByText("정렬 추가"), { key: "Enter" }); });
    act(() => { fireEvent.click(screen.getByText("금액")); });
    act(() => { fireEvent.click(screen.getByText("해제")); });
    expect(screen.getByText("정렬 없음")).toBeTruthy();
    expect(screen.getByTestId("order").textContent).toBe("1,2,3");
  });

  it("헤더 정렬과 같은 상태를 본다", () => {
    function Both() {
      const { columns: cols, search, data } = useScreen();
      const table = useDataTable<Row>({ columns: cols, search, data });
      return (
        <>
          <SortControl source={table} columns={cols} />
          <TableContent table={table} content={contentSource(data)} sort={sortSource(search)} />
        </>
      );
    }
    render(<Both />);
    // 헤더를 눌러 정렬하면 단독 컨트롤에도 칩이 뜬다
    act(() => { fireEvent.click(screen.getByText("거래처")); });
    expect(screen.queryByText("정렬 없음")).toBeNull();
  });
});

describe("CardContent — 테이블 없는 콘텐츠", () => {
  it("카드로 그린다", () => {
    function Harness() {
      const { data } = useScreen();
      return (
        <CardContent
          source={contentSource(data)}
          renderCard={(row) => <div>{row.customer}</div>}
        />
      );
    }
    render(<Harness />);
    expect(screen.getByText("도 담 상사")).toBeTruthy();
    expect(screen.getByText("무진상사")).toBeTruthy();
  });
});

describe("그룹핑", () => {
  it("그룹 행과 집계가 그려지고 펼칠 수 있다", () => {
    function Harness() {
      const { columns: cols, search, data } = useScreen(100);
      const table = useDataTable<Row>({ columns: cols, search, data });
      const group = useGrouping<Row>({
        rows: data.rows, columns: cols,
        grouping: ["channel"], aggregation: { amount: ["sum"] },
      });
      return (
        <TableContent
          table={table}
          content={contentSource(data)}
          groupItems={group.items}
          onToggleGroup={(node) => group.expand.toggle(node.path)}
          isGroupExpanded={(node) => group.expand.isExpanded(node.path)}
        />
      );
    }
    render(<Harness />);
    expect(screen.getByText("쿠팡")).toBeTruthy();
    expect(screen.getByText("네이버")).toBeTruthy();
    // 쿠팡 그룹 합계 1000 (무진상사는 amount null) — 금액 컬럼 아래 "합계: 1,000" 칩
    const chip = screen.getByText((_, el) => !!el?.hasAttribute("data-agg-fn") && el.textContent === "합계: 1,000")!;
    expect(chip.closest("td")!.getAttribute("data-column-id")).toBe("amount");

    // 접힌 상태라 말단 행은 없다
    expect(screen.queryByText("도 담 상사")).toBeNull();
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "이 그룹 펼치기" })[1]!); });
    expect(screen.getByText("도 담 상사")).toBeTruthy();
  });
});

/** usePivot 결과 흉내 — 화면 시험은 상태만 본다 */
function fakePivot(result: PivotResult | undefined, part: Partial<PivotState> = {}): PivotState {
  return {
    result, status: "ready", error: undefined, refetch: () => {},
    depth: { rows: 1, columns: 1 }, levels: { rows: [], columns: [] }, setDepth: () => {},
    path: { rows: [], columns: [] }, setPath: () => {}, cellFilter: () => null, chart: () => undefined,
    ...part,
  } as PivotState;
}

describe("PivotTable", () => {
  // 열 축이 두 단이면 둘째 줄 th 가 첫째 줄을 덮었다
  describe("다단 열 헤더 sticky top", () => {
    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    beforeEach(() => {
      HTMLElement.prototype.getBoundingClientRect = function () {
        const h = (this as HTMLElement).tagName === "TR" ? 36 : 0;
        return { width: 0, height: h, top: 0, left: 0, right: 0, bottom: h, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
      };
    });
    afterEach(() => { HTMLElement.prototype.getBoundingClientRect = originalRect; });

    it("일반 표의 다단 머리처럼 첫째 줄은 맨 위에, 둘째 줄은 첫째 줄 높이만큼 내려 붙는다", () => {
      const result = runClientPivot(rows, {
        axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "year" }, { source: "ordered_at", transform: "month" }]],
        values: [{ agg: "SUM", source: "amount" }],
      });
      const { container } = render(<PivotTable result={result} />);
      const trs = Array.from(container.querySelectorAll("thead tr"));
      expect(trs).toHaveLength(2);
      const firstRowCells = Array.from(trs[0]!.querySelectorAll("th"));
      const secondRowCells = Array.from(trs[1]!.querySelectorAll("th"));
      expect(firstRowCells.length).toBeGreaterThan(2); // 코너 · 연 · 합계
      expect(firstRowCells.every((th) => getComputedStyle(th).top === "0px")).toBe(true);
      expect(secondRowCells.length).toBeGreaterThan(0);
      expect(secondRowCells.every((th) => getComputedStyle(th).top === "36px")).toBe(true); // 월
    });
  });

  describe("펼침 제어 · 코너 슬롯 · 값 서식 맥락 · 합계 이름", () => {
    const make = () => runClientPivot(rows, {
      axes: [[{ source: "channel" }, { source: "customer" }], [{ source: "ordered_at", transform: "month" }]],
      values: [{ agg: "SUM", source: "amount" }],
    });

    it("defaultCollapsed: \"all\" 이면 자식 있는 행이 접힌 채 시작한다", () => {
      const result = make();
      const { container } = render(<PivotTable result={result} defaultCollapsed="all" />);
      const collapsedRows = container.querySelectorAll("tbody tr").length;
      const open = render(<PivotTable result={result} />);
      expect(collapsedRows).toBeLessThan(open.container.querySelectorAll("tbody tr").length);
    });

    it("행 단계가 둘 이상이면 표 모서리에서 위 단계부터 이어 붙인 이름으로 깊이를 고른다", () => {
      const result = make();
      const depth = {
        depth: { rows: 2, columns: 1 },
        levels: { rows: ["채널", "고객"], columns: ["주문일(월)"] },
        setDepth: () => {},
        path: { rows: [], columns: [] },
        setPath: () => {},
      };
      const { container } = render(<PivotTable pivot={fakePivot(result, depth)} />);
      const corner = container.querySelector<HTMLElement>("[data-pivot-head='corner']")!;
      expect(within(corner).getByLabelText("행").textContent).toContain("채널 › 고객");
      expect(container.querySelectorAll("[data-pivot-depth]")).toHaveLength(1);
      // 한 단계뿐인 축만 있으면 고르기를 두지 않는다
      const flat = render(<PivotTable pivot={fakePivot(result, { ...depth, levels: { rows: ["채널"], columns: ["월"] } })} />);
      expect(flat.container.querySelector("[data-pivot-depth]")).toBeNull();
    });

    it("pivot 을 주면 더 들어갈 수 있는 행 머리를 눌러 그 갈래로, 빵 부스러기 '전체' 로 돌아온다", () => {
      const result = make();
      const calls: unknown[][] = [];
      const view = {
        depth: { rows: 2, columns: 1 },
        levels: { rows: ["채널", "고객"], columns: ["주문일(월)"] },
        setDepth: () => {},
        path: { rows: [] as Array<{ value: unknown; label: string }>, columns: [] },
        setPath: (axis: string, steps: readonly unknown[]) => { calls.push([axis, steps]); },
      };
      const { container, rerender } = render(<PivotTable pivot={fakePivot(result, view)} />);
      const drills = container.querySelectorAll<HTMLButtonElement>("[data-pivot-drill=rows]");
      // 채널(첫 단계)만 누를 수 있다 — 고객은 축 마지막 단계
      expect(drills).toHaveLength(result.rows.length);
      fireEvent.click(drills[0]!);
      expect(calls[0]).toEqual(["rows", [{ value: result.rows[0]!.value, label: result.rows[0]!.label }]]);
      rerender(<PivotTable pivot={fakePivot(result, { ...view, path: { rows: [{ value: "x", label: "온라인" }], columns: [] } })} />);
      const crumbs = within(container.querySelector("[data-pivot-path=rows]") as HTMLElement);
      expect(crumbs.getByText("온라인").getAttribute("aria-current")).toBe("location");
      fireEvent.click(crumbs.getByRole("button", { name: "전체" }));
      expect(calls[1]).toEqual(["rows", []]);
    });

    it("heatmap · totalBars — 같은 깊이 안에서 가장 큰 값이 가장 진하고, 합계 막대는 그 깊이 최대가 100%", () => {
      const result = make();
      const { container } = render(<PivotTable result={result} heatmap totalBars />);
      const body = Array.from(container.querySelectorAll<HTMLTableRowElement>("tbody tr"));
      const top = result.rows.map((r) => r.total.amount_SUM as number);
      const maxIndex = top.indexOf(Math.max(...top));
      // 맨 위 단계 행의 합계 칸(마지막 칸) 막대 길이
      const topRows = body.filter((tr) => tr.querySelector("td")?.className.includes("font-semibold"));
      const sizes = topRows.map((tr) => (tr.lastElementChild as HTMLElement).style.backgroundSize);
      expect(sizes[maxIndex]).toBe("100.0% 62%");
      expect(sizes.every((size) => size === "" || /% 62%$/.test(size))).toBe(true);
      // 칸 색칠은 값이 있는 칸에만, 열 색(--koko-pivot-heat)을 섞어서 — 묶음 행 · 합계 바탕도 color-mix 라 열 색으로 가른다
      const heat = (td: HTMLElement) => td.style.backgroundColor.includes("--koko-pivot-heat");
      const tinted = Array.from(container.querySelectorAll<HTMLElement>("tbody td")).filter(heat);
      expect(tinted.length).toBeGreaterThan(0);
      // 끄면 칠하지 않는다
      const plain = render(<PivotTable result={result} />);
      expect(Array.from(plain.container.querySelectorAll<HTMLElement>("tbody td")).some(heat)).toBe(false);
    });

    it("onCellClick — 칸 글이 단추가 되고, 행 · 열 키와 값, pivot.cellFilter 의 조건이 온다", () => {
      const result = make();
      const clicks: unknown[] = [];
      const view = {
        depth: { rows: 2, columns: 1 }, levels: { rows: ["채널", "고객"], columns: ["월"] }, setDepth: () => {},
        path: { rows: [], columns: [] }, setPath: () => {},
        cellFilter: (rowKey: string | null, leafKey: string | null) => [{ columnFilters: [{ id: "k", value: `${rowKey}/${leafKey}` }] }],
      };
      const { container } = render(<PivotTable pivot={fakePivot(result, view)} onCellClick={(cell) => clicks.push(cell)} />);
      const first = container.querySelector<HTMLButtonElement>("tbody tr [data-pivot-cell]")!;
      fireEvent.click(first);
      const cell = clicks[0] as { row: { key: string }; leafKey: string; value: unknown; filter: Array<{ columnFilters: Array<{ value: string }> }> };
      expect(cell.row.key).toBe(result.rows[0]!.key);
      expect(cell.filter[0]!.columnFilters[0]!.value).toBe(`${cell.row.key}/${cell.leafKey}`);
      expect(first.type).toBe("button");
      // onCellClick 이 없으면 단추가 없다
      expect(render(<PivotTable result={result} />).container.querySelector("[data-pivot-cell]")).toBeNull();
      // 칸 조건을 못 적는 칸(cellFilter 가 null)은 눌러도 할 일이 없으니 단추가 아니다
      const none = render(<PivotTable pivot={fakePivot(result, { ...view, cellFilter: () => null })} onCellClick={() => {}} />);
      expect(none.container.querySelector("[data-pivot-cell]")).toBeNull();
    });

    it("pivot 을 주면 KokoTable 처럼 — 세는 중 · 오류와 다시 시도 · 다시 세는 동안 aria-busy 를 피벗이 그린다", () => {
      const result = make();
      const loading = render(<PivotTable pivot={fakePivot(undefined, { status: "loading" })} />);
      expect(within(loading.container).getByRole("status").textContent).toBe("불러오는 중…");
      expect(loading.container.querySelector("table")).toBeNull();
      let retried = 0;
      const failed = render(<PivotTable pivot={fakePivot(undefined, { status: "error", error: new Error("서버 꺼짐"), refetch: () => { retried++; } })} />);
      expect(within(failed.container).getByRole("alert").textContent).toContain("서버 꺼짐");
      fireEvent.click(within(within(failed.container).getByRole("alert")).getByRole("button", { name: "다시 시도" }));
      expect(retried).toBe(1);
      // 앞 결과가 있으면 오류 줄 아래에 그대로 둔다
      const stale = render(<PivotTable pivot={fakePivot(result, { status: "error", error: new Error("x") })} />);
      expect(within(stale.container).getByRole("alert")).toBeTruthy();
      expect(stale.container.querySelector("table")).not.toBeNull();
      const busy = render(<PivotTable pivot={fakePivot(result, { status: "refreshing" })} />);
      expect(busy.container.querySelector("[aria-busy=true]")).not.toBeNull();
    });

    it("defaultCollapsed 에 깊이를 주면 그 깊이까지만 펼친다", () => {
      const result = make();
      const { container } = render(<PivotTable result={result} defaultCollapsed={0} />);
      // 깊이 0 이상이 접히므로 최상위만 보인다. 합계 행은 일반 표처럼 tfoot 에 있다
      expect(container.querySelectorAll("tbody tr").length).toBe(result.rows.length);
      expect(container.querySelectorAll("tfoot tr").length).toBe(1);
    });

    it("제어형 — collapsed 를 주면 그 집합만 접히고 토글은 콜백으로 나간다", () => {
      const result = make();
      const first = result.rows[0]!.key;
      const onChange = vi.fn();
      render(<PivotTable result={result} collapsed={new Set([first])} onCollapsedChange={onChange} />);
      const toggle = screen.getAllByRole("button", { name: /펼치기|접기/ })[0]!;
      act(() => { fireEvent.click(toggle); });
      expect(onChange).toHaveBeenCalledTimes(1);
    });

    it("corner 로 코너 칸에 내용을 넣는다", () => {
      render(<PivotTable result={make()} corner={<span data-testid="corner">모두 펼치기</span>} />);
      expect(screen.getByTestId("corner")).toBeTruthy();
    });

    it("formatValue 가 어느 칸인지 받는다 — 행 합계·열 합계·총계를 가른다", () => {
      const seen: string[] = [];
      render(
        <PivotTable
          result={make()}
          formatValue={(value, ctx) => {
            seen.push(`${ctx.total ? "T" : "C"}:${ctx.leafKey ? "leaf" : "-"}:${ctx.row ? "row" : "-"}`);
            return String(value ?? "");
          }}
        />,
      );
      expect(seen).toContain("C:leaf:row");   // 보통 칸
      expect(seen).toContain("T:-:row");      // 행 합계
      expect(seen).toContain("T:leaf:-");     // 열 합계
      expect(seen).toContain("T:-:-");        // 총계
    });

    it("totalLabel 로 합계 이름을 바꾼다", () => {
      render(<PivotTable result={make()} totalLabel="총합계" />);
      expect(screen.getAllByText("총합계").length).toBeGreaterThan(0);
      expect(screen.queryByText("합계")).toBeNull();
    });
  });

  it("중첩 헤더와 합계를 그린다", () => {
    const result = runClientPivot(rows, {
      axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "month" }]],
      values: [{ agg: "SUM", source: "amount" }],
    });
    render(<PivotTable result={result} />);
    expect(screen.getByText("1월")).toBeTruthy();
    expect(screen.getByText("2월")).toBeTruthy();
    const totals = screen.getAllByText("6,000");
    expect(totals.length).toBeGreaterThan(0);
  });

  it("잘린 열이 있으면 알린다", () => {
    const result = runClientPivot(rows, {
      axes: [[{ source: "channel" }], [{ source: "customer" }]],
      values: [{ agg: "SUM", source: "amount" }],
      maxPivotValues: 1,
    });
    render(<PivotTable result={result} />);
    expect(screen.getByText(/2개를 제외했습니다/)).toBeTruthy();
  });

  it("행 트리를 접을 수 있다", () => {
    const result = runClientPivot(rows, {
      axes: [[{ source: "channel" }, { source: "customer" }], [{ source: "ordered_at", transform: "month" }]],
      values: [{ agg: "SUM", source: "amount" }],
    });
    const { container } = render(<PivotTable result={result} />);
    expect(within(container).getByText("도 담 상사")).toBeTruthy();
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "접기" })[1]!); });
    expect(within(container).queryByText("도 담 상사")).toBeNull();
  });
});
