import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { useMemo } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useGrouping, useTableData, useTableSearch, type FlatItem } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { KokoProvider, TableContent } from "#kit";
import { type GroupCountDisplay } from "kokotable/renderers/core";

/**
 * 그룹 줄 건수 `(n)` — 한 건짜리 묶음의 `(1)` 은 정보가 없다(펼치면 바로 그 한 줄).
 * `groupCount` prop > Provider `defaults.groupCount` > `"always"`.
 */

interface Row { idx: number; channel: string; amount: number }

const helper = createColumnHelper<Row>();
const columns: TableColumnDefs<Row> = buildColumns<Row>([
  helper.text({ key: "channel", header: "채널" }).setGroup(true),
  helper.number({ key: "amount", header: "금액" }),
]);

// 쿠팡 2건 · 네이버 1건 — 그룹은 값 순이라 네이버가 먼저
const rows: Row[] = [
  { idx: 1, channel: "쿠팡", amount: 100 },
  { idx: 2, channel: "쿠팡", amount: 200 },
  { idx: 3, channel: "네이버", amount: 300 },
];

function Harness({ groupCount, mapItems }: {
  groupCount?: GroupCountDisplay;
  mapItems?: (items: Array<FlatItem<Row>>) => Array<FlatItem<Row>>;
}) {
  const cols = useMemo(() => columns, []);
  const search = useTableSearch<Row>({ columns: cols, initial: { pagination: { pageIndex: 0, pageSize: 50 }, grouping: ["channel"] } });
  const data = useTableData<Row>({ columns: cols, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns: cols, search, data });
  const group = useGrouping<Row>({ rows: data.rows, columns: cols, grouping: ["channel"] });
  return (
    <TableContent
      table={table}
      content={contentSource(data)}
      groupItems={mapItems ? mapItems(group.items) : group.items}
      onToggleGroup={() => {}}
      isGroupExpanded={() => false}
      groupCount={groupCount}
    />
  );
}

/** 그룹 줄마다 "값 (n)" 의 건수 부분 — 없으면 null */
const counts = () => Array.from(document.querySelectorAll<HTMLTableRowElement>("tbody tr[data-group-depth]"))
  .map((row) => row.textContent?.match(/\((\d+|[^)]*)\)/)?.[1] ?? null);

describe("그룹 줄 건수", () => {
  it("기본은 지금처럼 늘 그린다 — 깨지지 않는다", () => {
    render(<Harness />);
    expect(counts()).toEqual(["1", "2"]);
  });

  it('"multiple" 은 한 건짜리 묶음의 (1) 만 뺀다', () => {
    render(<Harness groupCount="multiple" />);
    expect(counts()).toEqual([null, "2"]);
  });

  it('"never" 는 늘 뺀다', () => {
    render(<Harness groupCount="never" />);
    expect(counts()).toEqual([null, null]);
  });

  it("Provider defaults.groupCount 로 앱 전체에 준다", () => {
    render(<KokoProvider defaults={{ groupCount: "multiple" }}><Harness /></KokoProvider>);
    expect(counts()).toEqual([null, "2"]);
  });

  it("표의 groupCount 가 Provider 기본값을 이긴다", () => {
    render(<KokoProvider defaults={{ groupCount: "multiple" }}><Harness groupCount="always" /></KokoProvider>);
    expect(counts()).toEqual(["1", "2"]);
  });

  it('"multiple" 이어도 아직 모르는 건수(숫자가 아닌 값)는 지금처럼 그린다 — "모름" 을 "한 건" 으로 읽지 않는다', () => {
    const unknownCount = (items: Array<FlatItem<Row>>) => items.map((item) =>
      item.type === "group" ? { ...item, node: { ...item.node, count: undefined as unknown as number } } : item);
    render(<Harness groupCount="multiple" mapItems={unknownCount} />);
    expect(counts()).toEqual([null, null]);
    const groupRows = Array.from(document.querySelectorAll("tbody tr[data-group-depth]"));
    expect(groupRows.map(row => row.querySelector("span.text-xs.whitespace-nowrap.text-muted-foreground")?.textContent)).toEqual(["", ""]);
  });
});
