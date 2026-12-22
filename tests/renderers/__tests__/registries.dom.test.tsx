import { useMemo } from "react";
import { describe, expect, it } from "vitest";
import { render, renderHook, screen } from "@testing-library/react";
import { defineAggregation, extractExportData, defineExportFormatter, toCsv, extractTableData, type TableColumnDefs } from "@koko-table/core";
import { aggregations, useDataTable, useGrouping, useTableData, useTableExport, useTableSearch, type AggregationSpec } from "kokotable/engine";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { contentSource, formatRowForExport } from "kokotable/engine";
import { KokoProvider, TableContent, defineCellRenderer } from "#kit";
import { AggregateChip } from "../../../packages/renderers/core/src/view/grouping/AggregateChip";
import { AggregationChips } from "../../../packages/renderers/core/src/view/grouping/AggregationChips";
import { EN_LABELS, useAggregations, useExportFormatters } from "kokotable/renderers/core";
import { cellRenderers, renderCellValue, useCellRenderers } from "../../../packages/renderers/core/src/view/content/cellRenderers";
import { helper, makeColumns, rows, useScreen, type Row } from "./fixture";

// ─────────────────────────────────────────────────────────────
// 셀 렌더러
// ─────────────────────────────────────────────────────────────

/** 첫 행의 셀을 `renderCellValue` 로 그린다 — 레지스트리는 prop 이나 Provider(`useCellRenderers`) 에서 */
function Cells({ columns, useProvider = false }: { columns?: TableColumnDefs<Row>; useProvider?: boolean }) {
  const { table } = useScreen({ columns });
  const provided = useCellRenderers();
  const registry = useProvider ? provided : undefined;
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
        <Cells useProvider />
      </KokoProvider>,
    );
    // amount: bar(order 10) 와 money(order 1) 둘 다 참 → order 가 작은 money. dataType 정의(number) 는 뒤로 밀린다
    expect(screen.getByTestId("cell-amount").textContent).toBe("1,000원");
    expect(screen.getAllByTestId("money").map((el) => el.textContent)).toEqual(["1,000원", "77원"]);
    expect(screen.queryByTestId("bar")).toBeNull();
    expect(screen.queryByTestId("num")).toBeNull();
    // ref_idx(IDX) 는 money 결과를 chip 슬롯이 감싼다
    expect(screen.getByTestId("cell-ref_idx").querySelector("span.rounded-full")).toBeTruthy();
    expect(screen.getByTestId("cell-ref_idx").textContent).toBe("77원");
  });

  it("when 정의가 없으면 id === dataType 정의가 잡고, 텍스트 컬럼은 건드리지 않는다", () => {
    const registry = cellRenderers.with({
      add: [defineCellRenderer<Row>({ id: "number", render: ({ renderedValue }) => <i data-testid="num">{renderedValue}</i> })],
    });
    render(<Cells />);
    expect(screen.getByTestId("cell-amount").textContent).toBe("1,000");
    render(
      <KokoProvider cellRenderers={registry}>
        <Cells useProvider />
      </KokoProvider>,
    );
    expect(screen.getAllByTestId("num").map((el) => el.textContent)).toEqual(["1,000", "77"]);
    expect(screen.getAllByTestId("cell-customer").at(-1)!.textContent).toBe("도 담 상사");
  });

  it("컬럼 cell 결과가 renderedValue 로 먼저 들어오고, 빈 값은 placeholder 슬롯이 그린다", () => {
    const columns = buildColumns<Row>([
      helper.number({ key: "amount", header: "금액" }).setCell(({ value }) => `#${String(value)}`),
      helper.text({ key: "memo", header: "메모" }).setCell({ placeholder: "-" }),
    ]);
    const registry = cellRenderers.with({
      add: [
        defineCellRenderer<Row>({ id: "number", render: ({ renderedValue }) => <i data-testid="num">{renderedValue}</i> }),
        defineCellRenderer<Row>({ id: "placeholder", render: ({ renderedValue }) => <s data-testid="ph">{renderedValue}</s> }),
      ],
    });
    render(
      <KokoProvider cellRenderers={registry}>
        <Cells columns={columns} useProvider />
      </KokoProvider>,
    );
    expect(screen.getByTestId("num").textContent).toBe("#1000");
    expect(screen.getByTestId("ph").textContent).toBe("-");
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
  it("AggregationChips 후보에 뜨고 서버 미지원(점선) 으로 표시된다", () => {
    render(
      <KokoProvider aggregations={[p90]}>
        <AggregationChips value={{}} onChange={() => {}} columns={makeColumns()} />
      </KokoProvider>,
    );
    const chip = screen.getByRole("button", { name: "금액 90분위" });
    expect(chip).toBeTruthy();
    // enum 컬럼(채널)에는 안 뜬다
    expect(screen.queryByRole("button", { name: "채널 90분위" })).toBeNull();
    // 전역 레지스트리는 건드리지 않았다
    expect(aggregations.has("p90")).toBe(false);
  });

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

  it("AggregateChip 라벨은 Provider labels → 레지스트리 label → id 순이고 아이콘·색은 기본으로 떨어진다", () => {
    const { rerender } = render(
      <KokoProvider aggregations={[p90]}>
        <AggregateChip aggFn="p90" value={12.345} columnLabel="금액" />
      </KokoProvider>,
    );
    expect(screen.getByLabelText("금액 90분위: 12.35")).toBeTruthy();
    const chip = screen.getByText((_, el) => !!el?.hasAttribute("data-agg-fn") && el.textContent === "90분위: 12.35") as HTMLElement;
    expect(chip.className).toContain("text-foreground");
    // 등록 안 된 id 는 id 그대로
    rerender(<AggregateChip aggFn="p95" value={1} />);
    expect(document.querySelector('[data-agg-fn="p95"]')?.textContent).toBe("p95: 1");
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

describe("export 포맷터 — Provider 문구", () => {
  it("참거짓 열은 Provider labels.ui 의 문구로 내보낸다(칸과 같은 글), Provider 밖은 정의의 '참'·'거짓'", () => {
    interface Paid { paid: boolean; note: string }
    const h = createColumnHelper<Paid>();
    const columns = buildColumns<Paid>([h.boolean({ key: "paid", header: "입금" }), h.text({ key: "note", header: "메모" })]);
    const data = extractExportData({ columns, rows: [{ paid: true, note: "a" }, { paid: false, note: "b" }] });
    const { result } = renderHook(() => useExportFormatters(), {
      wrapper: ({ children }: { children: React.ReactNode }) => <KokoProvider labels={EN_LABELS}>{children}</KokoProvider>,
    });
    expect(data.rows.map((row) => formatRowForExport(row, data, result.current))).toEqual([["True", "a"], ["False", "b"]]);
    expect(toCsv(data, { bom: false, formatters: result.current }).split("\r\n")[1]).toBe('"True","a"');
    expect(data.rows.map((row) => formatRowForExport(row, data))).toEqual([["참", "a"], ["거짓", "b"]]);
  });
});
