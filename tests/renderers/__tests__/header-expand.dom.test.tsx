// 그룹핑 중 단계 펼치기는 그룹핑 바가 아니라 첫 데이터 컬럼 헤더의 아이콘으로 조작한다
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { useDataTable, useGrouping, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { TableContent } from "#kit";
import { withDisplayColumns } from "../../../packages/renderers/core/src/view/columns/displayColumns";

interface Row { idx: number; channel: string; region: string; amount: number }
const base = defineColumns<Row>([
  { type: "text", key: "channel", header: "채널" },
  { type: "text", key: "region", header: "지역" },
  { type: "number", key: "amount", header: "금액" },
]);
const rows: Row[] = [
  { idx: 1, channel: "A", region: "서울", amount: 1 }, { idx: 2, channel: "A", region: "부산", amount: 2 },
  { idx: 3, channel: "B", region: "서울", amount: 3 },
];

function Harness({ headerCellProps }: { headerCellProps?: (h: unknown) => Record<string, unknown> }) {
  const columns = withDisplayColumns(base, { rowNumber: true });
  const search = useTableSearch<Row>({ columns: base, initial: { grouping: ["channel", "region"] } });
  const data = useTableData<Row>({ columns: base, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns, search, data });
  const group = useGrouping<Row>({ rows: data.rows, columns: base, grouping: ["channel", "region"] });
  return (
    <TableContent table={table} content={contentSource(data)} groupItems={group.items} grouping={["channel", "region"]}
      groupExpand={group.expand} onToggleGroup={(n) => group.expand.toggle(n.path)} isGroupExpanded={(n) => group.expand.isExpanded(n.path)}
      headerCellProps={headerCellProps as never} groupedColumnMode="reorder" />
  );
}

describe("헤더 단계 펼치기 아이콘", () => {
  it("첫 데이터 헤더(채널)에만 아이콘이 있고, 클릭마다 한 단계씩 펼치다 끝에서 모두 접는다", () => {
    render(<Harness />);
    const icon = screen.getByRole("button", { name: /1단계까지 펼치기/ });
    const headers = screen.getAllByRole("columnheader");
    expect(headers.find((el) => el.textContent?.includes("채널"))!.contains(icon)).toBe(true);
    expect(headers.find((el) => el.textContent?.includes("금액"))!.querySelector("[data-expand-depth]")).toBeNull();
    fireEvent.click(icon);
    expect(screen.getByRole("button", { name: /2단계까지 펼치기/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /2단계까지 펼치기/ }));
    expect(screen.getByRole("button", { name: "모두 접기" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "모두 접기" }));
    expect(screen.getByRole("button", { name: /1단계까지 펼치기/ })).toBeTruthy();
  });

  it("헤더 안 단계 펼치기 아이콘의 마우스·클릭 이벤트는 헤더(React 핸들러)로 번지지 않는다", () => {
    const onHeaderClick = vi.fn();
    const onHeaderOver = vi.fn();
    render(<Harness headerCellProps={() => ({ onClick: onHeaderClick, onMouseOver: onHeaderOver })} />);
    const icon = screen.getByRole("button", { name: /1단계까지 펼치기/ });
    fireEvent.mouseOver(icon);
    fireEvent.click(icon);
    expect(onHeaderOver).not.toHaveBeenCalled();
    expect(onHeaderClick).not.toHaveBeenCalled();
    // 헤더 라벨 쪽은 여전히 반응한다
    const header = screen.getAllByRole("columnheader").find((el) => el.textContent?.includes("채널"))!;
    fireEvent.mouseOver(header);
    expect(onHeaderOver).toHaveBeenCalledTimes(1);
  });
});

