// 다단 헤더의 colgroup · sticky, 참조번호 필터와 집계 후보
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { useDataTable, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { FilterArea } from "#kit";
import { TableContent } from "#kit";
import { aggregatableColumns } from "kokotable/renderers/core";

interface Row { idx: number; name: string; amount: number }
const rows: Row[] = [{ idx: 1, name: "a", amount: 10 }, { idx: 22, name: "b", amount: 20 }, { idx: 333, name: "c", amount: 30 }];

function Harness() {
  const columns = defineColumns<Row>([
    { type: "number", agg: false, cell: { chip: true }, filter: { operators: ["inArray", "equals"], defaultOperator: "inArray" }, key: "idx", header: "참조번호" },
    { type: "text", key: "name", header: "이름" },
    { type: "number", key: "amount", header: "금액", size: 120 },
  ]);
  const search = useTableSearch<Row>({ columns });
  const data = useTableData<Row>({ columns, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns, search, data });
  return (
    <>
      <FilterArea source={search} />
      <TableContent table={table} content={contentSource(data)} />
      <button onClick={search.apply}>검색</button>
      <span data-testid="request">{JSON.stringify(search.request.columnFilters)}</span>
    </>
  );
}

// 다단 헤더에서 고정 레이아웃을 유지하려면 폭의 출처가 첫 행이 아니라 <colgroup> 이어야 한다
describe("colgroup — 다단 헤더의 열 폭", () => {
  /** 다단 헤더 — 그룹 셀(colSpan)이 첫 행이라 고정 레이아웃에서 잎 폭이 뭉갠다 */
  function Grouped() {
    const leaves = defineColumns<Row>([
      { type: "text", key: "name", header: "이름" },
      { type: "number", key: "amount", header: "금액", size: 120 },
    ]);
    const columns = [{ id: "info", header: "정보", columns: leaves }] as unknown as typeof leaves;
    const search = useTableSearch<Row>({ columns: leaves });
    const data = useTableData<Row>({ columns: leaves, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns, search, data });
    return <TableContent table={table} content={contentSource(data)} />;
  }

  const cols = (root: HTMLElement) => Array.from(root.querySelectorAll("colgroup col")) as HTMLElement[];

  // 다단 헤더는 첫 머리 줄이 그룹 colSpan 칸이라 잎 폭이 뭉갠다. colgroup 이 그 사슬을 끊는다
  it("다단 헤더면 폭 조절을 안 켜도 colgroup 을 그린다", () => {
    const { container } = render(<Grouped />);
    const list = cols(container);
    expect(list).toHaveLength(2);                       // 잎 둘
    expect(list.map((c) => c.style.width)).toEqual(["", "120px"]);
  });
});

describe("참조번호 필터 — inArray", () => {
  it("기본 입력이 쉼표 구분 번호 목록이고 배열로 보낸다 (공백은 구분자가 아니다)", () => {
    render(<Harness />);
    const input = screen.getByPlaceholderText(/쉼표로 구분/);
    fireEvent.change(input, { target: { value: "1, 22,333\n" } });
    fireEvent.click(screen.getByText("검색"));
    const filters = JSON.parse(screen.getByTestId("request").textContent!);
    expect(filters).toContainEqual({ id: "idx", value: [1, 22, 333] });
    expect(screen.getAllByRole("row").length).toBeGreaterThan(1);
  });
});

describe("참조번호는 집계 후보가 아니다", () => {
  it("참조번호 열은 enableAgg false 라 AggregationChips 후보에서 빠지고, 금액은 남는다", () => {
    const columns = defineColumns<Row>([
      { type: "number", agg: false, cell: { chip: true }, filter: { operators: ["inArray", "equals"], defaultOperator: "inArray" }, key: "idx", header: "참조번호" },
      { type: "number", key: "amount", header: "금액" },
    ]);
    expect(aggregatableColumns(columns).map((c) => c.id)).toEqual(["amount"]);
  });
});

// stickyHeader 는 모든 th 를 top:0 에 붙여 다단 헤더의 둘째 줄이 첫째 줄을 덮었다
describe("다단 헤더 sticky top — 줄마다 위 줄 높이의 누적합", () => {
  const originalRect = HTMLElement.prototype.getBoundingClientRect;
  beforeEach(() => {
    HTMLElement.prototype.getBoundingClientRect = function () {
      const h = (this as HTMLElement).tagName === "TR" ? 40 : 0;
      return { width: 0, height: h, top: 0, left: 0, right: 0, bottom: h, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    };
  });
  afterEach(() => { HTMLElement.prototype.getBoundingClientRect = originalRect; });

  function Grouped() {
    const leaves = defineColumns<Row>([
      { type: "text", key: "name", header: "이름" },
      { type: "number", key: "amount", header: "금액", size: 120 },
    ]);
    const columns = [{ id: "info", header: "정보", columns: leaves }] as unknown as typeof leaves;
    const search = useTableSearch<Row>({ columns: leaves });
    const data = useTableData<Row>({ columns: leaves, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns, search, data });
    return <TableContent table={table} content={contentSource(data)} />;
  }

  it("둘째 줄 th 는 첫째 줄 높이만큼 내려 붙고, 첫째 줄은 0 이다", () => {
    const { container } = render(<Grouped />);
    const trs = Array.from(container.querySelectorAll("thead tr"));
    expect(trs).toHaveLength(2);
    expect(getComputedStyle(trs[0]!.querySelector("th")!).top).toBe("0px");
    expect(getComputedStyle(trs[1]!.querySelector("th")!).top).toBe("40px");
  });
});
