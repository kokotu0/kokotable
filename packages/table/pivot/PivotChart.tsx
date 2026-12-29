'use client';
import { pivotLevelLabels } from "./pivotLevelLabels";
import { replaceable } from "../replaceable";
import { useVariants } from "../ui";
// 피벗 차트 — `pivot.chart()` 의 추천 모양을 CSS · SVG 로 그린다(차트 라이브러리 없음). 값 · 색 · 눈금은 kokotable/renderers/core `usePivotChartModel`.
import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { PivotChartMark, PivotChartOptions, PivotChartPlan, PivotResult, PivotState } from "kokotable";
import { usePivotChartModel, useTableLabels, type PivotChartModel, type PivotChartTick, type PivotSeriesColor } from "kokotable/renderers/core";
import { cn } from "../../renderers/core/src/elements/controls";
import { ArrowUpDownIcon } from "../icons";
import { PivotStatus, PivotTable, type PivotTableProps } from "./PivotTable";

/** `PivotChart` 의 props — `pivot` 이나 이미 만든 추천(`plan`) 하나를 준다. */
export interface PivotChartProps extends PivotChartOptions {
  /** 막대 방향
   * @default "vertical"
   */
  orientation?: "vertical" | "horizontal";
  /** `usePivot` 의 결과 — 세는 중 · 오류를 그리고, 히트맵 추천이면 칸을 색칠한 표로 대신한다 */
  pivot?: PivotState;
  /** 이미 만든 추천(`planChart` · `pivot.chart()`) — `pivot` 을 주면 쓰지 않는다 */
  plan?: PivotChartPlan;
  /** 주면 범례 앞에 두 축의 이름과 축 전환 단추를 그린다 */
  onSwap?: () => void;
  /** 실제로 그린 모양을 알린다. 그릴 값이 없으면 `undefined` */
  onResolvedMark?: (mark: PivotChartMark | undefined) => void;
  /** 그릴 값 키 — 없으면 결과의 첫 값 */
  valueKey?: string;
  /** 눈금 · 범례 · 툴팁의 이름을 직접 그린다. */
  renderLabel?: PivotTableProps["renderLabel"];
  /** 값 글 — 막대 끝 · 툴팁. 기본은 앱 로캘의 천 단위 */
  formatValue?: (value: number) => string;
  /** 계열 색 — 기본은 `--koko-chart-1`…`8` */
  seriesColor?: PivotSeriesColor;
  /** 세로 막대 · 선 · 면적 차트의 높이(px).
   * @default 280
   */
  height?: number;
  /** 가로 막대 목록이 길면 이 높이에서 스크롤 */
  maxHeight?: number | string;
  /** 히트맵으로 대신할 때 표에 넘길 props */
  heatmapProps?: Omit<PivotTableProps, "pivot" | "result" | "valueKey" | "heatmap">;
  /** 차트에 더할 class. */
  className?: string;
}

/** 묶은 막대에서 계열 한 줄의 높이(막대 + 틈) */
const GROUP_ROW = 14;
/** 선 · 면적 차트에서 앱이 그리는 눈금 이름(`renderLabel`)의 너비 */
const CUSTOM_TICK = 80;
const paper = "var(--koko-panel-paper, var(--background, var(--color-background, Canvas)))";
const hairline = "color-mix(in srgb, currentColor 12%, transparent)";

/** 세로 · 가로 막대 · 쌓은 막대 · 묶은 막대 · 선 · 면적 차트. 히트맵 추천은 칸을 색칠한 피벗 표로 대신한다. */
export const PivotChart = replaceable("PivotChart", function PivotChart({
  pivot, renderLabel, plan: givenPlan, valueKey, mark, x, onSwap, onResolvedMark, orientation = "vertical", formatValue, seriesColor, height = 280, maxHeight, heatmapProps, className,
}: PivotChartProps) {
  const ui = useTableLabels().ui;
  const plan = pivot ? pivot.chart(valueKey, { mark, x }) : givenPlan;
  const model = { ...usePivotChartModel({ plan, result: pivot?.result, valueKey, formatValue, seriesColor }), renderLabel };
  useLayoutEffect(() => {
    onResolvedMark?.(model.mark === "empty" ? undefined : model.mark);
  }, [model.mark, onResolvedMark]);
  if (pivot && !pivot.result) return <PivotStatus pivot={pivot} />;
  // 원본 표를 쓰는 히트맵은 그 표에서 오류와 복구 수단을 한 번만 그린다.
  const native = model.mark === "heatmap" && !plan?.explicit && plan?.x.axis === "columns";
  return (
    <figure
      aria-label={ui.pivotChart} data-koko-pivot-chart={model.mark} aria-busy={pivot?.status === "refreshing" || undefined}
      className={cn("relative m-0 flex min-w-0 flex-col gap-3", className)}
    >
      {!native && pivot?.status === "error" && <PivotStatus pivot={pivot} />}
      <Legend model={model} pivot={pivot} x={plan?.x.axis ?? x} onSwap={pivot?.retainedSpec ? undefined : onSwap} />
      <ChartBody model={model} orientation={orientation} pivot={pivot} plan={plan} valueKey={valueKey} height={height} maxHeight={maxHeight} heatmapProps={heatmapProps} />
      {model.notes.length > 0 && (
        <figcaption className="flex flex-col gap-0.5 text-xs text-muted-foreground" data-koko-chart-notes="">
          {model.notes.map((note) => <span key={note}>{note}</span>)}
        </figcaption>
      )}
    </figure>
  );
});

type ChartModel = PivotChartModel & Pick<PivotChartProps, "renderLabel">;

function ChartBody({ model, pivot, plan, orientation, valueKey, height, maxHeight, heatmapProps }: {
  plan?: PivotChartPlan; orientation: PivotChartProps["orientation"];
  model: ChartModel; pivot?: PivotState; valueKey?: string; height: number; maxHeight?: number | string;
  heatmapProps?: PivotChartProps["heatmapProps"];
}) {
  const ui = useTableLabels().ui;
  switch (model.mark) {
    case "empty":
      return <div role="status" className="py-10 text-center text-sm text-muted-foreground">{ui.pivotChartEmpty}</div>;
    case "heatmap":
      // 가로축 눈금을 열로 놓는다. 원래 표와 같은 방향의 자동 히트맵은 단계와 합계도 살린다.
      if (pivot && !plan?.explicit && plan?.x.axis === "columns") {
        return <PivotTable renderLabel={model.renderLabel} {...heatmapProps} pivot={pivot} valueKey={valueKey} heatmap />;
      }
      const result = { ...heatmapResult(model, valueKey ?? pivot?.result?.valueKeys[0]),
        formatValue: pivot?.result?.formatValue, showAs: pivot?.result?.showAs };
      // 가공한 표에는 pivot을 넘기지 않으므로 이전 결과의 조작을 여기서 막는다.
      if (pivot?.retainedSpec) return <div inert><PivotTable renderLabel={model.renderLabel} {...heatmapProps} result={result}
        valueKey={valueKey} heatmap showTotal={false} sortable={false} columnDrag={false} resizable={false}
        enableColumnMenu={false} onSpecChange={undefined} onCellClick={undefined} onCollapsedChange={undefined}
        renderHeaderActions={undefined} copySelection={undefined} rowMenuItems={undefined} columnMenuItems={undefined} /></div>;
      return <PivotTable renderLabel={model.renderLabel} {...heatmapProps} result={result} valueKey={valueKey} heatmap showTotal={false} />;
    case "line": case "area": case "stackedArea":
      return <LineChart model={model} height={height} />;
    default:
      return <BarChart model={model} vertical={orientation === "vertical"} height={height} maxHeight={maxHeight} />;
  }
}

function heatmapResult(model: ChartModel, valueKey = "value"): PivotResult {
  const axis = ({ key, label }: { key: string; label: string }) => ({ key, label, value: key, source: "", depth: 0 });
  return {
    columns: model.ticks.map(axis),
    leafKeys: model.ticks.map((t) => t.key),
    leafLabels: Object.fromEntries(model.ticks.map((t) => [t.key, [t.label]])),
    rows: model.series.map((s, i) => ({
      ...axis(s), total: {}, count: 0,
      cells: Object.fromEntries(model.ticks.map((t) => [t.key, { [valueKey]: t.values[i] }])),
    })),
    valueKeys: [valueKey], grandTotal: {}, colTotals: {}, droppedColumns: 0,
  };
}

function Legend({ model, pivot, x = "rows", onSwap }: Pick<PivotChartProps, "pivot" | "x" | "onSwap"> & { model: ChartModel }) {
  const ui = useTableLabels().ui;
  const { buttonVariants } = useVariants();
  const heatmap = model.mark === "heatmap";
  const swatches = model.legend && !heatmap;
  if (pivot && (!pivot.levels.rows.length || !pivot.levels.columns.length)) return null;
  if (!swatches && !onSwap) return null;
  const field = (axis: "rows" | "columns") =>
    (pivot?.status === "ready" && pivotLevelLabels(pivot.levels[axis].slice(pivot.path[axis].length, pivot.depth[axis]), ui).join(" › "))
    || (axis === "rows" ? ui.pivotRowDepth : ui.pivotColumnDepth);
  return (
    <div className="flex items-center gap-3 overflow-x-auto text-xs whitespace-nowrap text-muted-foreground" data-koko-chart-legend={swatches ? "" : undefined}>
      {onSwap && (
        <div className="flex shrink-0 items-center gap-1">
          <span>{heatmap ? ui.pivotColumnDepth : ui.pivotChartAxis} <strong className="font-medium text-foreground">{field(x)}</strong></span>
          <button
            type="button" aria-label={ui.pivotChartSwap} title={ui.pivotChartSwap} aria-pressed={x === "columns"} onClick={onSwap}
            className={buttonVariants({ variant: "ghost", size: "icon", className: "size-7 rounded-md text-foreground focus-visible:ring-inset" })}
          >
            <ArrowUpDownIcon size={15} className="rotate-90" />
          </button>
          <span>{heatmap ? ui.pivotRowDepth : ui.pivotChartColor} <strong className="font-medium text-foreground">{field(x === "rows" ? "columns" : "rows")}</strong>{swatches && ":"}</span>
        </div>
      )}
      {swatches && (
        <ul className="m-0 flex shrink-0 list-none items-center gap-4 p-0">
          {model.series.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: s.color }} />
              <span title={s.label}>{model.renderLabel?.({ kind: "legend", key: s.key, label: s.label }) ?? s.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── 툴팁 ──

interface TipState { x: number; y: number; tick: PivotChartTick; active?: number }

function useTip() {
  const [tip, setTip] = useState<TipState | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const show = (event: ReactPointerEvent, tick: PivotChartTick, active?: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    setTip({ x: event.clientX - box.left, y: event.clientY - box.top, tick, active });
  };
  return { tip, ref, show, hide: () => setTip(null) };
}

function Tip({ tip, model, width }: { tip: TipState | null; model: ChartModel; width: number }) {
  if (!tip) return null;
  const left = Math.min(Math.max(tip.x + 14, 4), Math.max(4, width - 224));
  return (
    <div
      role="tooltip" data-koko-chart-tip=""
      className="pointer-events-none absolute z-10 flex max-w-[220px] flex-col gap-1 rounded-md border bg-popover px-2.5 py-2 text-xs text-popover-foreground shadow-md"
      // 위쪽에 자리가 없으면(첫 줄들) 포인터 아래에 띄운다
      style={tip.y > 150 ? { left, top: tip.y - 12, transform: "translateY(-100%)" } : { left, top: tip.y + 18 }}
    >
      <strong className="font-semibold">{model.renderLabel?.({ kind: "tooltip", key: tip.tick.key, label: tip.tick.label }) ?? tip.tick.label}</strong>
      {model.series.map((s, i) => (
        <span key={s.key} className={cn("flex items-center gap-1.5", tip.active !== undefined && tip.active !== i && "opacity-60")}>
          {model.legend && <span aria-hidden className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: s.color }} />}
          {model.legend && <span className="min-w-0 flex-1 truncate">{model.renderLabel?.({ kind: "tooltip", key: s.key, label: s.label }) ?? s.label}</span>}
          <span className="ml-auto tabular-nums font-medium">{model.format(tip.tick.values[i])}</span>
        </span>
      ))}
    </div>
  );
}

function useWidth<E extends HTMLElement>(fallback: number) {
  const ref = useRef<E>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => { if (el.clientWidth > 0) setWidth(el.clientWidth); };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

// ── 세로 · 가로 막대 — 같은 구간을 높이나 너비로 바꾼다 ──

function BarChart({ model, vertical, height, maxHeight }: {
  model: ChartModel; vertical: boolean; height: number; maxHeight?: number | string;
}) {
  const { tip, ref, show, hide } = useTip();
  const [box, width] = useWidth<HTMLDivElement>(600);
  const stacked = model.mark === "stackedBar";
  const grouped = !stacked && model.series.length > 1;
  const [lo, hi] = model.domain;
  const percent = (value: number) => `${100 * (value - lo) / (hi - lo)}%`;
  const plotHeight = Math.max(50, height - 56);
  const trackHeight = grouped ? model.series.length * GROUP_ROW : 20;
  // 연도 띠가 있는 눈금은 월이나 분기까지 읽혀야 같은 해 안에서 구별된다.
  const labelWidth = model.ticks.some(t => t.label !== t.short) ? 112 : 72;
  const minTick = Math.max(labelWidth, grouped ? model.series.length * 10 + 14 : 0);
  const axis = model.axisTicks.filter((t) => t >= lo && t <= hi);
  const axisWidth = Math.max(...axis.map((t) => model.formatAxis(t).length)) * 8 + 14;
  return (
    <div ref={ref} className="relative min-w-0" onPointerLeave={hide}>
      <div ref={box} className="overflow-auto" style={{ maxHeight: vertical ? undefined : maxHeight }} onScroll={hide}>
        <div className="relative" data-koko-chart-bars={vertical ? "vertical" : "horizontal"}
          style={vertical ? { minWidth: model.ticks.length * minTick + axisWidth, paddingLeft: axisWidth, paddingTop: 24, paddingBottom: 32 } : undefined}
        >
          {vertical && axis.map((t) => (
            <div key={t} className="pointer-events-none absolute right-0 h-px text-muted-foreground"
              style={{ left: axisWidth, bottom: 32 + plotHeight * (t - lo) / (hi - lo), backgroundColor: t === 0 ? "color-mix(in srgb, currentColor 32%, transparent)" : hairline }}>
              <span className="absolute right-full -translate-y-1/2 pr-2 text-[11px] whitespace-nowrap tabular-nums">{model.formatAxis(t)}</span>
            </div>
          ))}
          <ul className="m-0 grid list-none items-center p-0"
            style={vertical
              ? { gridTemplateColumns: `repeat(${model.ticks.length}, minmax(0, 1fr))` }
              : { gridTemplateColumns: "fit-content(42%) minmax(0, 1fr) auto", columnGap: 12, rowGap: grouped ? 10 : 6 }}
          >
            {model.ticks.map((tick) => {
              let positive = 0;
              let negative = 0;
              const total = model.format(stacked && tick.values.some((v) => v !== null) ? tick.total : tick.values[0]);
              return (
                <li key={tick.key} data-koko-chart-row={tick.key}
                  className={vertical ? "relative flex min-w-0 justify-center" : "contents"}
                  onPointerMove={(event) => show(event, tick)}
                >
                  <span title={tick.label} className={vertical
                    ? "absolute inset-x-1 top-full mt-2 truncate text-center text-xs text-muted-foreground"
                    : "min-w-0 truncate text-sm text-foreground"}>{model.renderLabel?.({ kind: "tick", key: tick.key, label: tick.label }) ?? tick.label}</span>
                  <span className="relative block" aria-hidden
                    style={vertical
                      ? { height: plotHeight, width: grouped ? "78%" : "58%", maxWidth: grouped ? 38 * model.series.length : 58 }
                      : { height: trackHeight }}
                  >
                    {!vertical && lo < 0 && <span className="absolute inset-y-0 w-px" style={{ left: percent(0), backgroundColor: hairline }} />}
                    {model.series.map((series, i) => {
                      const v = tick.values[i];
                      if (v === null || v === undefined || (stacked && !v)) return null;
                      const base = !stacked ? 0 : v < 0 ? negative : positive;
                      if (v < 0) negative += v;
                      else positive += v;
                      const from = percent(Math.min(base, base + v));
                      const length = `${100 * Math.abs(v) / (hi - lo)}%`;
                      const last = !stacked || !tick.values.slice(i + 1).some((other) => other && (other < 0) === (v < 0));
                      const color = { backgroundColor: series.color };
                      return (
                        <span key={series.key} data-koko-chart-bar="" className="absolute"
                          style={vertical ? {
                            ...color, bottom: from, height: length,
                            left: grouped ? `${100 * i / model.series.length}%` : 0,
                            width: grouped ? `calc(${100 / model.series.length}% - 2px)` : "100%",
                            borderRadius: !last ? 0 : v < 0 ? "0 0 4px 4px" : "4px 4px 0 0",
                          } : {
                            ...color, left: from, width: length,
                            top: grouped ? i * GROUP_ROW + 2 : 0, height: grouped ? GROUP_ROW - 4 : trackHeight,
                            borderRadius: !last ? 0 : v < 0 ? "4px 0 0 4px" : "0 4px 4px 0",
                          }}
                        />
                      );
                    })}
                  </span>
                  {grouped ? (
                    <span className={vertical ? "sr-only" : "flex flex-col text-right text-[11px] tabular-nums text-muted-foreground"}>
                      {model.series.map((series, i) => <span key={series.key} style={{ height: GROUP_ROW, lineHeight: `${GROUP_ROW}px` }}>
                        <span className="sr-only">{series.label} </span>{model.format(tick.values[i])}
                      </span>)}
                    </span>
                  ) : (
                    <span title={total} className={vertical
                      ? "absolute inset-x-0 mb-1 truncate text-center text-xs font-medium tabular-nums"
                      : "text-right text-sm font-medium tabular-nums"}
                      style={vertical ? { bottom: percent(positive) } : undefined}>{total}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <Tip tip={tip} model={model} width={width} />
    </div>
  );
}

// ── 선 · 면적 · 쌓은 면적 ──

function LineChart({ model, height }: { model: ChartModel; height: number }) {
  const ui = useTableLabels().ui;
  const [box, width] = useWidth<HTMLDivElement>(640);
  const [hover, setHover] = useState<number | null>(null);
  const { tip, ref, show, hide } = useTip();
  const n = model.ticks.length;
  const axisWidth = Math.max(...model.axisTicks.map((t) => model.formatAxis(t).length)) * 7 + 10;
  const pad = { top: 12, right: 12, bottom: 30, left: Math.max(36, axisWidth) };
  const chartWidth = Math.max(width, Math.min(10, n) * 48 + pad.left + pad.right);
  const innerW = Math.max(40, chartWidth - pad.left - pad.right);
  const innerH = Math.max(40, height - pad.top - pad.bottom);
  const [lo, hi] = model.domain;
  const x = (i: number) => pad.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => pad.top + (1 - (v - lo) / (hi - lo || 1)) * innerH;
  const stacked = model.mark === "stackedArea";
  const area = model.mark === "area" || stacked;

  // 쌓은 면적은 계열마다 아래 · 위 경계
  const positive = model.ticks.map(() => 0);
  const negative = model.ticks.map(() => 0);
  const layers = model.series.map((_, si) => model.ticks.map((tick, ti) => {
    const v = tick.values[si];
    if (tick.values.every((value) => value === null)) return null;
    if (!stacked) return v === null ? null : { y0: 0, y1: v };
    const base = (v ?? 0) < 0 ? negative : positive;
    const y0 = base[ti]!;
    const y1 = y0 + (v ?? 0);
    base[ti] = y1;
    return { y0, y1 };
  }));
  const segments = (points: Array<{ y0: number; y1: number } | null>) => {
    const out: Array<Array<{ i: number; y0: number; y1: number }>> = [];
    let run: Array<{ i: number; y0: number; y1: number }> = [];
    points.forEach((p, i) => {
      if (p) run.push({ i, ...p });
      else if (run.length) { out.push(run); run = []; }
    });
    if (run.length) out.push(run);
    return out;
  };
  const linePath = (run: Array<{ i: number; y1: number }>) => run.map((p, k) => `${k ? "L" : "M"}${x(p.i).toFixed(1)},${y(p.y1).toFixed(1)}`).join("");
  const areaPath = (run: Array<{ i: number; y0: number; y1: number }>) =>
    `${linePath(run)}${[...run].reverse().map((p) => `L${x(p.i).toFixed(1)},${y(p.y0).toFixed(1)}`).join("")}Z`;

  // 가로축 글 — 앞 글과 겹치면 건너뛴다(끝 글은 안쪽으로 붙인다)
  const xLabels: Array<{ i: number; label: string; at: number; anchor: "start" | "middle" | "end" }> = [];
  {
    let right = -Infinity;
    const widthOf = (text: string) => [...text].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e80 || /[MWmw@%]/.test(ch) ? 11 : /[A-Z]/.test(ch) ? 8.4 : 6.6), 0);
    model.ticks.forEach((tick, i) => {
      const chars = [...tick.short];
      const label = chars.length > 12 ? chars.slice(0, 11).join("") + "…" : tick.short;
      const w = model.renderLabel ? CUSTOM_TICK : widthOf(label);
      const cx = x(i);
      const anchor = cx - w / 2 < pad.left - 4 ? "start" : cx + w / 2 > pad.left + innerW + pad.right ? "end" : "middle";
      const left = anchor === "start" ? cx : anchor === "end" ? cx - w : cx - w / 2;
      if (left < right + 10) return;
      xLabels.push({ i, label, at: cx, anchor });
      right = left + w;
    });
  }
  const dots = n <= 36;

  const onMove = (event: ReactPointerEvent<SVGRectElement>) => {
    const rect = (event.currentTarget.ownerSVGElement ?? event.currentTarget).getBoundingClientRect();
    const px = event.clientX - rect.left - pad.left;
    const i = n <= 1 ? 0 : Math.min(n - 1, Math.max(0, Math.round((px / innerW) * (n - 1))));
    setHover(i);
    show(event, model.ticks[i]!);
  };

  return (
    <div ref={ref} className="relative min-w-0" onPointerLeave={() => { setHover(null); hide(); }}>
      <div ref={box} className="overflow-x-auto" onScroll={() => { setHover(null); hide(); }}>
        <svg width={chartWidth} height={height} role="img" aria-label={ui.pivotChart} className="block text-muted-foreground" style={{ minWidth: chartWidth }}>
          {model.axisTicks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={pad.left + innerW} y1={y(t)} y2={y(t)} style={{ stroke: t === 0 ? "color-mix(in srgb, currentColor 30%, transparent)" : hairline }} strokeWidth={1} />
              <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-current text-[11px] tabular-nums">{model.formatAxis(t)}</text>
            </g>
          ))}
          {xLabels.map(({ i, label, at, anchor }) => (
            model.renderLabel ? (
              <foreignObject key={model.ticks[i]!.key} x={at - (anchor === "start" ? 0 : anchor === "end" ? CUSTOM_TICK : CUSTOM_TICK / 2)}
                y={pad.top + innerH + 3} width={CUSTOM_TICK} height={26}>
                <div className="truncate text-[11px]" style={{ textAlign: anchor === "middle" ? "center" : anchor }}>
                  {model.renderLabel({ kind: "tick", key: model.ticks[i]!.key, label: model.ticks[i]!.label }) ?? label}
                </div>
              </foreignObject>
            ) : <text key={model.ticks[i]!.key} x={at} y={pad.top + innerH + 18} textAnchor={anchor} className="fill-current text-[11px]">
              <title>{model.ticks[i]!.label}</title>{label}
            </text>
          ))}
          {area && layers.map((points, si) => segments(points).map((run, k) => (
            <path key={`${si}-${k}`} d={areaPath(run)} style={{ fill: model.series[si]!.color, fillOpacity: stacked ? 0.26 : 0.12 }} />
          )))}
          {layers.map((points, si) => segments(points).map((run, k) => (
            <path key={`${si}-${k}`} d={linePath(run)} fill="none" style={{ stroke: model.series[si]!.color }} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          )))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + innerH} style={{ stroke: "color-mix(in srgb, currentColor 35%, transparent)" }} strokeWidth={1} />}
          {layers.map((points, si) => points.map((p, i) => p && (dots || hover === i) && (
            <circle
              key={`${si}-${i}`} cx={x(i)} cy={y(p.y1)} r={hover === i ? 4.5 : 3.5}
              style={{ fill: model.series[si]!.color, stroke: paper }} strokeWidth={2}
            />
          )))}
          <rect x={pad.left} y={pad.top} width={innerW} height={innerH} fill="transparent" onPointerMove={onMove} data-koko-chart-hit="" />
        </svg>
      </div>
      <Tip tip={tip} model={model} width={width} />
    </div>
  );
}
