'use client';
import { pivotLevelLabels } from "./pivotLevelLabels";
import { replaceable } from "../replaceable";
import { Button } from "../ui";
// 피벗 표 — 집계 결과를 일반 표의 열과 행으로 바꿔 일반 표 본문(`TableContentBase`)으로 그린다.
// 접힘 · 글자 · 합계는 kokotable/renderers/core `usePivot`, 열과 칸은 `pivotTableModel`.
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { orderPivotColumns, pivotColumnRefs, withPivotColumnOrder, type PivotColumnRef, type PivotSpec } from "kokotable";
import { valueKeyOf, axisKeyOf, expandPivotSpec, resolvePivotLeaf } from "kokotable/engine";
import type { FilterStage, PivotAxisNode, PivotResult, PivotRowNode, PivotState } from "kokotable";
import {
  RendererBoundary, RendererProvider, resolvePivotProps, usePivot, useTableDefaults, useTableLabels, type ColumnMenuItemsFn, type KokoPivotDefaults, type MenuPosition, type RendererComponents, type RendererPivotStyles, type PivotFormatContext,
} from "kokotable/renderers/core";
import { afterMenu, SingleSelect, useSlotClass, type KokoPivotSlotProps } from "../kit";
import { AlertCircleIcon, FilterIcon } from "../icons";
import { TableContentBase, type TableContentInternalProps, type TableContentProps } from "../content/TableContent";
import { PivotConditions } from "./PivotConditions";
import { pivotSelectClass } from "./pivotSelect";
import { pivotSortPatch, pivotSortSource, type PivotSortTarget } from "./pivotSort";
import { usePivotTableModel } from "./pivotTableModel";

/** 생성된 결과의 값 머리. 합계에서는 열 키와 열 경로가 없다. */
export interface PivotHeaderContext {
  /** 지금 피벗 결과. */
  result: PivotResult;
  /** 이 헤더의 값 키. */
  valueKey: string;
  /** 열의 키. 합계 열이면 `null`. */
  leafKey: string | null;
  /** 열의 원래 값. 합계 열에는 없다. */
  column?: PivotColumnRef;
  /** 헤더에 보이는 이름. */
  label: string;
}

/** 일반 표 본문과 이름 · 뜻이 같은 설정. 주지 않으면 `KokoProvider defaults` 를 따른다. */
export type PivotTableBodyProps = Pick<TableContentProps<PivotRowNode>,
  | "density" | "dense" | "fillHeight" | "stickyHeader" | "cellOverflow" | "resizeHandleVisibility" | "columnResizeSpill" | "dimWhileLoading"
  | "enableColumnMenu" | "columnMenuItems" | "renderHeader" | "headerCellProps" | "getRowProps" | "rowMenuItems" | "emptyMessage" | "renderEmpty">;

/** 교차 집계 결과, 합계 표시와 그룹 접힘 상태. */
export interface PivotTableProps extends PivotTableBodyProps, KokoPivotDefaults {
  /**
   * `usePivot` 의 결과 그대로 — `<PivotTable pivot={pivot} />`. 표(`<KokoTable table={table} />`)와 같은 꼴이다.
   * 세는 중 · 오류와 '다시 시도', 단계가 둘 이상인 축의 깊이 고르기와 한 갈래만 자세히 보기("지역 [서울] › 구"),
   * 칸 조건(`onCellClick` 의 `filter`)을 피벗이 맡는다.
   */
  pivot?: PivotState;
  /** 이미 센 교차표 — 배열을 `runClientPivot` 으로 센 것처럼 `usePivot` 없이 그릴 때. `pivot` 을 주면 쓰지 않는다 */
  result?: PivotResult;
  /** 칸에 보일 값 열 — 없으면 결과의 첫 값 */
  valueKey?: string;
  /** 각 열 아래에 모든 값을 나란히 표시한다. */
  showAllValues?: boolean;
  /** 열 머리를 눌러 행을 세운다. 없으면 `defaults.features.sort`. */
  sortable?: boolean;
  /**
   * 결과를 계산한 명세와, 머리에서 바꾼 정렬 · 열 순서 · 조건을 받는 함수.
   * `pivot` 을 주면 그 안의 명세를 쓰므로 주지 않아도 된다. 둘 다 주면 이것이 이긴다.
   */
  spec?: PivotSpec;
  /** 헤더에서 정렬 · 열 순서 · 조건을 바꿨을 때 새 명세를 받는다. */
  onSpecChange?: (next: PivotSpec) => void;
  /** 머리를 끌어 같은 부모 아래의 열을 옮긴다. 없으면 `defaults.features.columnDrag`. */
  columnDrag?: boolean;
  /** 머리 가장자리를 끌어 폭을 바꾼다. 없으면 `defaults.features.columnResize`. */
  resizable?: boolean;
  /** 값 머리의 메뉴 단추 앞에 앱의 단추를 둔다. */
  renderHeaderActions?: (context: PivotHeaderContext) => ReactNode;
  /** 표 머리와 차트의 라벨. 표에서는 원래 축 노드도 넘긴다. */
  renderLabel?: (item: {
    kind: "row" | "column" | "tick" | "legend" | "tooltip";
    key: string;
    label: string;
    node?: PivotAxisNode;
  }) => ReactNode;
  /** 값 키 → 화면에 보일 이름. */
  valueLabels?: Record<string, string>;
  /** 셀의 값 글을 직접 만든다. */
  formatValue?: (value: unknown, ctx: PivotFormatContext) => string;
  /** 행 합계 열과 열 합계 줄을 함께 켜고 끈다. `showRowTotal` · `showColumnTotal` 이 우선한다. */
  showTotal?: boolean;
  /** 칸 나눔 머리 이름. 없으면 피벗의 단계 이름을 쓴다. */
  rowLabels?: readonly string[];
  /** 표 상자의 최대 높이. 넘치면 안에서 스크롤한다. */
  maxHeight?: number | string;
  /** 접은 행의 키 — 주면 앱이 정한다. */
  collapsed?: ReadonlySet<string>;
  /** 행을 접거나 폈을 때. */
  onCollapsedChange?: (next: ReadonlySet<string>) => void;
  /** 왼쪽 위 모서리 칸 */
  corner?: ReactNode;
  /** 합계 줄과 합계 열의 이름. */
  totalLabel?: string;
  /** 표 상자에 더할 class. */
  className?: string;
  /** 이 피벗에서만 바꿀 표, 행, 칸, 열 머리, 접기 단추. */
  components?: Partial<Pick<RendererComponents, "Table" | "Row" | "Cell" | "HeaderCell" | "Button">>;
  /** 이 피벗에서만 바꿀 자리별 모양. */
  pivotStyles?: RendererPivotStyles;
  /** 피벗의 자리마다 더할 속성. */
  slotProps?: KokoPivotSlotProps;
  /**
   * 칸을 누를 때 — 행(합계 줄이면 `null`) · 열 leaf 키(합계 열이면 `null`) · 값, 그리고 `pivot` 을 줬으면
   * 그 칸의 원본 행 조건 `filter`(`filterStages`, 표의 지금 조건 뒤에 건다). 주면 칸이 단추가 된다.
   */
  onCellClick?: (cell: PivotCellClick) => void;
  /** 복사할 칸의 키 집합. [행 키, 열 키, 값 키]를 JSON 문자열로 쓰며 합계의 축 키는 null이다. */
  copySelection?: ReadonlySet<string>;
}

/** 누른 피벗 칸 */
export interface PivotCellClick {
  /** 누른 셀의 행. 합계 줄이면 `null`. */
  row: PivotRowNode | null;
  /** 누른 셀의 열 키. 합계 열이면 `null`. */
  leafKey: string | null;
  /** 셀의 값(형식을 붙이기 전). */
  value: unknown;
  /** 누른 값의 키. */
  valueKey?: string;
  /** 그 칸의 원본 행 조건 — `pivot` 이 없거나 조건으로 못 적는 칸(해 없는 월 등)이면 `null` */
  filter: FilterStage[] | null;
}

/** 가상 스크롤 피벗(`VirtualPivotTable`)이 넘기는 본문. */
export interface PivotTableInternalProps extends PivotTableProps {
  Body?: ComponentType<TableContentInternalProps<PivotRowNode>>;
}

/** 열과 행으로 교차 집계한 결과를 펼치거나 접어 본다. */
export const PivotTable = replaceable("PivotTable", function PivotTable({ slotProps, components, pivot, result, ...props }: PivotTableInternalProps) {
  const raw = pivot ? pivot.result : result;
  // 앱이 명세를 직접 다루면 그것을, 아니면 `usePivot` 이 든 명세를 쓴다
  const retained = !!pivot?.retainedSpec;
  const change = retained ? undefined : props.onSpecChange ?? pivot?.setSpec;
  const latest = pivot?.retainedSpec ?? (props.onSpecChange ? props.spec : pivot?.spec ?? props.spec);
  // 축이 바뀌어 다시 세는 동안에는 앞 결과의 열을 새 명세로 읽을 수 없다. 정렬 · 조건만 바뀌었으면 그대로 쓴다
  const axes = latest && JSON.stringify(expandPivotSpec(latest).axes);
  const readAxes = useRef(axes);
  const ready = !pivot || pivot.status === "ready";
  if (ready) readAxes.current = axes;
  const spec = ready || readAxes.current === axes ? latest : undefined;
  const orderKey = JSON.stringify(spec?.columnOrder);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shown = useMemo(() => raw && spec?.columnOrder?.length ? orderPivotColumns(raw, spec) : raw, [raw, orderKey, axes]);
  return (
    <RendererProvider components={components} pivotStyles={slotProps}>
      <RendererBoundary>
        {pivot?.status === "error" && <PivotStatus pivot={pivot} />}
        {shown
          ? <PivotContent {...props}
              {...(retained && { sortable: false, columnDrag: false, onCellClick: undefined, renderHeaderActions: undefined })}
              spec={spec} onSpecChange={spec && change} result={shown} view={pivot} busy={pivot?.status === "refreshing"} ownSpec={!!props.onSpecChange} />
          : pivot?.status !== "error" && <PivotStatus pivot={pivot} />}
      </RendererBoundary>
    </RendererProvider>
  );
});

/** 결과가 없을 때 — 세는 중, 또는 오류와 '다시 시도'(앞 결과가 있으면 그 위에) */
export function PivotStatus({ pivot }: { pivot?: PivotState }) {
  const ui = useTableLabels().ui;
  if (pivot?.status === "error") {
    return (
      <div role="alert" data-koko-pivot-status="error" className="flex flex-wrap items-center gap-2 py-3 text-sm">
        <AlertCircleIcon className="text-destructive" />
        <span>{ui.loadFailed}{pivot.error?.message ? ` — ${pivot.error.message}` : ""}</span>
        <Button variant="outline" size="sm" onClick={pivot.refetch}>{ui.retry}</Button>
        {pivot.restorePosition && <Button variant="outline" size="sm" onClick={pivot.restorePosition}>{ui.pivotRestorePosition}</Button>}
      </div>
    );
  }
  return <div role="status" data-koko-pivot-status="loading" className="py-6 text-center text-sm text-muted-foreground">{ui.loading}</div>;
}

interface PivotContentProps extends Omit<PivotTableInternalProps, "pivot" | "result" | "slotProps" | "components"> {
  result: PivotResult;
  view?: PivotState;
  busy?: boolean;
  /** 앱이 명세를 직접 다루는가 — 아니면 `usePivot` 의 정렬 함수를 쓴다. */
  ownSpec: boolean;
}

const chipClass = "min-w-0 cursor-pointer truncate rounded-sm bg-primary/10 px-1.5 font-semibold text-foreground hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const sameColumn = (a: PivotColumnRef | undefined, b: PivotColumnRef | undefined) =>
  a && b ? Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(name => a[name] === b[name]) : !a && !b;

function PivotContent(props: PivotContentProps) {
  const ui = useTableLabels().ui;
  const defaults = useTableDefaults();
  const features = defaults.features;
  const {
    result: given, valueKey, showAllValues, sortable = features?.sort ?? true, spec, onSpecChange, columnDrag = features?.columnDrag ?? true,
    resizable = features?.columnResize ?? true, renderHeaderActions, valueLabels, renderLabel, formatValue, collapsed, onCollapsedChange,
    corner, totalLabel, rowLabels, maxHeight, className, pivotStyles, view, busy, onCellClick, copySelection, ownSpec, Body = TableContentBase,
    layout, subtotalPosition, showRowTotal, showColumnTotal, stickyTotals, defaultCollapsed, cellAlign, heatmap, totalBars, criteria, rowBatchSize,
    showTotal: _showTotal, columnMenuItems, headerCellProps, getRowProps, renderHeader, ...body
  } = resolvePivotProps(props, defaults);
  const pivot = usePivot({
    result: given, valueKey, showAllValues, formatValue, collapsed, onCollapsedChange, defaultCollapsed, totalLabel,
    showRowTotal, showColumnTotal, layout, subtotalPosition,
  });
  const { result } = pivot;
  // 한꺼번에 그리면 주문번호 같은 축 하나로 탭이 멈춘다. 결과가 바뀌면 처음 묶음부터 다시 그린다
  const [drawn, draw] = useState({ result, count: rowBatchSize });
  const limit = drawn.result === result ? Math.max(drawn.count, rowBatchSize) : rowBatchSize;
  const rootClass = useSlotClass("pivot");
  const root = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const element = root.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setRoom(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // 돋보기도 칩도 누르면 사라진다 — 초점을 잃지 않게 지금 갈래의 칩으로, 갈래가 없으면 깊이 고르기로 옮긴다
  const rowPath = JSON.stringify(view?.path.rows);
  const columnPath = JSON.stringify(view?.path.columns);
  const seenPaths = useRef({ rowPath, columnPath });
  /** 누른 돋보기나 칩 */
  const pressed = useRef<Element | null>(null);
  useEffect(() => {
    const seen = seenPaths.current;
    const axis = seen.rowPath !== rowPath ? "rows" : seen.columnPath !== columnPath ? "columns" : undefined;
    seenPaths.current = { rowPath, columnPath };
    if (!axis) return;
    const button = pressed.current;
    pressed.current = null;
    // 답을 기다리는 사이 다른 곳으로 옮긴 초점은 빼앗지 않는다. 누른 단추에 남았거나 그 단추가 사라져 잃었을 때만 옮긴다
    const active = document.activeElement;
    if (!button || active !== button && active !== document.body) return;
    const place = root.current?.querySelector(`[data-pivot-depth="${axis}"]`);
    const chips = place?.querySelectorAll<HTMLElement>("[data-pivot-path] button");
    (chips?.length ? chips[chips.length - 1] : place?.querySelector<HTMLElement>("button, [role=combobox], select"))?.focus({ preventScroll: true });
  }, [rowPath, columnPath]);

  const levelNames = view ? pivotLevelLabels(view.levels.rows, ui) : [];
  const rowLevelNames = [...rowLabels ?? (view ? levelNames.slice(view.path.rows.length, Math.max(view.depth.rows, view.path.rows.length + 1)) : [])];
  const rowDepth = !!view && view.levels.rows.length > 1;
  const columnDepth = !!view && view.levels.columns.length > 1;
  /** 자세히 보는 갈래와 그 아래의 단계 — "채널 [매장] › 고객 등급 ▾". 칩을 누르면 그 갈래에서 나간다 */
  const depthPicker = (axis: "rows" | "columns") => {
    if (!view) return null;
    const label = axis === "rows" ? ui.pivotRowDepth : ui.pivotColumnDepth;
    const path = view.path[axis];
    const all = pivotLevelLabels(view.levels[axis], ui);
    if (view.retainedSpec) return <span>{depthText(axis)}</span>;
    const names = all.slice(path.length);
    const shown = (label: string) => label.trim() ? label : ui.emptyOption;
    const separator = <span aria-hidden className="mr-1 text-muted-foreground">›</span>;
    return <>
      {path.length > 0 && (
        <nav aria-label={label} data-pivot-path={axis} className="flex min-w-0 flex-wrap items-center gap-1">
          {path.map((step, index) => (
            <span key={index} className="flex min-w-0 flex-wrap items-center gap-1">
              <span className="whitespace-nowrap text-foreground">{index > 0 && separator}{all[index]}</span>
              <button type="button" aria-current={index === path.length - 1 ? "location" : undefined} title={`${shown(step.label)} · ${ui.pivotDrillUp}`} className={chipClass} onClick={() => view.setPath(axis, path.slice(0, index))}>{shown(step.label)}</button>
            </span>
          ))}
        </nav>
      )}
      {path.length > 0 && <span className="-mr-1">{separator}</span>}
      {names.length > 1 || !path.length ? (
        <span className="flex max-w-48 items-center">
          <SingleSelect
            label={label}
            className={pivotSelectClass}
            value={String(Math.max(view.depth[axis], path.length + 1))}
            onValueChange={value => view.setDepth({ [axis]: Number(value) })}
            items={names.map((_, index) => ({ value: String(path.length + index + 1), label: names.slice(0, index + 1).join(" › ") }))}
          />
        </span>
      ) : (axis === "columns" || layout !== "tabular") && <span className="min-w-0 truncate text-foreground" title={names[0]}>{names[0]}</span>}
    </>;
  };

  /** 폭을 어림할 글 — 머리에 보이는 갈래와 단계 이름 */
  const depthText = (axis: "rows" | "columns", trail = false) => {
    const { [axis]: path } = view!.path;
    const all = pivotLevelLabels(view!.levels[axis], ui);
    return path.map((step, index) => `${all[index]} ${step.label} › `).join("")
      + (trail ? "" : all.slice(path.length, Math.max(view!.depth[axis], path.length + 1)).join(" › "));
  };

  const keys = showAllValues ? result.valueKeys : pivot.valueKey ? [pivot.valueKey] : [];
  const refs = useMemo(() => spec ? pivotColumnRefs(result, spec) : undefined, [result, spec]);
  const fullDepth = spec && expandPivotSpec(spec).axes[1].length;
  const complete = !!refs && refs.size === result.leafKeys.length && [...refs.values()].every(ref => Object.keys(ref).length === fullDepth);
  const { table, model } = usePivotTableModel({
    result, pivot, view, keys, rowLevelNames, refs, limit, room, ui, pivotStyles, onCellClick, formatKey: formatValue,
    depthPicker: rowDepth ? depthPicker("rows") : undefined, columnPicker: columnDepth ? depthPicker("columns") : undefined, columnText: columnDepth ? depthText("columns") : "", rowTrail: rowDepth ? depthText("rows", true) : "",
    settings: {
      layout, subtotalPosition, showRowTotal, stickyTotals, heatmap, totalBars, cellAlign, resizable,
      renderLabel, valueLabels, corner, copySelection, renderHeaderActions,
    },
    compare: !!spec?.compare,
    fixedLeaves: onSpecChange ? !complete : !!view,
    onReorder: spec && onSpecChange && ((leafKeys, valueKeys) => {
      if (valueKeys.join("\n") !== keys.join("\n")) {
        const place = (value: PivotSpec["values"][number]) => valueKeys.indexOf(valueKeyOf(value));
        onSpecChange({ ...spec, values: [...spec.values].sort((a, b) => place(a) - place(b)) });
        return;
      }
      const next = withPivotColumnOrder(result, spec, leafKeys);
      if (next) onSpecChange(next);
    }),
  });

  // ── 정렬 · 조건: 머리 누름과 열 메뉴가 일반 표와 같은 길로 들어와 명세를 바꾼다 ──
  const axisNames = spec && expandPivotSpec(spec).axes[0].map(axisKeyOf);
  const targets = new Map<string, PivotSortTarget>();
  for (const [id, item] of model.info) {
    if (item.kind === "label") targets.set(id, item.level === undefined || !axisNames ? {} : { axis: axisNames[(view?.path.rows.length ?? 0) + item.level] });
    else if (item.valueKey && (!item.leafKey || !refs || refs.has(item.leafKey))) targets.set(id, { valueKey: item.valueKey, ...(item.leafKey && { leafKey: item.leafKey, column: refs?.get(item.leafKey) }) });
  }
  const setRowSort = view?.setRowSort;
  const canSort = sortable && (!!onSpecChange || !!setRowSort || !!view);
  const leaf = spec?.rowSort && resolvePivotLeaf(result, spec, spec.rowSort);
  const sortedSpec = spec?.rowSort && leaf !== undefined ? { ...spec, rowSort: leaf === null ? undefined : {
    ...spec.rowSort, leafKey: leaf, column: refs?.get(leaf) ?? spec.rowSort.column,
  } } : spec;
  const sort = canSort ? pivotSortSource({
    spec: sortedSpec, applied: leaf === null ? undefined : result.rowSort, targets, refs, multi: !!onSpecChange && features?.multiSort !== false,
    write: onSpecChange || setRowSort ? entries => {
      const patch = pivotSortPatch(entries);
      if (!ownSpec && setRowSort && !patch.prioritySort) setRowSort(patch.rowSort);
      else if (spec) onSpecChange?.({ ...spec, ...patch });
    } : undefined,
  }) : undefined;

  const [conditions, setConditions] = useState<{ id: string; position: MenuPosition }>();
  const openInfo = conditions && model.info.get(conditions.id);
  const filtersOf = (id: string) => {
    const target = targets.get(id);
    return target?.valueKey && spec?.valueFilters?.filter(item => item.valueKey === target.valueKey && sameColumn(item.column, target.column)) || [];
  };
  const menuItems: ColumnMenuItemsFn<PivotRowNode> = ctx => {
    const item = model.info.get(ctx.column.id);
    const extra: ReturnType<ColumnMenuItemsFn<PivotRowNode>> = [];
    if (item?.node && model.drillPath("columns", item.node)) {
      extra.push({ key: "pivot.drill", label: ui.pivotDrill, onClick: () => model.drill("columns", item.node!) });
    }
    if (criteria && spec && onSpecChange && item?.valueKey && targets.has(ctx.column.id) && !(spec.compare && targets.get(ctx.column.id)?.column)) {
      const count = filtersOf(ctx.column.id).length;
      extra.push({
        key: "pivot.having", label: count ? `${ui.pivotHaving} (${count})` : ui.pivotHaving,
        onClick: () => afterMenu(() => {
          const rect = headOf(ctx.column.id)?.getBoundingClientRect();
          setConditions({ id: ctx.column.id, position: rect ? { top: rect.bottom, left: rect.left } : { top: 0, left: 0 } });
        }),
      });
    }
    const items = extra.length ? [...ctx.defaultItems, { key: "pivot.divider", divider: true }, ...extra] : ctx.defaultItems;
    return columnMenuItems ? columnMenuItems({ ...ctx, defaultItems: items }) : items;
  };
  const headOf = (id: string) => Array.from(root.current?.querySelectorAll<HTMLElement>("thead th[data-pivot-head]") ?? []).find(head => head.dataset.columnId === id);

  const content = useMemo(() => ({
    getRows: () => model.data,
    getStatus: () => ({ isLoading: !!busy, isInitialLoading: false, isError: false, isEmpty: model.data.length === 0 }),
    refetch: () => view?.refetch(),
  }), [model.data, busy, view]);

  if (!pivot.valueKey) {
    return (
      <div role="alert" className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm">
        <AlertCircleIcon className="text-amber-600" />
        {pivot.noValueText}
      </div>
    );
  }
  return (
    <div ref={root} inert={view?.retainedSpec ? true : undefined} onClickCapture={event => { pressed.current = (event.target as Element).closest("[data-pivot-drill], [data-pivot-path] button"); }}
      className={rootClass(undefined, "flex flex-col gap-2", className)} aria-busy={busy || undefined}>
      {pivot.droppedText !== null && (
        <div className="rounded-md border border-sky-500/40 bg-sky-500/5 px-3 py-1.5 text-xs text-sky-800 dark:text-sky-200">{pivot.droppedText}</div>
      )}
      <Body
        {...body}
        table={table} content={content} sort={sort} maxHeight={maxHeight} groupBoundary
        enableColumnDrag={columnDrag} columnMenuItems={menuItems}
        slotProps={model.slotProps} footerRowProps={model.footerRowProps}
        headerCellProps={(header, table) => {
          const own = model.headerCellProps(header);
          const app = headerCellProps?.(header, table);
          const count = filtersOf(header.column.id).length;
          return { ...own, ...app, className: [own.className, app?.className].filter(Boolean).join(" "), style: { ...own.style, ...app?.style },
            ...(count > 0 && { "aria-description": `${ui.pivotHaving} ${count}` }) };
        }}
        renderHeader={ctx => {
          const content = renderHeader ? renderHeader(ctx) : ctx.defaultContent;
          return filtersOf(ctx.header.column.id).length && !ctx.header.isPlaceholder
            ? <>{content}<FilterIcon size={13} aria-hidden className="ml-1 shrink-0 text-primary" /></> : content;
        }}
        getRowProps={getRowProps ? (row, table) => {
          const own = model.rowProps(row);
          const app = getRowProps(row, table);
          return { ...own, ...app, className: [own.className, app?.className].filter(Boolean).join(" "), style: { ...own.style, ...app?.style } };
        } : model.rowProps}
      />
      {pivot.visibleRows.length > limit && (
        <Button variant="outline" size="sm" className="self-center" onClick={() => draw({ result, count: limit + rowBatchSize })}>
          {ui.loadMore(limit, pivot.visibleRows.length)}
        </Button>
      )}
      {conditions && openInfo?.valueKey && targets.has(conditions.id) && spec && onSpecChange && (
        <PivotConditions
          key={conditions.id} spec={spec} result={result} name={openInfo.name} position={conditions.position}
          started={filtersOf(conditions.id).length > 0}
          target={{ leafKey: targets.get(conditions.id)?.column ? openInfo.leafKey : null, valueKey: openInfo.valueKey, column: targets.get(conditions.id)?.column }}
          onApply={onSpecChange}
          onClose={() => {
            const id = conditions.id;
            setConditions(undefined);
            // 창을 연 머리의 메뉴 단추로 초점을 돌린다
            requestAnimationFrame(() => headOf(id)?.querySelector<HTMLElement>(".koko-column-menu-button")?.focus());
          }}
        />
      )}
    </div>
  );
}
