import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { type TableColumnDefs } from "kokotable";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { useDataTable, useGrouping, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource, sortSource } from "kokotable/engine";
import { KokoProvider, TableContent } from "#kit";
import { useKokoTableConfig } from "../../../packages/renderers/core/src/view/config";
import { type ColumnMenuItem } from "kokotable/renderers/core";
import { useScreen, type Row } from "./fixture";

function Table({ columns, ...rest }: {
  columns?: TableColumnDefs<Row>;
} & Partial<Omit<React.ComponentProps<typeof TableContent<Row>>, "table" | "content" | "sort">>) {
  const { table, data: source, search } = useScreen({ columns });
  return <TableContent table={table} content={contentSource(source)} sort={sortSource(search)} {...rest} />;
}

const headerOf = (name: string) => screen.getByRole("columnheader", { name: new RegExp(name) });

describe("KokoTableProvider — 셀·필터 렌더러 우선순위", () => {
  it("cellRenderers[dataType] 이 컬럼 cell 결과를 renderedValue 로 받아 감싼다 (컬럼 cell > provider > 기본)", () => {
    const columns = defineColumns<Row>([
      { type: "text", key: "customer", header: "거래처" },
      { type: "number", key: "amount", header: "금액" },
      { type: "number", key: "ref_idx", header: "참조", cell: ({ value }) => `#${String(value)}` },
    ]);
    render(
      <KokoProvider
        cellRenderers={[
          { id: "number", render: ({ renderedValue }) => <span data-testid="num">{renderedValue}원</span> },
          { id: "placeholder", render: () => <em data-testid="ph">empty</em> },
        ]}
      >
        <Table columns={columns} />
      </KokoProvider>,
    );
    const nums = screen.getAllByTestId("num").map((el) => el.textContent);
    // 기본 포맷터(1,000) 와 컬럼 자체 cell(#77) 모두 provider 렌더러 안에 산다
    expect(nums).toContain("1,000원");
    expect(nums).toContain("#77원");
    // 텍스트 컬럼은 건드리지 않는다
    expect(screen.getByText("ACME")).toBeTruthy();
  });
});

describe("헤더 컨텍스트 메뉴 · 항목 추가/제거", () => {
  it("columnMenuItems 로 항목을 추가·제거한다 (버튼·우클릭 모두 같은 항목)", () => {
    const copy = vi.fn();
    const items = (ctx: { column: { id: string }; defaultItems: ColumnMenuItem<Row>[] }) => [
      ...ctx.defaultItems.filter((item) => item.key !== "hide"),
      { key: "divider-x", divider: true },
      { key: "copy", label: "복사", onClick: () => copy(ctx.column.id) },
    ];
    render(<Table columnMenuItems={items} />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "금액 컬럼 메뉴" })); });
    expect(screen.queryByRole("menuitem", { name: "숨기기" })).toBeNull();
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "복사" })); });
    expect(copy).toHaveBeenCalledWith("amount");
  });

  it("onGroupingChange 가 있으면 그룹 기준 추가/제거 항목이 생긴다", () => {
    const onGroupingChange = vi.fn();
    render(<Table onGroupingChange={onGroupingChange} grouping={["channel"]} />);
    act(() => { fireEvent.contextMenu(headerOf("거래처")); });
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "그룹 기준에 추가" })); });
    expect(onGroupingChange).toHaveBeenCalledWith(["channel", "customer"]);
    act(() => { fireEvent.contextMenu(headerOf("채널")); });
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "그룹 기준에서 제거" })); });
    expect(onGroupingChange).toHaveBeenCalledWith([]);
  });

  it("메뉴도 그룹 바와 같은 판정이다 — 선언 없는 열에는 없고, group: true 숫자에는 있다", () => {
    const columns = defineColumns<Row>([
      { type: "text", key: "customer", header: "거래처" },
      { type: "number", key: "amount", header: "금액" },
      { type: "number", key: "ref_idx", header: "품목", group: true },
    ]);
    render(<Table columns={columns} onGroupingChange={() => {}} grouping={[]} />);
    act(() => { fireEvent.contextMenu(headerOf("금액")); });
    expect(screen.queryByRole("menuitem", { name: "그룹 기준에 추가" })).toBeNull();
    act(() => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });
    act(() => { fireEvent.contextMenu(headerOf("품목")); });
    expect(screen.getByRole("menuitem", { name: "그룹 기준에 추가" })).toBeTruthy();
  });
});

describe("행 컨텍스트 메뉴", () => {
  it("rowMenuItems 로 말단 행 우클릭 메뉴를 만든다", () => {
    const copy = vi.fn();
    render(
      <Table rowMenuItems={({ row }) => (row ? [{ key: "copy", label: "행 복사", onClick: () => copy(row.original.customer) }] : [])} />,
    );
    act(() => { fireEvent.contextMenu(screen.getByText("ACME").closest("tr")!); });
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "행 복사" })); });
    expect(copy).toHaveBeenCalledWith("ACME");
  });
});

describe("defaults · 중첩 Provider 병합", () => {
  it("중첩 Provider 는 바깥 설정 위에 병합된다 — 안쪽이 지정하지 않은 항목은 바깥 값", () => {
    function Probe() {
      const { labels, defaults } = useKokoTableConfig();
      return <span data-testid="probe">{labels.ui.empty}|{labels.operators.equals}|{defaults.skeletonRows}|{defaults.pageSizeOptions.join(",")}</span>;
    }
    render(
      <KokoProvider labels={{ ui: { empty: "Outer empty" } }} defaults={{ skeletonRows: 2, pageSizeOptions: [10, 25] }}>
        <KokoProvider labels={{ operators: { equals: "eq" } }} defaults={{ skeletonRows: 7 }}>
          <Probe />
        </KokoProvider>
      </KokoProvider>,
    );
    expect(screen.getByTestId("probe").textContent).toBe("Outer empty|eq|7|10,25");
  });

  it("GroupRow 슬롯으로 그룹 행 전체를 바꾼다", () => {
    interface GRow { idx: number; channel: string; amount: number }
    const cols: TableColumnDefs<GRow> = defineColumns<GRow>([
      { type: "text", key: "channel", header: "채널" },
      { type: "number", key: "amount", header: "금액" },
    ]);
    const data: GRow[] = [{ idx: 1, channel: "A", amount: 1 }, { idx: 2, channel: "B", amount: 2 }];
    function Harness() {
      const columns = useMemo(() => cols, []);
      const [grouping] = useState(["channel"]);
      const search = useTableSearch<GRow>({ columns });
      const source = useTableData<GRow>({ columns, request: search.request, data });
      const table = useDataTable<GRow>({ columns, search, data: source });
      const group = useGrouping<GRow>({ rows: source.rows, columns, grouping, aggregation: { amount: ["sum"] } });
      return (
        <TableContent
          table={table} content={contentSource(source)} groupItems={group.items} grouping={grouping}
          onToggleGroup={(node) => group.expand.toggle(node.path)}
          isGroupExpanded={(node) => group.expand.isExpanded(node.path)}
        />
      );
    }
    const GroupRow = ({ node, columnCount, aggregates }: { node: { groupValue: unknown }; columnCount: number; aggregates: Record<string, Record<string, unknown>> }): ReactNode => (
      <tr data-testid="custom-group"><td colSpan={columnCount}>G={String(node.groupValue)} sum={String(aggregates.amount?.sum)}</td></tr>
    );
    render(
      <KokoProvider components={{ GroupRow: GroupRow as never }}>
        <Harness />
      </KokoProvider>,
    );
    const custom = screen.getAllByTestId("custom-group");
    expect(custom.map((el) => el.textContent)).toEqual(["G=A sum=1", "G=B sum=2"]);
    expect(within(custom[0]!).getByText("G=A sum=1")).toBeTruthy();
  });
});
