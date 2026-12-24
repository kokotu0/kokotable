import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useMemo, useState } from "react";
import { defineColumns, type KokoTableInstance, type TableColumnDefs, type TableRequest, type TableResponse } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useGrouping, useTableData, useTableSearch, type AggregationSpec } from "kokotable/engine";
import { contentSource, sortSource } from "kokotable/engine";
import { KokoTable, TableContent, useKokoTable } from "#kit";
import { createFakeServer } from "../../../stories/fakeServer";
import { bundleOf } from "../../../packages/core/src/options/instance";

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

it("위 그룹의 행이 늦게 들어와도 아래 그룹의 행에서 치던 입력이 그대로다", () => {
  const editable = buildColumns<Row>([
    helper.text({ key: "channel", header: "채널", group: true }),
    helper.text({ key: "region", header: "지역" }).setEdit(true),
  ]);
  let toggle!: (index: number) => void;
  function Harness() {
    const search = useTableSearch<Row>({ columns: editable, initial: { pagination: { pageIndex: 0, pageSize: 100 } } });
    const data = useTableData<Row>({ columns: editable, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns: editable, search, data });
    const group = useGrouping<Row>({ rows: data.rows, columns: editable, grouping: ["channel"] });
    toggle = (index) => group.expand.toggle(group.tree[index]!.path);
    return (
      <TableContent
        table={table} content={contentSource(data)} groupItems={group.items} grouping={["channel"]}
        isGroupExpanded={(n) => group.expand.isExpanded(n.path)} editing={{ onCommit: () => {} }}
      />
    );
  }
  const { container } = render(<Harness />);
  act(() => toggle(1));
  const cells = container.querySelectorAll<HTMLElement>('tr[data-row-id] [data-column-id="region"]');
  fireEvent.doubleClick(cells[cells.length - 1]!);
  const input = screen.getByRole("textbox") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "치던 글" } });
  act(() => toggle(0));
  expect(container.querySelectorAll("tr[data-row-id]").length).toBeGreaterThan(cells.length);
  expect(screen.getByRole("textbox")).toBe(input);
  expect(input.value).toBe("치던 글");
});

it("한 기록이 두 그룹에 들어도(태그로 묶기) 그룹마다 제 줄을 그린다", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  type Tagged = { id: number; name: string; tag: string };
  const tagged = defineColumns<Tagged>([{ type: "text", key: "tag", header: "태그", group: true }, { type: "text", key: "name", header: "이름" }]);
  const getRows = async (request: TableRequest): Promise<TableResponse<Tagged>> => {
    const tag = request.groupExpansion?.path[0]?.value as string | undefined;
    if (tag === undefined) {
      return { data: [], meta: { total_count: 2 }, groups: { nodes: ["가", "나"].map((value) => ({ group_key: "tag", group_value: value, count: 2, aggregates: {} })) } };
    }
    return { data: [{ id: 1, name: "겹침", tag }, { id: tag === "가" ? 2 : 3, name: `홀로${tag}`, tag }], meta: { total_count: 2 } };
  };
  let table!: KokoTableInstance<Tagged>;
  function App() {
    table = useKokoTable<Tagged>({ getRows, columns: tagged, initial: { groupBy: ["tag"], expand: 1 } });
    return <KokoTable table={table} />;
  }
  const { container } = render(<App />);
  // 처음 펼치기가 끝나기 전에 접으면 표가 그 그룹을 다시 편다 — 네 줄이 보인 뒤에도 한 박자 남아 있을 수 있다
  await waitFor(() => {
    expect(container.querySelectorAll("tr[data-row-id]")).toHaveLength(4);
    expect(bundleOf(table).grouping!.expand.isLoading).toBe(false);
  });
  const names = () => Array.from(container.querySelectorAll('tr[data-row-id] [data-column-id="name"]'), (cell) => cell.textContent);
  const toggle = () => act(() => {
    const { items, expand } = bundleOf(table).grouping!;
    const first = items.find((item) => item.type === "group");
    if (first?.type === "group") expand.toggle(first.node.path);
  });
  toggle();
  expect(names()).toEqual(["겹침", "홀로나"]);
  toggle();
  expect(names()).toEqual(["겹침", "홀로가", "겹침", "홀로나"]);
  expect(error.mock.calls.filter(([text]) => String(text).includes("same key"))).toEqual([]);
  error.mockRestore();
});

it("Storybook 의 가짜 서버도 빈 값 그룹과 글자 \"null\" 그룹을 펼치면 제 행만 준다", async () => {
  type Team = { idx: number; team: string | null };
  const blanks: Team[] = [{ idx: 1, team: null }, { idx: 2, team: "" }, { idx: 3, team: "null" }];
  const server = createFakeServer<Team>(blanks, [{ id: "team", accessorKey: "team", header: "팀" }], { latency: 0 });
  const open = async (value: string | null) => {
    const request = { grouping: ["team"], groupExpansion: { path: [{ key: "team", value }], offset: 0, limit: 10 } };
    return (await server(request, { signal: new AbortController().signal })).data!.map((row) => row.idx);
  };
  expect(await open(null)).toEqual([1, 2]);
  expect(await open("null")).toEqual([3]);
});

it("값에 / 가 든 그룹과 두 단계 그룹이 같은 React 열쇠를 쓰지 않는다", () => {
  const slashed: Row[] = [
    { idx: 1, channel: "식품/음료", region: "차", amount: 1, quantity: 1 },
    { idx: 2, channel: "식품", region: "음료", amount: 1, quantity: 1 },
  ];
  const grouping = ["channel", "region"];
  function Harness() {
    const search = useTableSearch<Row>({ columns });
    const data = useTableData<Row>({ columns, request: search.request, data: slashed });
    const table = useDataTable<Row>({ columns, search, data });
    const group = useGrouping<Row>({ rows: data.rows, columns, grouping, initialExpandDepth: 1 });
    return <TableContent table={table} content={contentSource(data)} groupItems={group.items} grouping={grouping} />;
  }
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  render(<Harness />);
  const messages = error.mock.calls.map((call) => String(call[0]));
  error.mockRestore();
  expect(messages.filter((message) => message.includes("same key"))).toEqual([]);
});
