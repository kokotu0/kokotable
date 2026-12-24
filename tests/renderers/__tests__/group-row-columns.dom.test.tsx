import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo, useState } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useGrouping, useTableData, useTableSearch, type AggFnKey, type AggregationSpec } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { TableContent } from "#kit";
import { withDisplayColumns } from "../../../packages/renderers/core/src/view/columns/displayColumns";
import { aggregatableColumns, type GroupRowLayout, type GroupedColumnMode } from "kokotable/renderers/core";

interface Row {
  idx: number;
  channel: string;
  region: string;
  status: string;
  amount: number;
  quantity: number;
  active: boolean;
}

const helper = createColumnHelper<Row>();
const baseColumns = (): TableColumnDefs<Row> => buildColumns<Row>([
  helper.text({ key: "channel", header: "채널" }),
  helper.text({ key: "region", header: "지역", options: [{ label: "서울", value: "SEOUL" }, { label: "부산", value: "BUSAN" }] }),
  helper.text({
    key: "status", header: "상태", options: [{ label: "완료", value: "S3" }, { label: "대기", value: "S1" }],
    agg: { aggregations: ["count_distinct"] },
  }),
  helper.number({ key: "amount", header: "금액", agg: { aggregations: ["sum", "avg"] } }),
  helper.number({ key: "quantity", header: "수량" }),
  helper.boolean({ key: "active", header: "사용", agg: { aggregations: ["count_true"] } }),
]);

const rows: Row[] = [
  { idx: 1, channel: "쿠팡", region: "SEOUL", status: "S3", amount: 100, quantity: 1, active: true },
  { idx: 2, channel: "쿠팡", region: "BUSAN", status: "S1", amount: 300, quantity: 2, active: false },
  { idx: 3, channel: "네이버", region: "SEOUL", status: "S3", amount: 500, quantity: 3, active: true },
];

const SPEC: AggregationSpec = {
  amount: ["sum", "avg"], quantity: ["sum", "max"], status: ["count_distinct", "mode"], active: ["count_true"],
};

interface HarnessProps {
  grouping?: string[];
  columns?: TableColumnDefs<Row>;
  aggregation?: AggregationSpec;
  layout?: GroupRowLayout;
  mode?: GroupedColumnMode;
  selection?: Record<string, AggFnKey>;
  onSelection?: (columnId: string, fn: AggFnKey) => void;
}

function Harness({
  grouping = ["channel", "region"], columns: given, aggregation = SPEC, layout, mode, selection, onSelection,
}: HarnessProps) {
  const cols = useMemo(() => given ?? baseColumns(), []);
  const search = useTableSearch<Row>({ columns: cols, initial: { pagination: { pageIndex: 0, pageSize: 50 }, grouping } });
  const data = useTableData<Row>({ columns: cols, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns: cols, search, data });
  const group = useGrouping<Row>({ rows: data.rows, columns: cols, grouping, aggregation });
  return (
    <TableContent
      table={table}
      content={contentSource(data)}
      groupItems={group.items}
      onToggleGroup={(node) => group.expand.toggle(node.path)}
      isGroupExpanded={(node) => group.expand.isExpanded(node.path)}
      groupRowLayout={layout}
      groupedColumnMode={mode ?? "reorder"}
      aggregateSelection={selection}
      onAggregateSelectionChange={onSelection}
    />
  );
}

const groupRows = () => Array.from(document.querySelectorAll<HTMLTableRowElement>("tbody tr[data-group-depth]"));
const cellsOf = (row: HTMLTableRowElement) => Array.from(row.querySelectorAll("td"));
const cellById = (row: HTMLTableRowElement, id: string) => row.querySelector(`td[data-column-id="${id}"]`) as HTMLTableCellElement;

describe("그룹 행 — 컬럼 정렬 배치", () => {
  it("그룹값 셀은 그 depth 의 그룹 컬럼 아래에 있고, 다른 그룹 컬럼은 빈 셀(border 없음)이다", () => {
    render(<Harness />);
    // 채널 오름차순 — 네이버, 쿠팡
    const [naver] = groupRows();
    expect(naver!.getAttribute("data-group-depth")).toBe("0");
    const ids = cellsOf(naver!).map((td) => td.getAttribute("data-column-id"));
    // reorder(기본): 그룹 컬럼(channel, region)이 앞으로
    expect(ids).toEqual(["channel", "region", "status", "amount", "quantity", "active"]);
    const valueCell = cellById(naver!, "channel");
    expect(valueCell.getAttribute("data-group-cell")).toBe("value");
    expect(valueCell.textContent).toContain("네이버");
    expect(valueCell.textContent).toContain("(1)");
    expect(valueCell.querySelector("button[aria-label='이 그룹 펼치기']")).toBeTruthy();
    // 하위 레벨 그룹 컬럼(region)은 빈 셀
    const empty = cellById(naver!, "region");
    expect(empty.getAttribute("data-group-cell")).toBe("empty");
    expect(empty.textContent).toBe("");

    // 펼치면 depth 1 그룹 행 — 그룹값은 region 셀에 (라벨로), channel 셀은 빈 셀
    act(() => { fireEvent.click(valueCell.querySelector("button")!); });
    const child = groupRows().find((row) => row.getAttribute("data-group-depth") === "1")!;
    expect(cellById(child, "region").getAttribute("data-group-cell")).toBe("value");
    expect(cellById(child, "region").textContent).toContain("서울");
    expect(cellById(child, "channel").getAttribute("data-group-cell")).toBe("empty");
  });

  it("그룹 이름은 옆 셀이 비면 다 보이고, 집계가 있으면 그 숫자를 덮지 않게 말줄임한다", () => {
    const nameClass = () => document.querySelector('[data-group-cell="value"] .font-semibold')!.className;
    const { unmount } = render(<Harness grouping={["channel"]} aggregation={{ amount: ["sum"] }} />);
    expect(nameClass()).not.toContain("truncate");
    unmount();
    render(<Harness grouping={["region"]} columns={[...baseColumns()].filter((column) => column.id !== "channel" && column.id !== "status")} aggregation={{ amount: ["sum"] }} />);
    expect(nameClass()).toContain("truncate");
  });

  it("집계 칩은 해당 컬럼 셀 아래 놓이고, 함수가 둘 이상이면 칩을 눌러 바꾼다 (aggregateSelection 제어)", () => {
    const onSelection = vi.fn();
    function Controlled() {
      const [selection, setSelection] = useState<Record<string, AggFnKey>>({});
      return (
        <>
          <Harness selection={selection} onSelection={(id, fn) => { onSelection(id, fn); setSelection((prev) => ({ ...prev, [id]: fn })); }} />
          <span data-testid="selection">{JSON.stringify(selection)}</span>
        </>
      );
    }
    render(<Controlled />);
    const [naver, coupang] = groupRows();
    // 네이버: amount 500 → 금액 컬럼 아래 "합계: 500"
    const amountCell = cellById(naver!, "amount");
    expect(amountCell.getAttribute("data-group-cell")).toBe("aggregate");
    expect(amountCell.textContent).toBe("합계: 500");
    // 쿠팡: 100 + 300
    expect(cellById(coupang!, "amount").textContent).toBe("합계: 400");
    // quantity 는 enableAgg 가 없어도 aggregates 에 있으면 그린다
    expect(cellById(coupang!, "quantity").textContent).toBe("합계: 3");
    // active(boolean) — count_true 만 ("참 개수", boolean 전용 라벨)
    expect(cellById(coupang!, "active").textContent).toBe("참 개수: 1");

    // 칩 클릭 → 메뉴 → 평균 (행 펼치기로 번지지 않는다)
    const chip = cellById(coupang!, "amount").querySelector("[data-agg-fn]") as HTMLElement;
    act(() => { fireEvent.click(chip); });
    expect(groupRows().length).toBe(2);
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "평균" })); });
    expect(onSelection).toHaveBeenCalledWith("amount", "avg");
    expect(screen.getByTestId("selection").textContent).toBe(JSON.stringify({ amount: "avg" }));
    // 선택은 컬럼 단위라 모든 그룹 행이 평균으로 바뀐다
    const [naver2, coupang2] = groupRows();
    expect(cellById(coupang2!, "amount").textContent).toBe("평균: 200");
    expect(cellById(naver2!, "amount").textContent).toBe("평균: 500");
    expect(groupRows().length).toBe(2);
  });

  it("카테고리형(enum/text) · boolean 컬럼은 그 종류에 걸 수 있는 집계만 보이고, 없으면 빈 셀이다", () => {
    render(
      <Harness
        aggregation={{ status: ["sum", "count_distinct"], channel: ["sum"], active: ["sum", "count_true"] }}
        grouping={["region"]}
      />,
    );
    const [busan] = groupRows();
    const statusCell = cellById(busan!, "status");
    expect(statusCell.textContent).toBe("고유: 1");
    // 함수가 하나뿐이라 메뉴가 없다
    expect(statusCell.querySelector("[aria-haspopup]")).toBeNull();
    // boolean 의 sum 은 버리고 count_true 만
    const activeCell = cellById(busan!, "active");
    expect(activeCell.textContent).toBe("참 개수: 0");
    expect(activeCell.querySelector("[aria-haspopup]")).toBeNull();
    // channel 은 글자 열에 뜻이 없는 sum 만 있다 → 빈 셀
    const channelCell = cellById(busan!, "channel");
    expect(channelCell.getAttribute("data-group-cell")).toBe("aggregate");
    expect(channelCell.textContent).toBe("");
  });

  it("meta.aggRender 가 있으면 칩보다 우선하고 { value, columnId, allAggregates } 를 받는다", () => {
    const aggRender = vi.fn(({ value, columnId, allAggregates }: { value: unknown; columnId: string; allAggregates: Record<string, Record<string, unknown>> }) =>
      `${columnId}=${String(value)}/${String(allAggregates.quantity?.sum)}`);
    const columns = baseColumns();
    const amount = columns.find((column) => column.id === "amount" || (column as { accessorKey?: string }).accessorKey === "amount")!;
    amount.meta = { ...amount.meta, aggRender };
    render(<Harness columns={columns} grouping={["channel"]} aggregation={{ amount: ["sum"], quantity: ["sum"] }} />);
    const [, coupang] = groupRows();
    expect(cellById(coupang!, "amount").textContent).toBe("amount=400/3");
    expect(cellById(coupang!, "amount").querySelector("[data-agg-fn]")).toBeNull();
    expect(aggRender).toHaveBeenCalled();
    expect(aggRender.mock.calls[0]![0]).toMatchObject({ columnId: "amount" });
  });

  it("표시 전용 컬럼은 빈 셀, remove 모드는 첫 데이터 컬럼이 그룹값을 맡고, inline 은 옛 방식(colSpan) 이다", () => {
    const columns = withDisplayColumns(baseColumns(), { selection: true, rowNumber: true });
    const { unmount } = render(<Harness columns={columns} grouping={["channel"]} mode="remove" />);
    const [naver] = groupRows();
    const cells = cellsOf(naver!);
    // 그룹값 셀이 맨 왼쪽부터 선택·번호 칸까지 걸친다 — channel 은 빠지고 region 이 그룹값을 맡는다
    expect(cells[0]!.getAttribute("data-group-cell")).toBe("value");
    expect(cells[0]!.getAttribute("colspan")).toBe("3");
    expect(cellById(naver!, "region").getAttribute("data-group-cell")).toBe("value");
    expect(cellById(naver!, "region").textContent).toContain("네이버");
    expect(cellById(naver!, "channel")).toBeNull();
    unmount();

    render(<Harness layout="inline" grouping={["channel"]} aggregation={{ amount: ["sum"] }} />);
    const [inlineRow] = groupRows();
    const only = cellsOf(inlineRow!);
    expect(only.length).toBe(1);
    expect(only[0]!.getAttribute("colspan")).toBe("6");
    // 열 이름은 필드 키(amount)가 아니라 머리글이다
    expect(only[0]!.textContent).toContain("금액 합 500");
  });
});

describe("집계 셀 — 후보와 렌더러가 어긋나지 않는다", () => {
  it("카테고리 컬럼의 count 는 그려진다 (팝오버가 '개수' 를 내놓으므로)", () => {
    render(<Harness aggregation={{ status: ["count", "count_distinct"] }} />);
    const coupang = groupRows()[0]!;
    const cell = cellById(coupang, "status");
    // 개수·고유 둘 다 살아 칩을 눌러 바꿀 수 있다
    expect(cell.textContent).toContain("개수");
    expect(cell.querySelector("[aria-haspopup]")).toBeTruthy();
  });

  it("집계 메뉴가 내놓는 함수는 고르면 모두 그려진다 — 최빈값은 라벨로", () => {
    const status = aggregatableColumns(baseColumns()).find((column) => column.id === "status")!;
    for (const fn of status.keys) {
      const { unmount } = render(<Harness grouping={["channel"]} aggregation={{ status: [fn] }} />);
      expect(cellById(groupRows()[0]!, "status").textContent, fn).not.toBe("");
      unmount();
    }
    render(<Harness grouping={["channel"]} aggregation={{ status: ["mode"] }} />);
    expect(cellById(groupRows()[0]!, "status").textContent).toBe("최빈값: 완료");
  });
});

describe("집계 셀 — 열의 표기를 따르고 가려지지 않는다", () => {
  const formatted = (): TableColumnDefs<Row> => buildColumns<Row>([
    helper.text({ key: "channel", header: "채널" }),
    helper.number({ key: "amount", header: "금액", cell: { format: { currency: "KRW" } } }),
    helper.number({ key: "quantity", header: "수량", cell: { format: { unit: "개" } } }),
  ]);
  const aggregation: AggregationSpec = { amount: ["sum", "count"], quantity: ["avg"] };

  it("칩의 값은 칸과 같은 통화 · 단위로 적고, 개수에는 붙이지 않는다", () => {
    render(<Harness columns={formatted()} grouping={["channel"]} aggregation={aggregation} />);
    const coupang = groupRows()[1]!;
    expect(cellById(coupang, "amount").textContent).toBe("합계: ₩400");
    expect(cellById(coupang, "amount").querySelector("[aria-label='금액 합계: ₩400']")).toBeTruthy();
    expect(cellById(coupang, "quantity").textContent).toBe("평균: 1.5개");
    act(() => { fireEvent.click(cellById(coupang, "amount").querySelector("[data-agg-fn]")!); });
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "개수" })); });
    expect(cellById(groupRows()[1]!, "amount").textContent).toBe("개수: 2");
  });

  it("한 줄 그룹도 같은 표기와 머리글을 쓴다", () => {
    render(<Harness columns={formatted()} grouping={["channel"]} aggregation={aggregation} layout="inline" />);
    expect(groupRows()[1]!.textContent).toContain("금액 합 ₩400금액 개수 2수량 평균 1.5개");
  });

  it("묶은 열이 빠져 첫 열이 그룹 이름을 맡아도 그 열의 집계는 이름 옆에 남는다", () => {
    render(<Harness columns={formatted()} grouping={["channel"]} aggregation={aggregation} mode="remove" />);
    const cell = cellById(groupRows()[1]!, "amount");
    expect(cell.getAttribute("data-group-cell")).toBe("value");
    expect(cell.textContent).toBe("쿠팡(2)합계: ₩400");
  });

  it("그룹 열이 자리를 지키면 그 열 자신의 집계는 그리지 않는다", () => {
    render(<Harness grouping={["status"]} aggregation={{ status: ["count_distinct"] }} />);
    expect(cellById(groupRows()[0]!, "status").textContent).not.toContain("고유");
  });
});
