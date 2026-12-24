import { pick } from "./selectMenu";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { contentSource } from "kokotable/engine";
import { FilterArea, FilterInput, TableContent } from "#kit";
import { expandColumn } from "../../../packages/renderers/core/src/view/columns/displayColumns";
import { periodRange } from "kokotable/renderers/core";
import { makeColumns, useScreen, type Row } from "./fixture";

describe("renderDetailPanel · getRowProps 두 번째 인자 table, getDetailPanelProps", () => {
  it("row 와 TanStack table 을 함께 받고, 패널 행·셀 props 가 얹힌다", () => {
    const seen: string[] = [];
    function Harness() {
      const columns = useMemo<TableColumnDefs<Row>>(() => [expandColumn<Row>(), ...makeColumns()], []);
      const { table, data } = useScreen({ columns });
      return (
        <TableContent
          table={table}
          content={contentSource(data)}
          getRowProps={(row, t) => {
            if (row.index === 0) seen.push(`rowProps:${t.getRowModel().rows.length}`);
            return undefined;
          }}
          renderDetailPanel={(row, t) => <div>상세 {row.original.idx} / 총 {t.getRowModel().rows.length}행</div>}
          getDetailPanelProps={(row) => ({
            row: { className: `panel-${row.original.idx}` },
            cell: { "data-testid": "panel-cell", style: { backgroundColor: "rgb(1, 2, 3)" } } as never })}
        />
      );
    }
    render(<Harness />);
    expect(seen[0]).toBe("rowProps:3");
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "펼치기" })[1]!); });
    expect(screen.getByText("상세 2 / 총 3행")).toBeTruthy();
    const cell = screen.getByTestId("panel-cell");
    expect(cell.closest("tr")!.classList.contains("panel-2")).toBe(true);
    expect(getComputedStyle(cell).backgroundColor).toBe("rgb(1, 2, 3)");
  });
});

describe("dateFilterMode 월/분기/년 선택", () => {
  it("periodRange 가 기간 경계를 날짜 문자열로 만든다", () => {
    expect(periodRange("month", 2025, 2)).toEqual(["2025-02-01", "2025-02-28"]);
    expect(periodRange("month", 2024, 2)).toEqual(["2024-02-01", "2024-02-29"]);
    expect(periodRange("quarter", 2025, 4)).toEqual(["2025-10-01", "2025-12-31"]);
    expect(periodRange("year", 2025, 1)).toEqual(["2025-01-01", "2025-12-31"]);
  });

  it("month 모드: 연도·월 Select 로 [start, end] 를 넣고 검색에 반영된다", async () => {
    function Harness() {
      const columns = useMemo(() => defineColumns<Row>([
        { type: "text", key: "customer", header: "거래처" },
        { type: "date", key: "ordered_at", header: "주문일", filter: { dateMode: "month" } },
      ]), []);
      const { search, data } = useScreen({ columns });
      return (
        <>
          <FilterArea source={search} />
          <button onClick={search.apply}>검색</button>
          <span data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</span>
          <span data-testid="total">{data.total}</span>
        </>
      );
    }
    render(<Harness />);
    // 기본 날짜 두 칸이 아니라 Select 두 개
    expect(document.querySelectorAll('input[data-koko-date-input]').length).toBe(0);
    await pick("연도", "2025년");
    await pick("월", "1월");
    expect(JSON.parse(screen.getByTestId("draft").textContent!)).toEqual([
      { id: "ordered_at", value: ["2025-01-01", "2025-01-31"] },
    ]);
    act(() => { fireEvent.click(screen.getByText("검색")); });
    // 1월 주문 2건 (2025-01-05, 2025-01-31), 2월 1건 제외
    expect(screen.getByTestId("total").textContent).toBe("2");
  });

  it("quarter 모드는 분기 Select, range/미지정은 기존 날짜 두 칸", () => {
    function Harness() {
      const columns = useMemo(() => defineColumns<Row>([
        { type: "date", key: "ordered_at", header: "주문일", filter: { dateMode: "quarter" } },
        { type: "date", key: "memo", header: "범위", filter: { dateMode: "range" } },
      ]), []);
      const { search } = useScreen({ columns });
      const fields = search.getFilterFields();
      return (
        <>
          <FilterInput field={fields[0]!} />
          <FilterInput field={fields[1]!} />
        </>
      );
    }
    render(<Harness />);
    expect(screen.getByLabelText("분기")).toBeTruthy();
    expect(document.querySelectorAll('input[data-koko-date-input]').length).toBe(2);
  });
});

describe("hasChild / hasNotChild — 값 없는 연산자", () => {
  it("입력창을 숨기고 요청에는 value: true 가 실린다", () => {
    function Harness() {
      const columns = useMemo(() => defineColumns<Row>([
        {
          type: "relation", id: "items", header: "품목", value: () => [],
          fields: [{ key: "name", header: "품목명" }],
          cell: () => null,
        },
      ]), []);
      const { search } = useScreen({ columns });
      const field = search.getFilterFields()[0]!;
      return (
        <>
          <button onClick={() => field.onOperatorChange("hasChild")}>hasChild</button>
          <button onClick={search.apply}>검색</button>
          <div data-testid="input"><FilterInput field={field} /></div>
          <span data-testid="req">{JSON.stringify(search.request.columnFilters)}</span>
          <span data-testid="fns">{JSON.stringify(search.request.columnFilterFns)}</span>
        </>
      );
    }
    render(<Harness />);
    // 관계 필터는 한 줄(요약 칸 + 편집 버튼) — 편집기는 팝오버 안에 있다
    const summary = () => within(screen.getByTestId("input")).getByRole("textbox") as HTMLInputElement;
    act(() => { fireEvent.click(screen.getByRole("button", { name: "품목 조건 편집" })); });
    expect(screen.getByText("조건 묶음 추가")).toBeTruthy();
    act(() => { fireEvent.click(screen.getByText("완료")); });
    act(() => { fireEvent.click(screen.getByText("hasChild")); });
    // 값 없는 연산자는 편집 버튼이 없고 요약 칸이 문구만 보여 준다
    expect(screen.queryByRole("button", { name: "품목 조건 편집" })).toBeNull();
    expect(summary().value).toBe("자식이 있는 행만");
    act(() => { fireEvent.click(screen.getByText("검색")); });
    expect(JSON.parse(screen.getByTestId("req").textContent!)).toEqual([{ id: "items", value: true }]);
    expect(JSON.parse(screen.getByTestId("fns").textContent!)).toMatchObject({ items: "hasChild" });
  });
});

void vi;
