// 헤더·본문·그룹 집계 셀의 정렬이 한 규칙을 따른다 — 기본은 표 전체 center, 컬럼 meta.align 우선, 표 옵션으로 바꿀 수 있다
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useGrouping, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { TableContent } from "#kit";
import { KokoProvider } from "#kit";
import { resolveCellAlign } from "kokotable/renderers/core";
import type { CellAlign } from "kokotable/renderers/core";

interface Row { channel: string; status: string; amount: number; active: boolean }
const h = createColumnHelper<Row>();
const columns = buildColumns<Row>([
  h.text({ key: "channel", header: "채널", options: [{ label: "A", value: "A" }] }),
  h.text({ key: "status", header: "상태", options: [{ label: "완료", value: "완료" }] }).setAgg({ aggregations: ["count_distinct"] }),
  h.number({ key: "amount", header: "금액" }).setAgg({ aggregations: ["sum"] }).setAlign("right"),
  h.boolean({ key: "active", header: "사용" }).setAgg({ aggregations: ["count_true"] }),
]);
const rows: Row[] = [{ channel: "A", status: "완료", amount: 1, active: true }, { channel: "A", status: "대기", amount: 2, active: false }];

function Harness({ cellAlign }: { cellAlign?: CellAlign }) {
  const search = useTableSearch<Row>({ columns, initial: { grouping: ["channel"] } });
  const data = useTableData<Row>({ columns, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns, search, data });
  const group = useGrouping<Row>({ rows: data.rows, columns, grouping: ["channel"], aggregation: { status: ["count_distinct"], amount: ["sum"], active: ["count_true"] } });
  return <TableContent table={table} content={contentSource(data)} groupItems={group.items} grouping={["channel"]} cellAlign={cellAlign} groupedColumnMode="reorder"
    onToggleGroup={(n) => group.expand.toggle(n.path)} isGroupExpanded={(n) => group.expand.isExpanded(n.path)} />;
}

const alignOf = (el: Element) => (el.className.includes("text-right") ? "right" : el.className.includes("text-center") ? "center" : "left");
const headerAlign = (t: string) => alignOf(screen.getAllByRole("columnheader").find((el) => el.textContent?.includes(t))!);
const aggAlign = (id: string) => alignOf(document.querySelector(`[data-group-cell="aggregate"][data-column-id="${id}"]`)!);

describe("셀 정렬 통일", () => {
  it("규칙: 기본 center, meta.align 우선, 표 옵션(fallback)으로 바꾼다 — dataType 은 보지 않는다", () => {
    expect(resolveCellAlign(columns[0])).toBe("center");
    expect(resolveCellAlign(columns[2])).toBe("right");
    expect(resolveCellAlign(columns[3])).toBe("center");
    expect(resolveCellAlign(columns[0], "left")).toBe("left");
    expect(resolveCellAlign(columns[2], "left")).toBe("right");
  });

  it("기본은 전부 center 이고, 헤더·집계 셀이 같은 정렬이다 (setAlign 한 금액만 right)", () => {
    render(<Harness />);
    expect(headerAlign("상태")).toBe("center"); expect(aggAlign("status")).toBe("center");
    expect(headerAlign("사용")).toBe("center"); expect(aggAlign("active")).toBe("center");
    expect(headerAlign("금액")).toBe("right"); expect(aggAlign("amount")).toBe("right");
  });

  it("표 옵션 cellAlign / Provider defaults.cellAlign 으로 표 전체를 바꿀 수 있다", () => {
    const first = render(<Harness cellAlign="left" />);
    expect(headerAlign("상태")).toBe("left"); expect(aggAlign("status")).toBe("left");
    first.unmount();
    render(<KokoProvider defaults={{ cellAlign: "right" }}><Harness /></KokoProvider>);
    expect(headerAlign("상태")).toBe("right"); expect(aggAlign("status")).toBe("right");
  });
});
