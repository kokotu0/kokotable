import { useMemo } from "react";
import { describe, expect, it } from "vitest";
import { render, renderHook, screen } from "@testing-library/react";
import { defineAggregation, defineExportFormatter, toCsv, extractTableData } from "kokotable";
import { useDataTable, useGrouping, useTableData, useTableExport, useTableSearch, type AggregationSpec } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { KokoProvider, TableContent, defineCellRenderer } from "#kit";
import { useAggregations, useExportFormatters } from "kokotable/renderers/core";
import { cellRenderers, renderCellValue, useCellRenderers } from "../../../packages/renderers/core/src/view/content/cellRenderers";
import { makeColumns, rows, useScreen, type Row } from "./fixture";

// ─────────────────────────────────────────────────────────────
// 셀 렌더러
// ─────────────────────────────────────────────────────────────

/** 첫 행의 셀을 `renderCellValue` 로 그린다 — 레지스트리는 Provider(`useCellRenderers`) 에서 */
function Cells() {
  const { table } = useScreen();
  const registry = useCellRenderers();
  const row = table.getRowModel().rows[0]!;
  return (
    <div>
      {row.getVisibleCells().map((cell) => (
        <span key={cell.id} data-testid={`cell-${cell.column.id}`}>{renderCellValue(cell, { registry })}</span>
      ))}
    </div>
  );
}

describe("셀 렌더러 레지스트리 — 해석 순서", () => {
  it("when 이 참인 정의가 dataType 일치보다 먼저고, order 가 작은 것이 이긴다", () => {
    const registry = cellRenderers.with({
      add: [
        defineCellRenderer<Row>({ id: "number", render: ({ renderedValue }) => <i data-testid="num">{renderedValue}</i> }),
        defineCellRenderer<Row>({
          id: "bar", order: 10, when: ({ columnId }) => columnId === "amount",
          render: ({ value }) => <b data-testid="bar">{String(value)}</b>,
        }),
        defineCellRenderer<Row>({
          id: "money", order: 1, when: ({ meta }) => meta?.dataType === "number" && meta.enableAgg !== true,
          render: ({ renderedValue }) => <em data-testid="money">{renderedValue}원</em>,
        }),
      ],
    });
    render(
      <KokoProvider cellRenderers={registry}>
        <Cells />
      </KokoProvider>,
    );
    // amount: bar(order 10) 와 money(order 1) 둘 다 참 → order 가 작은 money. dataType 정의(number) 는 뒤로 밀린다
    expect(screen.getByTestId("cell-amount").textContent).toBe("1,000원");
    expect(screen.getAllByTestId("money").map((el) => el.textContent)).toEqual(["1,000원", "77원"]);
    expect(screen.queryByTestId("bar")).toBeNull();
    expect(screen.queryByTestId("num")).toBeNull();
    expect(screen.getByTestId("cell-ref_idx").textContent).toBe("77원");
  });
});

// ─────────────────────────────────────────────────────────────
// 집계
// ─────────────────────────────────────────────────────────────

const p90 = defineAggregation({
  id: "p90", label: "90분위", shortLabel: "P90",
  applies: (dataType) => dataType === "number",
  compute: (values) => {
    const nums = values.filter((v): v is number => typeof v === "number").sort((a, b) => a - b);
    return nums.length === 0 ? null : nums[Math.min(nums.length - 1, Math.floor(nums.length * 0.9))];
  },
});

function GroupHarness({ aggregation }: { aggregation: AggregationSpec }) {
  const columns = useMemo(() => makeColumns(), []);
  const search = useTableSearch<Row>({ columns, initial: { pagination: { pageIndex: 0, pageSize: 50 }, grouping: ["channel"] } });
  const data = useTableData<Row>({ columns, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns, search, data });
  const registry = useAggregations();
  const group = useGrouping<Row>({ rows: data.rows, columns, grouping: ["channel"], aggregation, aggregations: registry });
  return (
    <TableContent
      table={table}
      content={contentSource(data)}
      groupItems={group.items}
      onToggleGroup={(node) => group.expand.toggle(node.path)}
      isGroupExpanded={(node) => group.expand.isExpanded(node.path)}
    />
  );
}

const groupRowsEl = () => Array.from(document.querySelectorAll<HTMLTableRowElement>("tbody tr[data-group-depth]"));
const cellById = (row: HTMLTableRowElement, id: string) => row.querySelector(`td[data-column-id="${id}"]`) as HTMLTableCellElement;

describe("집계 레지스트리 — Provider 로 p90 등록", () => {
  it("useGrouping({ aggregations: useAggregations() }) 으로 그룹 헤더 칩에 계산 결과가 뜬다", () => {
    render(
      <KokoProvider aggregations={[p90]}>
        <GroupHarness aggregation={{ amount: ["p90"] }} />
      </KokoProvider>,
    );
    // 채널 오름차순 — 네이버(5000), 쿠팡(1000, null → 1000)
    const [naver, coupang] = groupRowsEl();
    expect(cellById(naver!, "amount").textContent).toBe("90분위: 5,000");
    expect(cellById(coupang!, "amount").textContent).toBe("90분위: 1,000");
  });
});

// ─────────────────────────────────────────────────────────────
// export 포맷터
// ─────────────────────────────────────────────────────────────

const won = defineExportFormatter({
  id: "won",
  when: (column) => column.dataType === "number" && column.id === "amount",
  format: (value) => (value == null ? "" : `${Number(value).toLocaleString("ko-KR")}원`),
});
const dateDots = defineExportFormatter({
  id: "date",
  format: (value) => (typeof value === "string" ? value.replace(/-/g, ".") : String(value ?? "")),
});

describe("export 포맷터 레지스트리 — Provider 로 등록", () => {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <KokoProvider exportFormatters={[won, dateDots]}>{children}</KokoProvider>
  );

  it("useExportFormatters() 를 useTableExport 에 넘기면 CSV 값이 포맷터로 찍힌다", () => {
    const { result } = renderHook(() => {
      const { table } = useScreen();
      const formatters = useExportFormatters();
      return useTableExport(table, {}, { formatters });
    }, { wrapper });
    const lines = result.current.toCsv(undefined, { bom: false }).split("\r\n");
    expect(lines[0]).toBe('"거래처","채널","금액","주문일","메모","참조"');
    expect(lines[1]).toBe('"도 담 상사","쿠팡","1,000원","2025.01.05","","77"');
    // 행 하나만 문자열로 (XLSX 어댑터용)
    expect(result.current.formatRow(rows[2]!, result.current.getData())).toEqual(["무진상사", "쿠팡", "", "2025.02.01", "", "78"]);
  });

  it("toCsv(data, { formatters }) 훅 없이도 같고, 포맷터가 없는 컬럼은 기본 규칙이다", () => {
    const { result } = renderHook(() => {
      const { table } = useScreen();
      return { data: extractTableData(table), formatters: useExportFormatters() };
    }, { wrapper });
    const withProvider = toCsv(result.current.data, { bom: false, formatters: result.current.formatters }).split("\r\n");
    const plain = toCsv(result.current.data, { bom: false }).split("\r\n");
    expect(withProvider[2]).toBe('"ACME","네이버","5,000원","2025.01.31","x",""');
    expect(plain[2]).toBe('"ACME","네이버","5000","2025-01-31","x",""');
  });
});

