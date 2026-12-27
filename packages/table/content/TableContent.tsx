'use client';
import { replaceable } from "../replaceable";
import { Button, TableBody, TableCell, TableFooter, TableHeader, TableRow } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
import { TableSlotsProvider, useTableSlots, resolveSlotValue, type KokoTableSlotProps } from "../kit";
// 표 본문 — 머리(다단) · 행 · 그룹 행 · 바닥 · 상태(0건 · 오류 · 첫 조회) · 상세 패널 · 칸 편집 · 행 메뉴.
// 무엇을 어디에 그릴지(열 순서 · 줄 목록 · 상태 · 편집 · 고정 자리)는 전부 kokotable/renderers/core `useTableBody` 가 정하고
// 여기서는 shadcn 표 부품으로 그리기만 한다. 재조회 · 오류를 제자리에서 그려 표 트리가 다시 만들어지지 않게 한다.
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
  type RefObject,
  type TdHTMLAttributes,
} from "react";
import { flexRender, type Column, type Header, type Row, type RowData, type Table } from "@tanstack/react-table";
import type { AggFnKey, FieldErrors, FlatItem, GroupTreeNode } from "kokotable/engine";
import {
  explicitWidth,
  groupRowState,
  isDisplayColumnId,
  resolveCellAlign,
  resolveTableProps,
  useRenderer,
  useAggregations,
  useColumnResizeGuide,
  useColumnResizeSafety,
  useColumnResizeSpill,
  useKokoHeadlessConfig,
  useRowContextMenu,
  useNarrowPins,
  useStickyHeadOffsets,
  useTableBody,
  type CellContentOptions,
  type CellEditorProps,
  type ColumnDropTarget,
  type ColumnMenuItemsFn,
  type EditingCellRef,
  type GroupRowLayout,
  type GroupCountDisplay,
  type RenderHeaderContext,
  type RowMenuItemsFn,
  type TableScreenContentWiring,
  type UseRowOptions,
  type VirtualColumns,
  type VirtualRows,
  ReachEnd,
} from "kokotable/renderers/core";
import { PartsProvider, useParts, ProgressBar, Spinner, useSlotClass } from "../kit";
import { ChevronDownIcon, RotateCcwIcon } from "../icons";
import { HeaderCell } from "./HeaderCell";
import { EditCell } from "./EditCell";
import { DeleteConfirmDialog, EditFormDialog, RowEditActionsContext, type RowEditActionsValue } from "./EditFormDialog";
import { StepExpandButton } from "../grouping/StepExpandButton";
import { SkeletonCell, TableEmptyState, TableErrorState } from "./TableErrorFallback";
import { PointMenu } from "./menuItems";
import { cellRenderers, useCellRenderers } from "./cellRenderers";
import { ALIGN, UNIT, padding, pinStyle, PadCell, BodyCell, type BodyCellConfig } from "./BodyCell";
import { LeafRow, type LeafRowConfig } from "./LeafRow";
import { GROUP_ROW_BG, groupTint, renderGroupRow } from "../grouping/groupRow";

export type { EditingOptions, VirtualRows, VirtualColumns } from "kokotable/renderers/core";

/** 행 요소에 얹을 속성 — 앱의 처리기가 먼저 불려 기본 동작을 막을 수 있다 */
export type RowProps = HTMLAttributes<HTMLTableRowElement> & Record<`data-${string}`, unknown>;

/** 상세 패널의 행과 칸에 덧붙일 속성. */
export interface DetailPanelProps {
  row?: Omit<RowProps, "children">;
  cell?: Omit<TdHTMLAttributes<HTMLTableCellElement>, "children" | "colSpan"> & Record<`data-${string}`, unknown>;
}

/**
 * 표 본문의 props — `useTableScreen().content` 를 그대로 펼쳐 넣고, 그 위에 그리기 설정을 얹는다.
 * 주지 않은 값은 Provider `defaults` 를 본다.
 */
export interface TableContentProps<T extends RowData> extends Partial<Omit<TableScreenContentWiring<T>, "renderDetailPanel">> {
  /** 그릴 표 — `useKokoTable` 이 준 표 객체를 넘기면 본문 연결(행 상태 · 정렬 · 편집)을 그 표에서 만든다. TanStack 표도 받는다 */
  table: Table<T>;
  // ── 상태 ──
  /** 조건에 맞는 행이 없을 때의 문구. 없으면 `labels.ui.empty`. */
  emptyMessage?: ReactNode;
  /** 행이 없을 때의 자리를 직접 그린다. `emptyMessage` 보다 먼저 쓴다. */
  renderEmpty?: () => ReactNode;
  /** 첫 조회를 기다리는 동안 그릴 빈 줄 수. */
  skeletonRows?: number;
  /** 조회 실패 자리를 직접 그린다. 두 번째 값을 부르면 다시 조회한다. */
  renderError?: (error: Error | undefined, retry: () => void) => ReactNode;
  // ── 크기 · 모양 ──
  /**
   * `density` 를 정하지 않았을 때 셀 여백을 줄일지.
   * @default true
   */
  dense?: boolean;
  /** 표 상자의 최대 높이. 넘치면 안에서 스크롤한다. */
  maxHeight?: number | string;
  /** 바깥 자리의 높이를 채우고 그 안에서 스크롤한다 */
  fillHeight?: boolean;
  /**
   * 표 안에서 스크롤해도 헤더를 위에 붙여 둘지.
   * @default true
   */
  stickyHeader?: boolean;
  /**
   * 열 너비를 `<colgroup>` 으로 정할지. 행이 아주 많을 때 폭 조절이 가벼워진다.
   * @default false
   */
  colgroup?: boolean;
  /**
   * 셀보다 긴 내용을 그대로 둘지(`"visible"`) 자를지(`"hidden"`).
   * @default "visible"
   */
  cellOverflow?: "visible" | "hidden";
  /**
   * 열 너비 손잡이를 헤더에 마우스를 올렸을 때만 보일지, 늘 보일지.
   * @default "hover"
   */
  resizeHandleVisibility?: "hover" | "always";
  /**
   * 공통 헤더로 묶은 열 사이에 세로선을 그을지. CSS 색을 주면 그 색으로 긋는다.
   * @default false
   */
  groupBoundary?: boolean | string;
  /**
   * 다시 조회하는 동안 표를 흐릴지. `"request"` 면 조건이 바뀐 조회에서만 흐린다.
   * @default false
   */
  dimWhileLoading?: boolean | "request";
  // ── 행 ──
  /** 행(`<tr>`)마다 더할 속성. */
  getRowProps?: (row: Row<T>, table: Table<T>) => RowProps | undefined;
  /** 펼친 행 아래에 그릴 내용. 표 옵션 `detail` 을 주면 그것이 들어온다. */
  renderDetailPanel?: UseRowOptions<T>["renderDetailPanel"];
  /** 상세 패널의 행과 셀에 더할 속성. */
  getDetailPanelProps?: (row: Row<T>, table: Table<T>) => DetailPanelProps | undefined;
  /**
   * 상세 패널의 배경 — 키트의 바탕색(`"background.default"` · `"background.paper"`) 또는 CSS 색.
   * @default "background.default"
   */
  detailPanelBackground?: string;
  // ── 편집 (방식 · 확정은 표 옵션 `edit`) ──
  /** `mode: "modal"` 의 편집 창을 직접 그린다. `close` 를 부르면 닫힌다. */
  renderEditDialog?: (row: Row<T>, close: () => void) => ReactNode;
  /** 칸 편집기를 바꿔 끼운다 */
  EditCellComponent?: ComponentType<CellEditorProps<T>>;
  // ── 칸 ──
  /** 셀마다 보일 오류. 표 옵션 `cellErrors` 를 주면 그것이 들어온다. */
  fieldErrors?: FieldErrors;
  /** 링크 셀을 눌렀을 때 — 앱의 라우터로 보낼 때 쓴다. */
  onNavigate?: CellContentOptions<T>["onNavigate"];
  // ── 머리 ──
  /** 헤더 메뉴의 항목을 더하거나 뺀다. */
  columnMenuItems?: ColumnMenuItemsFn<T>;
  /** 헤더 메뉴의 '필터 열기' 를 눌렀을 때. */
  onOpenFilter?: (column: Column<T, unknown>, table: Table<T>) => void;
  /** 헤더 이름 자리를 직접 그린다. */
  renderHeader?: (ctx: RenderHeaderContext<T>) => ReactNode;
  // ── 행 메뉴 ──
  /** 행의 우클릭 메뉴 항목을 더하거나 뺀다. */
  rowMenuItems?: RowMenuItemsFn<T>;
  // ── 그룹 ──
  /** 묶은 열 ID. 없으면 표의 상태를 따른다. */
  grouping?: string[];
  /**
   * 그룹 행의 배치 — 열마다 셀을 나누거나(`"columns"`) 한 셀에 모은다(`"inline"`).
   * @default "columns"
   */
  groupRowLayout?: GroupRowLayout;
  /** 그룹 행의 높이(px). 없으면 내용에 맞춘다. */
  groupRowHeight?: number;
  /**
   * 그룹 이름 옆의 건수 — 늘(`"always"`), 여럿일 때만(`"multiple"`), 없음(`"never"`).
   * @default "always"
   */
  groupCount?: GroupCountDisplay;
  /**
   * 묶은 열의 값을 안쪽 행에도 보일지.
   * @default "show"
   */
  groupedLeafCells?: "show" | "hide";
  /** 그룹 이름 자리를 직접 그린다. */
  renderGroupValue?: (ctx: { node: GroupTreeNode<T>; column: Column<T, unknown> | undefined; label: ReactNode; depth: number }) => ReactNode;
  /** 열마다 보일 집계 함수를 앱이 정한다. 없으면 표가 기억한다. */
  aggregateSelection?: Record<string, AggFnKey>;
  /** 사용자가 그룹 행에서 집계 함수를 바꿨을 때. */
  onAggregateSelectionChange?: (columnId: string, fn: AggFnKey) => void;
  /** 헤더 칸(`<th>`)마다 더할 속성 — 헤더와 표를 받아 돌려준다 */
  headerCellProps?: (header: Header<T, unknown>, table: Table<T>) => import("react").ThHTMLAttributes<HTMLTableCellElement> | undefined;
  /** 표의 자리마다 더할 속성. */
  slotProps?: KokoTableSlotProps<T>;
  /** 스크롤 상자(`koko-table`)에 덧붙일 class */
  className?: string;
}

/** 가상화 판(`VirtualTableContent`)이 넘기는 것 — 스크롤 상자 ref 와 보이는 창 */
export interface TableContentInternalProps<T extends RowData> extends TableContentProps<T> {
  virtual?: VirtualRows;
  virtualColumns?: VirtualColumns;
  containerRef?: Ref<HTMLDivElement>;
  /** 바닥 줄에 얹을 속성 — 피벗의 합계 줄이 자리 class 를 단다 */
  footerRowProps?: RowProps;
}

// ── 본문 ──

/** 표 본문 */
export const TableContent = replaceable("TableContent", function TableContent<T extends RowData>(props: TableContentProps<T>) {
  return <TableContentBase {...props} />;
});

/** 표 본문과 가상 스크롤 본문이 공유하는 행과 셀을 그린다. */
export const TableContentBase = replaceable("TableContentBase", function TableContentBase<T extends RowData>(rawProps: TableContentInternalProps<T>) {
  return <PartsProvider><TableSlotsProvider value={rawProps.slotProps}><Content {...rawProps} /></TableSlotsProvider></PartsProvider>;
});

const defaultCells = { size: "small" as const, cellPx: 1.5, cellPy: 1 };

/** 앱이 편집 창을 그리지 않을 때 넘기는 자리 — 행 두 번 누름이 창을 열게만 하고, 그리기는 기본 편집 창이 한다 */
const defaultEditDialogMarker = () => null;

function Content<T extends RowData>(rawProps: TableContentInternalProps<T>) {
  const config = useKokoHeadlessConfig();
  const slots = useTableSlots<T>();
  const { labels } = config;
  const {
    table, content, sort, onLoadMore, onRetryGroup, renderEmpty, onResetFilters, renderError, groupBoundary = false,
    getRowProps, selectOnRowClick = false, renderDetailPanel, getDetailPanelProps, renderEditDialog, onNavigate, columnMenuItems,
    onGroupingChange, groupExpand, aggregation, onAggregationChange, onOpenFilter, renderHeader, rowMenuItems,
    onExpandGroupToDepth, isGroupExpanded, onToggleGroup, renderGroupValue, grouping: groupingProp, groupRowHeight,
    containerRef, virtual, footerRowProps, fillHeight = false, className, more, EditCellComponent: EditCellProp,
  } = rawProps;
  const body = useTableBody<T>({
    ...resolveTableProps(rawProps, config.defaults),
    // 앱이 창을 그리지 않으면 열 선언으로 만든 기본 편집 창 — 여는 것은 같다
    renderEditDialog: rawProps.renderEditDialog ?? defaultEditDialogMarker,
  });
  const {
    skeletonRows, emptyMessage, detailPanelBackground, stickyHeader, maxHeight, cellOverflow, resizeHandleVisibility, columnResizeSpill,
    enableColumnMenu, enableColumnDrag, cellAlign, groupCount, groupRowLayout,
  } = body.resolved;
  const {
    status, spec: densitySpec, leafColumns, renderedColumns, columnLayout, columnCount, groupingIds, headerGroupCount,
    groupLayout, resizingEnabled, widthsFromColgroup, fieldErrors, pinLayoutKey, blankLeafCells, itemCount, getItem,
    hasFooter, fixedLayout, guiding, expandHeaderId, groupLevelLabels, headerSlots, getRowCells,
  } = body;
  const spec = rawProps.density != null || config.defaults.density != null || rawProps.dense != null
    ? densitySpec : defaultCells;
  const editing = body.editing;
  const [deletingRow, setDeletingRow] = useState<Row<T> | null>(null);
  const rowEditActions = useMemo((): RowEditActionsValue<T> | null => {
    const active = editing.editing;
    if (!active || !editing.rowButtons) return null;
    return {
      buttons: editing.rowButtons, mode: active.mode, canEdit: (row) => active.canEdit?.(row) ?? true,
      isRowEditing: editing.isRowEditing, editingRowId: editing.editingRowId, savingRowId: editing.savingRowId,
      rowErrors: editing.rowErrors, enterRowEdit: editing.enterRowEdit, saveRow: editing.saveRow, cancelRow: editing.cancelRow,
      requestDelete: setDeletingRow,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    editing.editing, editing.rowButtons, editing.editingRowId, editing.savingRowId, editing.rowErrors,
    editing.enterRowEdit, editing.saveRow, editing.cancelRow,
  ]);

  const tableClass = useSlotClass("table");
  const { EmptyState, LoadingFallback, GroupRow, ErrorFallback = TableErrorState } = useParts();
  const TableElement = useRenderer().components.Table ?? "table";
  const footerClass = useSlotClass("footerCell");
  const emptyClass = useSlotClass("emptyState");
  const errorClass = useSlotClass("errorState");
  const loadingClass = useSlotClass("loadingRow");

  const EditCellComponent = (EditCellProp ?? EditCell) as ComponentType<CellEditorProps<T>>;
  const allFlatColumns = table.getAllFlatColumns();
  const cellRegistry = useCellRenderers();
  const aggregationRegistry = useAggregations();
  const cellOptions = useMemo<CellContentOptions<T>>(
    () => ({ onNavigate, registry: cellRegistry, optionLabels: labels.ui }),
    [onNavigate, cellRegistry, labels.ui],
  );

  const rowMenu = useRowContextMenu<T>({ table, rowMenuItems });
  const openRowMenu = rowMenu.openRowMenu;

  // 기본 경계선은 글자색에서 알파로 — 다크 모드에서 사라지지 않게
  const boundaryColor = groupBoundary
    ? (typeof groupBoundary === "string" ? groupBoundary : "color-mix(in oklab, var(--foreground,var(--color-foreground)) 24%, transparent)")
    : null;

  // 고정한 열이 좁은 화면을 다 덮으면 첫 데이터 열만 붙인다 — 값이 같으면 참조를 지켜 칸 메모를 깨지 않는다
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const measuredPins = useNarrowPins(table, scrollRef);
  const pinsKey = measuredPins && [...measuredPins.keys()].join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pins = useMemo(() => measuredPins, [pinsKey]);

  const cellConfig = useMemo<BodyCellConfig<T>>(() => ({
    table, editing, fieldErrors, spec, cellAlign, cellOverflow, widthsFromColgroup, resizingEnabled, EditCellComponent,
    cellOptions, baseRegistry: cellRenderers, pinLayoutKey, pins, boundaryLeaf: body.boundaryLeaf, boundaryColor,
    blankCells: blankLeafCells,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [
    table, editing.editing, editing.commit, editing.pendingCells, editing.commitErrors, editing.draftCells, editing.enterRowEdit, editing.rowButtons, fieldErrors,
    spec, cellAlign, cellOverflow, widthsFromColgroup, resizingEnabled, EditCellComponent, cellOptions, cellRegistry,
    pinLayoutKey, pins, body.boundaryLeaf, boundaryColor, blankLeafCells,
  ]);

  // 열린 칸은 그 행과 칸에만 넘겨 다른 행의 메모를 유지한다.
  const renderRowCells = useCallback((row: Row<T>, rowIndent: number, rowEditing: boolean, active: EditingCellRef | null, rules: string): ReactNode =>
    getRowCells(row, rowIndent).map((slot) => (slot.kind === "pad"
      ? <PadCell key={`pad-${slot.side}`} width={slot.width} />
      : (
        <BodyCell
          key={slot.cell.id} cell={slot.cell} row={row} indent={slot.indent} rowEditing={rowEditing}
          editingCell={active?.columnId === slot.cell.column.id ? active : null}
          selected={row.getIsSelected()} expanded={row.getIsExpanded()} config={cellConfig}
          rules={isDisplayColumnId(slot.cell.column.id) ? rules : undefined}
        />
      ))),
  [getRowCells, cellConfig]);

  const rowConfig = useMemo<LeafRowConfig<T>>(() => ({
    table, editing, selectOnRowClick, getRowProps, renderDetailPanel, columnCount, openRowMenu,
    measureElement: virtual?.measureElement, renderCells: renderRowCells, getDetailPanelProps, detailPanelBackground,
  // 열 정의가 바뀌면(칸 그리기의 새 클로저) 행도 다시 그린다 — 행 메모는 `row` 정체성만 보므로
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [
    table, editing.editing, editing.enterRowEdit, selectOnRowClick, getRowProps, renderDetailPanel, columnCount,
    openRowMenu, virtual?.measureElement, renderRowCells, getDetailPanelProps, detailPanelBackground, allFlatColumns,
  ]);

  // 규칙은 렌더마다 새 함수일 수 있어 답으로 견준다 — 행이 그대로여도 답이 바뀐 행의 체크 · 작업 칸은 다시 그린다
  const ruleColumns = leafColumns.filter((column) => isDisplayColumnId(column.id));
  const rulesOf = (row: Row<T>) => ruleColumns.length === 0 ? "" : [row.getCanSelect(), ...ruleColumns.map((column) =>
    (column.columnDef.meta as { shownActions?: (row: Row<T>) => string } | undefined)?.shownActions?.(row))].join();

  const renderLeafRow = (row: Row<T>, key: string, indent: number, displayIndex: number, virtualIndex?: number) => (
    <LeafRow
      key={key} displayIndex={displayIndex} row={row} indent={indent} virtualIndex={virtualIndex} rowEditing={editing.isRowEditing(row.id)}
      editingCell={editing.editingCell?.rowId === row.id ? editing.editingCell : null}
      selected={row.getIsSelected()} expanded={row.getIsExpanded()} rules={rulesOf(row)} config={rowConfig}
    />
  );

  // ── 그룹 행 ──
  const renderGroup = (item: Extract<FlatItem<T>, { type: "group" }>, virtualIndex?: number) => {
    const group = groupRowState(item, {
      table, groupingIds, renderedColumns, groupCount, groupRowLayout, labels, isGroupExpanded, onToggleGroup,
      onExpandGroupToDepth, renderGroupValue, groupLevels: groupExpand?.levels,
      onContextMenu: (event, ctx) => openRowMenu(event, { table, group: ctx }),
    }, virtualIndex);
    return renderGroupRow({ Custom: GroupRow, group, table, body, virtual, groupRowHeight, aggregationRegistry, pins });
  };

  /**
   * 그룹 아래에 붙는 줄(더 보기 · 불러오는 중 · 실패) — 형제 행과 같은 들여쓰기에 서고, 형제가 그룹 행이면 같은 단계 색을 쓴다.
   * 흰 바탕에 바깥 단계 들여쓰기면 어느 그룹의 줄인지 읽히지 않는다.
   */
  const childRow = (depth: number, siblingGroups: boolean) => ({
    className: cn("border-b", siblingGroups && GROUP_ROW_BG),
    style: siblingGroups ? ({ "--koko-group-tint": groupTint(depth) } as CSSProperties) : undefined,
    cell: { ...padding(spec), paddingTop: 4, paddingBottom: 4, paddingLeft: `calc(var(--koko-cell-px, ${(spec.cellPx ?? 2) * UNIT}px) + ${depth * 2 * UNIT}px)` } as CSSProperties,
  });
  const siblingIsGroup = (index: number, depth: number) => {
    const previous = index > 0 ? getItem(index - 1) : undefined;
    return previous?.kind === "group" && previous.item.depth === depth;
  };

  /** 서버 그룹핑의 하위는 쪽 단위로 온다 — 받은 수 / 전체 수를 함께 보여야 "이게 전부인가" 를 안다 */
  const renderLoadMoreRow = (item: Extract<FlatItem<T>, { type: "loadMore" }>, key: string, index: number, virtualIndex?: number) => {
    const row = childRow(item.depth, siblingIsGroup(index, item.depth));
    return (
      <tr key={key} data-index={virtualIndex} ref={virtual?.measureElement} className={row.className} style={row.style}>
        <td colSpan={columnCount} style={row.cell}>
          <Button variant="ghost" size="sm" className="h-6 gap-1 px-1 text-xs text-primary" disabled={item.isPending} onClick={() => onLoadMore?.(item.path)}>
            {item.isPending ? <Spinner /> : <ChevronDownIcon />}
            {item.isPending ? labels.ui.loading : labels.ui.loadMore(item.loaded, item.total)}
          </Button>
        </td>
      </tr>
    );
  };

  /** 하위 행을 받는 동안 — 줄 하나에 "불러오는 중"만. 해골 줄 여럿을 그렸다 바꾸면 펼칠 때마다 표가 출렁인다 */
  const renderPendingRows = (item: Extract<FlatItem<T>, { type: "pending" }>, key: string, virtualIndex?: number) => {
    const row = childRow(item.depth, false);
    return (
      <tr key={key} data-index={virtualIndex} ref={virtual?.measureElement} data-group-cell="pending" aria-busy="true" className={row.className}>
        <td colSpan={columnCount} style={row.cell}>
          <span className="inline-flex h-6 items-center gap-2 px-1 text-xs text-muted-foreground"><Spinner />{labels.ui.loading}</span>
        </td>
      </tr>
    );
  };

  const renderItem = (index: number, virtualIndex?: number): ReactNode => {
    const entry = getItem(index);
    switch (entry.kind) {
      case "leaf": return renderLeafRow(entry.row, entry.key, entry.depth, index, virtualIndex);
      case "group": return renderGroup(entry.item, virtualIndex);
      case "loadMore": return renderLoadMoreRow(entry.item, entry.key, index, virtualIndex);
      case "pending": return renderPendingRows(entry.item, entry.key, virtualIndex);
      case "failed":
        return (
          <tr key={entry.key} data-index={virtualIndex} ref={virtual?.measureElement} data-group-cell="failed" className="border-b">
            <td colSpan={columnCount} style={{ paddingLeft: UNIT + entry.item.depth * 2 * UNIT }} className="py-1">
              <div role="alert" className="flex items-center gap-2">
                <span className="text-sm text-destructive">{labels.ui.groupLoadFailed}</span>
                {onRetryGroup && (
                  <Button variant="ghost" size="sm" className="h-7 text-destructive" onClick={() => onRetryGroup(entry.item.path)}>
                    <RotateCcwIcon />
                    {labels.ui.retry}
                  </Button>
                )}
              </div>
            </td>
          </tr>
        );
      case "missing":
        // 그룹 트리에는 있는데 행 모델에 없다 — 서버 그룹핑의 rows 를 표에 넘기지 않은 경우라 원인을 보이게 한다
        return (
          <tr key={entry.key} data-index={virtualIndex} ref={virtual?.measureElement} className="border-b">
            <td colSpan={columnCount} style={{ paddingLeft: UNIT + entry.depth * 2 * UNIT }} className="py-1 text-sm text-amber-600 dark:text-amber-400">
              {labels.ui.missingRows}
            </td>
          </tr>
        );
    }
  };

  const renderSkeleton = () => {
    if (LoadingFallback) return <LoadingFallback rows={skeletonRows} columns={renderedColumns} columnCount={columnCount}
      size={rawProps.density === "compact" || rawProps.dense ? "small" : "medium"} />;
    if (skeletonRows <= 0) {
      return (
        <TableRow>
          <TableCell colSpan={columnCount} style={loadingClass.style} className={loadingClass(body.classNames.loadingRow, "py-10 text-center text-muted-foreground")}>
            {labels.ui.loading}
          </TableCell>
        </TableRow>
      );
    }
    return Array.from({ length: skeletonRows }, (_, i) => (
      <TableRow key={`skeleton-${i}`} data-testid="skeleton-row" className="hover:bg-transparent">
        {renderedColumns.map((column) => (
          <TableCell key={column.id} style={{ ...padding(spec), ...loadingClass.style }} className={loadingClass(body.classNames.loadingRow)}>
            <SkeletonCell />
          </TableCell>
        ))}
      </TableRow>
    ));
  };

  const renderBody = (): ReactNode => {
    if (status.view === "error") {
      const retry = () => { void content?.refetch(); };
      return (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={columnCount} style={errorClass.style} className={errorClass(body.classNames.errorState, "whitespace-normal")}>
            {renderError
              ? renderError(status.error, retry)
              : <ErrorFallback compact error={status.error} onRetry={content ? retry : undefined} onResetFilters={onResetFilters} />}
          </TableCell>
        </TableRow>
      );
    }
    if (status.view === "loading") return renderSkeleton();
    if (status.view === "empty") {
      return (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={columnCount} style={emptyClass.style} className={emptyClass(body.classNames.emptyState, "whitespace-normal")}>
            {renderEmpty ? renderEmpty() : EmptyState ? <EmptyState table={table} columnCount={columnCount} message={emptyMessage} /> : <TableEmptyState message={emptyMessage} />}
          </TableCell>
        </TableRow>
      );
    }
    const rowWindow = body.virtualWindow;
    if (rowWindow) {
      return (
        <>
          {rowWindow.before > 0 && (
            <tr aria-hidden="true" data-testid="virtual-pad-top"><td colSpan={columnCount} style={{ padding: 0, border: 0, height: rowWindow.before }} /></tr>
          )}
          {rowWindow.indexes.map((index) => renderItem(index, index))}
          {rowWindow.after > 0 && (
            <tr aria-hidden="true" data-testid="virtual-pad-bottom"><td colSpan={columnCount} style={{ padding: 0, border: 0, height: rowWindow.after }} /></tr>
          )}
        </>
      );
    }
    return <>{Array.from({ length: itemCount }, (_, index) => renderItem(index))}</>;
  };

  // ── 폭 조절 · 끌기 · 다단 머리 ──
  const outerRef = useRef<HTMLDivElement | null>(null);
  const setContainer = useCallback((node: HTMLDivElement | null) => {
    scrollRef.current = node;
    if (typeof containerRef === "function") containerRef(node);
    else if (containerRef) (containerRef as RefObject<HTMLDivElement | null>).current = node;
  }, [containerRef]);
  // 무한 스크롤은 조건이 바뀌면 처음부터 받는다 — 스크롤도 맨 위로(끝에 남아 있으면 곧바로 다음 행까지 받는다)
  const moreKey = more?.key;
  const lastMoreKey = useRef(moreKey);
  useLayoutEffect(() => {
    if (lastMoreKey.current === moreKey) return;
    lastMoreKey.current = moreKey;
    if (moreKey !== undefined && scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [moreKey]);
  // 안내선 모드는 끄는 동안 선 하나만 움직이고 놓을 때 한 번 쓴다 — 그때 넘침(spill)을 함께 걸면 두 번 움직인다
  const guideRef = useRef<HTMLDivElement | null>(null);
  const onHeadMouseDown = useColumnResizeGuide(table, outerRef, guideRef, guiding);
  useColumnResizeSpill(table, scrollRef, resizingEnabled && !guiding ? columnResizeSpill : "none");
  useColumnResizeSafety(table, resizingEnabled && !guiding);

  // 놓을 자리는 표 하나가 공유한다 — 묶음 가장자리에 두 줄을 관통하는 선을 그리려면 칸마다 들 수 없다
  const [dropTarget, setDropTarget] = useState<ColumnDropTarget | null>(null);
  const theadRef = useRef<HTMLTableSectionElement | null>(null);
  const headOffsets = useStickyHeadOffsets(theadRef, headerGroupCount, stickyHeader && headerGroupCount > 1);
  const liftTopOf = (columnId: string) => {
    const at = groupLayout?.liftRow.get(columnId);
    if (at === undefined) return 0;
    return (headOffsets[headerGroupCount - 1] ?? 0) - (headOffsets[at] ?? 0);
  };

  const renderHeaderCell = (header: Header<T, unknown>, depth: number) => (
    <HeaderCell
      key={header.id}
      header={header}
      cellProps={rawProps.headerCellProps?.(header, table)}
      stickyTop={headOffsets[depth] ?? 0}
      leading={groupExpand && header.column.id === expandHeaderId && header.subHeaders.length === 0
        ? <StepExpandButton expand={groupExpand} levelLabels={groupLevelLabels} />
        : undefined}
      sort={sort}
      table={table}
      enableColumnMenu={enableColumnMenu}
      stickyHeader={stickyHeader}
      widthFromColgroup={widthsFromColgroup}
      dropTarget={dropTarget}
      onDropTargetChange={setDropTarget}
      groupHeaderRow={headerGroupCount > 1 && depth < headerGroupCount - 1}
      handleLiftTop={liftTopOf(header.column.id)}
      boundary={groupLayout?.boundaryHeader.has(header.id) ? boundaryColor ?? false : false}
      draggableOrder={enableColumnDrag}
      paddingX={(spec.cellPx ?? 2) * UNIT}
      resizeHandleVisibility={resizeHandleVisibility}
      columnMenuItems={columnMenuItems}
      grouping={groupingProp}
      onGroupingChange={onGroupingChange}
      aggregation={aggregation}
      onAggregationChange={onAggregationChange}
      onOpenFilter={onOpenFilter}
      renderHeader={renderHeader}
      pins={pins}
      cellAlign={cellAlign}
    />
  );

  const renderFooterCell = (header: Header<T, unknown>) => {
    const extra = resolveSlotValue(slots?.footerCell, { header, column: header.column, table });
    return <TableCell
      {...extra}
      key={header.id}
      colSpan={header.colSpan}
      style={{
        ...padding(spec),
        ...(columnLayout ? { width: header.column.getSize(), minWidth: header.column.getSize() } : null),
        ...pinStyle(header.column, 1, pins),
        ...footerClass.style, ...extra?.style,
      }}
      className={footerClass(
        body.classNames.footerCell,
        // 합계도 제 열과 같은 쪽에 맞춘다 — 숫자의 자릿수를 위의 칸과 견줄 수 있게
        ALIGN[resolveCellAlign(header.column.columnDef, cellAlign)], extra?.className,
        header.column.getIsPinned() && "koko-pinned bg-muted",
        "border-t-2 font-semibold whitespace-nowrap text-foreground",
      )}
    >
      {header.isPlaceholder ? null : flexRender(header.column.columnDef.footer, body.footerContext(header))}
    </TableCell>;
  };

  const containerMaxHeight = fillHeight && rawProps.maxHeight === undefined ? undefined : maxHeight;
  const dimmed = status.dimmed;

  return (
    <RowEditActionsContext.Provider value={rowEditActions}>
    <div
      ref={outerRef}
      // 폭 손잡이의 mousedown 을 캡처 단계에서 가로채 React 밖에서 끈다 — 손잡이 자신의 처리기(TanStack)보다 먼저 돌아야 한다
      onMouseDownCapture={guiding ? onHeadMouseDown : undefined}
      className={cn("relative", fillHeight && "flex min-h-0 flex-1 flex-col")}
    >
      {guiding && (
        <div ref={guideRef} aria-hidden="true" data-koko-resize-guide="" style={{ display: "none" }} className="pointer-events-none absolute top-0 bottom-0 z-[5] w-0.5 bg-primary" />
      )}
      {status.refetching && <ProgressBar />}
      <div
        ref={setContainer}
        data-koko-dimmed={dimmed ? "" : undefined}
        data-koko-pins={pins ? (pins.size ? "first" : "none") : undefined}
        style={{ maxHeight: containerMaxHeight, ...tableClass.style }}
        className={tableClass(
          body.classNames.table,
          "relative w-full overflow-auto bg-background",
          "rounded-lg border",
          fillHeight && "min-h-0 flex-[0_1_auto]",
          dimmed && "pointer-events-none opacity-45 grayscale-[0.6] transition-opacity",
          className,
        )}
      >
        <TableElement
          data-slot="table"
          className="w-full caption-bottom text-sm"
          // 고정 레이아웃도 틀을 채운다 — 그려진 열의 폭 합이 더 넓을 때만 그 폭(가로 스크롤). 묶어서 빠진 열은 세지 않는다. 열 가상화는 채움 칸과 맞춰 폭을 못박는다
          style={fixedLayout ? { tableLayout: "fixed", width: columnLayout ? table.getTotalSize() : "100%", minWidth: columnLayout ? table.getTotalSize() : leafColumns.reduce((sum, column) => sum + column.getSize(), 0) } : undefined}
        >
          {columnLayout ? (
            // 열 가상화는 채움 칸과 폭 합을 맞춰야 해 늘 colgroup 으로 폭을 못박는다
            <colgroup>
              {columnLayout.left.map((column) => <col key={column.id} data-column-id={column.id} style={{ width: column.getSize() }} />)}
              {columnLayout.padLeft > 0 && <col key="pad-left" data-pad="left" style={{ width: columnLayout.padLeft }} />}
              {columnLayout.center.map((column) => <col key={column.id} data-column-id={column.id} style={{ width: column.getSize() }} />)}
              {columnLayout.padRight > 0 && <col key="pad-right" data-pad="right" style={{ width: columnLayout.padRight }} />}
              {columnLayout.right.map((column) => <col key={column.id} data-column-id={column.id} style={{ width: column.getSize() }} />)}
            </colgroup>
          ) : widthsFromColgroup ? (
            <colgroup data-testid="koko-colgroup">
              {leafColumns.map((column) => {
                const declared = explicitWidth(column, table);
                return <col key={column.id} data-column-id={column.id} style={declared === undefined ? undefined : { width: declared }} />;
              })}
            </colgroup>
          ) : null}
          <TableHeader ref={theadRef}>
            {table.getHeaderGroups().map((headerGroup, depth) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {headerSlots(headerGroup.headers).map((slot) => (slot.kind === "pad"
                  ? <PadCell key={`pad-${slot.side}`} head width={slot.width} />
                  : renderHeaderCell(slot.header, depth)))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>{renderBody()}</TableBody>
          {more && status.view === "rows" && (
            // 표 폭 전체에 걸친 줄 안에 둔다 — 가로로 스크롤해도 끝이 보이는지 알 수 있다
            <tbody aria-hidden="true"><tr><td colSpan={columnCount} style={{ position: "relative", height: 0, padding: 0, border: 0 }}><ReachEnd more={more} /></td></tr></tbody>
          )}
          {hasFooter && (
            <TableFooter>
              {/* 다단 머리면 바닥도 여러 줄로 온다 — 바닥 내용이 없는 줄은 빈 줄이라 그리지 않는다 */}
              {table.getFooterGroups().filter((group) => group.headers.some((header) => !header.isPlaceholder && header.column.columnDef.footer !== undefined)).map((footerGroup) => (
                <TableRow key={footerGroup.id} {...footerRowProps} className={cn("hover:bg-transparent", footerRowProps?.className)}>
                  {headerSlots(footerGroup.headers).map((slot) => (slot.kind === "pad"
                    ? <PadCell key={`pad-${slot.side}`} width={slot.width} />
                    : renderFooterCell(slot.header)))}
                </TableRow>
              ))}
            </TableFooter>
          )}
        </TableElement>
      </div>
      {editing.modalRow && (renderEditDialog
        ? renderEditDialog(editing.modalRow, editing.closeModal)
        : (
          <EditFormDialog
            key={editing.modalRow.id} table={table} row={editing.modalRow} onClose={editing.closeModal} onCancel={editing.cancelModal}
            onSubmit={(changes) => editing.saveValues(editing.modalRow!, changes)} EditCellComponent={EditCellComponent}
          />
        ))}
      {deletingRow && (
        <DeleteConfirmDialog onConfirm={() => editing.deleteRow(deletingRow)} onClose={() => setDeletingRow(null)} />
      )}
      <PointMenu menu={rowMenu.contextMenu} />
    </div>
    </RowEditActionsContext.Provider>
  );
}
