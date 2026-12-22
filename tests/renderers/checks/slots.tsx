/**
 * 타입 레벨 검증 — 자리 스타일(`slotProps`) 계약이 컴파일러로 지켜지는지 본다.
 * 런타임 코드가 아니다. dist 에 포함되지 않는다. `npx tsc -p tests/renderers/checks`.
 */
import type { ComponentProps } from "react";
import { FilterArea, Pagination, SearchBar, type PivotTableProps, type KokoProviderProps, type KokoTableSlotProps, type TableContentProps } from "#kit";
import { KOKO_SLOT_CLASSES, KOKO_STATE_CLASSES, slotClassName, type KokoFilterInputDefaults, type KokoTableSlot } from "kokotable/renderers/core";
import { type KokoPivotSlotProps, type KokoTableSlotPropsMap } from "../../../packages/renderers/core/src/view/slots";
import { type KokoTableScreenProps } from "../../../packages/renderers/core/src/view/KokoTable";
import type { VirtualPivotTableProps } from "#kit/virtual";

interface SalesRow { idx: number; customer: string; amount: number | null; channel: string }

type Equal<A, B> = (<X>() => X extends A ? 1 : 2) extends (<X>() => X extends B ? 1 : 2) ? true : false;
const assertTrue = <T extends true>(): T => true as T;

// ─────────────────────────────────────────────────────────────
// 1. 자리 이름은 닫혀 있다 — 목록·props 표·class 표가 같은 이름을 쓴다
// ─────────────────────────────────────────────────────────────

assertTrue<Equal<keyof KokoTableSlotPropsMap, KokoTableSlot>>();
assertTrue<Equal<keyof KokoTableSlotProps, KokoTableSlot>>();
assertTrue<Equal<Exclude<keyof typeof KOKO_SLOT_CLASSES, "totalRow">, KokoTableSlot>>();

const headerClass: "koko-header-cell" = KOKO_SLOT_CLASSES.headerCell;
const filterLabelClass: "koko-filter-label" = slotClassName("filterLabel");
const selectedClass: "koko-selected" = KOKO_STATE_CLASSES.selected;
// @ts-expect-error 없는 자리의 class 는 없다
slotClassName("headerRow");
// @ts-expect-error 상태는 넷뿐이다
void KOKO_STATE_CLASSES.hovered;

// 있는 자리는 받는다 — 표 본체·둘레 모두
const valid: KokoTableSlotProps<SalesRow> = {
  root: { style: { gap: 1 } },
  toolbar: { className: "my-toolbar" },
  globalSearch: { placeholder: "검색" },
  filter: { style: { padding: 8 } },
  filterLabel: { style: { color: "var(--primary)" } },
  filterInput: { variant: "outlined", size: "small" },
  filterPopover: { style: { width: 520 } },
  searchBar: { style: { justifyContent: "flex-end" } },
  groupingBar: { style: { minHeight: 40 } },
  table: { style: { borderColor: "var(--primary)" } },
  headerCell: { style: { backgroundColor: "var(--primary)", color: "var(--primary-foreground)" } },
  row: { style: { backgroundColor: "pink" } },
  cell: { style: { textAlign: "right" } },
  groupRow: { style: { backgroundColor: "var(--accent)" } },
  footerCell: { style: { fontWeight: 700 } },
  detailPanel: { style: { backgroundColor: "var(--muted)" } },
  emptyState: { style: { paddingBlock: 16 } },
  errorState: { style: { paddingBlock: 16 } },
  loadingRow: { style: { paddingBlock: 16 } },
  contextMenu: { style: { minWidth: 240 } },
  columnMenu: { className: "my-column-menu" },
  pagination: { style: { backgroundColor: "var(--muted)", borderRadius: 1 } },
};

// 없는 자리는 받지 않는다
const unknownSlot: KokoTableSlotProps<SalesRow> = {
  // @ts-expect-error 없는 자리 — 상태는 자리가 아니라 class(`"&.koko-selected"`)로 노린다
  rowSelected: { style: { backgroundColor: "pink" } },
};

const unknownHeader: KokoTableSlotProps<SalesRow> = {
  // @ts-expect-error 없는 자리 — 헤더 칸은 `headerCell`
  header: { style: { backgroundColor: "pink" } },
};

// 피벗만의 자리는 표에 없다
const pivotOnly: KokoTableSlotProps<SalesRow> = {
  // @ts-expect-error totalRow 는 피벗 표의 자리
  totalRow: { style: { fontWeight: 700 } },
};

// 표·Provider·따로 그린 부품 모두 같은 닫힌 키를 쓴다
const onScreen: KokoTableScreenProps<SalesRow>["slotProps"] = {
  // @ts-expect-error KokoTableScreen 의 slotProps 도 닫혀 있다
  headRow: {},
};
const onContent: TableContentProps<SalesRow>["slotProps"] = {
  // @ts-expect-error TableContent 의 slotProps 도 닫혀 있다
  bodyCell: {},
};
const onProvider: KokoProviderProps["slotProps"] = {
  // @ts-expect-error Provider 의 slotProps 도 닫혀 있다
  tableRow: {},
};

// 따로 그린 부품은 자기 자리만 받는다
const onFilterArea: ComponentProps<typeof FilterArea>["slotProps"] = {
  filterLabel: { style: { color: "var(--primary)" } },
  filterInput: { variant: "filled" },
  // @ts-expect-error FilterArea 는 표 본체의 자리를 받지 않는다
  row: {},
};
const onPagination: ComponentProps<typeof Pagination>["slotProps"] = {
  pagination: { style: { paddingInline: 8 } },
  // @ts-expect-error Pagination 는 pagination 하나만 받는다
  filter: {},
};
const onSearchBar: ComponentProps<typeof SearchBar>["slotProps"] = {
  searchBar: { className: "my-search-bar" },
};

// ─────────────────────────────────────────────────────────────
// 2. 자리 값의 props 는 그 자리 MUI 요소의 것이다
// ─────────────────────────────────────────────────────────────

const badVariant: KokoTableSlotProps<SalesRow> = {
  // @ts-expect-error TextField 에 없는 모양
  filterInput: { variant: "underlined" },
};

const badSize: KokoTableSlotProps<SalesRow> = {
  // @ts-expect-error 필터 입력 크기는 small · medium
  filterInput: { size: "large" },
};

// ref 는 자리 값으로 받지 않는다 — 가상화가 행을 재는 ref 와 부딪친다
type RowSlotObject = Exclude<NonNullable<KokoTableSlotProps<SalesRow>["row"]>, (...args: never[]) => unknown>;
assertTrue<Equal<"ref" extends keyof RowSlotObject ? true : false, false>>();

// ─────────────────────────────────────────────────────────────
// 3. 함수 꼴 값 — 행·열이 있는 자리만, 그 자리의 ctx 를 행 타입으로 받는다
// ─────────────────────────────────────────────────────────────

const byRowAndColumn: KokoTableSlotProps<SalesRow> = {
  cell: ({ cell, row, column, table }) => {
    const amount: number | null = row.original.amount;
    const value: unknown = cell.getValue();
    const id: string = column.id;
    const count: number = table.getRowModel().rows.length;
    void value; void count;
    return id === "amount" && (amount ?? 0) > 3_000_000 ? { style: { color: "var(--destructive)", fontWeight: 700 } } : {};
  },
  row: ({ row, table }) => ({
    className: row.original.channel === "쿠팡" ? "coupang" : undefined,
    "data-selected": row.getIsSelected() || table.getIsAllRowsSelected(),
  }),
  headerCell: ({ header, column, table }) => ({
    style: { textAlign: column.id === "amount" ? "right" : "center" },
    "data-span": header.colSpan + table.getVisibleLeafColumns().length * 0,
  }),
  footerCell: ({ column }) => ({ style: { fontWeight: column.id === "amount" ? 700 : 400 } }),
  groupRow: ({ node, depth }) => ({
    style: { backgroundColor: depth === 0 ? "var(--accent)" : "var(--muted)" },
    title: String(node.path.length),
  }),
  detailPanel: ({ row }) => ({ style: { backgroundColor: row.original.idx % 2 ? "var(--muted)" : undefined } }),
};

// 행 타입에 없는 필드는 읽을 수 없다
const badField: KokoTableSlotProps<SalesRow> = {
  // @ts-expect-error SalesRow 에 price 는 없다
  cell: ({ row }) => (row.original.price > 0 ? { style: { color: "red" } } : {}),
};

// 다른 자리의 ctx 는 받지 않는다
const rowHasNoColumn: KokoTableSlotProps<SalesRow> = {
  // @ts-expect-error row 자리는 { row, table } — column 이 없다
  row: ({ column }) => ({ className: column.id }),
};

const headerHasNoRow: KokoTableSlotProps<SalesRow> = {
  // @ts-expect-error headerCell 자리는 { header, column, table } — row 가 없다
  headerCell: ({ row }) => ({ className: row.id }),
};

// 행·열이 없는 자리는 객체만 받는다
const noFunctionForTable: KokoTableSlotProps<SalesRow> = {
  // @ts-expect-error table 자리는 함수 꼴을 받지 않는다
  table: () => ({ style: { borderColor: "var(--primary)" } }),
};

const noFunctionForFilterInput: KokoTableSlotProps<SalesRow> = {
  // @ts-expect-error filterInput 자리는 함수 꼴을 받지 않는다
  filterInput: () => ({ variant: "outlined" }),
};

// 함수는 그 자리의 props 를 돌려줘야 한다
const badReturn: KokoTableSlotProps<SalesRow> = {
  // @ts-expect-error className은 문자열만 받는다
  cell: () => ({ className: 4 }),
};

// Provider 는 앱 전체에 걸리므로 행 타입을 먼저 좁힌다 — 함수 꼴 값을 그대로 적을 수 있다
const appWide: KokoProviderProps["slotProps"] = {
  cell: ({ column, row }) => column.id === "amount" && typeof row.original === "object" && row.original !== null && "amount" in row.original && Number(row.original.amount) > 3_000_000
    ? { style: { color: "var(--destructive)", fontWeight: 700 } } : {},
};

// ─────────────────────────────────────────────────────────────
// 4. 피벗 자리 — 넷, 객체만
// ─────────────────────────────────────────────────────────────

const pivot: KokoPivotSlotProps = {
  headerCell: { style: { backgroundColor: "var(--primary)" } },
  row: { className: "pivot-row" },
  cell: { style: { textAlign: "right" } },
  totalRow: { style: { fontWeight: 700 } },
};

const pivotBadSlot: KokoPivotSlotProps = {
  // @ts-expect-error 피벗에는 groupRow 가 없다
  groupRow: {},
};

const pivotNoFunction: KokoPivotSlotProps = {
  // @ts-expect-error 피벗의 줄은 집계 결과라 함수 꼴을 받지 않는다
  cell: () => ({ style: { textAlign: "right" } }),
};

// 피벗 표·가상 피벗 표의 `slotProps` 가 이 타입이다
assertTrue<Equal<PivotTableProps["slotProps"], KokoPivotSlotProps | undefined>>();
assertTrue<Equal<VirtualPivotTableProps["slotProps"], KokoPivotSlotProps | undefined>>();

// Provider `slotProps` 는 피벗에 닿지 않으므로 피벗만의 자리를 받지 않는다
const providerNoTotalRow: KokoProviderProps["slotProps"] = {
  // @ts-expect-error totalRow 는 PivotTable 의 slotProps 로만 준다
  totalRow: { style: { fontWeight: 700 } },
};

// ─────────────────────────────────────────────────────────────
// 5. Provider `defaults.filterInput` — 필터 입력 모양·크기 기본값
// ─────────────────────────────────────────────────────────────

const filterInputDefaults: KokoProviderProps["defaults"] = {
  density: "compact",
  filterInput: { variant: "outlined", size: "small" },
};

// 중첩 Provider 는 준 키만 바꾸므로 한 키만 줄 수 있다
const onlySize: KokoProviderProps["defaults"] = { filterInput: { size: "medium" } };

// 자리 `filterInput` 과 같은 모양·크기 값을 받는다
assertTrue<Equal<KokoFilterInputDefaults["variant"], NonNullable<KokoTableSlotProps["filterInput"]>["variant"]>>();
assertTrue<Equal<NonNullable<KokoFilterInputDefaults["size"]>, "small" | "medium">>();

const badDefaultVariant: KokoProviderProps["defaults"] = {
  // @ts-expect-error TextField 에 없는 모양
  filterInput: { variant: "underlined" },
};

const badDefaultSize: KokoProviderProps["defaults"] = {
  // @ts-expect-error 필터 입력 크기는 small · medium
  filterInput: { size: "large" },
};

const noStyleInDefaults: KokoProviderProps["defaults"] = {
  // @ts-expect-error 기본값은 모양·크기만 — sx 는 자리 slotProps.filterInput 으로
  filterInput: { style: { backgroundColor: "pink" } },
};

void headerClass; void filterLabelClass; void selectedClass; void valid; void unknownSlot; void unknownHeader; void pivotOnly;
void onScreen; void onContent; void onProvider; void onFilterArea; void onPagination; void onSearchBar;
void badVariant; void badSize; void byRowAndColumn; void badField; void rowHasNoColumn; void headerHasNoRow;
void noFunctionForTable; void noFunctionForFilterInput; void badReturn; void appWide;
void pivot; void pivotBadSlot; void pivotNoFunction; void providerNoTotalRow;
void filterInputDefaults; void onlySize; void badDefaultVariant; void badDefaultSize; void noStyleInDefaults;
export {};
