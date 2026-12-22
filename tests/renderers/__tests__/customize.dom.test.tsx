import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useGrouping, useTableData, useTableSearch, type AggregationSpec, type ContentSource } from "kokotable/engine";
import { contentSource, sortSource } from "kokotable/engine";
import { FilterArea, KokoProvider, Pagination, SearchBar, TableContent, type EmptyStateProps } from "#kit";
import { TableErrorState } from "../../../packages/renderers/core/src/view/content/TableErrorFallback";
import { useKokoTableConfig } from "../../../packages/renderers/core/src/view/config";
import { type ColumnMenuItem } from "kokotable/renderers/core";
import { rows, useScreen, type Row } from "./fixture";
import { renderers } from "../../unit/rendererKits";

const helper = createColumnHelper<Row>();

function Table({ columns, data = rows, ...rest }: {
  columns?: TableColumnDefs<Row>; data?: Row[];
} & Partial<Omit<React.ComponentProps<typeof TableContent<Row>>, "table" | "content" | "sort">>) {
  const { table, data: source, search } = useScreen({ columns, data });
  return <TableContent table={table} content={contentSource(source)} sort={sortSource(search)} {...rest} />;
}

const headerOf = (name: string) => screen.getByRole("columnheader", { name: new RegExp(name) });

describe("KokoTableProvider — 라벨(다국어)", () => {
  it("연산자 라벨과 필터 방식 버튼 문구를 덮어쓴다", () => {
    function Harness() {
      const { search } = useScreen();
      return <FilterArea source={search} />;
    }
    render(
      <KokoProvider
        labels={{ operators: { fuzzy: "Fuzzy", equals: "Equals" }, ui: { changeFilterMode: "Change mode" } }}
      >
        <Harness />
      </KokoProvider>,
    );
    const buttons = screen.getAllByRole("button", { name: "Change mode" });
    act(() => { fireEvent.keyDown(buttons[0]!, { key: "Enter" }); });
    expect(screen.getByRole("menuitem", { name: "Equals" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Fuzzy" })).toBeTruthy();
    // 덮어쓰지 않은 연산자는 기본 한국어 그대로
    expect(screen.getByRole("menuitem", { name: "비어 있음" })).toBeTruthy();
  });

  it("빈 상태·검색 바·에러 UI 문구가 Provider 라벨을 쓴다", () => {
    render(
      <KokoProvider labels={{ ui: { empty: "No data", search: "Search", reset: "Reset", retry: "Retry", loadFailed: "Load failed" } }}>
        <Table data={[]} />
        <SearchBar onSearch={() => {}} onReset={() => {}} />
        <TableErrorState error={new Error("boom")} onRetry={() => {}} />
      </KokoProvider>,
    );
    expect(screen.getByText("No data")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Search" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reset" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.getByText("Load failed")).toBeTruthy();
  });

  it("Provider 가 없으면 기본 한국어다", () => {
    render(<Table data={[]} />);
    expect(screen.getByText("표시할 데이터가 없습니다")).toBeTruthy();
  });
});

describe("KokoTableProvider — 컴포넌트 교체", () => {
  it("EmptyState 를 교체하면 emptyMessage 를 받아 그린다", () => {
    const EmptyState = ({ message }: Pick<EmptyStateProps, "message">) => <div data-testid="empty">custom:{message}</div>;
    render(
      <KokoProvider components={{ EmptyState }} labels={{ ui: { empty: "none" } }}>
        <Table data={[]} />
      </KokoProvider>,
    );
    expect(screen.getByTestId("empty").textContent).toBe("custom:none");
  });

  it("HeaderCell 을 교체하면 모든 헤더가 그것으로 그려진다", () => {
    const HeaderCell = (props: React.ComponentPropsWithRef<"th"> & { "data-column-id"?: string }) => (
      <th {...props} data-testid={`h-${props["data-column-id"]}`}>H:{props["data-column-id"]}</th>
    );
    render(
      <KokoProvider components={{ HeaderCell }}>
        <Table />
      </KokoProvider>,
    );
    expect(screen.getByTestId("h-amount").textContent).toBe("H:amount");
    expect(screen.queryByRole("button", { name: /컬럼 메뉴/ })).toBeNull();
  });
});

describe("KokoTableProvider — 셀·필터 렌더러 우선순위", () => {
  it("cellRenderers[dataType] 이 컬럼 cell 결과를 renderedValue 로 받아 감싼다 (컬럼 cell > provider > 기본)", () => {
    const columns = buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처" }),
      helper.number({ key: "amount", header: "금액" }),
      helper.number({ key: "ref_idx", header: "참조" }).setCell(({ value }) => `#${String(value)}`),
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

  it("placeholder 렌더러는 meta.placeholder 가 있는 빈 값에만 쓰인다", () => {
    const columns = buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처" }),
      helper.text({ key: "memo", header: "메모" }).setCell({ placeholder: "-" }),
    ]);
    render(
      <KokoProvider cellRenderers={[{ id: "placeholder", render: ({ renderedValue }) => <em data-testid="ph">{renderedValue}!</em> }]}>
        <Table columns={columns} />
      </KokoProvider>,
    );
    // memo 가 null 인 행 2개
    expect(screen.getAllByTestId("ph").map((el) => el.textContent)).toEqual(["-!", "-!"]);
  });

  it("filterInputs[variant] 는 컬럼 filter.render 다음, 기본 입력 앞이다", () => {
    const columns = buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처" })
        .setFilter({ render: (field) => <input data-testid="col-render" aria-label={String(field.id)} /> }),
      helper.text({ key: "memo", header: "메모" }),
      helper.number({ key: "amount", header: "금액" }),
    ]);
    function Harness() {
      const cols = useMemo(() => columns, []);
      const search = useTableSearch<Row>({ columns: cols });
      return <FilterArea source={search} />;
    }
    render(
      <KokoProvider filterInputs={{ text: (field) => <input data-testid="prov-text" aria-label={String(field.id)} /> }}>
        <Harness />
      </KokoProvider>,
    );
    expect(screen.getByTestId("col-render").getAttribute("aria-label")).toBe("customer");
    expect(screen.getAllByTestId("prov-text").map((el) => el.getAttribute("aria-label"))).toEqual(["memo"]);
    // 숫자는 provider 에 없으므로 기본 NumberFilterInput (최소/최대 두 칸)
    expect(screen.getByPlaceholderText("최소")).toBeTruthy();
    expect(screen.getByPlaceholderText("최대")).toBeTruthy();
  });
});

describe("헤더 컨텍스트 메뉴 · 항목 추가/제거", () => {
  it("헤더 우클릭으로 컬럼 메뉴가 열리고 항목이 동작한다", () => {
    function Harness() {
      const { table, data, search } = useScreen();
      return (
        <>
          <TableContent table={table} content={contentSource(data)} sort={sortSource(search)} />
          <span data-testid="pinning">{JSON.stringify(table.getState().columnPinning)}</span>
        </>
      );
    }
    render(<Harness />);
    act(() => { fireEvent.contextMenu(headerOf("금액"), { clientX: 120, clientY: 40 }); });
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "왼쪽 고정" })); });
    expect(JSON.parse(screen.getByTestId("pinning").textContent!)).toEqual({ left: ["amount"], right: [] });
  });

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

  it("메뉴도 그룹 바와 같은 판정이다 — 선언 없는 열에는 없고, setGroup(true) 숫자에는 있다", () => {
    const columns = buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처" }),
      helper.number({ key: "amount", header: "금액" }),
      helper.number({ key: "ref_idx", header: "품목" }).setGroup(true),
    ]);
    render(<Table columns={columns} onGroupingChange={() => {}} grouping={[]} />);
    act(() => { fireEvent.contextMenu(headerOf("금액")); });
    expect(screen.queryByRole("menuitem", { name: "그룹 기준에 추가" })).toBeNull();
    act(() => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });
    act(() => { fireEvent.contextMenu(headerOf("품목")); });
    expect(screen.getByRole("menuitem", { name: "그룹 기준에 추가" })).toBeTruthy();
  });

  it("enableColumnMenu=false 면 우클릭도 브라우저 기본 메뉴로 둔다", () => {
    render(<Table enableColumnMenu={false} />);
    const event = fireEvent.contextMenu(headerOf("금액"));
    // preventDefault 되지 않았다 = 우리가 메뉴를 열지 않았다
    expect(event).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("헤더 규칙 — renderHeader · headerCellProps · meta", () => {
  it("renderHeader 가 defaultContent 를 감싼다", () => {
    render(
      <Table
        renderHeader={({ header, defaultContent }) => (
          <>{defaultContent}{header.column.id === "amount" ? " (원)" : ""}</>
        )}
      />,
    );
    expect(headerOf("금액 \\(원\\)")).toBeTruthy();
  });

  it("headerCellProps 가 TableCell 에 얹힌다, meta.headerTooltip 은 툴팁, meta.align 은 셀 정렬", () => {
    const columns = buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처", align: "center" }),
      helper.number({ key: "amount", header: { label: "금액", tooltip: "부가세 제외" } }),
    ]);
    render(<Table columns={columns} headerCellProps={(header) => ({ "data-col": header.column.id } as never)} />);
    const amountHeader = screen.getByText("금액").closest("th")!;
    expect(amountHeader.getAttribute("data-col")).toBe("amount");
    // 툴팁 문구는 열 이름을 덮지 않고 설명으로 읽힌다
    expect(within(amountHeader).getByTitle("부가세 제외")).toBeTruthy();
    // 기본은 표 전체 center(dataType 으로 갈라 놓지 않는다), meta.align 은 그대로
    const amountCell = screen.getByText("5,000").closest("td")!;
    expect(amountCell.className).toContain("text-center");
    const customerCell = screen.getByText("ACME").closest("td")!;
    expect(customerCell.className).toContain("text-center");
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

  it("그룹 행은 기본 항목(이 그룹 펼치기/접기 · N단계까지 펼치기)이 뜬다", () => {
    interface GRow { idx: number; channel: string; region: string; amount: number }
    const h = createColumnHelper<GRow>();
    const cols: TableColumnDefs<GRow> = buildColumns<GRow>([
      h.text({ key: "channel", header: "채널" }),
      h.text({ key: "region", header: "지역" }),
      h.number({ key: "amount", header: "금액" }),
    ]);
    const data: GRow[] = [
      { idx: 1, channel: "A", region: "서울", amount: 1 },
      { idx: 2, channel: "A", region: "부산", amount: 2 },
      { idx: 3, channel: "B", region: "서울", amount: 3 },
    ];
    const expandToDepth = vi.fn();
    function Harness() {
      const columns = useMemo(() => cols, []);
      const aggregation = useMemo<AggregationSpec>(() => ({ amount: ["sum"] }), []);
      const search = useTableSearch<GRow>({ columns, initial: { pagination: { pageIndex: 0, pageSize: 100 } } });
      const source = useTableData<GRow>({ columns, request: search.request, data });
      const table = useDataTable<GRow>({ columns, search, data: source });
      const group = useGrouping<GRow>({ rows: source.rows, columns, grouping: ["channel", "region"], aggregation });
      return (
        <TableContent
          table={table}
          content={contentSource(source)}
          groupItems={group.items}
          grouping={["channel", "region"]}
          onToggleGroup={(node) => group.expand.toggle(node.path)}
          isGroupExpanded={(node) => group.expand.isExpanded(node.path)}
          onExpandGroupToDepth={(depth) => { expandToDepth(depth); group.expand.expandToDepth(depth); }}
        />
      );
    }
    render(<Harness />);
    const groupRow = screen.getByText("A").closest("tr")!;
    act(() => { fireEvent.contextMenu(groupRow); });
    expect(screen.getByRole("menuitem", { name: "1단계까지 펼치기 (지역)" })).toBeTruthy();
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "이 그룹 펼치기" })); });
    expect(screen.getByText("부산")).toBeTruthy();
    act(() => { fireEvent.contextMenu(screen.getByText("A").closest("tr")!); });
    expect(screen.getByRole("menuitem", { name: "이 그룹 접기" })).toBeTruthy();
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "1단계까지 펼치기 (지역)" })); });
    expect(expandToDepth).toHaveBeenCalledWith(1);
  });
});

describe("defaults · 중첩 Provider 병합", () => {
  const loading: ContentSource<Row> = {
    getStatus: () => ({ isLoading: true, isInitialLoading: true, isError: false, isEmpty: false }),
    getRows: () => [],
    refetch: () => {},
  };

  function Loading() {
    const { table } = useScreen();
    return <TableContent table={table} content={loading} />;
  }

  it("skeletonRows 기본값을 Provider 가 정하고, prop 이 있으면 prop 이 이긴다", () => {
    const { unmount } = render(
      <KokoProvider defaults={{ skeletonRows: 2 }}>
        <Loading />
      </KokoProvider>,
    );
    expect(screen.getAllByTestId("skeleton-row").length).toBe(2);
    unmount();
    function Explicit() {
      const { table } = useScreen();
      return <TableContent table={table} content={loading} skeletonRows={3} />;
    }
    render(
      <KokoProvider defaults={{ skeletonRows: 2 }}>
        <Explicit />
      </KokoProvider>,
    );
    expect(screen.getAllByTestId("skeleton-row").length).toBe(3);
  });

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

  it("PaginationArea 의 pageSizeOptions 기본값이 Provider 에서 온다", () => {
    function Wrapped() {
      const { table } = useScreen({ pageSize: 10 });
      return <Pagination source={table} />;
    }
    // 펼치는 방식(mouseDown)은 키트 선택 상자에 맞췄다 — 첫 키트의 렌더러로 그린다
    render(
      <KokoProvider renderer={renderers[0]!.renderer} defaults={{ pageSizeOptions: [10, 25] }}>
        <Wrapped />
      </KokoProvider>,
    );
    act(() => { fireEvent.mouseDown(screen.getByRole("combobox", { name: "페이지당 행 수" })); });
    const options = screen.getAllByRole("option").map((el) => el.textContent);
    expect(options).toEqual(["10행", "25행"]);
  });

  it("GroupRow 슬롯으로 그룹 행 전체를 바꾼다", () => {
    interface GRow { idx: number; channel: string; amount: number }
    const h = createColumnHelper<GRow>();
    const cols: TableColumnDefs<GRow> = buildColumns<GRow>([
      h.text({ key: "channel", header: "채널" }),
      h.number({ key: "amount", header: "금액" }),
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
