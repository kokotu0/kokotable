/// <reference types="vite/client" />
// 다크 모드 회귀 — 라이브러리는 컬러 스킴을 안 따라가는 고정 색조(grey.50 · primary.50)나 밝은 화면의 고정 색을 쓰지 않는다.
// 그런 값은 다크에서 흰 띠로 남고, 앱이 primary 를 { main } 만으로 덮으면 라이트에서도 undefined 다.
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo, useState } from "react";
import { ThemeProvider, createTheme } from "@mui/material";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useGrouping, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource, sortSource } from "kokotable/engine";
import { GroupingBar, SelectionBar, TableContent, type TableContentProps, KokoProvider } from "kokotable/table";
import { FilterStatusContent } from "../../../packages/renderers/core/src/view/addons/FilterStatusModal";
import { ROW_NUMBER_COLUMN_ID } from "kokotable/renderers/core";
import { withDisplayColumns } from "../../../packages/renderers/core/src/view/columns/displayColumns";
import { RangeCalendar } from "../../../packages/renderers/core/src/view/filter/inputs/RangeCalendar";
import { muiRenderer } from "kokotable/renderers/mui";
import { palette } from "../../../packages/renderers/mui/src/palette";

/** MUI 테마 + MUI 렌더러 — 표는 렌더러를 받아야 MUI 부품으로 그린다 */
function Mui({ theme, children }: { theme: Parameters<typeof ThemeProvider>[0]["theme"]; children: React.ReactNode }) {
  return <ThemeProvider theme={theme}><KokoProvider renderer={muiRenderer}>{children}</KokoProvider></ThemeProvider>;
}

interface Row { idx: number; channel: string; region: string; amount: number }
const helper = createColumnHelper<Row>();
const columns: TableColumnDefs<Row> = buildColumns<Row>([
  helper.text({ key: "channel", header: "채널" }),
  helper.text({ key: "region", header: "지역" }),
  helper.number({ key: "amount", header: "금액" }),
]);
const rows: Row[] = Array.from({ length: 6 }, (_, i) => ({
  idx: i + 1, channel: ["쿠팡", "네이버"][i % 2]!, region: ["서울", "부산"][i % 2]!, amount: (i + 1) * 1000,
}));

const dark = createTheme({ palette: { mode: "dark" } });
const light = createTheme({ palette: { mode: "light" } });
/** 앱이 primary 를 { main } 만으로 덮은 테마 — MUI 기본 팔레트의 숫자 색조(primary.50 …) 가 없다 */
const minimalPrimary = createTheme({ palette: { mode: "dark", primary: { main: "#7c4dff" } } });

/** 두 행이 선택된 상태의 SelectionSource — 액션바를 펼쳐 놓고 색을 잰다 */
const selectionSource = {
  getSelectedRows: () => rows.slice(0, 2),
  selectAll: () => {},
  deselectAll: () => {},
  isAllSelected: () => false,
  isSomeSelected: () => true,
};

function GroupedTable() {
  const cols = useMemo(() => columns, []);
  const [grouping] = useState<string[]>(["channel"]);
  const search = useTableSearch<Row>({ columns: cols, initial: { pagination: { pageIndex: 0, pageSize: 100 } } });
  const data = useTableData<Row>({ columns: cols, request: search.request, data: rows });
  const table = useDataTable<Row>({ columns: cols, search, data });
  const group = useGrouping<Row>({ rows: data.rows, columns: cols, grouping });
  return (
    <>
      <GroupingBar grouping={grouping} onChange={() => {}} columns={cols} />
      <TableContent
        table={table} content={contentSource(data)} sort={sortSource(search)}
        groupItems={group.items}
        onToggleGroup={(node) => group.expand.toggle(node.path)}
        isGroupExpanded={() => true}
      />
    </>
  );
}

const groupRow = () => document.querySelector('[data-group-cell="value"]')!.closest("tr")!;

describe("색 체계와 선택 상태", () => {
  it.each([light, dark, minimalPrimary])("앱의 글자·경계·선택·호버 색을 사용한다", theme => {
    const colors = palette(theme);
    expect(colors.color).toBe(theme.palette.text.primary);
    expect(colors.borderColor).toBe(theme.palette.divider);
    expect(colors["&:hover"].backgroundColor).toBe(theme.palette.action.hover);
    expect(colors['&[data-state="selected"]'].backgroundColor).toBe(theme.palette.action.selected);
    render(<Mui theme={theme}>
      <GroupedTable />
      <SelectionBar source={selectionSource} />
    </Mui>);
    expect(screen.getByTestId("grouping-bar").classList.contains("bg-primary/5")).toBe(true);
    expect(document.querySelector(".koko-selection-bar")!.classList.contains("bg-primary/5")).toBe(true);
    const row = groupRow();
    // 그룹 단계 색은 앱 테마의 주요 색을 바탕에 섞는다 — 팔레트를 바꾸면 함께 바뀐다
    expect(row.className).toContain("color-mix(in_oklab,var(--koko-group,var(--koko-primary))");
    expect(row.className).toContain("var(--background,var(--color-background))");
    expect(row.className).toContain("hover:bg-");
    expect(row.style.getPropertyValue("--koko-group-tint")).toBe("7%");
  });
  it("색 체계 변수를 켜면 실제 색 대신 MUI의 변수를 사용한다", () => {
    const colors = palette(cssVarsTheme);
    expect(colors.color).toContain("--mui-palette-text-primary");
    expect(colors.borderColor).toContain("--mui-palette-divider");
    expect(colors["&:hover"].backgroundColor).toContain("--mui-palette-action-hover");
    expect(colors['&[data-state="selected"]'].backgroundColor).toContain("--mui-palette-action-selected");
  });
});

const cssVarsTheme = createTheme({
  cssVariables: { colorSchemeSelector: "class" },
  colorSchemes: { light: true, dark: true },
});

const leafColumns: TableColumnDefs<Row> = columns;
/** channel·region 을 '묶음' 으로 묶은 선언 — 묶음 경계선을 긋게 한다 */
const groupedDeclared = [
  { id: "grp", header: "묶음", columns: leafColumns.slice(0, 2) },
  ...leafColumns.slice(2),
] as unknown as TableColumnDefs<Row>;

interface PaintedTableProps {
  pin?: boolean;
  select?: boolean;
  getRowProps?: TableContentProps<Row>["getRowProps"];
}

/** 고정 색이 들던 자리를 한 화면에 — 오류 칸(1행 금액)·묶음 경계선·행 번호·왼쪽 고정 열 */
function PaintedTable({ pin = true, select = false, getRowProps }: PaintedTableProps) {
  const declared = useMemo(
    () => withDisplayColumns(groupedDeclared, { rowNumber: true }) as TableColumnDefs<Row>, [],
  );
  const search = useTableSearch<Row>({ columns: leafColumns, initial: { pagination: { pageIndex: 0, pageSize: 100 } } });
  const data = useTableData<Row>({ columns: leafColumns, request: search.request, data: rows });
  const table = useDataTable<Row>({
    columns: declared, search, data,
    tableOptions: {
      enableRowSelection: true,
      initialState: {
        ...(pin ? { columnPinning: { left: ["channel"] } } : {}),
        ...(select ? { rowSelection: { "0": true } } : {}),
      },
    },
  });
  return (
    <TableContent
      table={table} content={contentSource(data)} groupBoundary
      fieldErrors={{ "0": { amount: { message: "금액 오류" } } }}
      getRowProps={getRowProps}
    />
  );
}

const errorCell = () => document.querySelector('tbody td[aria-invalid="true"]') as HTMLElement;
const pinnedCell = () => document.querySelector('tbody td[data-column-id="channel"]') as HTMLElement;
const rowNumberCell = () => document.querySelector(`tbody td[data-column-id="${ROW_NUMBER_COLUMN_ID}"]`) as HTMLElement;
const headerOf = (label: string) => screen.getByText(label).closest("th") as HTMLElement;
describe("테마에 따라 바뀌는 자리별 색", () => {
  it.each([dark, light, cssVarsTheme])("오류·행 번호·고정 열과 선택 배경은 의미 색으로 지정한다", theme => {
    render(<Mui theme={theme}><PaintedTable select /></Mui>);
    expect(errorCell().classList.contains("bg-destructive/10")).toBe(true);
    expect(rowNumberCell().querySelector("span")!.classList.contains("text-muted-foreground")).toBe(true);
    const cell = pinnedCell();
    expect(cell.style.boxShadow).toContain("var(--border,var(--color-border))");
    expect(cell.classList.contains("bg-background")).toBe(true);
    expect(cell.classList.contains("group-hover/row:bg-muted")).toBe(true);
    expect(cell.classList.contains("group-data-[state=selected]/row:bg-muted")).toBe(true);
    expect(cell.closest("tr")?.dataset.state).toBe("selected");
  });
  it("묶음 경계선은 글자색을 반영한다", () => {
    render(<Mui theme={dark}><PaintedTable pin={false} /></Mui>);
    expect(headerOf("지역").className).toContain("border-r-foreground/25");
  });
  it("필터 상태 창의 수정 행에는 강조 배경을 적용한다", () => {
    function Status() {
      const search = useTableSearch<Row>({ columns: leafColumns });
      return (
        <>
          <button type="button" onClick={() => search.setFilter("channel", "쿠팡")}>편집</button>
          <FilterStatusContent search={search} showImmediate={false} />
        </>
      );
    }
    render(<Mui theme={dark}><Status /></Mui>);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "편집" })); });
    expect(document.querySelector("tr[data-status]")!.classList.contains("bg-amber-500/10")).toBe(true);
  });
  it("기간 달력의 고정 월 머리글에는 팝오버와 같은 바탕을 적용한다", () => {
    const { container } = render(<Mui theme={cssVarsTheme}>
      <RangeCalendar from="2026-03-03" to="2026-03-10" onChange={() => {}} />
    </Mui>);
    fireEvent.click(screen.getByRole("button", { name: "월" }));
    expect(container.querySelector("[data-block] .sticky.bg-popover")).toBeTruthy();
  });
  it("행의 색을 지정해도 고정 칸에 별도의 고정 색을 덮어쓰지 않는다", () => {
    const color = "rgb(180, 50, 70)";
    render(<Mui theme={dark}><PaintedTable select getRowProps={() => ({ style: { backgroundColor: color } })} /></Mui>);
    expect(pinnedCell().closest("tr")?.style.backgroundColor).toBe(color);
    expect(pinnedCell().style.backgroundColor).toBe("");
  });
});

describe("고정 색이 코드에 다시 들어오지 않는다", () => {
  // 색을 만드는 곳(palette.ts)과 알파만 쓰는 마스크는 뺀다
  const ALLOWED = [
    "palette.ts:",
    "backgroundColor: theme.palette.background.paper",
    'maskImage: "linear-gradient(to right, #000',
  ];
  const PATTERNS: Array<[string, RegExp]> = [
    ["rgb()/rgba() 숫자", /rgba?\(\s*\d/],
    ["#hex", /#[0-9a-f]{3,8}\b/i],
    ["숫자 색조(warning.50 …)", /["'](?:primary|secondary|error|warning|info|success|grey)\.(?:50|[1-9]00|A[1-7]00)["']/],
    ["JS 팔레트 직접 읽기", /\b\w+\.palette\.\w+/],
  ];
  // jsdom 의 URL 은 file: 을 모르므로 문자열로 푼다
  // Vite 가 렌더러 소스를 글로 읽어 준다(시험 파일은 뺌) — 키는 이 파일에서 본 경로("../content/pinning.ts")
  const SOURCES = import.meta.glob(["../../../packages/renderers/core/src/view/**/*.tsx", "../../../packages/renderers/mui/src/{primitives.tsx,palette.ts}"], {
    query: "?raw", import: "default", eager: true,
  }) as Record<string, string>;

  it("렌더러 소스에 밝은 화면의 고정 색·숫자 색조·팔레트 직접 읽기가 없다", () => {
    const hits: string[] = [];
    expect(Object.keys(SOURCES).length).toBeGreaterThan(50);
    for (const [key, text] of Object.entries(SOURCES)) {
      const file = key.split("/src/").pop()!;
      text.split("\n").forEach((line, index) => {
        const code = line.trim();
        if (code.startsWith("//") || code.startsWith("*") || code.startsWith("/*")) return;
        const where = `${file}:${index + 1}`;
        for (const [label, pattern] of PATTERNS) {
          if (!pattern.test(code)) continue;
          if (ALLOWED.some((allow) => where.startsWith(allow) || code.includes(allow))) continue;
          hits.push(`${where} (${label}) ${code}`);
        }
      });
    }
    expect(hits).toEqual([]);
  });
});
