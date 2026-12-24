import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { PivotResult } from "@koko-table/core";
import { runClientPivot } from "kokotable/engine";
import { SearchField, PivotTable, SearchBar, SideFilterLayout, TopFilterLayout } from "#kit";
import { rows, useScreen } from "./fixture";

describe("SearchField — 전역검색", () => {
  function Harness({ applyOnEnter = true }: { applyOnEnter?: boolean }) {
    const { search, data } = useScreen();
    return (
      <>
        <SearchField search={search} applyOnEnter={applyOnEnter} actions={<button>AI</button>} />
        <span data-testid="draft">{search.draft.globalFilter}</span>
        <span data-testid="applied">{search.params.globalFilter}</span>
        <span data-testid="total">{data.total}</span>
      </>
    );
  }

  it("Enter 로 draft 반영 + 즉시 검색", () => {
    render(<Harness />);
    const input = screen.getByRole("searchbox", { name: "전역검색" });
    fireEvent.change(input, { target: { value: "ACME" } });
    expect(screen.getByTestId("draft").textContent).toBe("");
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(screen.getByTestId("applied").textContent).toBe("ACME");
    expect(screen.getByTestId("total").textContent).toBe("1");
  });

  it("blur 는 draft 만 바꾸고, applyOnEnter=false 면 Enter 도 적용하지 않는다", () => {
    render(<Harness applyOnEnter={false} />);
    const input = screen.getByRole("searchbox", { name: "전역검색" });
    fireEvent.change(input, { target: { value: "무진" } });
    act(() => { fireEvent.blur(input); });
    expect(screen.getByTestId("draft").textContent).toBe("무진");
    expect(screen.getByTestId("applied").textContent).toBe("");
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(screen.getByTestId("applied").textContent).toBe("");
  });

  it("actions 슬롯이 입력 옆에 그려진다", () => {
    render(<Harness />);
    expect(screen.getByText("AI")).toBeTruthy();
  });
});

describe("레이아웃 툴바 슬롯", () => {
  it("TopFilterLayout: toolbarLeft / toolbarRight, 기존 toolbar 는 우측 별칭", () => {
    const a = render(
      <TopFilterLayout
        title="판매"
        toolbarLeft={<span>좌</span>}
        toolbarRight={<span>우</span>}
        content={<div>본문</div>}
      />,
    );
    expect(screen.getByText("좌")).toBeTruthy();
    expect(screen.getByText("우")).toBeTruthy();
    a.unmount();
    render(<TopFilterLayout toolbar={<span>구 툴바</span>} content={<div>본문</div>} />);
    expect(screen.getByText("구 툴바")).toBeTruthy();
  });

  it("SideFilterLayout 도 같은 두 슬롯을 받는다", () => {
    render(
      <SideFilterLayout
        toolbarLeft={<span>좌측</span>}
        toolbarRight={<span>우측</span>}
        filter={<div>필터</div>}
        content={<div>본문</div>}
      />,
    );
    expect(screen.getByText("좌측")).toBeTruthy();
    expect(screen.getByText("우측")).toBeTruthy();
    expect(screen.getByText("검색 조건")).toBeTruthy();
  });
});

describe("ColumnVisibilityMenu — 라벨 없는 버튼", () => {
  it("label이 비면 아이콘만 표시하고 접근 이름은 유지한다", async () => {
    const { ColumnVisibilityMenu } = await import("#kit");
    const { rows: fixtureRows } = await import("./fixture");
    void fixtureRows;
    function Harness({ label }: { label?: string }) {
      const { table } = useScreen();
      return <ColumnVisibilityMenu table={table} label={label} />;
    }
    const withLabel = render(<Harness label="컬럼" />);
    expect(screen.getByRole("button", { name: "컬럼 표시/숨김" }).textContent).toBe("컬럼");
    withLabel.unmount();

    render(<Harness label="" />);
    const icon = screen.getByRole("button", { name: "컬럼 표시/숨김" });
    expect(icon.textContent).toBe("");
    expect(icon.querySelector("svg")).toBeTruthy();
  });
});

describe("PivotTable — 열 합계", () => {
  const spec = {
    axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "month" }]],
    values: [{ agg: "SUM", source: "amount" }],
  } as const;

  it("colTotals 가 있으면 그것을 열 합계 행에 쓴다", () => {
    const result = runClientPivot(rows, spec as never) as PivotResult & {
      colTotals?: Record<string, Record<string, unknown>>;
    };
    const key = result.valueKeys[0]!;
    const withTotals = {
      ...result,
      colTotals: Object.fromEntries(result.leafKeys.map((leaf) => [leaf, { [key]: 4242 }])),
    };
    const { container } = render(<PivotTable result={withTotals} />);
    const totalRow = within(container).getAllByRole("row").at(-1)!;
    expect(within(totalRow).getAllByText("4,242").length).toBe(result.leafKeys.length);
  });

  it("colTotals 가 없으면 행 값을 합산한다(SUM 전제)", () => {
    const result = runClientPivot(rows, spec as never);
    // 코어가 colTotals 를 필수로 넣기 시작했다 — 없던 시절 결과 모양을 흉내 낸다
    const legacy = { ...result, colTotals: undefined } as unknown as PivotResult;
    const { container } = render(<PivotTable result={legacy} />);
    const totalRow = within(container).getAllByRole("row").at(-1)!;
    // 1월: 1000 + 5000 = 6000 (총계 열도 6,000 이라 둘 이상)
    expect(within(totalRow).getAllByText("6,000").length).toBeGreaterThanOrEqual(1);
    expect(within(totalRow).getByText("0")).toBeTruthy();
  });
});

describe("searchMode auto — 렌더러 쪽", () => {
  it("SearchBar autoApply 면 검색 버튼 대신 안내 문구, 초기화만 남고 searchButton 을 주면 고친 것이 없어도 검색 버튼이 있다", () => {
    const onSearch = vi.fn();
    const view = render(<SearchBar onSearch={onSearch} onReset={() => {}} isDirty autoApply />);
    expect(screen.queryByRole("button", { name: "검색" })).toBeNull();
    expect(screen.getByText("입력하면 바로 조회")).toBeTruthy();
    expect(screen.getByRole("button", { name: "초기화" })).toBeTruthy();
    view.rerender(<SearchBar onSearch={onSearch} onReset={() => {}} autoApply searchButton />);
    fireEvent.click(screen.getByRole("button", { name: "검색" }));
    expect(onSearch).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "초기화" })).toBeTruthy();
  });

  it("SearchField 는 코어가 auto 면 자기 타이머 없이 setGlobalFilter 만 부른다 (debounce 는 코어 한 곳)", () => {
    const setGlobalFilter = vi.fn();
    const apply = vi.fn();
    render(<SearchField search={{ draft: { globalFilter: "" } as never, setGlobalFilter, apply, searchMode: "auto" }} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "듀" } });
    expect(setGlobalFilter).toHaveBeenCalledWith("듀");
    expect(apply).not.toHaveBeenCalled();
  });
});
