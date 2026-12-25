'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Cell, Column, Header, Row, RowData, Table } from "@tanstack/react-table";
import type { AggFnKey } from "../../../../core/src/grouping/aggregate";
import { useAppDefaults as useAppTableDefaults } from "../../../../core/src/options/appDefaults";
import type { FieldErrors } from "../../../../core/src/types/data";
import type { ExpandState, FlatItem, GroupPath, GroupTreeNode } from "../../../../core/src/grouping/grouping";
import { pathValueText } from "../../../../core/src/grouping/grouping";
import type { ContentSource } from "../../../../core/src/types/sources";
import type { FooterPage } from "../../../../core/src/grouping/footerTotal";
import type { CellAlign } from "../cellAlign";
import { resolveTableProps, type GroupCountDisplay, type GroupedColumnMode, type GroupRowLayout } from "../config";
import { resolveDensity, type Density, type DensitySpec } from "../density";
import { useStableProps } from "../stableProps";
import { isDisplayColumnId, ROW_EXPAND_COLUMN_ID } from "../columns/displayColumnIds";
import { groupLevelNames } from "./useGroupRow";
import type { KokoTableLabels } from "../labels";
import { useKokoHeadlessConfig } from "../provider";
import { slotClassName } from "../slots";
import { arrangeGroupedColumns, declaredLeafRank } from "./columns";
import { editingOf, useTableEditing, type EditingOptions, type UseTableEditingReturn } from "./useTableEditing";
import { bundleOfInput, type TableInput } from "../tableInput";
import { contentSource } from "../../../../core/src/adapters/sources";
import { recordsOf } from "../../../../core/src/rows/rowModel";
import { virtualWindow, type VirtualColumns, type VirtualRows, type VirtualWindow } from "./virtual";

/** 표 객체를 받았으면 TanStack 표와, 그 표에서 만든 행 상태 · 편집을 깐다 — 넘긴 값이 이긴다 */
function fromInstance<T extends RowData>(options: UseTableBodyOptions<T>): UseTableBodyOptions<T> & { table: Table<T> } {
  const bundle = bundleOfInput(options.table);
  if (!bundle) return options as UseTableBodyOptions<T> & { table: Table<T> };
  return { content: contentSource(bundle.data), editing: editingOf(bundle.definition), ...options, table: bundle.tanstack };
}

/** 빈 집합의 고정 참조 — 셀 묶음이 매 렌더 새로 만들어지지 않게 */
const EMPTY_IDS: ReadonlySet<string> = new Set();

/** `useTableBody` 의 입력 — `TableContent` 의 props 가운데 그리기가 아니라 계산에 닿는 것. 지정하지 않은 값은 Provider `defaults` 를 본다. */
export interface UseTableBodyOptions<T extends RowData> {
  /** 그릴 표 — `useKokoTable` 이 준 표면 행 상태(`content`) · 편집(`editing`)을 그 표에서 만든다. TanStack 표도 받는다. */
  table: TableInput<T>;
  /** 로딩·오류·빈 상태를 읽는 콘텐츠 소스. 미지정이면 TanStack 행 모델을 그린다. */
  content?: ContentSource<T>;
  /** 그룹핑이 켜져 있으면 평탄화된 항목. */
  groupItems?: Array<FlatItem<T>>;
  /** 그룹 노드가 펼쳐졌는지. 미지정이면 접힌 것으로 본다. */
  isGroupExpanded?: (node: GroupTreeNode<T>) => boolean;
  /** 그룹 행을 눌렀을 때 그 노드의 펼침을 바꾼다. */
  onToggleGroup?: (node: GroupTreeNode<T>) => void;
  /** 그룹 행 메뉴의 "N단계까지 펼치기". */
  onExpandGroupToDepth?: (depth: number, node: GroupTreeNode<T>) => void;
  /** 0건 문구 — 기본 `labels.ui.empty`. */
  emptyMessage?: ReactNode;
  /** 첫 조회 스켈레톤 행 수 (기본 Provider `defaults.skeletonRows`). 0 이면 "불러오는 중…" 한 줄. */
  skeletonRows?: number;
  /** 조밀도 (`density` 가 있으면 무시, 기본 true). */
  dense?: boolean;
  /** 표 밀도. */
  density?: Density;
  /** 표 스크롤 상자 최대 높이. */
  maxHeight?: number | string;
  /** 헤더를 위에 고정한다. */
  stickyHeader?: boolean;
  /** 열 폭을 `<colgroup>` 으로 못박는다 (기본 false). */
  colgroup?: boolean;
  /** 본문 셀이 내용을 자를지. */
  cellOverflow?: "visible" | "hidden";
  /** 상세 패널 배경(키트의 색 토큰). */
  detailPanelBackground?: string;
  /** 폭 조절 손잡이를 늘 보일지. */
  resizeHandleVisibility?: "hover" | "always";
  /** 폭 조절 스필. */
  columnResizeSpill?: "right" | "none";
  /** 헤더 열 메뉴. */
  enableColumnMenu?: boolean;
  /** 헤더 끌어 열 순서 바꾸기. */
  enableColumnDrag?: boolean;
  /** 재조회 중 표를 흐린다 — `true` 모든 재조회 · `"request"` 조건이 바뀐 재조회만. */
  dimWhileLoading?: boolean | "request";
  /** 표 전체 셀 정렬. */
  cellAlign?: CellAlign;
  /** 그룹 줄 건수 `(n)` 표시. */
  groupCount?: GroupCountDisplay;
  /** 그룹 모드에서 묶인 열의 말단 셀 — `"hide"` 면 값을 비운다. */
  groupedLeafCells?: "show" | "hide";
  /** 그룹 기준 열의 배치. */
  groupedColumnMode?: GroupedColumnMode;
  /** 그룹 기준 열 id — 기본 `table.getState().grouping`. */
  grouping?: string[];
  /** 그룹 행 배치. */
  groupRowLayout?: GroupRowLayout;
  /** 묶음(컬럼 그룹) 경계 세로선 — 참이면 본문 칸에도 경계를 알린다(`boundaryLeaf`). */
  groupBoundary?: boolean | string;
  /** 그룹 펼침 상태 — 있으면 첫 데이터 열 머리에 단계 펼치기 자리를 둔다(`expandHeaderId`). */
  groupExpand?: ExpandState;
  /** 칸마다 보일 집계 함수 `{ 열: 함수 }` (제어형). 없으면 내부 상태. */
  aggregateSelection?: Record<string, AggFnKey>;
  /** 집계 함수를 바꿨을 때. */
  onAggregateSelectionChange?: (columnId: string, fn: AggFnKey) => void;
  /** 셀 단위 에러. 없으면 `useDataTable({ fieldErrors })` 로 얹은 값. */
  fieldErrors?: FieldErrors;
  /** 인라인 편집 설정. */
  editing?: EditingOptions<T>;
  /** modal 모드의 편집 창 그리기. */
  renderEditDialog?: (row: Row<T>, close: () => void) => unknown;
  /** 행 가상화 범위 — 가상화 라이브러리가 채운다. */
  virtual?: VirtualRows;
  /** 열 가상화 범위 — 가상화 라이브러리가 채운다. */
  virtualColumns?: VirtualColumns;
  /** 열 폭 조절 방식이 안내선(`"guide"`)인가 — 이때 스필은 쓰지 않는다. */
  columnResizeMode?: "onChange" | "onEnd" | "guide";
}

/** 열 가상화 배치 — 고정 열은 전부, 가운데 열은 보이는 범위만, 그려지지 않은 폭은 좌 · 우 채움 칸이 든다. */
export interface ColumnWindowLayout<T extends RowData> {
  /** 왼쪽 고정 열. */
  left: Array<Column<T, unknown>>;
  /** 그릴 가운데 열. */
  center: Array<Column<T, unknown>>;
  /** 오른쪽 고정 열. */
  right: Array<Column<T, unknown>>;
  /** 왼쪽 채움 폭(px) — 0 이면 채움 칸이 없다. */
  padLeft: number;
  /** 오른쪽 채움 폭(px) — 0 이면 채움 칸이 없다. */
  padRight: number;
}

/** 열 자리 하나 — 열이거나, 열 가상화의 채움 칸. */
export type ColumnSlot<T extends RowData> =
  | { kind: "column"; column: Column<T, unknown> }
  | { kind: "pad"; side: "left" | "right"; width: number };

/** 말단 행의 칸 자리 하나 — 칸이거나, 열 가상화의 채움 칸. */
export type RowCellSlot<T extends RowData> =
  | { kind: "cell"; cell: Cell<T, unknown>; index: number; indent: number }
  | { kind: "pad"; side: "left" | "right"; width: number };

/** 머리 · 바닥 줄의 칸 자리 하나 — 머리(바닥) 칸이거나, 열 가상화의 채움 칸. */
export type HeaderCellSlot<T extends RowData> =
  | { kind: "header"; header: Header<T, unknown> }
  | { kind: "pad"; side: "left" | "right"; width: number };

/** 본문 줄 하나 — `kind` 로 무엇을 그릴지 가른다. `key` 는 React 열쇠. */
export type BodyItem<T extends RowData> =
  | { kind: "leaf"; key: string; row: Row<T>; depth: number }
  | { kind: "group"; key: string; item: Extract<FlatItem<T>, { type: "group" }> }
  | { kind: "loadMore"; key: string; item: Extract<FlatItem<T>, { type: "loadMore" }> }
  | { kind: "pending"; key: string; item: Extract<FlatItem<T>, { type: "pending" }> }
  | { kind: "failed"; key: string; item: Extract<FlatItem<T>, { type: "failed" }> }
  /** 그룹 트리에는 있는데 표의 행 모델에 없는 말단 — 서버 그룹핑의 rows 를 넘기지 않은 경우 */
  | { kind: "missing"; key: string; depth: number };

/** 다단 머리 배치 — 묶음 경계 잎 · 손잡이가 올라가는 줄 · 경계를 그을 머리 칸. */
export interface HeaderGroupLayout {
  /** 묶음 경계 바로 앞의 잎 열 id. */
  boundaryLeaf: Set<string>;
  /** 잎 열 id → 그 잎의 폭 손잡이가 올라가는 가장 위 머리 줄 번호. */
  liftRow: Map<string, number>;
  /** 오른쪽 끝 잎이 경계인 머리 칸 id (모든 줄). */
  boundaryHeader: Set<string>;
}

/** 본문이 지금 무엇을 그리는가 — 오류 · 첫 로딩 · 0건 · 행. */
export type TableBodyView = "error" | "loading" | "empty" | "rows";

/** `useTableBody` 의 상태 묶음. */
export interface TableBodyStatus {
  /** 지금 그릴 것. */
  view: TableBodyView;
  /** 조회 실패. */
  isError: boolean;
  /** 실패 원인. */
  error: Error | undefined;
  /** 첫 조회 중(스켈레톤). */
  isInitialLoading: boolean;
  /** 이미 행이 있는 상태의 재조회 중 — 진행 막대를 띄운다. */
  refetching: boolean;
  /** 재조회 중 흐림(`dimWhileLoading`). */
  dimmed: boolean;
  /** 그릴 줄이 0 인가. */
  isEmpty: boolean;
  /** 같은 조건으로 다시 조회 — 콘텐츠 소스가 없으면 `undefined`. */
  retry: (() => void) | undefined;
}

/** 표 본체의 자리 class — 화면 키트가 같은 class 를 붙인다. */
export interface TableBodyClassNames {
  /** 표 스크롤 상자 — `koko-table`. */
  table: string;
  /** 본문 행 — `koko-row` (상태 class 는 `useRow`). */
  row: string;
  /** 본문 칸 — `koko-cell` (상태 class 는 `useCell`). */
  cell: string;
  /** 그룹 행 — `koko-group-row`. */
  groupRow: string;
  /** 바닥 칸 — `koko-footer-cell`. */
  footerCell: string;
  /** 상세 패널 칸 — `koko-detail-panel`. */
  detailPanel: string;
  /** 0건 칸 — `koko-empty-state`. */
  emptyState: string;
  /** 오류 칸 — `koko-error-state`. */
  errorState: string;
  /** 불러오는 줄 칸 — `koko-loading-row`. */
  loadingRow: string;
}

/** `useTableBody` 가 돌려주는 것 — `TableContent` 가 그리기 전에 계산하는 모든 것. */
export interface UseTableBodyReturn<T extends RowData> {
  /** Provider 기본값까지 푼 설정값. */
  resolved: {
    skeletonRows: number;
    emptyMessage: ReactNode;
    stickyHeader: boolean;
    maxHeight: number | string | undefined;
    cellOverflow: "visible" | "hidden";
    detailPanelBackground: string;
    resizeHandleVisibility: "hover" | "always";
    columnResizeSpill: "right" | "none";
    enableColumnMenu: boolean;
    enableColumnDrag: boolean;
    cellAlign: CellAlign;
    groupCount: GroupCountDisplay;
    groupedLeafCells: "show" | "hide";
    groupedColumnMode: GroupedColumnMode;
    groupRowLayout: GroupRowLayout;
    dimWhileLoading: boolean | "request";
    colgroup: boolean;
  };
  /** 문구 묶음. */
  labels: KokoTableLabels;
  /** 상태 — 무엇을 그릴지 · 재조회 · 흐림. */
  status: TableBodyStatus;
  /** 밀도 — 크기와 칸 여백(spacing 단위). */
  spec: DensitySpec;
  /** 보이는 잎 열 — 고정을 반영한 그려지는 순서(그룹 배치 전). */
  visibleLeafColumns: Array<Column<T, unknown>>;
  /** 그룹 배치까지 반영한 잎 열 — `<colgroup>` · 머리 · 본문이 같은 순서다. */
  leafColumns: Array<Column<T, unknown>>;
  /** 실제로 그리는 열 — 열 가상화면 고정 + 보이는 가운데. */
  renderedColumns: Array<Column<T, unknown>>;
  /** 열 가상화 배치 — 열 가상화가 아니면 `null`. */
  columnLayout: ColumnWindowLayout<T> | null;
  /** 그룹 행 · 채움 칸까지 포함한 열 자리 순서. */
  columnSlots: Array<ColumnSlot<T>>;
  /** 실제로 그려지는 열 수 — 줄 전체 칸의 `colSpan`. */
  columnCount: number;
  /** 그룹핑 중인가(`groupItems` 가 있다). */
  grouped: boolean;
  /** 그룹 기준 열 id. */
  groupingIds: string[];
  /** 실제로 걸린 그룹 열 배치 — 열 가상화 · 다단 머리면 `null`(선언 순서). */
  activeGroupedMode: GroupedColumnMode | null;
  /** 선언 순위(그룹 배치가 걸릴 때만). */
  declaredRank: ReadonlyMap<string, number> | undefined;
  /** 머리 줄 수. */
  headerGroupCount: number;
  /** 다단 머리 배치 — 한 줄이면 `null`. */
  groupLayout: HeaderGroupLayout | null;
  /** 본문 칸이 경계선을 그을 열 — `groupBoundary` 가 꺼져 있으면 빈 집합. */
  boundaryLeaf: ReadonlySet<string>;
  /** 열 폭 조절이 켜졌나. */
  resizingEnabled: boolean;
  /** 폭을 `<colgroup>` 이 드는가 — 칸은 폭을 들지 않는다. */
  widthsFromColgroup: boolean;
  /** 고정 레이아웃(`table-layout: fixed`)인가. */
  fixedLayout: boolean;
  /** 열 폭 조절 방식(`columnResizeMode` → 앱 기본값). */
  resizeMode: "onChange" | "onEnd" | "guide" | undefined;
  /** 안내선 폭 조절인가. */
  guiding: boolean;
  /** 셀 단위 에러. */
  fieldErrors: FieldErrors | undefined;
  /** 고정 열이 있을 때만 채워지는 열 폭 지문 — 고정 칸의 sticky 오프셋이 바뀔 때만 칸을 다시 그리게. */
  pinLayoutKey: string;
  /** 그룹 모드에서 값을 비울 열. */
  blankLeafCells: ReadonlySet<string>;
  /** TanStack 행 모델의 행. */
  rows: Array<Row<T>>;
  /** 그릴 줄 수(그룹 항목 또는 행). */
  itemCount: number;
  /** 번호의 줄. */
  getItem: (index: number) => BodyItem<T>;
  /** 행 가상화 창 — 행 가상화가 아니면 `null`. */
  virtualWindow: VirtualWindow | null;
  /** 바닥 줄(열 `footer`)이 있나. */
  hasFooter: boolean;
  /**
   * 바닥 칸의 `footer` 에 넘길 문맥 — TanStack 문맥에 이 쪽의 맨 위 그룹(`page.groups`)을 더한다.
   * 서버 모드는 접힌 그룹의 행을 받지 않으므로, 묶은 쪽의 합계는 이 노드의 집계로 낸다(`footerTotal`).
   */
  footerContext: (header: Header<T, unknown>) => ReturnType<Header<T, unknown>["getContext"]> & { page: FooterPage<T> };
  /** 단계 펼치기 자리를 둘 머리의 열 id. */
  expandHeaderId: string | undefined;
  /** 단계 펼치기의 단계 이름(그룹 열 머리). */
  groupLevelLabels: string[] | undefined;
  /** 머리 · 바닥 줄의 칸을 그룹 배치 순서로(열 가상화가 아닐 때). */
  arrangeHeaders: <H extends { column: { id: string; getIsPinned: () => false | "left" | "right" } }>(headers: H[]) => H[];
  /** 머리 · 바닥 줄의 칸 자리 — 열 가상화면 채움 칸이 끼고 그리지 않는 열은 빠진다. */
  headerSlots: (headers: Array<Header<T, unknown>>) => Array<HeaderCellSlot<T>>;
  /** 말단 행의 칸 자리 — 그룹 들여쓰기는 첫 자료 칸만 받는다. 정체성은 배치가 바뀔 때만 바뀐다. */
  getRowCells: (row: Row<T>, rowIndent: number) => Array<RowCellSlot<T>>;
  /** 표의 편집 상태. */
  editing: UseTableEditingReturn<T>;
  /** 칸마다 보일 집계 함수. */
  aggregateSelection: Record<string, AggFnKey>;
  /** 집계 함수를 바꾼다(제어형이 아니면 내부 상태도). */
  selectAggregate: (columnId: string, fn: AggFnKey) => void;
  /** 자리 class. */
  classNames: TableBodyClassNames;
}

const CLASS_NAMES: TableBodyClassNames = {
  table: slotClassName("table"),
  row: slotClassName("row"),
  cell: slotClassName("cell"),
  groupRow: slotClassName("groupRow"),
  footerCell: slotClassName("footerCell"),
  detailPanel: slotClassName("detailPanel"),
  emptyState: slotClassName("emptyState"),
  errorState: slotClassName("errorState"),
  loadingRow: slotClassName("loadingRow"),
};

/**
 * 표 본문 계산 — `TableContent` 가 그리기 전에 하는 모든 일.
 *
 * Provider 기본값 풀기, 고정 · 그룹 배치 · 열 가상화를 반영한 열 순서, 그릴 줄(말단 · 그룹 · 더 보기 · 받는 중 · 실패)과
 * 그 `kind`, 상태(오류 · 첫 로딩 · 0건 · 재조회 · 흐림), 밀도, 다단 머리 경계, 편집 상태, 집계 선택을 돌려준다.
 * 열을 고정하면 앞쪽 표시 열(#·선택·펼침)도 같이 고정 구역에 넣는다 — 그 상태 쓰기도 여기서 한다.
 *
 * @param options - 표 · 콘텐츠 소스 · 그룹 항목과 계산에 닿는 설정.
 */
export function useTableBody<T extends RowData>(input: UseTableBodyOptions<T>): UseTableBodyReturn<T> {
  const config = useKokoHeadlessConfig();
  const options = fromInstance(input);
  const labels = config.labels;
  const {
    table, content, groupItems,
    emptyMessage = labels.ui.empty,
    skeletonRows = 5,
    dense = true,
    density,
    maxHeight,
    stickyHeader = true,
    colgroup = false,
    cellOverflow = "visible",
    detailPanelBackground = "background.default",
    resizeHandleVisibility = "hover",
    columnResizeSpill = "none",
    columnResizeMode,
    enableColumnMenu = true,
    enableColumnDrag = true,
    groupBoundary = false,
    dimWhileLoading = false,
    editing: editingOption,
    renderEditDialog,
    fieldErrors: fieldErrorsProp,
    groupExpand,
    groupedColumnMode = "remove",
    cellAlign = "center",
    groupCount = "always",
    groupedLeafCells = "show",
    grouping: groupingProp,
    groupRowLayout = "columns",
    aggregateSelection: aggregateSelectionProp,
    onAggregateSelectionChange,
    virtual,
    virtualColumns,
  } = resolveTableProps(options, config.defaults);
  const appResizeMode = useAppTableDefaults().columnResizeMode;

  const status = content?.getStatus();
  /**
   * 보이는 잎 열 — **그려지는 순서**다.
   *
   * `getVisibleLeafColumns()` 는 고정(pinning)을 **반영하지 않는다**(선언 순서 그대로). 반면 본문 셀
   * (`row.getVisibleCells()`)과 머리(`getHeaderGroups()`)는 왼쪽 고정 → 가운데 → 오른쪽 고정 순이다.
   * 그래서 그것으로 `<colgroup>` 을 그리면 **열마다 남의 폭을 쓴다** — `table-layout: fixed` 라
   * 글자가 잘리고 묶음 머리가 엉뚱한 칸 위에 앉는다. 고정이 걸린 순간에만 어긋나므로 눈에 늦게 띈다.
   */
  const pinningState = table.getState().columnPinning;
  const anyPinned = (pinningState?.left?.length ?? 0) > 0 || (pinningState?.right?.length ?? 0) > 0;
  // TanStack 이 메모해 주는 목록 — 이것이 그대로면 컬럼 집합·표시 상태가 안 바뀐 것이다(메모의 열쇠로 쓴다)
  const declaredLeaves = table.getVisibleLeafColumns();
  const visibleLeafColumns = useMemo(
    () => (anyPinned
      ? [
        ...table.getLeftVisibleLeafColumns(),
        ...table.getCenterVisibleLeafColumns(),
        ...table.getRightVisibleLeafColumns(),
      ]
      : declaredLeaves),
    [table, anyPinned, declaredLeaves, pinningState],
  );
  const rowModel = table.getRowModel();
  const { rows } = rowModel;
  const grouped = !!groupItems && groupItems.length > 0;
  const headerGroupCount = table.getHeaderGroups().length;

  /**
   * 그룹 컬럼 배치가 실제로 적용되는 기준. 열 가상화·다단 헤더에서는 끈다 —
   * 가상화는 가운데 컬럼 인덱스로 그리고, 다단 헤더는 colSpan 을 다시 계산할 수 없다.
   * `null` 이면 TanStack 이 준 순서를 그대로 쓴다.
   *
   * TanStack 은 `grouping` 상태만 있어도 자체 `groupedColumnMode`(기본 `reorder`)로 리프 순서를
   * 바꿔 놓는다. 그래서 `false` 도 "아무것도 안 함" 이 아니라 **선언 순서로 되돌리는** 일이다.
   */
  const groupingIds = groupingProp ?? table.getState().grouping ?? [];
  const activeGroupedMode: GroupedColumnMode | null =
    grouped && groupingIds.length > 0 && !virtualColumns && headerGroupCount === 1
      ? groupedColumnMode
      : null;
  const groupingKey = groupingIds.join("|");
  const columnOrderState = table.getState().columnOrder;
  const allFlatColumns = table.getAllFlatColumns();
  const declaredRank = useMemo(
    () => (activeGroupedMode === null ? undefined : declaredLeafRank(table)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, activeGroupedMode, columnOrderState, allFlatColumns],
  );
  const leafColumns = useMemo(
    () => activeGroupedMode === null
      ? visibleLeafColumns
      : arrangeGroupedColumns(visibleLeafColumns, groupingIds, activeGroupedMode, declaredRank),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibleLeafColumns, groupingKey, activeGroupedMode, declaredRank],
  );

  /**
   * 열 가상화 — 고정(left/right) 컬럼은 전부, 가운데 컬럼은 보이는 범위만 그린다.
   * 그려지지 않은 폭은 좌·우 패딩 셀 하나씩이 대신 차지해 스크롤 폭·고정 오프셋이 유지된다.
   * 컬럼 그룹 헤더(2단 이상)는 colSpan 을 맞출 수 없어 가상화하지 않는다.
   */
  const columnLayout = useMemo<ColumnWindowLayout<T> | null>(() => {
    const headerGroups = table.getHeaderGroups();
    if (!virtualColumns || headerGroups.length !== 1) return null;
    const center = table.getCenterVisibleLeafColumns();
    const items = virtualColumns.items;
    const padLeft = items.length > 0 ? items[0]!.start : 0;
    const padRight = items.length > 0 ? virtualColumns.totalSize - items[items.length - 1]!.end : 0;
    return {
      left: table.getLeftVisibleLeafColumns(),
      center: items.map((item) => center[item.index]!).filter(Boolean),
      right: table.getRightVisibleLeafColumns(),
      padLeft,
      padRight,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, virtualColumns, leafColumns]);

  /** 실제로 그려지는 열 수 — colSpan 이 이 값을 넘으면 표가 넓어진다 */
  const columnCount = columnLayout
    ? columnLayout.left.length + columnLayout.center.length + columnLayout.right.length
      + (columnLayout.padLeft > 0 ? 1 : 0) + (columnLayout.padRight > 0 ? 1 : 0)
    : leafColumns.length;
  const renderedColumns = columnLayout
    ? [...columnLayout.left, ...columnLayout.center, ...columnLayout.right]
    : leafColumns;
  const columnSlots: Array<ColumnSlot<T>> = [];
  if (!columnLayout) {
    for (const column of renderedColumns) columnSlots.push({ kind: "column", column });
  } else {
    for (const column of columnLayout.left) columnSlots.push({ kind: "column", column });
    if (columnLayout.padLeft > 0) columnSlots.push({ kind: "pad", side: "left", width: columnLayout.padLeft });
    for (const column of columnLayout.center) columnSlots.push({ kind: "column", column });
    if (columnLayout.padRight > 0) columnSlots.push({ kind: "pad", side: "right", width: columnLayout.padRight });
    for (const column of columnLayout.right) columnSlots.push({ kind: "column", column });
  }
  // 매 렌더 새 객체면 셀 묶음이 깨져 셀 메모가 무력해진다
  const stableDensity = useStableProps(density);
  const spec = useMemo(() => resolveDensity(stableDensity, dense), [stableDensity, dense]);
  const resizingEnabled = !!table.options.enableColumnResizing;
  /**
   * 폭의 출처를 한 곳으로 모은다 — `<colgroup>` 이 폭을 들면 셀·헤더는 폭을 자기 스타일로 들지 않는다.
   * **다단 헤더(컬럼 그룹)면 폭 조절 여부와 무관하게 켠다**. 고정 레이아웃에서 열 폭은 첫 머리 줄이
   * 정하는데 그 줄이 그룹 `colSpan` 칸이라 묶인 잎들이 한 폭을 나눠 갖고 내용이 겹친다 — `<colgroup>` 이 그걸 끊는다.
   */
  const widthsFromColgroup = resizingEnabled || !!columnLayout || colgroup || headerGroupCount > 1;
  const fieldErrors = fieldErrorsProp ?? (table as { fieldErrors?: FieldErrors }).fieldErrors;

  // ── 그룹 행 집계 함수 선택 ──
  const [internalSelection, setInternalSelection] = useState<Record<string, AggFnKey>>({});
  const aggregateSelection = aggregateSelectionProp ?? internalSelection;
  const selectAggregate = (columnId: string, fn: AggFnKey) => {
    onAggregateSelectionChange?.(columnId, fn);
    if (aggregateSelectionProp === undefined) setInternalSelection((prev) => ({ ...prev, [columnId]: fn }));
  };

  // ── 편집 상태 ──
  const editing = useTableEditing({ table, editing: editingOption, renderEditDialog });

  /**
   * 원본 행 객체 → TanStack Row.
   *
   * 그룹 트리의 말단은 **그룹 순서**로 정렬돼 있고 `table.getRowModel().rows` 는
   * 원본(정렬) 순서다. 순번으로 맞추면 펼친 그룹 아래에 다른 그룹의 행이 뜬다.
   * 객체 동일성으로 찾아야 한다.
   */
  const findGroupRow = useMemo(() => {
    // 일반 표와 접힌 그룹은 원본 행을 찾지 않는다. 첫 말단을 그릴 때만 색인을 채운다.
    let index: Map<T, number> | undefined;
    return (original: T): Row<T> | undefined => {
      index ??= new Map(recordsOf(rowModel).records.map((record, at) => [record, at]));
      const at = index.get(original);
      return at === undefined ? undefined : recordsOf(rowModel).rowAt(at);
    };
  }, [rowModel]);

  /**
   * 고정 열의 sticky 오프셋은 앞에 보이는 열 폭의 합이라 숨김 상태도 반영한다.
   * 고정 열이 없으면 빈 문자열이라 폭 조절이 셀 메모를 깨우지 않는다.
   */
  const { columnSizing, columnVisibility } = table.getState();
  const pinLayoutKey = useMemo(
    () => anyPinned ? JSON.stringify([pinningState, columnSizing, columnVisibility]) : "",
    [anyPinned, pinningState, columnSizing, columnVisibility],
  );

  /**
   * 다단 헤더 배치 — 묶음 경계 잎 · 그룹의 맨 오른쪽 잎.
   *
   * 묶이지 않은 열도 위 줄에 `isPlaceholder` 칸으로 서고 `subHeaders` 를 가지므로, **진짜 그룹**은
   * `!isPlaceholder && subHeaders.length > 0` 이다. 잎은 `getLeafHeaders()` 가 그룹 자신을 끝에 넣으므로
   * `subHeaders.length === 0` 인 것만 고른다 — 열 순서를 바꾼 뒤에도 맞도록 선언 순서가 아닌 헤더 순서다.
   */
  const headerKey = table.getHeaderGroups().map((g) => g.headers.map((h) => h.id).join(",")).join("|");
  const groupLayout = useMemo<HeaderGroupLayout | null>(() => {
    if (headerGroupCount < 2) return null;
    const groups = table.getHeaderGroups();
    const top = groups[0]?.headers ?? [];
    /** 이 칸의 오른쪽 끝에 서는 잎 — 잎 자신이면 자기, 묶음이면 그 안 마지막 잎 */
    const lastLeafOf = (head: Header<T, unknown>) => {
      const leaves = head.subHeaders.length > 0
        ? head.getLeafHeaders().filter((leaf) => leaf.subHeaders.length === 0)
        : [head];
      return leaves[leaves.length - 1];
    };
    const boundaryLeaf = new Set<string>();
    /**
     * 잎 열 id → 그 잎의 손잡이가 **어느 줄까지** 올라가는가 (가장 위 줄 index).
     * 한 잎의 손잡이는 "그 잎이 오른쪽 끝에 서는" 조상 칸의 줄까지 늘어나야 한다.
     */
    const liftRow = new Map<string, number>();
    // 표의 맨 오른쪽 잎 뒤에는 어떤 경우에도 긋지 않는다 — 표 바깥 테두리와 겹친다
    const leaves = table.getVisibleLeafColumns();
    const lastLeafId = leaves[leaves.length - 1]?.id;
    top.forEach((head, index) => {
      const last = lastLeafOf(head);
      if (!last) return;
      if (index < top.length - 1) boundaryLeaf.add(last.column.id);
    });
    // 안쪽 묶음도 경계다 — 2단 이상이면 묶음 안의 묶음끼리도 갈라야 읽힌다
    for (const group of groups) {
      for (const head of group.headers) {
        if (head.isPlaceholder || head.subHeaders.length === 0) continue;
        const last = lastLeafOf(head);
        if (last) boundaryLeaf.add(last.column.id);
      }
    }
    if (lastLeafId) boundaryLeaf.delete(lastLeafId);
    // 경계선은 머리 **모든 줄**을 관통한다 — 오른쪽 끝 잎이 경계인 칸을 헤더 id 로 모은다
    const boundaryHeader = new Set<string>();
    for (const group of groups) {
      for (const head of group.headers) {
        const last = lastLeafOf(head);
        if (last && boundaryLeaf.has(last.column.id)) boundaryHeader.add(head.id);
      }
    }
    // 잎 줄을 뺀 모든 줄에서, 각 칸의 오른쪽 끝 잎에 그 줄을 적는다 — 더 위 줄이 이긴다
    groups.forEach((group, row) => {
      if (row === groups.length - 1) return;
      for (const head of group.headers) {
        const last = lastLeafOf(head);
        if (!last) continue;
        const known = liftRow.get(last.column.id);
        if (known === undefined || row < known) liftRow.set(last.column.id, row);
      }
    });
    return { boundaryLeaf, liftRow, boundaryHeader };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, headerGroupCount, headerKey]);

  /** 그룹 모드 말단 줄에서 값을 비울 열 — 묶인 열 (`groupedLeafCells: "hide"`) */
  const blankLeafCells = useMemo<ReadonlySet<string>>(
    () => (grouped && groupedLeafCells === "hide" && groupingIds.length > 0 ? new Set(groupingIds) : EMPTY_IDS),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [grouped, groupedLeafCells, groupingKey],
  );

  /** 행의 칸 — 열 가상화가 켜져 있으면 고정 + 보이는 가운데 + 패딩으로 구성한다 */
  const getRowCells = useCallback((row: Row<T>, rowIndent: number): Array<RowCellSlot<T>> => {
    // 그룹 들여쓰기는 첫 자료 칸에 — 선택·펼침·번호 칸은 좁아 들여 쓰면 내용이 옆 칸으로 밀린다.
    // 열 가상화에서도 보이는 창이 아니라 전체 열 순서로 고른다(가로로 넘길 때 들여쓴 열이 바뀌지 않게)
    let indentColumnId: string | undefined;
    const slot = (cell: Cell<T, unknown>, index: number): RowCellSlot<T> =>
      ({ kind: "cell", cell, index, indent: cell.column.id === indentColumnId ? rowIndent : 0 });
    if (!columnLayout) {
      const cells = activeGroupedMode !== null
        ? arrangeGroupedColumns(
            row.getVisibleCells().map((cell) => ({ id: cell.column.id, getIsPinned: () => cell.column.getIsPinned(), cell })),
            groupingIds,
            activeGroupedMode,
            declaredRank,
          ).map((entry) => entry.cell)
        : row.getVisibleCells();
      indentColumnId = cells.find((cell) => !isDisplayColumnId(cell.column.id))?.column.id;
      return cells.map((cell, index) => slot(cell, index));
    }
    indentColumnId = [
      ...table.getLeftVisibleLeafColumns(), ...table.getCenterVisibleLeafColumns(), ...table.getRightVisibleLeafColumns(),
    ].find((column) => !isDisplayColumnId(column.id))?.id;
    const byColumn = new Map(row.getAllCells().map((cell) => [cell.column.id, cell] as const));
    const cellOf = (columnId: string) => byColumn.get(columnId)!;
    const out: Array<RowCellSlot<T>> = [];
    let index = 0;
    for (const column of columnLayout.left) out.push(slot(cellOf(column.id), index++));
    if (columnLayout.padLeft > 0) out.push({ kind: "pad", side: "left", width: columnLayout.padLeft });
    for (const column of columnLayout.center) out.push(slot(cellOf(column.id), index++));
    if (columnLayout.padRight > 0) out.push({ kind: "pad", side: "right", width: columnLayout.padRight });
    for (const column of columnLayout.right) out.push(slot(cellOf(column.id), index++));
    return out;
    // 행이 같아도 보이는 열의 순서가 바뀌면 행 메모를 갱신해야 한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columnLayout, activeGroupedMode, groupingIds, declaredRank, table, leafColumns]);

  const getItem = (index: number): BodyItem<T> => {
    if (!grouped) {
      const row = rows[index]!;
      return { kind: "leaf", key: row.id, row, depth: 0 };
    }
    const item = groupItems![index]!;
    const pathText = (path: GroupPath) => path.map((p) => pathValueText(p.value)).join("/");
    if (item.type === "group") return { kind: "group", key: `group-${pathText(item.node.path)}`, item };
    if (item.type === "loadMore") return { kind: "loadMore", key: `more-${item.index}`, item };
    if (item.type === "pending") return { kind: "pending", key: `pending-${item.index}`, item };
    if (item.type === "failed") return { kind: "failed", key: `failed-${item.index}`, item };
    const row = findGroupRow(item.row);
    // 그룹 트리에는 있는데 테이블 행 모델에 없다 — 서버 그룹핑에서 `useServerGrouping().rows` 를 3층에 안 넘긴 경우다.
    // 조용히 비우면 "행이 없는 그룹" 으로 보여 원인을 찾기 어렵다.
    if (!row) return { kind: "missing", key: `missing-${item.index}`, depth: item.depth };
    // 서버는 한 기록을 여러 그룹에 줄 수 있다(태그로 묶기) — 그룹까지 적어야 열쇠가 겹치지 않는다
    const group = groupItems![item.parentIndex ?? -1];
    return { kind: "leaf", key: `leaf-${group?.type === "group" ? pathText(group.node.path) : ""}\u0000${row.id}`, row, depth: item.depth };
  };
  const itemCount = grouped ? groupItems!.length : rows.length;

  const hasFooter = leafColumns.some((column) => column.columnDef.footer !== undefined);
  const footerPage: FooterPage<T> = {
    groups: grouped
      ? groupItems!.flatMap((item) => (item.type === "group" && item.depth === 0 ? [item.node] : []))
      : null,
  };
  const footerContext = (header: Header<T, unknown>) => ({ ...header.getContext(), page: footerPage });

  /** 그룹 컬럼 배치를 헤더·푸터 행에도 적용한다 (가상화가 아닐 때만) */
  const arrangeHeaders = <H extends { column: { id: string; getIsPinned: () => false | "left" | "right" } }>(
    headers: H[],
  ): H[] => {
    if (activeGroupedMode === null) return headers;
    return arrangeGroupedColumns(
      headers.map((header) => ({ id: header.column.id, getIsPinned: () => header.column.getIsPinned(), header })),
      groupingIds,
      activeGroupedMode,
      declaredRank,
    ).map((entry) => entry.header);
  };
  const headerSlots = (headers: Array<Header<T, unknown>>): Array<HeaderCellSlot<T>> => {
    if (!columnLayout) return arrangeHeaders(headers).map((header) => ({ kind: "header", header }));
    const byColumn = new Map(headers.map((header) => [header.column.id, header] as const));
    const out: Array<HeaderCellSlot<T>> = [];
    for (const slot of columnSlots) {
      if (slot.kind === "pad") out.push(slot);
      else {
        const header = byColumn.get(slot.column.id);
        if (header) out.push({ kind: "header", header });
      }
    }
    return out;
  };

  // `colgroup` 은 고정 레이아웃에서만 뜻이 있다 — auto 레이아웃은 내용이 폭을 정한다
  const fixedLayout = resizingEnabled || !!columnLayout || colgroup;
  const resizeMode = columnResizeMode ?? appResizeMode;
  const guiding = resizingEnabled && resizeMode === "guide";
  // 화면의 폭 조절 방식 하나로 TanStack 쪽도 맞춘다 — 안내선은 TanStack 이 모르는 방식이라 그쪽에는 onEnd 로 둔다.
  // shortcut: 표를 만든 쪽이 tanstack.columnResizeMode 를 따로 박았으면 그쪽 렌더마다 되돌아가 이 화면이 다시 그릴 때 맞춘다
  const tanstackResizeMode = resizeMode === "guide" ? "onEnd" : resizeMode;
  useEffect(() => {
    if (tanstackResizeMode && table.options.columnResizeMode !== tanstackResizeMode) {
      table.setOptions((prev) => ({ ...prev, columnResizeMode: tanstackResizeMode }));
    }
  });

  /**
   * 단계 펼치기 아이콘이 들어갈 헤더 — 그룹핑 중에는 맨 앞 펼침 열(상세 패널의 '모두 펼치기' 자리를 대신한다),
   * 그 열이 없으면 **그려지는** 첫 데이터(표시 전용이 아닌) 리프 컬럼.
   * 선언 순서에서 고르면 `groupedColumnMode: "remove"` 로 빠진 그룹 열을 집어 아이콘이 그려지지 않는다.
   */
  const expandHeaderId = groupExpand && grouped
    ? (renderedColumns.some((c) => c.id === ROW_EXPAND_COLUMN_ID)
      ? ROW_EXPAND_COLUMN_ID
      : renderedColumns.find((c) => !isDisplayColumnId(c.id))?.id)
    : undefined;
  // 단계 이름은 실제로 묶는 단계 수만큼 — 통합 열을 단계별로 묶으면 화면의 그룹 기준보다 길다
  const groupLevelLabels = groupExpand && grouped
    ? groupLevelNames(table, groupExpand.levels ?? groupingProp ?? table.getState().grouping ?? [])
    : undefined;

  /**
   * 열을 고정하면 **앞쪽 표시 열(#·선택·펼침)도 같이 고정 구역에 넣는다**.
   *
   * 고정 칸의 왼쪽 오프셋은 `getStart("left")` 이고 그 값은 고정 구역 안의 열만 센다. 표시 열이 구역 밖이면
   * 데이터 열 하나를 고정했을 때 그 열이 `left: 0` 에 붙어 #·체크박스보다 앞에 서거나 그 위를 덮는다.
   * 상태에 직접 써서 TanStack 의 순서·오프셋 계산을 그대로 쓴다 — 고정을 다 풀면 표시 열도 함께 빠진다.
   * 오른쪽은 행 액션 열이 끝에 붙는다.
   */
  const pinningKey = JSON.stringify(table.getState().columnPinning ?? {});
  // 표시 열(#·선택·펼침·행 액션)은 정의보다 늦게 등록될 수 있다 — 그때 다시 돌아야 `initialState` 고정에도 따라 들어간다
  const leafIdsKey = table.getAllLeafColumns().map((column) => column.id).join("|");
  /**
   * 우리가 **자동으로 넣은** 표시 열 id — 직접 고정한 것(`initialState.columnPinning` · `column.pin()`)과 가르려고 기억한다.
   * 행 액션 열만 오른쪽에 고정해 두는 화면이 있어서, 자동으로 넣은 것만 걷는다.
   */
  const autoPinnedRef = useRef<{ left: string[]; right: string[] }>({ left: [], right: [] });
  useEffect(() => {
    const leaf = table.getAllLeafColumns().map((column) => column.id);
    const firstData = leaf.findIndex((id) => !isDisplayColumnId(id));
    const leading = (firstData === -1 ? leaf : leaf.slice(0, firstData)).filter(isDisplayColumnId);
    const trailing = firstData === -1 ? [] : leaf.slice(firstData).filter(isDisplayColumnId);
    const pinning = table.getState().columnPinning ?? {};
    const left = pinning.left ?? [];
    const right = pinning.right ?? [];
    const auto = autoPinnedRef.current;
    const leftData = left.filter((id) => !isDisplayColumnId(id));
    const rightData = right.filter((id) => !isDisplayColumnId(id));
    // 직접 고정한 표시 열은 그대로 둔다
    const keptLeft = left.filter((id) => isDisplayColumnId(id) && !auto.left.includes(id));
    const keptRight = right.filter((id) => isDisplayColumnId(id) && !auto.right.includes(id));
    const addLeft = leftData.length > 0 ? leading.filter((id) => !keptLeft.includes(id)) : [];
    const addRight = rightData.length > 0 ? trailing.filter((id) => !keptRight.includes(id)) : [];
    const nextLeft = [...addLeft, ...keptLeft, ...leftData];
    const nextRight = [...rightData, ...keptRight, ...addRight];
    const same = (a: readonly string[], b: readonly string[]) =>
      a.length === b.length && a.every((id, index) => id === b[index]);
    if (same(left, nextLeft) && same(right, nextRight)) return;
    autoPinnedRef.current = { left: addLeft, right: addRight };
    table.setColumnPinning({ left: nextLeft, right: nextRight });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, pinningKey, leafIdsKey]);

  // 재조회 중인가 — 첫 조회(스켈레톤)는 제외한다
  const refetching = !!status?.isLoading && !status.isInitialLoading;
  // 흐릴 것인가 — "request" 모드는 같은 조건의 백그라운드 재조회를 건너뛴다
  const dimmed = refetching && (dimWhileLoading === true || (dimWhileLoading === "request" && status?.refetchReason !== "background"));
  const view: TableBodyView = status?.isError
    ? "error"
    : status?.isInitialLoading ? "loading" : itemCount === 0 ? "empty" : "rows";

  return {
    resolved: {
      skeletonRows, emptyMessage, stickyHeader, maxHeight, cellOverflow, detailPanelBackground, resizeHandleVisibility,
      columnResizeSpill, enableColumnMenu, enableColumnDrag, cellAlign, groupCount, groupedLeafCells, groupedColumnMode,
      groupRowLayout, dimWhileLoading, colgroup,
    },
    labels,
    status: {
      view,
      isError: !!status?.isError,
      error: status?.error,
      isInitialLoading: !!status?.isInitialLoading,
      refetching,
      dimmed,
      isEmpty: itemCount === 0,
      retry: content ? () => content.refetch() : undefined,
    },
    spec,
    visibleLeafColumns,
    leafColumns,
    renderedColumns,
    columnLayout,
    columnSlots,
    columnCount,
    grouped,
    groupingIds,
    activeGroupedMode,
    declaredRank,
    headerGroupCount,
    groupLayout,
    boundaryLeaf: groupBoundary ? (groupLayout?.boundaryLeaf ?? EMPTY_IDS) : EMPTY_IDS,
    resizingEnabled,
    widthsFromColgroup,
    fixedLayout,
    resizeMode,
    guiding,
    fieldErrors,
    pinLayoutKey,
    blankLeafCells,
    rows,
    itemCount,
    getItem,
    virtualWindow: virtual ? virtualWindow(virtual) : null,
    hasFooter,
    footerContext,
    expandHeaderId,
    groupLevelLabels,
    arrangeHeaders,
    headerSlots,
    getRowCells,
    editing,
    aggregateSelection,
    selectAggregate,
    classNames: CLASS_NAMES,
  };
}
