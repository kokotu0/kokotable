import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo, useState } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useGrouping, useTableData, useTableSearch, type AggregationSpec } from "kokotable/engine";
import { contentSource, sortSource } from "kokotable/engine";
import { TableContent } from "#kit";

interface Row {
  idx: number;
  channel: string;
  region: string;
  amount: number;
  quantity: number;
}

const helper = createColumnHelper<Row>();
const columns: TableColumnDefs<Row> = buildColumns<Row>([
  helper.text({ key: "channel", header: "채널" }),
  helper.text({ key: "region", header: "지역" }),
  helper.number({ key: "amount", header: "금액" }),
  helper.number({ key: "quantity", header: "수량" }),
]);

const CHANNELS = ["쿠팡", "네이버", "자사몰", "오프라인"];
const REGIONS = ["서울", "부산", "대구", "광주"];

const rows: Row[] = Array.from({ length: 120 }, (_, i) => ({
  idx: i + 1,
  channel: CHANNELS[i % 4]!,
  region: REGIONS[i % 3]!,
  amount: (i + 1) * 1000,
  quantity: i % 7,
}));

function Harness() {
  const cols = useMemo(() => columns, []);
  const [grouping] = useState<string[]>(["channel", "region"]);
  const aggregation = useMemo<AggregationSpec>(() => ({ amount: ["sum", "avg"], quantity: ["sum"] }), []);

  const search = useTableSearch<Row>({ columns: cols, initial: { pagination: { pageIndex: 0, pageSize: 100 } } });
  const data = useTableData<Row>({ columns: cols, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns: cols, search, data });
  const group = useGrouping<Row>({ rows: data.rows, columns: cols, grouping, aggregation });

  return (
    <TableContent
      table={table}
      content={contentSource(data)}
      sort={sortSource(search)}
      groupItems={group.items}
      onToggleGroup={(node) => group.expand.toggle(node.path)}
      isGroupExpanded={(node) => group.expand.isExpanded(node.path)}
    />
  );
}

describe("그룹 펼치기 — 회귀", () => {
  it("최상위 그룹을 펼쳐도 멈추지 않는다", () => {
    render(<Harness />);
    const buttons = screen.getAllByRole("button", { name: "이 그룹 펼치기" });
    expect(buttons.length).toBe(4);
    act(() => { fireEvent.click(buttons[0]!); });
    // 2단계 그룹이므로 펼치면 하위 그룹이 나온다
    expect(screen.getAllByRole("button", { name: "이 그룹 펼치기" }).length).toBeGreaterThan(4);
  }, 15000);

  it("펼친 그룹 아래에는 그 그룹의 행만 나온다", () => {
    render(<Harness />);
    // 채널 오름차순이라 첫 그룹은 "네이버" (rows 원본 순서는 쿠팡부터다)
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "이 그룹 펼치기" })[0]!); });
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "이 그룹 펼치기" })[1]!); });
    const cells = screen.getAllByRole("cell").map((cell) => cell.textContent);
    // 말단 행의 채널 셀은 전부 "네이버" 여야 한다
    expect(cells.filter((text) => CHANNELS.includes(text ?? "")).every((text) => text === "네이버")).toBe(true);
  }, 15000);

  it("말단까지 펼쳐도 멈추지 않는다", () => {
    render(<Harness />);
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "이 그룹 펼치기" })[0]!); });
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "이 그룹 펼치기" })[1]!); });
    expect(screen.getAllByRole("row").length).toBeGreaterThan(5);
  }, 15000);
});

// 그룹값 옆에 그 그룹의 부가 정보를 그릴 자리가 없었다
describe("그룹값 렌더 훅", () => {
  function Harness({ withHook }: { withHook?: boolean } = {}) {
    const cols = useMemo(() => columns, []);
    const search = useTableSearch<Row>({ columns: cols, initial: { pagination: { pageIndex: 0, pageSize: 100 } } });
    const data = useTableData<Row>({ columns: cols, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns: cols, search, data });
    const group = useGrouping<Row>({ rows: data.rows, columns: cols, grouping: ["channel"] });
    return (
      <TableContent
        table={table}
        content={contentSource(data)}
        groupItems={group.items}
        grouping={["channel"]}
        isGroupExpanded={(n) => group.expand.isExpanded(n.path)}
        onToggleGroup={(n) => group.expand.toggle(n.path)}
        renderGroupValue={withHook ? ({ label, node, depth }) => (
          <span data-testid="hooked">{label} · 건수 {node.count} · 깊이 {depth}</span>
        ) : undefined}
      />
    );
  }

  it("미지정이면 기본 라벨만 그린다", () => {
    render(<Harness />);
    expect(screen.queryByTestId("hooked")).toBeNull();
    expect(screen.getByText("쿠팡")).toBeTruthy();
  });

  it("주면 기본 라벨을 받아 감쌀 수 있다 — node·depth 도 온다", () => {
    render(<Harness withHook />);
    const texts = screen.getAllByTestId("hooked").map((el) => el.textContent ?? "");
    expect(texts.length).toBeGreaterThan(0);
    // 기본 라벨(채널 값)을 받아 감쌌다
    expect(texts.some((t) => t.includes("쿠팡") || t.includes("네이버"))).toBe(true);
    expect(texts[0]).toMatch(/건수 \d+/);
    expect(texts[0]).toContain("깊이 0");
  });
});
