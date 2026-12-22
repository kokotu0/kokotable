// 그룹핑 중 단계 펼치기는 그룹핑 바가 아니라 첫 데이터 컬럼 헤더의 아이콘으로 조작한다
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useGrouping, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource, flattenGroups } from "kokotable/engine";
import { TableContent } from "#kit";
import { withDisplayColumns } from "../../../packages/renderers/core/src/view/columns/displayColumns";

interface Row { idx: number; channel: string; region: string; amount: number }
const h = createColumnHelper<Row>();
const base = buildColumns<Row>([
  h.text({ key: "channel", header: "채널" }),
  h.text({ key: "region", header: "지역" }),
  h.number({ key: "amount", header: "금액" }),
]);
const rows: Row[] = [
  { idx: 1, channel: "A", region: "서울", amount: 1 }, { idx: 2, channel: "A", region: "부산", amount: 2 },
  { idx: 3, channel: "B", region: "서울", amount: 3 },
];

function Harness({ headerCellProps, mode }: { headerCellProps?: (h: unknown) => Record<string, unknown>; mode?: "remove" } = {}) {
  const columns = withDisplayColumns(base, { rowNumber: true });
  const search = useTableSearch<Row>({ columns: base, initial: { grouping: ["channel", "region"] } });
  const data = useTableData<Row>({ columns: base, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns, search, data });
  const group = useGrouping<Row>({ rows: data.rows, columns: base, grouping: ["channel", "region"] });
  return (
    <TableContent table={table} content={contentSource(data)} groupItems={group.items} grouping={["channel", "region"]}
      groupExpand={group.expand} onToggleGroup={(n) => group.expand.toggle(n.path)} isGroupExpanded={(n) => group.expand.isExpanded(n.path)}
      headerCellProps={headerCellProps as never} groupedColumnMode={mode ?? "reorder"} />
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

  it("groupedColumnMode: \"remove\" 여도 아이콘은 그려지는 첫 데이터 헤더(금액)에 붙는다", () => {
    render(<Harness mode="remove" />);
    const headers = screen.getAllByRole("columnheader");
    expect(headers.map((el) => el.textContent?.trim()).some((t) => t?.includes("채널"))).toBe(false);
    const icon = screen.getByRole("button", { name: /1단계까지 펼치기/ });
    expect(headers.find((el) => el.textContent?.includes("금액"))!.contains(icon)).toBe(true);
  });

  it("우클릭 메뉴에 단계별 항목(그룹 컬럼 이름 포함)·모두 펼치기·모두 접기가 있다", () => {
    render(<Harness />);
    fireEvent.contextMenu(screen.getByRole("button", { name: /1단계까지 펼치기/ }));
    expect(screen.getByText("1단계(채널)까지 펼치기")).toBeTruthy();
    expect(screen.getByText("2단계(지역)까지 펼치기")).toBeTruthy();
    expect(screen.getByText("모두 펼치기")).toBeTruthy();
    fireEvent.click(screen.getByText("2단계(지역)까지 펼치기"));
    expect(screen.getByRole("button", { name: "모두 접기" })).toBeTruthy();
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

describe("펼치는 동안 로딩 표시", () => {
  it("pending 항목은 스켈레톤 행으로 그려지고, 그룹 행 아이콘은 스피너다", () => {
    // flattenGroups 는 파일 상단 import
    const node = { groupKey: "channel", groupValue: "A", count: 5, path: [{ key: "channel", value: "A" }], depth: 0, isPending: true };
    const items = flattenGroups([node as never], { expanded: new Set(["channel=A"]) });
    expect(items.map((i) => i.type)).toEqual(["group", "pending"]);
    expect((items[1] as { count: number }).count).toBe(3);
  });
});

describe("그룹 기준 컬럼 헤더 표시", () => {
  it("그룹핑 중인 컬럼(채널·지역) 헤더에만 작은 아이콘이 붙고 단계가 툴팁·aria 에 실린다", () => {
    render(<Harness />);
    const headers = screen.getAllByRole("columnheader");
    const channel = headers.find((el) => el.textContent?.includes("채널"))!;
    const region = headers.find((el) => el.textContent?.includes("지역"))!;
    const amount = headers.find((el) => el.textContent?.includes("금액"))!;
    expect(channel.querySelector("[data-grouped-indicator]")!.getAttribute("data-grouped-indicator")).toBe("1");
    expect(region.querySelector("[data-grouped-indicator]")!.getAttribute("aria-label")).toBe("그룹 기준 2단계");
    expect(amount.querySelector("[data-grouped-indicator]")).toBeNull();
  });
});
