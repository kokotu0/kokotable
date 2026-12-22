// 컬럼 폭은 선언·드래그·고정일 때만 고정, 참조번호 필터는 equals/inArray
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { useDataTable, useTableData, useTableSearch } from "kokotable/engine";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { contentSource } from "kokotable/engine";
import { FilterArea } from "#kit";
import { TableContent } from "#kit";
import { aggregatableColumns } from "kokotable/renderers/core";

interface Row { idx: number; name: string; amount: number }
const h = createColumnHelper<Row>();
const rows: Row[] = [{ idx: 1, name: "a", amount: 10 }, { idx: 22, name: "b", amount: 20 }, { idx: 333, name: "c", amount: 30 }];

function Harness({ resizing = false }: { resizing?: boolean }) {
  const columns = buildColumns<Row>([
    h.number({ agg: false, cell: { chip: true }, filter: { operators: ["inArray", "equals"], defaultOperator: "inArray" }, key: "idx", header: "참조번호", visibility: { column: "visible" } }),
    h.text({ key: "name", header: "이름" }),
    h.number({ key: "amount", header: "금액", size: 120 }),
  ]);
  const search = useTableSearch<Row>({ columns });
  const data = useTableData<Row>({ columns, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns, search, data, tableOptions: { enableColumnResizing: resizing } });
  return (
    <>
      <FilterArea source={search} />
      <TableContent table={table} content={contentSource(data)} />
      <button onClick={search.apply}>검색</button>
      <span data-testid="request">{JSON.stringify(search.request.columnFilters)}</span>
      <span data-testid="ops">{JSON.stringify(search.operators)}</span>
    </>
  );
}

describe("컬럼 폭 — 기본 150 을 고정하지 않는다", () => {
  it("size 를 선언한 컬럼만 너비가 고정되고, 미지정 컬럼은 자동(width 없음)", () => {
    render(<Harness />);
    const headers = screen.getAllByRole("columnheader");
    const widthOf = (t: string) => window.getComputedStyle(headers.find((el) => el.textContent?.includes(t))!).width;
    expect(widthOf("금액")).toBe("120px");
    expect(widthOf("참조번호")).not.toBe("150px");
    expect(widthOf("이름")).not.toBe("150px");
  });

  it("리사이즈를 켜도 드래그 전에는 미지정 컬럼을 150 으로 고정하지 않는다", () => {
    render(<Harness resizing />);
    const header = screen.getAllByRole("columnheader").find((el) => el.textContent?.includes("이름"))!;
    expect(window.getComputedStyle(header).width).not.toBe("150px");
  });
});

// 다단 헤더에서 고정 레이아웃을 유지하려면 폭의 출처가 첫 행이 아니라 <colgroup> 이어야 한다
describe("colgroup — 선언 폭만 못박는 옵트인", () => {
  function Plain({ colgroup }: { colgroup?: boolean }) {
    const columns = buildColumns<Row>([
      h.number({ agg: false, cell: { chip: true }, filter: { operators: ["inArray", "equals"], defaultOperator: "inArray" }, key: "idx", header: "참조번호", visibility: { column: "visible" } }),
      h.text({ key: "name", header: "이름" }),
      h.number({ key: "amount", header: "금액", size: 120 }),
    ]);
    const search = useTableSearch<Row>({ columns });
    const data = useTableData<Row>({ columns, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns, search, data });
    return <TableContent table={table} content={contentSource(data)} colgroup={colgroup} />;
  }

  /** 다단 헤더 — 그룹 셀(colSpan)이 첫 행이라 고정 레이아웃에서 잎 폭이 뭉갠다 */
  function Grouped({ colgroup }: { colgroup?: boolean }) {
    const leaves = buildColumns<Row>([
      h.text({ key: "name", header: "이름" }),
      h.number({ key: "amount", header: "금액", size: 120 }),
    ]);
    const columns = [{ id: "info", header: "정보", columns: leaves }] as unknown as typeof leaves;
    const search = useTableSearch<Row>({ columns: leaves });
    const data = useTableData<Row>({ columns: leaves, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns, search, data });
    return <TableContent table={table} content={contentSource(data)} colgroup={colgroup} />;
  }

  const cols = (root: HTMLElement) => Array.from(root.querySelectorAll("colgroup col")) as HTMLElement[];
  const tableLayout = (root: HTMLElement) =>
    window.getComputedStyle(root.querySelector("table")!).tableLayout;

  // 다단 헤더는 첫 머리 줄이 그룹 colSpan 칸이라 잎 폭이 뭉갠다. colgroup 이 그 사슬을 끊는다
  it("다단 헤더면 폭 조절을 안 켜도 colgroup 을 그린다", () => {
    const { container } = render(<Grouped />);
    const list = cols(container);
    expect(list).toHaveLength(2);                       // 잎 둘
    expect(list.map((c) => c.style.width)).toEqual(["", "120px"]);
    // 코어가 fixed 를 거는 조건은 넓히지 않았다 — 레이아웃은 전과 같다
    expect(tableLayout(container)).not.toBe("fixed");
  });

  it("한 줄 헤더는 전과 같다 — colgroup 을 그리지 않는다", () => {
    const { container } = render(<Plain />);
    expect(container.querySelector("colgroup")).toBeNull();
  });

  it("기본은 그리지 않는다 — 레이아웃도 지금 그대로", () => {
    const { container } = render(<Plain />);
    expect(container.querySelector("colgroup")).toBeNull();
    expect(tableLayout(container)).not.toBe("fixed");
  });

  it("켜면 열마다 <col> 하나, 선언 폭이 있는 열만 width 를 받는다", () => {
    const { container } = render(<Plain colgroup />);
    const list = cols(container);
    expect(list).toHaveLength(3);
    // 선언 순서대로 — idx · 이름(미선언) · 금액(120)
    expect(list.map((c) => c.style.width)).toEqual(["", "", "120px"]);
  });

  it("켜면 고정 레이아웃이 된다 — colgroup 은 고정에서만 뜻이 있다", () => {
    const { container } = render(<Plain colgroup />);
    expect(tableLayout(container)).toBe("fixed");
  });

  it("고정 레이아웃도 틀을 채운다 — 폭은 100%, 열 폭 합은 최소 폭으로만", () => {
    const { container } = render(<Plain colgroup />);
    const table = container.querySelector("table")!;
    expect(table.style.width).toBe("100%");
    expect(table.style.minWidth).toMatch(/^\d+px$/);
  });

  it("다단 헤더에서도 잎 수만큼 <col> 을 그린다 — 그룹 셀(colSpan)이 아니라 잎이 기준이다", () => {
    const { container } = render(<Grouped colgroup />);
    // 헤더는 두 행(그룹 + 잎)인데 col 은 잎 둘
    expect(container.querySelectorAll("thead tr")).toHaveLength(2);
    const list = cols(container);
    expect(list).toHaveLength(2);
    expect(list.map((c) => c.style.width)).toEqual(["", "120px"]);
    expect(tableLayout(container)).toBe("fixed");
  });
});

describe("참조번호 필터 — equals 와 inArray", () => {
  it("연산자 후보가 inArray·equals 이고 기본은 inArray, 필터 아이콘은 그려진다", () => {
    render(<Harness />);
    expect(JSON.parse(screen.getByTestId("ops").textContent!).idx).toBe("inArray");
    expect(screen.getAllByLabelText(/필터 방식 변경/).length).toBeGreaterThan(0);
  });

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
    const columns = buildColumns<Row>([
      h.number({ agg: false, cell: { chip: true }, filter: { operators: ["inArray", "equals"], defaultOperator: "inArray" }, key: "idx", header: "참조번호", visibility: { column: "visible" } }),
      h.number({ key: "amount", header: "금액" }),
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
    const leaves = buildColumns<Row>([
      h.text({ key: "name", header: "이름" }),
      h.number({ key: "amount", header: "금액", size: 120 }),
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
