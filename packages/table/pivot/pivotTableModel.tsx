'use client';
// 피벗 결과를 일반 표의 열과 행으로 바꾼다. 머리 · 열 메뉴 · 끌기 · 폭 · 고정 · 정렬 표시는 일반 표 본문이 그대로 그리고,
// 여기에는 피벗에만 있는 것(행 펼치기 · 자세히 보기 · 소계와 합계 · 칸 색칠 · 칸 누르기)만 둔다.
import { useMemo, useRef, useState, type CSSProperties, type ReactNode, type ThHTMLAttributes } from "react";
import { getCoreRowModel, useReactTable, type Column, type ColumnDef, type Header, type Row, type Table } from "@tanstack/react-table";
import type { PivotAxisNode, PivotColumnRef, PivotResult, PivotRowNode, PivotState, PivotStep } from "kokotable";
import {
  defineHeader, headerSortHandlers, useRenderer, type HeaderRenderContext, type HeaderSlots, type RendererComponents, type RendererPivotStyles, type RendererState, type UsePivotReturn,
} from "kokotable/renderers/core";
import { cn } from "../../renderers/core/src/elements/controls";
import type { KokoTableSlotProps } from "../kit";
import { ChevronDownIcon, ChevronRightIcon, ZoomInIcon } from "../icons";
import { Button } from "../ui";
import { defaultHeaderSlots, renderDefaultHeader } from "../headers/defaultHeader";
import type { RowProps } from "../content/TableContent";
import type { PivotCellClick, PivotHeaderContext, PivotTableProps } from "./PivotTable";

/** 표 열 하나가 피벗의 무엇인가. */
export interface PivotColumnInfo {
  kind: "label" | "group" | "leaf" | "total";
  /** 합계와 행 이름 열은 `null`. */
  leafKey: string | null;
  valueKey?: string;
  node?: PivotAxisNode;
  /** 행 이름 열의 단계(칸 나눔). */
  level?: number;
  /** 메뉴와 손잡이가 부르는 이름. */
  name: string;
}

interface PivotColumnMeta {
  pivotCell(row: Row<PivotRowNode>): ReactNode;
  pivotHeader?: ReactNode;
  pivotFooter?(): ReactNode;
}
const metaOf = (column: { columnDef: { meta?: unknown } }) => column.columnDef.meta as PivotColumnMeta;
// 열 정의를 다시 만들어도 같은 부품이라야 한다 — 함수가 바뀌면 React 가 칸을 새로 만들어 누른 단추의 초점이 사라진다
const PivotCell = ({ row, column }: { row: Row<PivotRowNode>; column: Column<PivotRowNode, unknown> }) => metaOf(column).pivotCell(row);
const PivotHead = ({ column }: { column: Column<PivotRowNode, unknown> }) => metaOf(column).pivotHeader;
const PivotFoot = ({ column }: { column: Column<PivotRowNode, unknown> }) => metaOf(column).pivotFooter?.();

const LABEL = "koko-pivot-label";
const TOTAL = "koko-pivot-total";
const NO_ORDER: string[] = [];
/** 돋보기 단추와 간격의 폭(px) — 가장 넓은 키트(MUI)의 단추 32 에 맞춘다 */
const DRILL_WIDTH = 36;

const cellButtonClass = "-mx-1 w-[calc(100%+0.5rem)] cursor-pointer overflow-hidden rounded-sm px-1 text-right text-ellipsis whitespace-nowrap tabular-nums text-inherit hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const paper = "var(--koko-panel-paper, var(--background, var(--color-background, Canvas)))";
// 묶음 행 · 합계 열 · 합계 줄의 바탕 — 칸이 고정(sticky)되어도 비치지 않게 종이 색에 섞는다
const tint = (percent: number) => `color-mix(in srgb, currentColor ${percent}%, ${paper})`;
const totalEdge = "1px solid color-mix(in srgb, currentColor 22%, transparent)";
const heat = "var(--koko-pivot-heat, var(--koko-primary))";

/** 글자 폭 어림(px) — 고정 배치에서 처음 폭을 내용에 맞춘다. 한글은 한 칸, 나머지는 반 칸 남짓이다 */
function textWidth(text: string): number {
  let width = 0;
  // 합계 줄은 굵은 글씨라 숫자와 대문자를 넉넉히 잡는다. 모자라면 숫자가 잘려 다른 값으로 읽힌다
  for (const ch of text) width += ch.charCodeAt(0) > 0x2e80 ? 14 : /[.,]/.test(ch) ? 5 : /[0-9]/.test(ch) ? 9.6 : /[A-Z]/.test(ch) ? 10.5 : 8.5;
  return width;
}
const clamp = (value: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, value)));

/** 축 트리의 머리 키 → 맨 위부터 그 머리까지의 `{ value, label }` */
function stepsByKey(nodes: readonly PivotAxisNode[], parent: PivotStep[] = [], out = new Map<string, PivotStep[]>()): Map<string, PivotStep[]> {
  for (const node of nodes) {
    const here = [...parent, { value: node.value, label: node.label }];
    out.set(node.key, here);
    if (node.children) stepsByKey(node.children, here, out);
  }
  return out;
}

const DefaultButton: RendererComponents["Button"] = props => <Button variant="ghost" size="icon" {...props} />;

export interface PivotTableModelOptions {
  result: PivotResult;
  pivot: UsePivotReturn;
  view?: PivotState;
  /** 보일 값 키. 둘 이상이면 열마다 값 머리가 한 줄 더 선다. */
  keys: string[];
  settings: Pick<PivotTableProps, "renderLabel" | "valueLabels" | "corner" | "copySelection" | "renderHeaderActions"> & {
    layout: "compact" | "tabular"; subtotalPosition: "top" | "bottom" | "off"; showRowTotal: boolean;
    stickyTotals: boolean; heatmap: boolean; totalBars: boolean; cellAlign: "left" | "center" | "right"; resizable: boolean;
  };
  /** 행 단계 이름 — 행 이름 열의 머리. */
  rowLevelNames: string[];
  /** 행 이름 머리에 둘 경로와 깊이 고르기. */
  depthPicker?: ReactNode;
  /** 모서리 맨 위에 둘 열의 경로와 깊이 고르기. */
  columnPicker?: ReactNode;
  /** 이름 열의 폭을 어림할 글 — 열 고르기에 보이는 글, 행 고르기 앞의 경로. */
  columnText: string;
  rowTrail: string;
  refs?: ReadonlyMap<string, PivotColumnRef>;
  /** 열과 값의 순서를 명세에 적을 수 있을 때 — 없으면 표가 순서를 기억한다. */
  onReorder?: (leafKeys: string[], valueKeys: string[]) => void;
  /** 순서를 바꿀 수 없는 결과(축보다 얕게 접은 결과). */
  fixedLeaves: boolean;
  compare: boolean;
  onCellClick?: (cell: PivotCellClick) => void;
  pivotStyles?: RendererPivotStyles;
  /** 앞에서부터 그릴 행 수. */
  limit: number;
  /** 피벗이 놓인 자리의 폭(px). 아직 모르면 0. */
  room: number;
  ui: { expand: string; collapse: string; pivotDrill: string; emptyOption: string; };
  /** 셀의 글을 바꾸는 것 — 바뀌면 칸을 다시 그린다. */
  formatKey: unknown;
}

export function usePivotTableModel(options: PivotTableModelOptions) {
  const { result, pivot, view, keys, settings, rowLevelNames, onReorder, fixedLeaves, compare, pivotStyles, limit, room, ui, formatKey } = options;
  const { layout, subtotalPosition, showRowTotal, stickyTotals, heatmap, totalBars, cellAlign, resizable, renderLabel, corner, copySelection } = settings;
  const { components, pivotSlot } = useRenderer();
  // 처리기는 렌더마다 새로 오지만 칸을 다시 그릴 까닭은 아니다
  const latest = useRef(options);
  latest.current = options;

  // `status` — 앞 결과가 남은 동안에는 칸 조건(`cellFilter`)이 없어져 단추가 글이 된다
  const labelsKey = JSON.stringify([settings.valueLabels, rowLevelNames, keys, view && [view.levels, view.path, view.status], options.columnText, options.rowTrail]);
  const clickable = !!options.onCellClick;
  const hasActions = !!settings.renderHeaderActions;
  const reorderable = !!onReorder;
  const hasDepth = !!options.depthPicker;
  const hasColumnDepth = !!options.columnPicker;
  // 휴대폰에서 이름 열이 화면을 다 차지하지 않게. 절반에 닿으면 `narrowPinOffsets` 가 고정을 푼다(테두리 2px 까지 뺀 절반)
  const labelMax = room ? clamp(room * 0.48, 120, 280) : 280;

  const model = useMemo(() => {
    const { pivot, view, settings, columnText, rowTrail } = latest.current;
    const tabular = layout === "tabular";
    const multiple = keys.length > 1;
    const lines = pivot.bodyRows.slice(0, limit);
    const info = new Map<string, PivotColumnInfo>();
    const hasFooter = pivot.showTotalRow && !pivot.empty;
    const Toggle = components.Button ?? DefaultButton;
    const topColumns = pivot.levels[0] ?? [];
    const steps = { rows: stepsByKey(result.rows), columns: stepsByKey(topColumns) };
    const hasTree = result.rows.some(row => row.children?.length);
    const valueName = (key: string) => settings.valueLabels?.[key] ?? key;

    const drillPath = (axis: "rows" | "columns", node: PivotAxisNode) => {
      const relative = steps[axis].get(node.key);
      return view && !view.retainedSpec && relative && view.path[axis].length + node.depth < view.levels[axis].length - 1 ? relative : undefined;
    };
    const drill = (axis: "rows" | "columns", node: PivotAxisNode) => {
      const path = drillPath(axis, node);
      const { view } = latest.current;
      if (path && view && !view.retainedSpec) view.setPath(axis, [...view.path[axis], ...path]);
    };
    /** 빈 글자인 값도 이름이 보인다 — 없으면 돋보기와 칩이 무엇인지 알 수 없다 */
    const shownLabel = ({ label }: { label: string }) => label.trim() ? label : ui.emptyOption;
    const nodeLabel = (axis: "rows" | "columns", node: PivotAxisNode) => {
      const label = renderLabel?.({ kind: axis === "rows" ? "row" : "column", key: node.key, label: node.label, node }) ?? shownLabel(node);
      if (!drillPath(axis, node)) return label;
      return <span className="inline-flex max-w-full items-center gap-1">
        <span className="min-w-0 overflow-hidden text-ellipsis">{label}</span>
        <Toggle type="button" className="size-6 shrink-0 text-muted-foreground" title={ui.pivotDrill} aria-label={`${shownLabel(node)} ${ui.pivotDrill}`} data-pivot-drill={axis}
          onClick={event => { event.stopPropagation(); drill(axis, node); }}><ZoomInIcon /></Toggle>
      </span>;
    };

    // ── 칸 색칠 · 막대: 같은 깊이의 행끼리만 견준다 ──
    const peaks = new Map<string, number>();
    const bump = (id: string, value: unknown) => {
      if (typeof value === "number" && Number.isFinite(value)) peaks.set(id, Math.max(peaks.get(id) ?? 0, Math.abs(value)));
    };
    if (heatmap || totalBars) {
      for (const row of pivot.visibleRows) for (const key of keys) {
        if (heatmap) for (const leaf of pivot.leafKeys) bump(`cell:${key}:${row.depth}`, row.cells[leaf]?.[key]);
        if (totalBars) bump(`total:${key}:${row.depth}`, row.total[key]);
      }
    }
    const ratio = (id: string, value: unknown) => {
      const peak = peaks.get(id);
      return typeof value === "number" && peak ? Math.min(1, Math.abs(value) / peak) : 0;
    };
    // 고정한 칸은 밑으로 지나가는 숫자가 비치지 않게 종이 색에 섞는다
    const heatStyle = (key: string, depth: number, value: unknown, pinned: boolean): CSSProperties => {
      const t = heatmap ? ratio(`cell:${key}:${depth}`, value) : 0;
      return t > 0 ? { backgroundColor: `color-mix(in srgb, ${heat} ${Math.round(6 + t * 36)}%, ${pinned ? paper : "transparent"})` } : {};
    };
    const barStyle = (key: string, depth: number, value: unknown): CSSProperties => {
      const t = totalBars ? ratio(`total:${key}:${depth}`, value) : 0;
      const color = `color-mix(in srgb, ${heat} 22%, transparent)`;
      return t > 0 ? {
        backgroundImage: `linear-gradient(${color}, ${color})`,
        backgroundRepeat: "no-repeat", backgroundPosition: "left center", backgroundSize: `${(t * 100).toFixed(1)}% 62%`,
      } : {};
    };

    // ── 칸 ──
    const cellValue = (row: PivotRowNode, leafKey: string | null, key: string) => leafKey === null ? row.total[key] : row.cells[leafKey]?.[key];
    const pickable = (valueKey: string, row: PivotRowNode | null, leafKey: string | null, value: unknown, text: string) => {
      if (!clickable || value === undefined || value === null) return text;
      const { view } = latest.current;
      // 원본 조건으로 못 적는 칸(해 없는 분기 등)도 복사할 수 있다.
      const filter = view?.cellFilter ? view.cellFilter(row?.key ?? null, leafKey) : null;
      if (view?.cellFilter && !filter && !copySelection) return text;
      const selected = copySelection?.has(JSON.stringify([row?.key ?? null, leafKey, valueKey]));
      return (
        <button type="button" data-pivot-cell="" className={cellButtonClass} aria-pressed={selected}
          style={selected ? { outline: "2px solid currentColor", backgroundColor: "color-mix(in srgb, currentColor 12%, transparent)" } : undefined}
          onClick={() => latest.current.onCellClick?.({ row, leafKey, value, filter, valueKey })}>
          {text}
        </button>
      );
    };
    const labelCell = (index: number, level: number) => {
      const { row, path, role, hasChildren, collapsed, toggleLabel } = lines[index]!;
      const node = tabular ? path[level] : row;
      if (!node) return null;
      const own = node === row;
      const footer = role === "subtotal" && subtotalPosition === "bottom";
      const collapsible = own ? hasChildren && (!footer || tabular) : subtotalPosition === "off";
      return (
        <div className="flex min-w-0 items-center gap-1" style={tabular ? undefined : { paddingLeft: row.depth * 16 }}>
          {collapsible ? (
            <Toggle type="button" className="size-6 shrink-0" aria-label={own ? toggleLabel : ui.collapse} aria-expanded={!own || !collapsed}
              onClick={event => { event.stopPropagation(); latest.current.pivot.toggle(node.key); }}>
              {own && collapsed ? <ChevronRightIcon /> : <ChevronDownIcon />}
            </Toggle>
          ) : !tabular && hasTree && <span className="w-6 shrink-0" />}
          <span className="min-w-0 overflow-hidden text-ellipsis" title={shownLabel(node)}>{nodeLabel("rows", node)}</span>
          {own && footer && pivot.totalLabel}
        </div>
      );
    };

    // ── 열 ──
    const actions = (item: PivotColumnInfo): Partial<HeaderSlots<PivotRowNode>> | undefined => {
      if (!hasActions || !item.valueKey) return;
      return { menuTrigger: ctx => <>
        {latest.current.settings.renderHeaderActions?.({
          result, valueKey: item.valueKey!, leafKey: item.leafKey, label: item.name,
          column: item.leafKey === null ? undefined : latest.current.refs?.get(item.leafKey),
        } satisfies PivotHeaderContext)}
        {(defaultHeaderSlots as HeaderSlots<PivotRowNode>).menuTrigger(ctx)}
      </> };
    };
    /** 이름 자체가 단추인 머리는 정렬 단추 안에 넣지 않는다 */
    const headerDef = (item: PivotColumnInfo, own?: (content: ReactNode, ctx: HeaderRenderContext<PivotRowNode>) => ReactNode) => {
      const slots = actions(item);
      if (!own && !slots) return undefined;
      return defineHeader<PivotRowNode>({
        id: "pivot", ...(slots && { slots }),
        ...(own && { render: (ctx: HeaderRenderContext<PivotRowNode>, all: HeaderSlots<PivotRowNode>) =>
          renderDefaultHeader(ctx, all, own(ctx.defaultContent, ctx)) }),
      });
    };
    const sample = lines.slice(0, 50);
    const valueSize = (leafKey: string | null, key: string, name: string, extra: number) => {
      const total = leafKey === null ? pivot.grandTotalText(key) : pivot.columnTotalText(leafKey, key);
      const texts = sample.map(({ row }) => leafKey === null ? pivot.rowTotalText(row, key) : pivot.cellText(row, leafKey, key));
      return clamp(Math.max(textWidth(name) + 80 + extra, ...[total, ...texts].map(text => textWidth(text) + 38)), 96, 280);
    };
    const valueColumn = (leafKey: string | null, key: string, id: string, header: ReactNode, name: string, node?: PivotAxisNode, fixed = false): ColumnDef<PivotRowNode> => {
      const item: PivotColumnInfo = { kind: leafKey === null ? "total" : "leaf", leafKey, valueKey: key, node, name };
      info.set(id, item);
      const linked = node && drillPath("columns", node) ? (content: ReactNode, { header }: HeaderRenderContext<PivotRowNode>) => header.isPlaceholder ? undefined : content : undefined;
      return {
        id,
        accessorFn: (row, index) => lines[index]?.role === "header" ? undefined : cellValue(row, leafKey, key),
        header: typeof header === "string" ? header : PivotHead,
        cell: PivotCell,
        ...(hasFooter && { footer: PivotFoot }),
        ...(resizable && { size: valueSize(leafKey, key, typeof header === "string" ? header : node ? shownLabel(node) : name, linked ? DRILL_WIDTH : 0) }),
        // 비교 값은 특정 열로 정렬할 수 없다
        enableSorting: !leafKey || (!compare && (!options.refs || options.refs.has(leafKey))),
        meta: {
          align: cellAlign, headerAlign: "center", ellipsis: true, headerText: name, orderFixed: fixed, header: headerDef(item, linked), pivotHeader: header,
          pivotCell: row => lines[row.index]?.role === "header" ? null : pickable(key, row.original, leafKey, cellValue(row.original, leafKey, key),
            leafKey === null ? latest.current.pivot.rowTotalText(row.original, key) : latest.current.pivot.cellText(row.original, leafKey, key)),
          pivotFooter: () => {
            const value = leafKey === null ? result.grandTotal[key] : pivot.columnTotal(leafKey, key);
            const text = leafKey === null ? latest.current.pivot.grandTotalText(key) : latest.current.pivot.columnTotalText(leafKey, key);
            return leafKey === null && !copySelection ? text : pickable(key, null, leafKey, value, text);
          },
        } satisfies PivotColumnMeta & Record<string, unknown>,
      };
    };
    const valueColumns = (leafKey: string | null, name: string) => keys.map(key => valueColumn(
      leafKey, key, JSON.stringify([leafKey, key]), valueName(key), `${name} ${valueName(key)}`, undefined, !reorderable && !!view));
    const axisColumn = (node: PivotAxisNode): ColumnDef<PivotRowNode> => {
      const header = nodeLabel("columns", node);
      const name = steps.columns.get(node.key)!.map(shownLabel).join(" ");
      // 열 축이 비면 하나뿐인 열이 전체라 합계와 같은 정렬 · 조건을 쓴다
      const id = node.key || TOTAL + "-all";
      if (!node.children?.length && !multiple) return valueColumn(node.key, keys[0]!, id, header, name, node, fixedLeaves);
      info.set(id, { kind: "group", leafKey: null, node, name });
      return {
        id, header: typeof header === "string" ? header : PivotHead,
        columns: node.children?.length ? node.children.map(axisColumn) : valueColumns(node.key, name),
        meta: { align: "center", headerText: name, orderFixed: fixedLeaves, pivotHeader: header },
      };
    };
    const labelLevels = tabular ? pivot.rowLevels.map((_, i) => i) : [0];
    const labelColumn = (level: number): ColumnDef<PivotRowNode> => {
      const id = `${LABEL}-${level}`;
      const name = tabular ? rowLevelNames[level] ?? pivot.rowLevels[level]?.[0]?.source ?? "" : rowLevelNames.join(" › ");
      // 모서리: 열의 깊이는 맨 위 줄, 행의 깊이는 이름 줄. 머리가 한 줄이면 한 칸에 위아래로 선다
      const own = level === 0 && (hasDepth || hasColumnDepth)
        ? (content: ReactNode, { header, sort, can, column }: HeaderRenderContext<PivotRowNode>) => {
            const { depthPicker, columnPicker } = latest.current;
            const columns = header.headerGroup.depth === 0 && columnPicker
              ? <span data-pivot-depth="columns" className="flex max-w-full min-w-0 flex-wrap items-center gap-1">{columnPicker}</span> : undefined;
            if (header.isPlaceholder) return columns;
            if (!columns && !hasDepth) return undefined;
            return <span className="flex min-w-0 flex-col items-start gap-1">
              {columns}
              <span className="flex max-w-full min-w-0 flex-wrap items-center gap-x-1">
                {hasDepth && <span data-pivot-depth="rows" className="flex max-w-full min-w-0 flex-wrap items-center gap-1">{depthPicker}</span>}
                {!hasDepth
                  // 이 이름은 단추가 아니라 정렬 단추 밖에 선 글이다 — 눌러도 정렬한다(키보드는 옆의 정렬 단추)
                  ? <span className={sort && can.canSort ? "cursor-pointer" : undefined} onClick={sort && can.canSort ? headerSortHandlers(sort, column.id).onClick : undefined}>{content}</span>
                  : (tabular || corner) && content}
              </span>
            </span>;
          }
        : undefined;
      const header = tabular ? name : corner ?? name;
      const item: PivotColumnInfo = { kind: "label", leafKey: null, level: tabular ? level : undefined, name };
      info.set(id, item);
      const labelWidth = (node: PivotAxisNode | undefined) => node ? textWidth(shownLabel(node)) + (drillPath("rows", node) ? DRILL_WIDTH : 0) : 0;
      const widest = Math.max(0, ...sample.map(({ row, path, role }) => {
        const node = tabular ? path[level] : row;
        // 아래에 서는 소계는 이름 뒤에 "합계" 가 붙는다
        const suffix = node === row && role === "subtotal" && subtotalPosition === "bottom" ? textWidth(pivot.totalLabel) + 4 : 0;
        return labelWidth(node) + suffix + (tabular ? 0 : row.depth * 16);
      }));
      return {
        id,
        accessorFn: (row, index) => tabular ? lines[index]?.path[level]?.value : row.value,
        header: typeof header === "string" ? header : PivotHead,
        cell: PivotCell,
        ...(hasFooter && { footer: PivotFoot }),
        size: clamp(Math.max(widest + 68, textWidth((own ? rowTrail : "") + (typeof header === "string" ? header : name)) + (own && rowTrail ? 120 : 84), own ? Math.max(200, textWidth(columnText) + 72) : 0), 120, labelMax),
        enablePinning: false,
        meta: {
          align: "left", headerText: name, orderFixed: true, header: headerDef(item, own), pivotHeader: header,
          pivotCell: row => labelCell(row.index, level), pivotFooter: () => level === 0 ? pivot.totalLabel : null,
        } satisfies PivotColumnMeta & Record<string, unknown>,
      };
    };

    const columns: ColumnDef<PivotRowNode>[] = [...(labelLevels.length ? labelLevels : [0]).map(labelColumn), ...topColumns.map(axisColumn)];
    if (pivot.showTotal) {
      if (multiple) {
        info.set(TOTAL, { kind: "total", leafKey: null, name: pivot.totalLabel });
        columns.push({ id: TOTAL, header: pivot.totalLabel, columns: valueColumns(null, pivot.totalLabel), meta: { align: "center", headerText: pivot.totalLabel, orderFixed: true } });
      } else columns.push(valueColumn(null, keys[0]!, TOTAL, pivot.totalLabel, pivot.totalLabel, undefined, true));
    }

    // ── 자리 모양: 일반 표의 모양 위에 피벗의 것을 얹는다 ──
    const cellState = (row: Row<PivotRowNode>, item: PivotColumnInfo | undefined, value: unknown): RendererState => ({
      rowId: row.original.key, original: row.original, expanded: row.getIsExpanded(), value,
      ...(item?.kind === "leaf" && { columnId: item.leafKey! }),
    });
    const totalRow = pivotSlot("totalRow", {}, pivotStyles);
    const ownTotal = !!totalRow.className || totalRow.style?.backgroundColor !== undefined;
    const slotProps: KokoTableSlotProps<PivotRowNode> = {
      cell: ({ row, column, cell }) => {
        const line = lines[row.index]!;
        const item = info.get(column.id);
        const value = cell.getValue();
        const state = cellState(row, item, value);
        const own = pivotSlot("cell", state, pivotStyles);
        const ownRow = pivotSlot("row", state, pivotStyles);
        const group: CSSProperties = line.hasChildren
          ? { fontWeight: 600, ...(!ownRow.className && ownRow.style?.backgroundColor === undefined && { backgroundColor: tint(4) }) } : {};
        const total = item?.kind === "total";
        const key = item?.valueKey;
        return {
          className: cn(line.hasChildren && "font-semibold", item?.kind !== "label" && "tabular-nums", total && "font-semibold", own.className),
          style: {
            ...(total && { backgroundColor: tint(3), borderLeft: totalEdge }), ...group,
            ...(key && item.kind === "leaf" && heatStyle(key, line.row.depth, value, !!column.getIsPinned())),
            // 열 축이 비어 합계 열이 없으면 막대는 하나뿐인 값 열이 맡는다
            ...(key && (total || showRowTotal && !pivot.showTotal) && barStyle(key, line.row.depth, line.row.total[key])),
            ...own.style,
          },
        };
      },
      footerCell: ({ column }) => {
        const item = info.get(column.id);
        const value = item?.valueKey ? item.kind === "total" ? result.grandTotal[item.valueKey] : pivot.columnTotal(item.leafKey!, item.valueKey) : undefined;
        const own = pivotSlot("cell", { ...(item?.kind === "leaf" && { columnId: item.leafKey! }), value }, pivotStyles);
        const pinned = column.getIsPinned();
        return {
          className: cn("tabular-nums", own.className),
          style: {
            textAlign: item?.kind === "label" ? "left" : cellAlign,
            ...((stickyTotals || pinned || !ownTotal) && { backgroundColor: tint(7) }), fontWeight: 700,
            borderTop: "2px solid color-mix(in srgb, currentColor 30%, transparent)", borderBottom: 0,
            ...(item?.kind === "total" && { borderLeft: totalEdge }),
            ...(stickyTotals && { position: "sticky", bottom: 0, zIndex: pinned ? 3 : 2 }),
            ...own.style,
          },
        };
      },
    };
    // 고정 열 사이에 보이는 폭. 처음부터 절반 넘게 보이는 묶음은 그 보이는 만큼만 잡아야 이름이 가운데에 선다
    const groupWidth = (header: Header<PivotRowNode, unknown>) => {
      const { room } = latest.current;
      if (!room) return "fit-content";
      const { table } = header.getContext();
      const visible = room - table.getLeftTotalSize() - table.getRightTotalSize();
      const shown = visible - (header.getStart() - table.getLeftTotalSize());
      return `calc(${shown > visible / 2 ? shown : visible}px - 2 * var(--koko-cell-px, 8px))`;
    };
    const headerCellProps = (header: Header<PivotRowNode, unknown>): ThHTMLAttributes<HTMLTableCellElement> => {
      const item = info.get(header.column.id);
      const group = header.subHeaders.length > 0;
      const kind = !item || header.isPlaceholder ? undefined
        : item.kind === "label" ? (tabular ? "row-level" : "corner")
        : item.kind === "group" ? "group" : multiple && !group ? "value" : item.kind === "total" ? "total" : "column";
      const own = pivotSlot("headerCell", item?.node ? { columnId: item.node.key, value: item.node.value } : {}, pivotStyles);
      return {
        ...(kind && { "data-pivot-head": kind, scope: group ? "colgroup" : "col" }),
        ...(multiple && !group && item?.kind === "total" && { "data-pivot-total-value": "" }),
        // 여러 열을 덮는 이름은 옆으로 넘겨도 고정 열 사이, 보이는 자리의 가운데에 선다
        className: cn("font-semibold", kind === "group" && "*:first:sticky *:first:left-(--koko-pivot-group-left) *:first:w-(--koko-pivot-group-width) *:first:max-w-full", own.className),
        style: { ...(kind === "group" && { "--koko-pivot-group-left": `calc(${header.getContext().table.getLeftTotalSize()}px + var(--koko-cell-px, 8px))`,
          "--koko-pivot-group-width": groupWidth(header) }), ...(item?.kind === "total" && { borderLeft: totalEdge }), ...own.style },
      } as ThHTMLAttributes<HTMLTableCellElement>;
    };
    const rowProps = (row: Row<PivotRowNode>): RowProps => {
      const own = pivotSlot("row", cellState(row, undefined, undefined), pivotStyles);
      return { "data-pivot-role": lines[row.index]?.role, className: own.className, style: own.style };
    };
    const footerRowProps: RowProps = { "data-pivot-total": "", className: cn("koko-total-row", totalRow.className), style: totalRow.style };
    // 값 종류가 바뀌면 TanStack 이 줄마다 기억한 칸 값을 버리게 행 목록도 새로 만든다
    const data = pivot.visibleRows.slice(0, limit);
    const rowIds = lines.map(({ row, role }) => (!tabular && role === "subtotal" && subtotalPosition === "bottom" ? "footer:" : "") + row.key);
    const expanded = Object.fromEntries(lines.flatMap((line, i) => line.hasChildren && !line.collapsed ? [[rowIds[i]!, true]] : []));
    const last = columns[columns.length - 1]!;
    const totals = last.id !== TOTAL ? [] : "columns" in last && last.columns ? last.columns : [last];
    const pinnedWidth = [columns[0]!, ...totals].reduce((sum, column) => sum + (column.size ?? 128), 0);
    return {
      columns, info, slotProps, headerCellProps, rowProps, footerRowProps, data, rowIds, expanded, pinnedWidth, drill, drillPath,
      labelId: columns[0]!.id!, totalIds: totals.map(column => column.id!),
    };
    // `pivot` 은 렌더마다 새 객체라 그 안에서 뜻이 바뀌는 것만 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, pivot.levels, pivot.visibleRows, pivot.showTotal, pivot.showTotalRow, pivot.totalLabel, labelsKey, layout, subtotalPosition, showRowTotal, stickyTotals,
    heatmap, totalBars, cellAlign, resizable, renderLabel, corner, copySelection, clickable, hasActions, reorderable, fixedLeaves, compare, options.refs, pivotStyles, labelMax, limit,
    hasDepth, hasColumnDepth, components.Button, pivotSlot, formatKey]);

  // ── 고정: 첫 이름 열은 늘 왼쪽, 합계는 `stickyTotals` 면 오른쪽. 휴대폰에서 본문이 가려질 만큼 좁으면 합계는 함께 스크롤한다 ──
  const { labelId, totalIds, columns } = model;
  const fits = !room || room >= model.pinnedWidth + 144;
  const pinKey = JSON.stringify([labelId, totalIds, stickyTotals, fits]);
  const [pins, setPins] = useState<{ key: string; left: string[]; right: string[] }>();
  const own = pins?.key === pinKey ? pins : undefined;
  const columnPinning = useMemo(() => ({
    left: [labelId, ...(own?.left ?? [])],
    right: own?.right ?? (stickyTotals && fits ? totalIds : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [pinKey, own]);

  const controlled = !!onReorder;
  const table: Table<PivotRowNode> = useReactTable<PivotRowNode>({
    data: model.data, columns,
    getRowId: (_, index) => model.rowIds[index]!,
    getCoreRowModel: getCoreRowModel(),
    defaultColumn: { minSize: 64, enableHiding: false, enableGrouping: false, ...(!resizable && { size: 128 }) },
    enableColumnResizing: resizable, enableHiding: false, enableGrouping: false, enableRowSelection: false,
    state: { columnPinning, expanded: model.expanded, ...(controlled && { columnOrder: NO_ORDER }) },
    onColumnPinningChange: updater => {
      const next = typeof updater === "function" ? updater(columnPinning) : updater;
      setPins({ key: pinKey, left: (next.left ?? []).filter(id => id !== labelId), right: next.right ?? [] });
    },
    // 옮긴 결과는 명세에 적어 저장 · 공유 · 내보내기까지 같은 순서를 쓴다
    ...(controlled && {
      onColumnOrderChange: updater => {
        const next = typeof updater === "function" ? updater(NO_ORDER) : updater;
        const placed = next.map(id => model.info.get(id)).filter((item): item is PivotColumnInfo => !!item?.valueKey);
        const leaves = [...new Set(placed.filter(item => item.kind === "leaf").map(item => item.leafKey!))];
        // 값은 모든 열 아래에서 같은 순서다 — 순서가 달라진 묶음 하나를 찾아 그 순서를 쓴다
        const values = new Map<string | null, string[]>();
        for (const item of placed) values.set(item.leafKey, [...values.get(item.leafKey) ?? [], item.valueKey!]);
        const moved = [...values.values()].find(list => list.join("\n") !== keys.join("\n"));
        latest.current.onReorder?.(leaves, moved ?? keys);
      },
    }),
  });
  return { table, model };
}
