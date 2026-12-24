/**
 * 묶기·집계의 되살아남 시험 — 서버 그룹을 못 불러왔을 때의 오류 줄, 열 메뉴 '집계' 의 후보,
 * Provider 에만 등록한 집계의 클라이언트 계산, 그룹 들여쓰기가 붙는 칸.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { useMemo, type ReactNode } from "react";
import { defineAggregation, type TableColumnDefs } from "@koko-table/core";
import { aggregations, useDataTable, useGrouping, useTableData, useTableSearch, type FlatItem, type GroupPath } from "kokotable/engine";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { useClientTable } from "../../../packages/core/src/definition/useDefinition";
import { contentSource } from "kokotable/engine";
import { KokoProvider, TableContent } from "#kit";
import { DEFAULT_LABELS, EN_LABELS, defaultColumnMenuItems } from "kokotable/renderers/core";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { useScreen } from "./fixture";

interface Row { idx: number; channel: string; amount: number }

const helper = createColumnHelper<Row>();
const columns: TableColumnDefs<Row> = buildColumns<Row>([
  helper.text({ key: "channel", header: "채널" }).setGroup(true),
  helper.number({ key: "amount", header: "금액" }),
]);
const rows: Row[] = [
  { idx: 1, channel: "쿠팡", amount: 100 },
  { idx: 2, channel: "네이버", amount: 300 },
];

/** 첫 그룹을 펼쳤는데 하위를 받지 못한 모습 — 서버 그룹핑이 내는 평탄 항목을 흉내 낸다 */
function FailedHarness({ onRetryGroup }: { onRetryGroup?: (path: GroupPath) => void }) {
  const cols = useMemo(() => columns, []);
  const search = useTableSearch<Row>({ columns: cols, initial: { pagination: { pageIndex: 0, pageSize: 50 }, grouping: ["channel"] } });
  const data = useTableData<Row>({ columns: cols, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns: cols, search, data });
  const group = useGrouping<Row>({ rows: data.rows, columns: cols, grouping: ["channel"] });
  const items = useMemo((): Array<FlatItem<Row>> => {
    const first = group.items.find((item) => item.type === "group");
    if (!first || first.type !== "group") return [];
    return [first, { type: "failed", path: first.node.path, depth: 1, index: 1, parentIndex: 0 }];
  }, [group.items]);
  return (
    <TableContent
      table={table} content={contentSource(data)} groupItems={items}
      onToggleGroup={() => {}} isGroupExpanded={() => true} onRetryGroup={onRetryGroup}
    />
  );
}

describe("서버 그룹을 못 불러올 때 — 그룹 아래 오류 줄", () => {
  it("오류 문구와 '다시 시도' 가 나오고, 누르면 그 그룹의 경로로 다시 부른다", () => {
    const retry = vi.fn();
    render(<FailedHarness onRetryGroup={retry} />);
    const row = document.querySelector('tr[data-group-cell="failed"]');
    expect(row?.textContent).toContain(DEFAULT_LABELS.ui.groupLoadFailed);
    fireEvent.click(screen.getByRole("button", { name: DEFAULT_LABELS.ui.retry }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(retry.mock.calls[0]![0]).toEqual([{ key: "channel", value: "네이버" }]);
  });

  it("영어 문구 묶음이면 영어", () => {
    render(<KokoProvider labels={EN_LABELS}><FailedHarness onRetryGroup={() => {}} /></KokoProvider>);
    expect(document.querySelector('tr[data-group-cell="failed"]')?.textContent).toContain("Couldn't load this group");
  });
});

describe("열 메뉴 '집계' — 서버 모드·Provider 집계를 따른다", () => {
  const aggregateIds = (mode: "client" | "server", registry?: typeof aggregations) => {
    const { result } = renderHook(() => useScreen());
    const { table } = result.current;
    // 서버 모드 표는 3층에 실린 자료의 mode 로만 다르다
    const shown = Object.assign(Object.create(table), { data: { ...table.data, mode } });
    const column = table.getColumn("amount")!;
    const items = defaultColumnMenuItems(
      { column, table: shown, grouping: ["channel"], aggregation: {}, onAggregationChange: () => {}, aggregations: registry },
      DEFAULT_LABELS,
    );
    return items.map((item) => item.key).filter((key) => key.startsWith("aggregate."));
  };

  it("클라이언트 모드는 중간값·표준편차도 내민다", () => {
    const ids = aggregateIds("client");
    expect(ids).toContain("aggregate.median");
    expect(ids).toContain("aggregate.sum");
  });

  it("서버 모드는 서버가 계산하는 것만 — 중간값·표준편차가 없다", () => {
    const ids = aggregateIds("server");
    expect(ids).toContain("aggregate.sum");
    expect(ids).not.toContain("aggregate.median");
    expect(ids).not.toContain("aggregate.stddev");
  });

  it("Provider 로 등록한 서버 집계가 서버 모드 메뉴에도 나온다", () => {
    const p90 = defineAggregation({
      id: "p90", label: "90%", shortLabel: "p90", applies: (type) => type === "number", compute: () => null, server: true,
    });
    expect(aggregateIds("server", aggregations.with({ add: [p90] }))).toContain("aggregate.p90");
  });
});

describe("Provider 에만 등록한 집계 — 클라이언트 모드 그룹 행에 계산된다", () => {
  it("p90 을 Provider 로만 주어도 그룹 노드에 값이 있다", () => {
    const p90 = defineAggregation({
      id: "p90", label: "90분위", shortLabel: "P90", applies: (type) => type === "number",
      compute: (values) => {
        const nums = values.filter((v): v is number => typeof v === "number").sort((a, b) => a - b);
        return nums.length === 0 ? null : nums[Math.min(nums.length - 1, Math.floor(nums.length * 0.9))]!;
      },
    });
    const definition = tableOptions<Row>({
      key: "doc-found-bugs-provider-agg", columns, data: rows,
      grouping: { enabled: true, initial: ["channel"], aggregation: { amount: ["p90"] } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <KokoProvider aggregations={[p90]}>{children}</KokoProvider>
    );
    const { result } = renderHook(() => useClientTable(definition), { wrapper });
    const groups = result.current.grouping!.items.flatMap((item) => (item.type === "group" ? [item.node] : []));
    expect(groups.map((node) => [node.groupValue, node.aggregates?.amount?.p90])).toEqual([
      ["네이버", 300],
      ["쿠팡", 100],
    ]);
  });
});

describe("그룹 들여쓰기 — 좁은 선택 칸이 아니라 첫 자료 칸에", () => {
  it("선택 칸은 들여 쓰지 않고 그 뒤 첫 자료 칸이 들여 쓴다", () => {
    const definition = tableOptions<Row>({
      key: "doc-found-bugs-indent", columns, data: rows,
      row: { id: (row) => String(row.idx), select: true },
      grouping: { enabled: true, initial: ["channel"], initialExpanded: true },
    });
    function Screen() {
      return <KokoTableScreen bundle={useClientTable(definition)} />;
    }
    render(<Screen />);
    const leaf = document.querySelector<HTMLTableRowElement>('tbody tr[data-row-id="1"]');
    expect(leaf).not.toBeNull();
    const cells = Array.from(leaf!.cells);
    const selectCell = cells.find((cell) => cell.querySelector('input[type="checkbox"]'));
    expect(selectCell).toBeDefined();
    // 깊이 1 → 밀도의 좌우 여백 + 2 단위. 묶은 열의 자리(순서 바꿈)와 상관없이 자료 칸 하나만 들여 쓴다
    const base = selectCell!.style.paddingLeft;
    const indented = cells.filter(cell => cell.style.paddingLeft === `calc(${base} + 16px)`);
    expect(indented).toHaveLength(1);
    expect(indented[0]).not.toBe(selectCell);
    expect(indented[0]!.querySelector('input[type="checkbox"]')).toBeNull();
  });
});
