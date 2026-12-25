'use client';
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { relabelPivot } from "../../../../core/src/pivot/axes";
import type { PivotAxisNode, PivotResult, PivotRowNode } from "../../../../core/src/pivot/runClientPivot";
import { pivotDisplayRows, type PivotDisplayRow } from "../../../../core/src/pivot/displayRows";
import { formatLocaleNumber } from "../../../../core/src/defaults";
import { useAppDefaults } from "../../../../core/src/options/appDefaults";
import { useBucketLabel, useTableLabels } from "../provider";
import { slotClass } from "../slots";
import { useStickyHeadOffsets } from "../columns/stickyHeadOffsets";

/** `formatValue` 가 받는 맥락 — 금액·수량·개수를 다르게 쓰려면 어느 칸인지 알아야 한다 */
export interface PivotFormatContext {
  /** 서식을 적용할 피벗 집계 값의 키. */
  valueKey: string;
  /** 열 leaf 키. **없으면 행 합계 칸**이다 */
  leafKey?: string;
  /** 행 노드. **없으면 열 합계·총계 칸**이다 */
  row?: PivotRowNode;
  /** 합계 칸인가 (행 합계·열 합계·총계) */
  total: boolean;
}

/** 피벗 시작 접힘 모드 — `"none"` 전부 펼침 · `"all"` 전부 접힘 · 숫자면 그 깊이까지만 펼친다 */
export type PivotCollapseMode = "none" | "all" | number;

/**
 * 시작 접힘 상태 — `"all"` 은 자식이 있는 모든 행, 숫자는 그 깊이 이상의 행을 접는다.
 * `"none"` 은 빈 집합이다.
 * @param rows - 피벗 행 트리.
 */
export function initialCollapsedKeys(rows: PivotRowNode[], mode: PivotCollapseMode): Set<string> {
  const out = new Set<string>();
  if (mode === "none") return out;
  const walk = (list: PivotRowNode[]) => {
    for (const row of list) {
      const hasChildren = !!row.children && row.children.length > 0;
      if (hasChildren && (mode === "all" || row.depth >= mode)) out.add(row.key);
      if (hasChildren) walk(row.children!);
    }
  };
  walk(rows);
  return out;
}

/**
 * 피벗 행 트리를 화면에 보이는 순서의 평평한 목록으로 편다 — 접힌 행(`collapsed`)의 자식은 뺀다.
 * 트리를 그대로 재귀 렌더하면 가상화할 수 없어서, 그리기 전에 한 번 평탄화한다.
 * @param collapsed - 접힌 피벗 행 키 집합.
 */
export function flattenVisibleRows(rows: PivotRowNode[], collapsed: ReadonlySet<string>): PivotRowNode[] {
  return pivotDisplayRows(rows, collapsed).map(item => item.row);
}

/** 피벗 칸 기본 서식 — 천 단위 구분, 소수는 2자리, 빈 값은 빈 글
 * @param value - 칸 값.
 * @param _ctx - 어느 칸인지(`formatValue` 자리에 그대로 넘길 수 있게 둔다).
 * @param locale - 숫자 로캘. 안 주면 앱 기본.
 */
export function defaultPivotFormat(value: unknown, _ctx?: PivotFormatContext, locale?: string): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return formatLocaleNumber(value, Number.isInteger(value) ? undefined : { minimumFractionDigits: 2, maximumFractionDigits: 2 }, locale);
  }
  return String(value);
}

/** 합계 대비 비율은 표와 차트에서 같은 정밀도로 읽는다. */
export function pivotNumberFormat(result: PivotResult | undefined, key: string, locale?: string) {
  if (result?.formatValue?.(key, 0, locale) !== undefined) {
    return (value: number) => result.formatValue!(key, value, locale) ?? defaultPivotFormat(value, undefined, locale);
  }
  const mode = result?.showAs?.[key];
  if (mode === "row" || mode === "column" || mode === "grand" || mode === "parent") {
    return (value: number) => formatLocaleNumber(value, { style: "percent", maximumFractionDigits: 1 }, locale);
  }
}

/** 열 헤더를 단계별로 모은다 — 중첩 헤더를 머리 줄로 펼치기 위해
 * @param nodes - 열 축 트리.
 */
export function pivotHeaderLevels(nodes: PivotAxisNode[]): PivotAxisNode[][] {
  const levels: PivotAxisNode[][] = [];
  const walk = (list: PivotAxisNode[], depth: number) => {
    if (list.length === 0) return;
    if (!levels[depth]) levels[depth] = [];
    levels[depth]!.push(...list);
    for (const node of list) if (node.children) walk(node.children, depth + 1);
  };
  walk(nodes, 0);
  return levels;
}

/** 이 열 헤더 노드가 차지하는 leaf 열 수 (`colSpan`)
 * @param node - 열 축 노드.
 */
export function pivotLeafSpan(node: PivotAxisNode): number {
  if (!node.children || node.children.length === 0) return 1;
  return node.children.reduce((sum, child) => sum + pivotLeafSpan(child), 0);
}

/** 가상화기가 넘기는 보이는 범위 — 항목별 인덱스·시작·끝(px)과 전체 높이. */
export interface PivotVirtualRange {
  /** 화면에 그릴 가상 항목 */
  items: Array<{ index: number; start: number; end: number }>;
  /** 전체 가상 영역의 높이(px) */
  totalSize: number;
}

/** `usePivot` 의 입력 — `PivotTable` 의 props 중 상태에 닿는 것. */
export interface UsePivotOptions {
  /** 그릴 피벗 결과 — 클라이언트 `runClientPivot` 과 서버 `serverPivotResult` 가 같은 모양을 낸다 */
  result: PivotResult;
  /** 보여줄 값 키. 미지정이면 첫 번째 하나만 */
  valueKey?: string;
  showAllValues?: boolean;
  /**
   * 값 서식. 둘째 인자로 어느 칸인지가 온다 — 기본 `defaultPivotFormat`(Provider `defaults.locale` 로)
   * @default defaultPivotFormat
   */
  formatValue?: (value: unknown, ctx: PivotFormatContext) => string;
  /** 총계 열·합계 줄 표시 (기본 true) */
  showTotal?: boolean;
  showRowTotal?: boolean;
  showColumnTotal?: boolean;
  subtotalPosition?: "top" | "bottom" | "off";
  layout?: "compact" | "tabular";
  /** 행 접힘 (제어형) — 접힌 행 키 집합 */
  collapsed?: ReadonlySet<string>;
  /** 사용자가 행을 접거나 펼칠 때 새 접힌 키 집합을 받는다 — 제어하지 않아도 불린다 */
  onCollapsedChange?: (next: ReadonlySet<string>) => void;
  /** 제어하지 않을 때의 시작 상태 (기본 `"none"`) — `result.rows` 가 바뀌면 이 값으로 다시 시작한다 */
  defaultCollapsed?: PivotCollapseMode;
  /** 합계 열 머리·합계 줄 이름 — 기본 `labels.ui.pivotTotal` */
  totalLabel?: string;
  /** 보이는 행 수를 밖(가상화기)에 알린다 */
  onVisibleRowsChange?: (count: number) => void;
  /** 가상화 범위 — 주면 `bodyRows` 가 그 범위만 담고 위·아래 패딩 높이를 준다 */
  virtual?: PivotVirtualRange;
}

/** 본문 줄 하나 — 보이는 행 목록에서의 위치와 행 노드, 접기 상태. */
export interface PivotBodyRow extends PivotDisplayRow {
  /** 보이는 행 목록 안의 인덱스 (`data-index`) */
  index: number;
  /** 자식이 있는가 (접기 단추·굵은 글) */
  hasChildren: boolean;
  /** 접혀 있는가 */
  collapsed: boolean;
  /** 접기 단추 접근명 — 접혀 있으면 `labels.ui.expand`, 아니면 `collapse` */
  toggleLabel: string;
  /** 접고 편다 */
  toggle: () => void;
}

/** 피벗 자리 class — 키트가 각 요소의 `className` 에 붙인다. */
export interface PivotClassNames {
  /** 머리 칸 (코너·열·합계 열) — `koko-header-cell` */
  headerCell: string;
  /** 본문 줄 — `koko-row` */
  row: string;
  /** 본문 칸 (행 라벨·값·행 합계) — `koko-cell` */
  cell: string;
  /** 바닥 합계 줄 — `koko-total-row` */
  totalRow: string;
}

/** `usePivot` 이 돌려주는 것. */
export interface UsePivotReturn {
  /** 받은 결과 — 구간 · 빈 값 · 전체의 이름을 지금 문구로 바꾼 것 */
  result: PivotResult;
  /** 그릴 값 키 — 없으면 `noValueText` 경고만 그린다 */
  valueKey: string | undefined;
  /** 값 키가 없을 때의 문구 (`labels.ui.pivotNoValue`) */
  noValueText: string;
  /** 잘려 나간 열 안내 — 잘린 열이 없으면 `null` */
  droppedText: string | null;
  /** 결과 행이 없을 때의 문구 (`labels.ui.empty`) */
  emptyText: string;
  /** 결과 행이 없는가 */
  empty: boolean;
  /** 합계 열 머리·합계 줄 이름 */
  totalLabel: string;
  /** 오른쪽 합계 열을 그리는가 */
  showTotal: boolean;
  /** 아래 합계 줄을 그리는가 */
  showTotalRow: boolean;
  /** 행 축의 단계마다 그 단계의 노드. */
  rowLevels: PivotAxisNode[][];
  /** 열 헤더 단계 — 머리 줄마다 그 단계의 노드 */
  levels: PivotAxisNode[][];
  /** 노드의 `colSpan` */
  leafSpan: (node: PivotAxisNode) => number;
  /** 열 leaf 키 (왼 → 오) */
  leafKeys: string[];
  /** `<thead>` ref — 둘째 머리 줄부터 내려 붙일 높이를 잰다 */
  theadRef: RefObject<HTMLTableSectionElement | null>;
  /** 머리 줄마다의 sticky `top` (px) */
  headOffsets: number[];
  /** 한 줄의 칸 수 — 행 라벨 + leaf 열 + (총계) */
  columnCount: number;
  /** 빈 결과 칸의 `colSpan` */
  emptyColSpan: number;
  /** 지금 접힌 행 키 */
  collapsed: ReadonlySet<string>;
  /** 행 하나를 접고 편다 */
  toggle: (rowKey: string) => void;
  /** 접힘을 반영한 보이는 행 전체 */
  visibleRows: PivotRowNode[];
  /** 그릴 본문 줄 — 가상화면 보이는 범위만 */
  bodyRows: PivotBodyRow[];
  /** 가상화 위쪽 패딩 높이(px) — 가상화가 아니면 0 */
  paddingTop: number;
  /** 가상화 아래쪽 패딩 높이(px) — 가상화가 아니면 0 */
  paddingBottom: number;
  /** 값 칸 글 */
  cellText: (row: PivotRowNode, leafKey: string, valueKey?: string) => string;
  /** 행 합계 칸 글 */
  rowTotalText: (row: PivotRowNode, valueKey?: string) => string;
  /** 열 합계 값 — 코어 `colTotals` 가 있으면 그것, 없으면 행 값 합산 */
  columnTotal: (leafKey: string, valueKey?: string) => unknown;
  /** 열 합계 칸 글 */
  columnTotalText: (leafKey: string, valueKey?: string) => string;
  /** 총계 칸 글 */
  grandTotalText: (valueKey?: string) => string;
  /** 자리 class */
  classNames: PivotClassNames;
}

const PIVOT_CLASS_NAMES: PivotClassNames = {
  headerCell: slotClass("headerCell"),
  row: slotClass("row"),
  cell: slotClass("cell"),
  totalRow: slotClass("totalRow"),
};

/**
 * 피벗 표의 상태 — 중첩 열 헤더 단계, 접힘을 반영한 보이는 행, 행·열 합계와 총계, 칸 글.
 *
 * 행 축은 트리라 접고 펼 수 있고(제어형 `collapsed` 또는 `defaultCollapsed` 로 시작), 열 축은 중첩 헤더다.
 * 두 축의 뜻은 모른다 — 전환은 데이터 쪽 `transposePivot(spec)` 이 한다.
 *
 * @param options - 피벗 결과·값 키·서식·접힘.
 */
export function usePivot({
  result: given,
  valueKey, showAllValues,
  formatValue: givenFormatValue,
  collapsed: collapsedProp,
  onCollapsedChange,
  defaultCollapsed = "none",
  totalLabel: totalLabelProp,
  showTotal: totals = true, showRowTotal = totals, showColumnTotal = totals, subtotalPosition, layout,
  onVisibleRowsChange,
  virtual,
}: UsePivotOptions): UsePivotReturn {
  const ui = useTableLabels().ui;
  const locale = useAppDefaults().locale;
  const bucketLabel = useBucketLabel(ui);
  const result = useMemo(() => relabelPivot(given, bucketLabel), [given, bucketLabel]);
  const formats = new Map(result.valueKeys.map(key => [key, pivotNumberFormat(result, key, locale)]));
  const formatValue = givenFormatValue ?? ((value: unknown, ctx: PivotFormatContext) => {
    const format = formats.get(ctx.valueKey);
    if (typeof value !== "number" && value != null) return result.formatValue?.(ctx.valueKey, value, locale) ?? defaultPivotFormat(value, ctx, locale);
    return format && typeof value === "number" ? format(value) : defaultPivotFormat(value, ctx, locale);
  });
  const totalLabel = totalLabelProp ?? ui.pivotTotal;
  const key = valueKey ?? result.valueKeys[0];
  // 빈 축은 이미 한 칸에 전체를 담으므로 같은 합계를 한 번 더 그리지 않는다.
  const showTotal = showRowTotal && !isAll(result.columns[0]);
  const levels = useMemo(() => pivotHeaderLevels(result.columns), [result.columns]);
  const width = showAllValues ? Math.max(1, result.valueKeys.length) : 1;
  const rowLevels = useMemo(() => layout === "tabular" ? pivotHeaderLevels(result.rows) : [], [layout, result.rows]);
  const columnCount = Math.max(1, rowLevels.length) + (result.leafKeys.length + Number(showTotal)) * width;
  const headerRows = levels.length + Number(width > 1);
  const theadRef = useRef<HTMLTableSectionElement | null>(null);
  const headOffsets = useStickyHeadOffsets(theadRef, headerRows, headerRows > 1);
  /**
   * 행 접힘 — 제어형(`collapsed`)이면 그것을 쓰고, 아니면 `defaultCollapsed` 로 시작한다.
   * 행 트리가 바뀔 때 다시 시작한다. 결과 열 순서만 바뀌면 접힘은 그대로 둔다.
   */
  const [internalCollapsed, setInternalCollapsed] = useState<Set<string>>(
    () => initialCollapsedKeys(result.rows, defaultCollapsed),
  );
  const rowsRef = useRef(result.rows);
  if (rowsRef.current !== result.rows && collapsedProp === undefined) {
    rowsRef.current = result.rows;
    setInternalCollapsed(initialCollapsedKeys(result.rows, defaultCollapsed));
  }
  const collapsed: ReadonlySet<string> = collapsedProp ?? internalCollapsed;
  const setCollapsed = (next: Set<string>) => {
    if (collapsedProp === undefined) setInternalCollapsed(next);
    onCollapsedChange?.(next);
  };

  /**
   * 열 합계. 코어가 `PivotResult.colTotals`(leaf 키 → 값 키 → 집계값) 를 주면 그것을 쓴다 —
   * AVG/COUNT_DISTINCT 는 행 합계를 더해서 만들 수 없다. 아직 없으면 SUM 에서만 맞는
   * 예전 방식(행 값 합산)으로 되돌아간다.
   */
  const colTotals = (result as { colTotals?: Record<string, Record<string, unknown>> }).colTotals;

  // 접힘을 반영한 보이는 행 — 가상화기는 이 길이를 센다
  const display = useMemo(() => pivotDisplayRows(result.rows, collapsed, { layout, subtotalPosition }),
    [result.rows, collapsed, layout, subtotalPosition]);
  const visibleRows = useMemo(() => display.map(item => item.row), [display]);
  const visibleCount = visibleRows.length;
  useEffect(() => { onVisibleRowsChange?.(visibleCount); }, [onVisibleRowsChange, visibleCount]);

  const toggle = (rowKey: string) => {
    const next = new Set(collapsed);
    if (next.has(rowKey)) next.delete(rowKey);
    else next.add(rowKey);
    setCollapsed(next);
  };

  const bodyRow = (row: PivotRowNode, index: number): PivotBodyRow => {
    const isCollapsed = collapsed.has(row.key);
    return {
      ...display[index]!,
      index,
      hasChildren: !!row.children && row.children.length > 0,
      collapsed: isCollapsed,
      toggleLabel: isCollapsed ? ui.expand : ui.collapse,
      toggle: () => toggle(row.key),
    };
  };

  /** 가상화가 붙으면 보이는 범위만 담고 위·아래를 높이만 가진 패딩으로 채운다 (일반 표와 같은 규약) */
  let bodyRows: PivotBodyRow[];
  let paddingTop = 0;
  let paddingBottom = 0;
  if (!virtual) {
    bodyRows = visibleRows.map(bodyRow);
  } else {
    const items = virtual.items;
    paddingTop = items.length > 0 ? items[0]!.start : 0;
    paddingBottom = items.length > 0 ? virtual.totalSize - items[items.length - 1]!.end : 0;
    bodyRows = [];
    for (const item of items) {
      const row = visibleRows[item.index];
      if (row) bodyRows.push(bodyRow(row, item.index));
    }
  }

  const columnTotal = (leafKey: string, valueKey = key!): unknown => (colTotals
    ? colTotals[leafKey]?.[valueKey]
    : result.rows.reduce((sum, row) => {
        const value = row.cells[leafKey]?.[valueKey];
        return typeof value === "number" ? sum + value : sum;
      }, 0));

  return {
    result,
    valueKey: key,
    noValueText: ui.pivotNoValue,
    droppedText: result.droppedColumns > 0 ? ui.pivotColumnsDropped(result.droppedColumns) : null,
    emptyText: ui.empty,
    empty: result.rows.length === 0,
    totalLabel,
    showTotal,
    showTotalRow: showColumnTotal && !isAll(result.rows[0]),
    levels, rowLevels,
    leafSpan: pivotLeafSpan,
    leafKeys: result.leafKeys,
    theadRef,
    headOffsets,
    columnCount,
    emptyColSpan: columnCount,
    collapsed,
    toggle,
    visibleRows,
    bodyRows,
    paddingTop,
    paddingBottom,
    cellText: (row, leafKey, valueKey = key!) => formatValue(row.cells[leafKey]?.[valueKey], { valueKey, leafKey, row, total: false }),
    rowTotalText: (row, valueKey = key!) => formatValue(row.total[valueKey], { valueKey, row, total: true }),
    columnTotal,
    columnTotalText: (leafKey, valueKey = key!) => formatValue(columnTotal(leafKey, valueKey), { valueKey, leafKey, total: true }),
    grandTotalText: (valueKey = key!) => formatValue(result.grandTotal[valueKey], { valueKey, total: true }),
    classNames: PIVOT_CLASS_NAMES,
  };
}

function isAll(node?: PivotAxisNode) {
  return node?.source === "" && node.key === "" && node.value === null;
}
