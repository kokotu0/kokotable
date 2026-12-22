import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useGrouping, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { TableContent } from "#kit";
import { ROW_ACTIONS_COLUMN_ID, ROW_NUMBER_COLUMN_ID, ROW_SELECT_COLUMN_ID, arrangeGroupedColumns, type GroupedColumnMode } from "kokotable/renderers/core";

interface Row {
  idx: number;
  channel: string;
  region: string;
  amount: number;
}

const helper = createColumnHelper<Row>();
const columns: TableColumnDefs<Row> = buildColumns<Row>([
  helper.text({ key: "channel", header: "채널" }),
  helper.text({ key: "region", header: "지역" }),
  helper.number({ key: "amount", header: "금액" }),
]);

const rows: Row[] = [
  { idx: 1, channel: "쿠팡", region: "서울", amount: 100 },
  { idx: 2, channel: "쿠팡", region: "부산", amount: 200 },
  { idx: 3, channel: "네이버", region: "서울", amount: 300 },
];

function Harness({ mode, grouping = ["region"], pinLeft }: { mode: GroupedColumnMode | undefined; grouping?: string[]; pinLeft?: string[] }) {
  const cols = useMemo(() => columns, []);
  const search = useTableSearch<Row>({ columns: cols, initial: { pagination: { pageIndex: 0, pageSize: 50 }, grouping } });
  const data = useTableData<Row>({ columns: cols, request: search.request, data: rows });
  const table = useDataTable<Row>({
    columns: cols, search, data,
    tableOptions: pinLeft ? { enableColumnPinning: true, initialState: { columnPinning: { left: pinLeft } } } : undefined,
  });
  const group = useGrouping<Row>({ rows: data.rows, columns: cols, grouping: search.params.grouping ?? [] });
  return (
    <TableContent
      table={table}
      content={contentSource(data)}
      groupItems={group.items}
      onToggleGroup={(node) => group.expand.toggle(node.path)}
      isGroupExpanded={(node) => group.expand.isExpanded(node.path)}
      groupedColumnMode={mode}
    />
  );
}

const headerTexts = () => screen.getAllByRole("columnheader").map((th) => th.textContent?.trim());
const firstLeafCellIds = () => {
  const leaf = document.querySelector("tbody tr[data-row-id]")!;
  return Array.from(leaf.querySelectorAll("td")).map((td) => td.getAttribute("data-column-id"));
};

describe("groupedColumnMode — 그룹 컬럼 배치", () => {
  it("기본은 remove — 그룹 컬럼이 헤더에서 빠진다", () => {
    render(<Harness mode={undefined} />);
    expect(headerTexts()).toEqual(["채널", "금액"]);
  });

  it("reorder: 그룹 컬럼이 헤더·본문에서 맨 앞으로 온다 (TanStack 순서는 그대로)", () => {
    render(<Harness mode="reorder" />);
    expect(headerTexts()).toEqual(["지역", "채널", "금액"]);
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "이 그룹 펼치기" })[0]!); });
    expect(firstLeafCellIds()).toEqual(["region", "channel", "amount"]);
    // 그룹 행도 컬럼별 셀 — 그룹값은 그룹 컬럼(region) 셀에, 나머지는 집계 자리
    const groupRow = document.querySelector("tbody tr[data-group-depth]")!;
    const groupCells = Array.from(groupRow.querySelectorAll("td"));
    expect(groupCells.length).toBe(3);
    expect(groupCells.map((td) => td.getAttribute("data-column-id"))).toEqual(["region", "channel", "amount"]);
    expect(groupCells[0]!.getAttribute("data-group-cell")).toBe("value");
  });

  it("remove: 그룹 컬럼이 헤더·본문에서 빠지고 colSpan 도 줄어든다", () => {
    render(<Harness mode="remove" />);
    expect(headerTexts()).toEqual(["채널", "금액"]);
    // 그룹 컬럼이 빠졌으므로 첫 데이터 컬럼(channel) 셀이 그룹값을 맡는다
    const groupCells = Array.from(document.querySelector("tbody tr[data-group-depth]")!.querySelectorAll("td"));
    expect(groupCells.length).toBe(2);
    expect(groupCells[0]!.getAttribute("data-column-id")).toBe("channel");
    expect(groupCells[0]!.getAttribute("data-group-cell")).toBe("value");
    expect(groupCells[0]!.textContent).toContain("부산");
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "이 그룹 펼치기" })[0]!); });
    expect(firstLeafCellIds()).toEqual(["channel", "amount"]);
  });

  it("false: 선언 순서 그대로", () => {
    render(<Harness mode={false} />);
    expect(headerTexts()).toEqual(["채널", "지역", "금액"]);
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "이 그룹 펼치기" })[0]!); });
    expect(firstLeafCellIds()).toEqual(["channel", "region", "amount"]);
  });

  it("reorder 는 왼쪽 고정 컬럼 다음에 놓고, 다단 그룹은 grouping 순서를 따른다", () => {
    render(<Harness mode="reorder" grouping={["amount", "region"]} pinLeft={["channel"]} />);
    expect(headerTexts()).toEqual(["채널", "금액", "지역"]);
  });

  it("arrangeGroupedColumns 순수 함수", () => {
    const col = (id: string, pinned: false | "left" | "right" = false) => ({ id, getIsPinned: () => pinned });
    const list = [col("sel", "left"), col("a"), col("g1"), col("b"), col("g2"), col("act", "right")];
    expect(arrangeGroupedColumns(list, ["g2", "g1"], "reorder").map((c) => c.id)).toEqual(["sel", "g2", "g1", "a", "b", "act"]);
    expect(arrangeGroupedColumns(list, ["g2", "g1"], "remove").map((c) => c.id)).toEqual(["sel", "a", "b", "act"]);
    expect(arrangeGroupedColumns(list, ["g2"], false)).toBe(list);
    expect(arrangeGroupedColumns(list, [], "reorder")).toBe(list);
  });
});

// 그룹 열 칸은 잎 행에서 비어 있어, 표시 열은 그룹 컬럼 바로 뒤(행 데이터 바로 앞)에 선다
describe("표시 열은 그룹 컬럼 바로 뒤", () => {
  it("선택 + 그룹핑에서 체크박스가 그룹 열 바로 뒤에 선다", () => {
    const cols = [
      { id: ROW_SELECT_COLUMN_ID, getIsPinned: () => false as const },
      { id: ROW_NUMBER_COLUMN_ID, getIsPinned: () => false as const },
      { id: "status", getIsPinned: () => false as const },
      { id: "region", getIsPinned: () => false as const },
      { id: ROW_ACTIONS_COLUMN_ID, getIsPinned: () => false as const },
    ];
    const out = arrangeGroupedColumns(cols, ["status"], "reorder").map((c) => c.id);
    expect(out).toEqual([
      "status", ROW_SELECT_COLUMN_ID, ROW_NUMBER_COLUMN_ID, "region", ROW_ACTIONS_COLUMN_ID,
    ]);
  });

  it("행 액션은 뒤에 남는다 — 데이터 열 뒤의 표시 열은 뒤다", () => {
    const cols = [
      { id: ROW_NUMBER_COLUMN_ID, getIsPinned: () => false as const },
      { id: "a", getIsPinned: () => false as const },
      { id: "b", getIsPinned: () => false as const },
      { id: ROW_ACTIONS_COLUMN_ID, getIsPinned: () => false as const },
    ];
    const out = arrangeGroupedColumns(cols, ["b"], "reorder").map((c) => c.id);
    expect(out).toEqual(["b", ROW_NUMBER_COLUMN_ID, "a", ROW_ACTIONS_COLUMN_ID]);
  });

  // 그룹 열 칸은 잎 행에서 비어 있으니 #·체크박스는 그룹 열 바로 뒤, 행 데이터 바로 앞에 둔다
  it("#·체크박스는 그룹 열 바로 뒤, 행 작업은 맨 뒤", () => {
    const cols = [
      { id: "ordered_at", getIsPinned: () => false as const },
      { id: "order_no", getIsPinned: () => false as const },
      { id: ROW_SELECT_COLUMN_ID, getIsPinned: () => false as const },
      { id: ROW_NUMBER_COLUMN_ID, getIsPinned: () => false as const },
      { id: ROW_ACTIONS_COLUMN_ID, getIsPinned: () => false as const },
    ];
    expect(arrangeGroupedColumns(cols, ["ordered_at"], "reorder").map((c) => c.id)).toEqual([
      "ordered_at", ROW_SELECT_COLUMN_ID, ROW_NUMBER_COLUMN_ID, "order_no", ROW_ACTIONS_COLUMN_ID,
    ]);
    expect(arrangeGroupedColumns(cols, ["ordered_at"], "remove").map((c) => c.id)).toEqual([
      ROW_SELECT_COLUMN_ID, ROW_NUMBER_COLUMN_ID, "order_no", ROW_ACTIONS_COLUMN_ID,
    ]);
  });

  it("고정 열은 그대로 맨 앞·맨 뒤다 — sticky 오프셋이 TanStack 순서 기준이라 자리를 안 옮긴다", () => {
    const cols = [
      { id: "pinned", getIsPinned: () => "left" as const },
      { id: ROW_SELECT_COLUMN_ID, getIsPinned: () => false as const },
      { id: "a", getIsPinned: () => false as const },
      { id: "b", getIsPinned: () => false as const },
    ];
    const out = arrangeGroupedColumns(cols, ["b"], "reorder").map((c) => c.id);
    expect(out).toEqual(["pinned", "b", ROW_SELECT_COLUMN_ID, "a"]);
  });
});
