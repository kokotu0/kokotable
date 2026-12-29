'use client';
import { pivotLevelLabels } from "./pivotLevelLabels";
import { replaceable } from "../replaceable";
// 피벗 결과 — 머리 왼쪽에 제목과 값 고르기, 오른쪽에 표 / 차트 전환. 몸통은 PivotTable 이나 PivotChart.
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { KokoTableInstance, PivotChartMark, PivotSpec, PivotShowAs, PivotState, TableConditions } from "kokotable";
import { PivotOutput, type PivotOutputOptions } from "./PivotOutput";
import { orderPivotColumns, conditions, useKokoTable, type KokoTableOptions } from "kokotable";
import { KokoTable } from "../KokoTable";
import { Button, Popover, PopoverContent, PopoverTrigger, useVariants } from "../ui";
import { control, Field } from "./panelParts";
import { columnKey, escapeSpreadsheetFormula, flattenColumnDefs, pivotToCsv, valueKeyOf, type FilterStage } from "kokotable/engine";
import { downloadCsvText, initialCollapsedKeys, resolvePivotProps, usePivotConfig, useTableDefaults, useTableLabels, type PivotField } from "kokotable/renderers/core";
import { Pagination, type PaginationProps } from "../pagination/Pagination";
import { cn } from "../../renderers/core/src/elements/controls";
import { SingleSelect, Spinner } from "../kit";
import { pivotSelectClass } from "./pivotSelect";
import { ChartBarIcon, TableIcon } from "../icons";
import { PivotTable, type PivotTableProps, type PivotCellClick } from "./PivotTable";
import { PivotResultConditions } from "./PivotResultConditions";
import { PivotChart, type PivotChartProps } from "./PivotChart";

/** 피벗 결과를 무엇으로 볼지 — 표 · 차트 */
export type PivotViewMode = "table" | "chart";

/** `PivotView` 의 props */
export interface PivotViewProps<T extends RowData = unknown> {
  /** `usePivot` 의 결과 */
  pivot: PivotState;
  /** 피벗 명세 — 값 이름("금액 합계")과 모서리 칸을 만든다. 없으면 값 키를 그대로 쓴다 */
  spec?: PivotSpec;
  /** 값 · 축 이름을 읽을 표(열 머리) — `fields` 를 주면 그것이 이긴다 */
  table?: KokoTableInstance<T>;
  /** 원본 표 옵션. 누른 칸의 조건을 현재 표 검색 뒤에 추가한다. */
  detailTable?: KokoTableOptions<T>;
  /** 값과 축의 이름을 찾을 필드 목록. */
  fields?: readonly PivotField[];
  /** 표 위에서 이름·집계값·순위 조건을 한곳에서 고친다. */
  resultConditions?: boolean;
  /** 보기 — 주면 제어 */
  view?: PivotViewMode;
  /**
   * 처음 보기.
   * @default "table"
   */
  defaultView?: PivotViewMode;
  /** 표와 차트를 바꿨을 때. */
  onViewChange?: (view: PivotViewMode) => void;
  /** 차트 종류 — "auto" 면 값 · 축에 맞게 추천 */
  chartMark?: PivotChartMark | "auto";
  /**
   * 처음 차트 종류.
   * @default "auto"
   */
  defaultChartMark?: PivotChartMark | "auto";
  /** 차트 종류를 바꿨을 때. */
  onChartMarkChange?: (mark: PivotChartMark | "auto") => void;
  /** 차트의 가로축 — 행 그룹("rows")과 열 그룹("columns") 중 하나 */
  chartX?: "rows" | "columns";
  /**
   * 처음 가로축.
   * @default "rows"
   */
  defaultChartX?: "rows" | "columns";
  /** 가로축을 바꿨을 때. */
  onChartXChange?: (x: "rows" | "columns") => void;
  /** 그릴 값 키 — 주면 제어. 없으면 첫 값 */
  valueKey?: string;
  /** 그릴 값을 바꿨을 때. */
  onValueKeyChange?: (valueKey: string) => void;
  /** 결과에서 선택한 값의 보기 방식을 바꾼다 */
  showAsPicker?: boolean;
  /** 소계 위치, 축별 총계, 단계별 칸 나눔을 결과 위에서 바꾼다. */
  layoutPicker?: boolean;
  /** 결과 표의 CSV와 칸 선택 복사 단추를 보인다. */
  exportable?: boolean;
  /** 전체 그룹 파일과 인쇄. 쪽을 받는 경우 조회 함수를 반드시 연결한다. */
  output?: PivotOutputOptions;
  /** 결과 전체 화면 전환 */
  fullscreen?: boolean;
  /** 별도 머리 제목 — 생략하면 영역 이름으로만 "집계 결과"를 쓴다 */
  title?: ReactNode;
  /** 머리 오른쪽(전환 앞)에 둘 것 — 내보내기 단추 등 */
  actions?: ReactNode;
  /** 표 머리와 차트 눈금 · 범례 · 툴팁에 같은 라벨을 그린다 */
  renderLabel?: PivotTableProps["renderLabel"];
  /** 표 · 차트 칸의 값 글 */
  formatValue?: (value: number) => string;
  /** 표에 넘길 props(`pivot` · `valueKey` 빼고) */
  tableProps?: Omit<PivotTableProps, "pivot" | "result" | "valueKey">;
  /** 그룹 페이지 넘김에 넘길 props — 일반 표의 `Pagination` 과 같다. 크기 후보 · 문구 · 이동 입력의 기본은 `KokoProvider defaults` */
  paginationProps?: Omit<PaginationProps<RowData>, "table" | "source" | "unit">;
  /** 차트에 넘길 props(`pivot` · `valueKey` 빼고) */
  chartProps?: Omit<PivotChartProps, "pivot" | "plan" | "valueKey" | "mark" | "x" | "onSwap" | "onResolvedMark">;
  /** 가장 바깥 요소에 더할 class. */
  className?: string;
}

/** 피벗 결과 머리(제목 · 값 고르기 · 표/차트 전환)와 표 또는 차트. */
export const PivotView = replaceable("PivotView", function PivotView<T extends RowData>({
  pivot, spec: specProp, table, detailTable, fields, resultConditions, view: viewProp, defaultView = "table", onViewChange, valueKey: valueKeyProp, onValueKeyChange,
  chartMark, defaultChartMark = "auto", onChartMarkChange, chartX, defaultChartX = "rows", onChartXChange,
  output, fullscreen, exportable = false, layoutPicker = false, showAsPicker = false, title, actions, renderLabel, formatValue, tableProps, paginationProps, chartProps, className,
}: PivotViewProps<T>) {
  const ui = useTableLabels().ui;
  const defaults = useTableDefaults();
  const { buttonVariants } = useVariants();
  // 머리에서 바꾼 정렬 · 열 순서까지 담긴 명세 — 앱이 직접 다루면 그것을 쓴다
  const spec = tableProps?.onSpecChange ? tableProps.spec ?? specProp : pivot.spec ?? specProp;
  const changeSpec = tableProps?.onSpecChange ?? pivot.setSpec;
  const [ownView, setOwnView] = useState(defaultView);
  const view = viewProp ?? ownView;
  const setView = (next: PivotViewMode) => {
    setSelection(undefined);
    if (viewProp === undefined) setOwnView(next);
    onViewChange?.(next);
  };
  const [ownMark, setOwnMark] = useState(defaultChartMark);
  const [resolvedMark, setResolvedMark] = useState<PivotChartMark>();
  const mark = chartMark ?? ownMark;
  const [ownX, setOwnX] = useState(defaultChartX);
  const x = chartX ?? ownX;
  const swapAxes = () => {
    const next = x === "rows" ? "columns" : "rows";
    if (chartX === undefined) setOwnX(next);
    onChartXChange?.(next);
  };
  const labels = usePivotConfig({ spec: spec ?? EMPTY_SPEC, onChange: noop, table, fields });
  const keys = pivot.result?.valueKeys ?? spec?.values.map(valueKeyOf) ?? [];
  const nameOf = new Map(labels.values.map((v) => [v.key, v.label]));
  const [sideBySide, setSideBySide] = useState(false);
  // 값을 한 표에 함께 놓는 것은 표에서만 — 차트는 고른 값 하나를 그린다
  const canShowAll = view === "table" && tableProps?.showAllValues === undefined;
  const allValues = canShowAll && sideBySide && keys.length > 1;
  const [ownKey, setOwnKey] = useState<string>();
  const wanted = valueKeyProp ?? ownKey;
  const valueKey = wanted && keys.includes(wanted) ? wanted : keys[0];
  const setValueKey = (next: string) => {
    setSelection(undefined);
    if (valueKeyProp === undefined) setOwnKey(next);
    onValueKeyChange?.(next);
  };

  // 모서리 칸 — 지금 보이는 단계 이름. 빈 축은 머리에 이미 전체가 있어 생략한다.
  const visible = (axis: "rows" | "columns") => pivotLevelLabels(pivot.levels[axis].slice(pivot.path[axis].length, pivot.depth[axis]), ui).join(" › ");
  // 열이 여러 단계면 그 이름은 모서리의 깊이 고르기에 이미 있다
  const columnName = pivot.levels.columns.length > 1 ? "" : visible("columns");
  const corner = !pivot.levels.rows.length ? columnName : spec
    ? (pivot.levels.rows.length > 1 ? "" : visible("rows")) + (columnName ? ` ＼ ${columnName}` : "")
    : undefined;
  const format = formatValue ? (value: unknown) => typeof value === "number" ? formatValue(value) : value == null ? "" : String(value) : undefined;
  const [layout, setLayout] = useState<Pick<PivotTableProps, "layout" | "subtotalPosition" | "showRowTotal" | "showColumnTotal">>({});
  const settings = layoutPicker ? layout : {};
  const [picked, setPicked] = useState<{ cell: PivotCellClick; title: string; context: string }>();
  const where = table && detailTable ? conditions(table.request) : undefined;
  const context = detailTable ? JSON.stringify([
    where && { ...where, virtualColumns: usedFormulas(where, [...filteredIds(where), ...(spec?.axes.flat().map(axis => axis.source) ?? [])]) },
    spec?.axes, pivot.path, pivot.depth,
  ]) : "";
  const selected = picked?.context === context ? picked : undefined;
  const detailInitial = detailTable && selected?.cell.filter && sourceConditions(detailTable, where, selected.cell.filter, table?.state.virtualColumnNames);
  const region = useRef<HTMLElement>(null);
  const [selection, setSelection] = useState<Set<string>>();
  const [copyFailed, setCopyFailed] = useState(false);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>();
  const changeLayout = (next: typeof layout) => {
    setSelection(undefined);
    setLayout({ ...layout, ...next });
  };
  const [previous, setPrevious] = useState(pivot.result);
  if (previous !== pivot.result) {
    setPrevious(pivot.result);
    setSelection(undefined);
    setCollapsed(undefined);
  }
  const paging = pivot.paging;
  const can = (action: "copy" | "fullscreen" | "csv") => output?.can?.(action) !== false && paging?.can(action) !== false;
  const [expandedView, expand] = useState(false);
  const full = expandedView && fullscreen && can("fullscreen");
  useEffect(() => {
    if (!full) return;
    const escape = (event: KeyboardEvent) => {
      // 열린 메뉴가 먼저 닫히며 막아 둔 Esc 는 건너뛴다
      if (event.key === "Escape" && !event.defaultPrevented) expand(false);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [full]);
  const selecting = exportable && can("copy") && view === "table" ? selection : undefined;
  const props = resolvePivotProps({ ...tableProps, ...settings }, defaults);
  const shownSpec = spec;
  const result = pivot.result;
  const outputSettings = result && {
      valueKeys: (props.showAllValues ?? sideBySide) ? keys : [valueKey],
      valueLabels: props.valueLabels ?? Object.fromEntries(nameOf),
      // 파일에서는 단계마다 열 이름을 붙인다 — 화면처럼 위 단계와 묶어 줄이지 않는다
      rowLabels: props.rowLabels ?? pivot.levels.rows.slice(pivot.path.rows.length, pivot.depth.rows).map(level => pivotLevelLabels([level], ui)[0]!),
      layout: props.layout, subtotalPosition: props.subtotalPosition,
      showRowTotal: props.showRowTotal, showColumnTotal: props.showColumnTotal,
      totalLabel: props.totalLabel ?? ui.pivotTotal,
      collapsed: props.collapsed ?? collapsed ?? initialCollapsedKeys(result.rows, props.defaultCollapsed),
  };
  const download = () => {
    if (!result || !outputSettings || paging || !can("csv")) return;
    downloadCsvText(pivotToCsv(shownSpec ? orderPivotColumns(result, shownSpec) : result, outputSettings), "pivot");
  };
  const copy = async () => {
    // 칸을 누른 차례와 상관없이 현재 표의 행과 열 순서로 복사한다.
    const rows = Array.from(region.current!.querySelectorAll("tr")).map(row =>
      Array.from(row.querySelectorAll('[data-pivot-cell][aria-pressed="true"]'), cell =>
        escapeSpreadsheetFormula((cell.textContent ?? "").replace(/[\r\n\t]/g, " "))));
    const text = rows.filter(row => row.length).map(row => row.join("\t")).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setSelection(undefined);
    } catch {
      setCopyFailed(true);
    }
  };
  const onCellClick = selecting ? (cell: PivotCellClick) => {
    const key = JSON.stringify([cell.row?.key ?? null, cell.leafKey, cell.valueKey]);
    const next = new Set(selecting);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelection(next);
  } : detailTable ? (cell: PivotCellClick) => {
    tableProps?.onCellClick?.(cell);
    if (!cell.filter) return;
    const title = [cell.row?.label, cell.leafKey && pivot.result?.leafLabels[cell.leafKey]?.join(" › ")].filter(Boolean).join(" · ");
    setPicked({ cell, title, context });
  } : tableProps?.onCellClick;
  const busy = pivot.status === "refreshing";

  return (
    <section ref={region} style={full ? { position: "fixed", inset: 0, background: "Canvas", color: "CanvasText", padding: 16, overflow: "auto", zIndex: 1200 } : undefined} className={cn("koko-pivot-view @container flex min-w-0 flex-1 flex-col gap-3", className)} data-koko-pivot-view={view} aria-label={title == null ? ui.pivotResult : undefined}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-h-8 min-w-0 flex-auto flex-wrap items-center gap-x-3 gap-y-2">
          {title != null && <h3 className="m-0! text-[15px]! font-semibold">{title}</h3>}
          {keys.length > 1 && valueKey ? (
            <div className="max-w-full min-w-0 text-base font-semibold">
              <SingleSelect
                label={ui.pivotValuePick} value={allValues ? ALL_VALUES : valueKey} className={pivotSelectClass}
                items={[...keys.map((key) => ({ value: key, label: nameOf.get(key) ?? key })), ...(canShowAll ? [{ value: ALL_VALUES, label: ui.pivotSideBySide }] : [])]}
                onValueChange={(next) => {
                  setSideBySide(next === ALL_VALUES);
                  if (next === ALL_VALUES) setSelection(undefined);
                  else setValueKey(next);
                }}
              />
            </div>
          ) : valueKey ? <h3 className="m-0! truncate text-base! font-semibold">{nameOf.get(valueKey) ?? valueKey}</h3> : null}
          {showAsPicker && !allValues && !spec?.compare && valueKey && pivot.setShowAs && (
            <SingleSelect label={ui.pivotShowAs} className={pivotSelectClass} items={Object.entries(ui.pivotShowAsModes).map(([value, label]) => ({ value, label }))}
              value={pivot.result?.showAs?.[valueKey] ?? "value"}
              onValueChange={mode => pivot.setShowAs?.(valueKey, mode as PivotShowAs)} />
          )}
          {busy && <Spinner />}
        </div>
        {layoutPicker && view === "table" && (
          <Popover>
            <PopoverTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>{ui.pivotLayout}</PopoverTrigger>
            <PopoverContent align="end" aria-label={ui.pivotLayout} className={pivot.levels.rows.length > 1 ? "w-72" : "min-w-40"}>
              {pivot.levels.rows.length > 1 && <>
                <Field label={ui.pivotRowDepth}>
                  <SingleSelect className={control} label={ui.pivotLayoutRows}
                    items={[{ value: "compact", label: ui.pivotCompact }, { value: "tabular", label: ui.pivotTabular }]}
                    value={props.layout}
                    onValueChange={v => changeLayout({ layout: v as PivotTableProps["layout"] })} />
                </Field>
                <Field label={ui.pivotSubtotal}>
                  <SingleSelect className={control} label={ui.pivotSubtotal}
                    items={Object.entries(ui.pivotPositions).map(([value, label]) => ({ value, label }))}
                    value={props.subtotalPosition}
                    onValueChange={v => changeLayout({ subtotalPosition: v as PivotTableProps["subtotalPosition"] })} />
                </Field>
              </>}
              {(["showRowTotal", "showColumnTotal"] as const).map(key => (
                <label key={key} className="flex h-8 cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={props[key]}
                    onChange={e => changeLayout({ [key]: e.target.checked })} />
                  {key === "showRowTotal" ? ui.pivotRowTotal : ui.pivotColumnTotal}
                </label>
              ))}
            </PopoverContent>
          </Popover>
        )}
        {fullscreen && can("fullscreen") && <ToolButton aria-pressed={!!full} onClick={() => expand(!full)}>{full ? ui.pivotExitFullscreen : ui.pivotFullscreen}</ToolButton>}
        {view === "table" && outputSettings && (output || (exportable && paging)) &&
          <PivotOutput pivot={pivot} spec={shownSpec} settings={{ ...outputSettings, formatValue: props.formatValue ?? format }} output={output ?? {}} />}
        {exportable && view === "table" && result && !paging && !output && <ToolButton onClick={download}>{ui.pivotCsv}</ToolButton>}
        {exportable && can("copy") && view === "table" && result && <>
          <ToolButton aria-pressed={!!selection}
            onClick={() => { setSelection(selection ? undefined : new Set()); setCopyFailed(false); }}>
            {selection ? ui.cancel : ui.pivotSelectCells}
          </ToolButton>
          {selection && <Button size="sm" disabled={!selection.size} onClick={copy}>{ui.pivotCopyCells} ({selection.size})</Button>}
          {selection && copyFailed && <span role="alert">{ui.pivotCopyFailed}</span>}
        </>}
        {actions}
        {view === "chart" && (
          <div className="w-44 max-w-full text-sm @max-[32rem]:order-last @max-[32rem]:w-full">
            <SingleSelect
              label={ui.pivotChartType} value={mark} className="w-full border-solid"
              items={Object.entries(ui.pivotChartMarks).map(([value, label]) => ({
                value,
                label: value === "auto" && mark === "auto" && resolvedMark ? `${label} · ${ui.pivotChartMarks[resolvedMark]}` : label,
              }))}
              onValueChange={(value) => {
                const next = value as PivotChartMark | "auto";
                if (chartMark === undefined) setOwnMark(next);
                onChartMarkChange?.(next);
              }}
            />
          </div>
        )}
        <div
          role="radiogroup" aria-label={ui.pivotView} className="ml-auto inline-flex shrink-0 rounded-lg bg-muted p-0.5" data-koko-pivot-toggle=""
          onKeyDown={(event) => {
            if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
            event.preventDefault();
            const next = view === "table" ? "chart" : "table";
            setView(next);
            (event.currentTarget.querySelector(`[data-mode="${next}"]`) as HTMLElement | null)?.focus();
          }}
        >
          {(["table", "chart"] as const).map((mode) => {
            const checked = view === mode;
            const Icon = mode === "table" ? TableIcon : ChartBarIcon;
            return (
              <button
                key={mode} type="button" role="radio" aria-label={mode === "table" ? ui.pivotViewTable : ui.pivotViewChart} aria-checked={checked} tabIndex={checked ? 0 : -1} data-mode={mode} onClick={() => setView(mode)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  checked ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon size={16} /><span className="@max-[42rem]:hidden">{mode === "table" ? ui.pivotViewTable : ui.pivotViewChart}</span>
              </button>
            );
          })}
        </div>
      </header>
      {resultConditions && spec && changeSpec && <PivotResultConditions
        spec={{ ...spec, depth: pivot.depth, path: {
          rows: pivot.path.rows.map(step => step.value), columns: pivot.path.columns.map(step => step.value),
        } }}
        onSpecChange={next => {
          // 갈래와 깊이는 화면의 현재 위치이다. 조건을 바꿔도 프리셋의 시작 위치에 덮어쓰지 않는다.
          const { path: _path, depth: _depth, ...changes } = next;
          changeSpec({ ...changes, ...(spec.path && { path: spec.path }), ...(spec.depth && { depth: spec.depth }) });
        }}
        result={pivot.result} fields={labels.fields} valueLabels={Object.fromEntries(nameOf)} />}
      {pivot.result?.hasHaving && <small>{ui.pivotBeforeHaving}</small>}
      {view === "table"
        ? <PivotTable renderLabel={renderLabel} showAllValues={sideBySide} valueLabels={Object.fromEntries(nameOf)} corner={corner} formatValue={format} {...tableProps} {...settings} spec={spec}
            copySelection={selecting} onCollapsedChange={next => {
              setCollapsed(next);
              setSelection(undefined);
              tableProps?.onCollapsedChange?.(next);
            }} onCellClick={onCellClick} pivot={pivot} valueKey={valueKey} />
        : <PivotChart renderLabel={renderLabel} formatValue={formatValue} {...chartProps} mark={mark === "auto" ? undefined : mark} x={x} onSwap={swapAxes} onResolvedMark={setResolvedMark} pivot={pivot} valueKey={valueKey} />}
      {paging && pivot.result && <Pagination unit="groups" {...paginationProps} source={{
        getPagination: () => ({ pageIndex: paging.page, pageSize: paging.pageSize, pageCount: paging.pageCount, total: paging.groupCount ?? 0 }),
        setPageIndex: paging.setPage, setPageSize: paging.setPageSize,
      }} />}
      {detailTable && selected && detailInitial && (
        <section aria-label={ui.pivotSourceRows} className="flex min-w-0 flex-col gap-2">
          <button type="button" className="self-start rounded-full bg-muted px-3 py-1 text-sm" onClick={() => setPicked(undefined)}>
            {ui.pivotCell}: {selected.title} ×
          </button>
          <DetailRows key={JSON.stringify([context, selected.cell.filter, detailInitial.formulaColumns])} options={{
            ...detailTable, urlSync: false,
            features: { ...detailTable.features, filters: false },
            initial: { ...detailTable.initial, page: 0, ...detailInitial },
          }} />
        </section>
      )}
    </section>
  );
});

// 값 키와 겹치지 않을 선택지
const ALL_VALUES = "\u0000all";
const EMPTY_SPEC: PivotSpec = { axes: [[], []], values: [] };
const noop = () => {};

const filteredIds = ({ columnFilters, filterStages }: TableConditions) =>
  [...(columnFilters ?? []), ...(filterStages ?? []).flatMap(stage => stage.columnFilters)].map(filter => filter.id);

/** 이름이 불린 식 열만 — 아무도 안 쓰는 식은 원본 행을 바꾸지 않는다 */
const usedFormulas = (where: TableConditions | undefined, ids: readonly string[]) =>
  Object.entries(where?.virtualColumns ?? {}).filter(([slot]) => ids.includes(slot));

/**
 * 원본 행 표의 처음 조건 — 표의 지금 조건 뒤에 누른 칸의 조건을 건다.
 * 조건이 쓰는 식은 원본 행 표가 둔 식 뒤에 더하고, 조건의 열 이름을 그 자리(`vc_N`)로 바꾼다.
 */
function sourceConditions<T extends RowData>(detail: KokoTableOptions<T>, where: TableConditions | undefined, cell: FilterStage[], names: unknown) {
  const formulaColumns = [...(detail.initial?.formulaColumns ?? [])];
  // 원본 행 표가 같은 이름의 열을 스스로 두었으면 그 열로 거른다
  const declared = new Set(flattenColumnDefs(detail.columns).map(columnKey));
  const slots = new Map<string, string>();
  for (const [slot, formula] of usedFormulas(where, filteredIds({ ...where, filterStages: [...(where?.filterStages ?? []), ...cell] }))) {
    if (declared.has(slot)) continue;
    const same = formulaColumns.findIndex(own => own.expr === formula.expr && (own.type ?? "number") === (formula.type ?? "number"));
    slots.set(slot, `vc_${same < 0 ? formulaColumns.push({ ...formula, name: (names as Record<string, string> | undefined)?.[slot] ?? slot }) : same + 1}`);
  }
  const at = (id: string) => slots.get(id) ?? id;
  const moved = <S extends Pick<TableConditions, "columnFilters" | "columnFilterFns">>(part: S): S => ({
    ...part,
    columnFilters: part.columnFilters?.map(filter => ({ ...filter, id: at(filter.id) })),
    ...(part.columnFilterFns && { columnFilterFns: Object.fromEntries(Object.entries(part.columnFilterFns).map(([id, operator]) => [at(id), operator])) }),
  });
  const base = where && moved(where);
  return {
    ...(base && {
      filters: Object.fromEntries((base.columnFilters ?? []).map(filter => [filter.id, filter.value])),
      operators: base.columnFilterFns, search: base.globalFilter,
    }),
    formulaColumns,
    filterStages: [...(where?.filterStages?.map(moved) ?? detail.initial?.filterStages ?? []), ...cell.map(moved)],
  };
}

/** 도구 막대 단추 — 옆의 메뉴 · 팝오버 단추와 같은 모양(`buttonVariants`) */
function ToolButton(props: ComponentProps<"button">) {
  const { buttonVariants } = useVariants();
  return <button type="button" className={buttonVariants({ variant: "outline", size: "sm" })} {...props} />;
}

function DetailRows<T extends RowData>({ options }: { options: KokoTableOptions<T> }) {
  const table = useKokoTable(options);
  return <KokoTable table={table} />;
}
