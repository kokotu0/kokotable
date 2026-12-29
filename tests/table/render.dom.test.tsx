import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import { PAGE_SIZE_ALL, type PivotResult, type PivotSpec, type PivotState, type TableColumnDefs } from "kokotable";
import { defineColumns } from "../../packages/core/src/columns/defineColumns";
import { useDataTable, useGrouping, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource, paginationSource, runClientPivot, sortSource } from "kokotable/engine";
import { FilterArea, Pagination, PivotTable, SortControl, TableContent } from "#kit";

interface Row {
  idx: number;
  customer: string;
  channel: string;
  amount: number | null;
  ordered_at: string;
  memo: string | null;
}

const columns: TableColumnDefs<Row> = defineColumns<Row>([
  { type: "text", key: "customer", header: "거래처" },
  {
    type: "text", key: "channel", header: "채널",
    options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
  },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
  { type: "text", key: "memo", header: "메모", hidden: true },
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
  function Harness() {
    const { search } = useScreen();
    return <FilterArea source={search} collapseDetail />;
  }

  it("표시를 끈 컬럼의 필터도 다른 필터와 같은 자리에 그려진다 (상세 조건 그룹 없음)", () => {
    render(<Harness />);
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

  it("표시를 끈 컬럼은 테이블에 나오지 않는다 (필터에는 남는다)", () => {
    render(<Harness />);
    expect(screen.queryByRole("columnheader", { name: /메모/ })).toBeNull();
  });

  it("헤더 클릭이 검색 상태의 정렬로 이어진다", () => {
    render(<Harness />);
    act(() => { fireEvent.click(screen.getByText("금액")); });
    expect(screen.getByTestId("sorting").textContent).toBe(JSON.stringify([{ id: "amount", desc: false }]));
  });
});

describe("PaginationArea — 페이지네이션 구역", () => {
  it("페이지를 넘기면 표시 범위가 바뀐다", () => {
    function Harness() {
      const { search, data } = useScreen(2);
      return <Pagination source={paginationSource(search, data)} />;
    }
    render(<Harness />);
    act(() => { fireEvent.click(screen.getByText("2", { selector: "button" })); });
    expect(screen.getByText("3–3 / 3건")).toBeTruthy();
  });

  function openSizes(name = "페이지당 행 수") {
    fireEvent.click(screen.getByRole("button", { name }));
    return screen.getByRole("combobox", { name });
  }

  it("입력 중에는 후보만 좁히고 Enter로 직접 입력한 크기를 첫 페이지에 적용한다", () => {
    function Area() {
      const { search, data } = useScreen(2);
      return <Pagination source={paginationSource(search, data)} />;
    }
    render(<Area />);
    fireEvent.click(screen.getByText("2", { selector: "button" }));
    const input = openSizes();
    expect(screen.getAllByRole("option").map(item => item.textContent)).toEqual(["2행", "15행", "30행", "50행", "100행"]);
    fireEvent.change(input, { target: { value: "1" } });
    expect(screen.getAllByRole("option").map(item => item.textContent)).toEqual(["1행", "15행", "100행"]);
    expect(screen.getByText("3–3 / 3건")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("1–1 / 3건")).toBeTruthy();
    expect(openSizes().getAttribute("value")).toBe("");
    fireEvent.click(screen.getByRole("option", { name: "2행" }));
    expect(screen.getByText("1–2 / 3건")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("button", { name: "페이지당 행 수" }), { key: "2" });
    const typed = screen.getByRole<HTMLInputElement>("combobox", { name: "페이지당 행 수" });
    expect([typed.value, typed.selectionStart, typed.selectionEnd]).toEqual(["2", 1, 1]);
  });

  it("그룹 크기 후보를 검색하고 방향키로 선택한다. 잘못된 값이나 취소는 요청하지 않는다", () => {
    const setPageSize = vi.fn();
    const source = {
      getPagination: () => ({ pageIndex: 0, pageSize: 20, total: 100, pageCount: 5 }),
      setPageIndex: vi.fn(), setPageSize,
    };
    render(<Pagination source={source} unit="groups" pageSizeOptions={[20, 25, 5000, PAGE_SIZE_ALL]} />);
    const input = openSizes("페이지당 그룹 수");
    expect(screen.getByRole("option", { name: "전체" })).toBeTruthy();
    for (const value of ["0", "-1", "1.5", "2e2", "1001", String(PAGE_SIZE_ALL)]) {
      fireEvent.change(input, { target: { value } });
      expect(input.getAttribute("aria-invalid")).toBe("true");
      fireEvent.keyDown(input, { key: "Enter" });
    }
    fireEvent.change(input, { target: { value: "17" } });
    expect(screen.getByRole("option", { name: "17개 그룹" })).toBeTruthy();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(setPageSize).not.toHaveBeenCalled();
    const again = openSizes("페이지당 그룹 수");
    fireEvent.change(again, { target: { value: "2" } });
    fireEvent.keyDown(again, { key: "End" });
    fireEvent.keyDown(again, { key: "Enter" });
    expect(setPageSize.mock.calls).toEqual([[25]]);
    openSizes("페이지당 그룹 수");
    fireEvent.click(screen.getByRole("option", { name: "전체" }));
    expect(setPageSize).toHaveBeenLastCalledWith(PAGE_SIZE_ALL);
  });

  it("직접 넣을 수 없는 숫자도 후보를 검색하되 Enter만으로는 적용하지 않는다", () => {
    const setPageSize = vi.fn();
    const source = {
      getPagination: () => ({ pageIndex: 0, pageSize: 30, total: 300, pageCount: 10 }),
      setPageIndex: vi.fn(), setPageSize,
    };
    render(<Pagination source={source} pageSizeOptions={[30, 50, 100, 15000]} />);
    const input = openSizes();
    fireEvent.change(input, { target: { value: "0" } });
    expect(screen.getAllByRole("option").map(item => item.textContent)).toEqual(["30행", "50행", "100행", "15000행"]);
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.change(input, { target: { value: "1500" } });
    expect(screen.getByRole("option", { name: "15000행" })).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(setPageSize).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(setPageSize.mock.calls).toEqual([[15000]]);
  });

  it.each(["n", "j", "p", "k"])("검색 후보를 Ctrl+%s로 옮겨 Enter로 고른다", key => {
    const setPageSize = vi.fn();
    render(<Pagination source={{
      getPagination: () => ({ pageIndex: 0, pageSize: 15, total: 0, pageCount: 0 }),
      setPageIndex: vi.fn(), setPageSize,
    }} />);
    const input = openSizes();
    fireEvent.change(input, { target: { value: "0" } });
    fireEvent.keyDown(input, { key, ctrlKey: true });
    const selected = screen.getByRole("option", { selected: true });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(setPageSize.mock.calls).toEqual([[Number(selected.textContent!.replace("행", ""))]]);
  });

  it("처음 크기가 NaN이어도 정상 크기로 바꾼 뒤 후보에 남지 않는다", () => {
    let pageSize = NaN;
    const source = {
      getPagination: () => ({ pageIndex: 0, pageSize, total: 0, pageCount: 0 }),
      setPageIndex: vi.fn(), setPageSize: (next: number) => { pageSize = next; },
    };
    const { rerender } = render(<Pagination source={source} />);
    openSizes();
    fireEvent.click(screen.getByRole("option", { name: "15행" }));
    expect(pageSize).toBe(15);
    rerender(<Pagination source={source} />);
    openSizes();
    expect(screen.getAllByRole("option").map(item => item.textContent)).toEqual(["15행", "30행", "50행", "100행"]);
  });

  // 페이지가 수십 장인 목록에서 화살표로 한 장씩 넘고 있었다
  describe("페이지로 이동 (묶음 5)", () => {
    function Area() {
      const { search, data } = useScreen(1);
      return <Pagination source={paginationSource(search, data)} jumpTo />;
    }

    it("jumpTo 면 아이콘이 생기고, 번호를 넣고 Enter 로 이동한다", () => {
      render(<Area />);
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
      render(<Area />);
      act(() => { fireEvent.click(screen.getByRole("button", { name: "페이지로 이동" })); });
      const input = screen.getByRole("spinbutton", { name: "이동할 페이지" });
      act(() => { fireEvent.change(input, { target: { value: "99" } }); });
      act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
      expect(screen.getByText("1–1 / 3건")).toBeTruthy();
    });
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
  describe("펼침 제어 · 코너 슬롯 · 값 서식 맥락 · 합계 이름", () => {
    const make = () => runClientPivot(rows, {
      axes: [[{ source: "channel" }, { source: "customer" }], [{ source: "ordered_at", transform: "month" }]],
      values: [{ agg: "SUM", source: "amount" }],
    });

    it("pivot 을 주면 돋보기로 그 갈래만 자세히 보고, 머리의 칩을 눌러 나온다", () => {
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
      // 이름은 단추가 아니다 — 펼치기와 자세히 보기는 제 단추만 맡는다
      fireEvent.click(screen.getByText(result.rows[0]!.label));
      expect(calls).toEqual([]);
      fireEvent.click(screen.getByRole("button", { name: `${result.rows[0]!.label} 자세히 보기` }));
      expect(calls[0]).toEqual(["rows", [{ value: result.rows[0]!.value, label: result.rows[0]!.label }]]);
      rerender(<PivotTable pivot={fakePivot(result, { ...view, path: { rows: [{ value: "x", label: "온라인" }], columns: [] } })} />);
      const crumbs = within(container.querySelector("[data-pivot-path=rows]") as HTMLElement);
      expect(crumbs.getByText("온라인").getAttribute("aria-current")).toBe("location");
      fireEvent.click(crumbs.getByRole("button", { name: "온라인" }));
      expect(calls[1]).toEqual(["rows", []]);
      // 칩은 저와 그 아래만 푼다
      const online = { value: "x", label: "온라인" };
      rerender(<PivotTable pivot={fakePivot(result, { ...view, path: { rows: [online, { value: "y", label: "도담" }], columns: [] } })} />);
      fireEvent.click(screen.getByRole("button", { name: "도담" }));
      expect(calls[2]).toEqual(["rows", [online]]);
      fireEvent.click(screen.getByRole("button", { name: "온라인" }));
      expect(calls[3]).toEqual(["rows", []]);
      rerender(<PivotTable pivot={fakePivot(result, { ...view, path: { rows: [online], columns: [] } })} />);
      // 경로는 표 위가 아니라 행 머리에 서고, 머리의 이름은 그대로 둔 채 고른 갈래만 끼운다
      const head = container.querySelector("thead [data-pivot-head=corner]")!;
      expect(head.querySelector("[data-pivot-depth=rows]")!.textContent).toBe("채널온라인›고객");
      expect(container.querySelectorAll("[data-pivot-path]")).toHaveLength(1);
      // 칸 나눔은 열 이름이 이미 '고객' 이라 한 번만 적는다
      rerender(<PivotTable layout="tabular" pivot={fakePivot(result, { ...view, path: { rows: [{ value: "x", label: "온라인" }], columns: [] } })} />);
      expect(container.querySelector("[data-pivot-depth=rows]")!.textContent).toBe("채널온라인›");
    });

    it("빈 글자인 갈래도 이름이 보여 들어가고 나올 수 있고, 누른 뒤 초점은 칩과 깊이 고르기로 옮긴다", () => {
      const result = runClientPivot(rows.map((row) => ({ ...row, channel: "" })), {
        axes: [[{ source: "channel" }, { source: "customer" }], []], values: [{ agg: "SUM", source: "amount" }],
      });
      function Screen() {
        const [path, setPath] = useState<PivotState["path"]>({ rows: [], columns: [] });
        return <PivotTable pivot={fakePivot(result, {
          depth: { rows: 1, columns: 1 }, levels: { rows: ["채널", "고객"], columns: [] },
          path, setPath: (axis, next) => setPath((prev) => ({ ...prev, [axis]: next })),
        })} />;
      }
      const { container } = render(<Screen />);
      fireEvent.click(screen.getByRole("button", { name: "(비어 있음) 자세히 보기" }));
      const chip = screen.getByRole("button", { name: "(비어 있음)" });
      expect(document.activeElement).toBe(chip);
      fireEvent.click(chip);
      expect(container.querySelector("[data-pivot-path]")).toBeNull();
      expect(container.querySelector("[data-pivot-depth=rows]")!.contains(document.activeElement)).toBe(true);
    });

    it("답을 기다리는 사이 다른 칸으로 옮긴 초점은 빼앗지 않는다", () => {
      const result = make();
      const view = { depth: { rows: 1, columns: 1 }, levels: { rows: ["채널", "고객"], columns: ["주문일(월)"] } };
      const screenOf = (rows: PivotState["path"]["rows"]) => <><input aria-label="메모" /><PivotTable pivot={fakePivot(result, { ...view, path: { rows, columns: [] } })} /></>;
      const { container, rerender } = render(screenOf([]));
      const drill = container.querySelector<HTMLElement>("[data-pivot-drill=rows]")!;
      drill.focus();
      fireEvent.click(drill);
      screen.getByLabelText("메모").focus();
      rerender(screenOf([{ value: "x", label: "온라인" }]));
      expect(document.activeElement).toBe(screen.getByLabelText("메모"));
    });

    it("열 축의 빈 글자도 머리와 메뉴에서 이름이 있다", () => {
      const result = runClientPivot(rows.map((row) => ({ ...row, channel: "" })), { axes: [[], [{ source: "channel" }]], values: [{ agg: "SUM", source: "amount" }] });
      const { container } = render(<PivotTable result={result} />);
      expect(within(container.querySelector("thead") as HTMLElement).getByRole("button", { name: /^\(비어 있음\).*컬럼 메뉴$/ })).toBeTruthy();
    });

    it("이름 옆에 열의 깊이 고르기가 서도 행 이름을 눌러 정렬한다", () => {
      const spec: PivotSpec = {
        axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "year" }, { source: "ordered_at", transform: "month" }]],
        values: [{ agg: "SUM", source: "amount" }],
      };
      const changes: PivotSpec[] = [];
      const { container } = render(<PivotTable spec={spec} onSpecChange={(next) => changes.push(next)} pivot={fakePivot(
        runClientPivot(rows, { ...spec, axes: [spec.axes[0], spec.axes[1].slice(0, 1)] }),
        { spec, levels: { rows: ["채널"], columns: ["주문일(연도)", "주문일(월)"] } },
      )} corner="채널" />);
      fireEvent.click(within(container.querySelector("thead [data-pivot-head=corner]") as HTMLElement).getByText("채널"));
      expect(changes).toHaveLength(1);
    });

    it("휴대폰 폭에서도 깊이 고르기가 있는 이름 열은 왼쪽에 고정된다", () => {
      const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(330);
      vi.stubGlobal("ResizeObserver", class { constructor(private run: () => void) {} observe() { this.run(); } unobserve() {} disconnect() {} });
      try {
        const { container } = render(<PivotTable pivot={fakePivot(make(), { depth: { rows: 2, columns: 1 }, levels: { rows: ["채널", "고객"], columns: ["주문일(월)"] } })} />);
        expect(container.querySelector<HTMLElement>("tbody td")!.style.position).toBe("sticky");
      } finally { width.mockRestore(); vi.unstubAllGlobals(); }
    });

    it("열의 깊이 고르기는 모서리의 맨 위 줄에, 머리가 한 줄이면 행의 것과 한 칸에 선다", () => {
      const axes = (columns: { source: string; transform: "year" | "month" }[]) => runClientPivot(rows, {
        axes: [[{ source: "channel" }, { source: "customer" }], columns], values: [{ agg: "SUM", source: "amount" }],
      });
      const year = { source: "ordered_at", transform: "year" as const }, month = { source: "ordered_at", transform: "month" as const };
      const view = { depth: { rows: 2, columns: 2 }, levels: { rows: ["채널", "고객"], columns: ["주문일(연도)", "주문일(월)"] } };
      const { container, rerender } = render(<PivotTable pivot={fakePivot(axes([year, month]), view)} />);
      const lines = () => Array.from(container.querySelectorAll("thead tr"), line => Array.from(line.querySelectorAll("[data-pivot-depth]"), item => item.getAttribute("data-pivot-depth")));
      expect(lines()).toEqual([["columns"], ["rows"]]);
      rerender(<PivotTable pivot={fakePivot(axes([year]), { ...view, depth: { rows: 2, columns: 1 } })} />);
      expect(lines()).toEqual([["columns", "rows"]]);
    });

    it("들어간 갈래 아래에 단계가 더 있으면 그 단계만 고른다", () => {
      const depths: unknown[] = [];
      const { container } = render(<PivotTable pivot={fakePivot(make(), {
        depth: { rows: 2, columns: 1 }, levels: { rows: ["채널", "고객", "담당"], columns: ["주문일(월)"] },
        path: { rows: [{ value: "x", label: "온라인" }], columns: [] }, setDepth: next => { depths.push(next); },
      })} />);
      const picker = within(container.querySelector("thead [data-pivot-depth=rows]") as HTMLElement).getByRole("combobox");
      expect(picker.textContent).toBe("고객");
      fireEvent.keyDown(picker, { key: "ArrowDown" });
      expect(screen.getAllByRole("option").map(option => option.textContent)).toEqual(["고객", "고객 › 담당"]);
      fireEvent.click(screen.getByRole("option", { name: "고객 › 담당" }));
      expect(depths).toEqual([{ rows: 3 }]);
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

    it("제어형 — collapsed 를 주면 그 집합만 접히고 토글은 콜백으로 나간다", () => {
      const result = make();
      const first = result.rows[0]!.key;
      const onChange = vi.fn();
      render(<PivotTable result={result} collapsed={new Set([first])} onCollapsedChange={onChange} />);
      const toggle = screen.getAllByRole("button", { name: /펼치기|접기/ })[0]!;
      act(() => { fireEvent.click(toggle); });
      expect(onChange).toHaveBeenCalledTimes(1);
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
