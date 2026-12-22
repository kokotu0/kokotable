// 집계 함수 선택은 상세 설정 뒤(톱니 버튼 팝오버)와 헤더 메뉴 "집계" 항목에만 있다
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { useDataTable, useGrouping, useTableData, useTableSearch, type AggregationSpec } from "kokotable/engine";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { contentSource } from "kokotable/engine";
import { useState } from "react";
import { TableContent } from "#kit";
import { GroupingSettingsButton } from "#kit";

interface Row { idx: number; region: string; amount: number }
const h = createColumnHelper<Row>();
const columns = buildColumns<Row>([
  h.number({ agg: false, cell: { chip: true }, filter: { operators: ["inArray", "equals"], defaultOperator: "inArray" }, key: "idx", header: "참조번호", visibility: { column: "visible" } }),
  h.text({ key: "region", header: "지역", options: [{ label: "서울", value: "서울" }] }),
  h.number({ key: "amount", header: "금액" }).setAgg({ aggregations: ["sum"] }),
]);
const rows: Row[] = [{ idx: 1, region: "서울", amount: 10 }, { idx: 2, region: "부산", amount: 20 }];

function Harness() {
  const [aggregation, setAggregation] = useState<AggregationSpec>({ amount: ["sum"] });
  const search = useTableSearch<Row>({ columns, initial: { grouping: ["region"], aggregation } });
  const data = useTableData<Row>({ columns, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns, search, data });
  const group = useGrouping<Row>({ rows: data.rows, columns, grouping: ["region"], aggregation });
  return (
    <>
      <TableContent table={table} content={contentSource(data)} groupItems={group.items}
        grouping={["region"]} aggregation={aggregation} onAggregationChange={setAggregation}
        onToggleGroup={(n) => group.expand.toggle(n.path)} isGroupExpanded={(n) => group.expand.isExpanded(n.path)} />
      <span data-testid="agg">{JSON.stringify(aggregation)}</span>
    </>
  );
}

describe("집계 설정 위치", () => {
  it("헤더 우클릭 메뉴에 그룹핑 중 집계 가능 컬럼(금액)에만 '집계' 항목이 있고, 함수를 토글하면 aggregation 이 바뀐다", () => {
    render(<Harness />);
    const headers = screen.getAllByRole("columnheader");
    const amount = headers.find((el) => el.textContent?.includes("금액"))!;
    fireEvent.contextMenu(amount);
    expect(screen.getByText(/집계 · 합계 ✓/)).toBeTruthy();
    fireEvent.click(screen.getByText(/집계 · 평균/));
    expect(JSON.parse(screen.getByTestId("agg").textContent!).amount).toContain("avg");
  });

  it("참조번호 헤더 메뉴에는 '집계' 항목이 없다", () => {
    render(<Harness />);
    const idx = screen.getAllByRole("columnheader").find((el) => el.textContent?.includes("참조번호"))!;
    fireEvent.contextMenu(idx);
    expect(screen.queryByText(/집계 · /)).toBeNull();
  });

  it("GroupingSettingsButton 은 톱니 하나만 보이고, 팝오버에 그룹 컬럼 배치·배치 크기·집계 함수가 함께 있다", () => {
    function Probe() {
      const [value, setValue] = useState<AggregationSpec>({});
      return (
        <GroupingSettingsButton value={value} onChange={setValue} columns={columns}
          groupedColumnMode="reorder" onGroupedColumnModeChange={() => {}} batchSize={100} onBatchSizeChange={() => {}} />
      );
    }
    render(<Probe />);
    expect(screen.queryByText("합계")).toBeNull();
    expect(screen.queryByRole("radiogroup", { name: "그룹 컬럼 배치" })).toBeNull();
    fireEvent.click(screen.getByLabelText("그룹 설정"));
    const pop = screen.getByRole("dialog");
    expect(within(pop).getByRole("radiogroup", { name: "그룹 컬럼 배치" })).toBeTruthy();
    expect(within(pop).getByText(/합계/)).toBeTruthy();
    expect(within(pop).getByText("더 보기 배치 크기")).toBeTruthy();
  });

  it("설정 항목이 하나도 없으면(집계 불가·콜백 없음) 톱니를 그리지 않는다", () => {
    render(<GroupingSettingsButton columns={columns} />);
    expect(screen.queryByLabelText("그룹 설정")).toBeNull();
  });
});
