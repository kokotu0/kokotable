'use client';
import { pivotNumberFormat } from "./pivot";
import type { PivotResult } from "../../../../core/src/pivot/runClientPivot";
import type { PivotChartMark, PivotChartPlan } from "../../../../core/src/pivot/chart";
import { formatLocaleNumber } from "../../../../core/src/defaults";
import { useAppDefaults } from "../../../../core/src/options/appDefaults";
import { useTableLabels } from "../provider";

/** 계열 색 — 없으면 `--koko-chart-1`…`8`(기본은 색각 이상에도 이웃끼리 구분되는 여덟 색), 그 뒤는 회색 */
export type PivotSeriesColor = (series: { key: string; label: string; other?: boolean }, index: number) => string;

/** `usePivotChartModel` 의 옵션 */
export interface UsePivotChartModelOptions {
  /** `pivot.chart(valueKey)` 의 결과 */
  plan: PivotChartPlan | undefined;
  /** 값의 표시 형식을 읽을 피벗 결과 */
  result?: PivotResult;
  /** 그릴 값의 키. 없으면 결과의 첫 값. */
  valueKey?: string;
  /** 값 글 — 없으면 앱 로캘의 천 단위(100 미만은 소수 둘째 자리까지). */
  formatValue?: (value: number) => string;
  /** 계열마다 색을 정한다. 없으면 `--koko-chart-1`…`8`. */
  seriesColor?: PivotSeriesColor;
}

/** 차트의 계열 하나 */
export interface PivotChartSeries {
  /** 계열의 키. */
  key: string;
  /** 범례에 보일 이름. */
  label: string;
  /** 계열의 CSS 색. */
  color: string;
  /** 색 수를 넘은 갈래를 모은 '기타' 인가. */
  other: boolean;
}

/** 차트의 눈금(가로축) 하나와 계열별 값 */
export interface PivotChartTick {
  /** 눈금의 키. */
  key: string;
  /** 위 단계 이름까지 붙인 이름("2026년 4분기") */
  label: string;
  /** 짧은 이름(마지막 단계) */
  short: string;
  /** 계열 순서대로 — 값이 없으면 `null` */
  values: Array<number | null>;
  /** 계열 값의 합(없는 값은 빼고) */
  total: number;
}

/** `usePivotChartModel` 의 결과 — 그리는 부품이 읽을 값 */
export interface PivotChartModel {
  /** 그릴 모양 — `"empty"` 는 그릴 값이 없음 */
  mark: PivotChartMark | "empty";
  /** 색으로 나뉜 계열. */
  series: PivotChartSeries[];
  /** 가로축의 눈금과 계열별 값. */
  ticks: PivotChartTick[];
  /** 값 축의 범위 — 0 을 늘 포함한다. 쌓는 모양은 눈금마다의 합 기준 */
  domain: [number, number];
  /** 값 축의 깔끔한 눈금(0 · 1만 · 2만 …) */
  axisTicks: number[];
  /** 범례가 필요한가 — 계열이 둘 이상 */
  legend: boolean;
  /** 쌓지 않은 까닭 · 접은 갈래 · 히트맵 안내 — 화면 문구 */
  notes: string[];
  /** 값을 화면 글로 — 없는 값은 `—`. */
  format(value: number | null | undefined): string;
  /** 값 축 눈금 글 — 1만 이상은 줄여 쓴다 */
  formatAxis(value: number): string;
  /** 0 에서 값까지의 가로 위치(0–1) — `[시작, 끝]` */
  span(value: number): [number, number];
}

/** 기본 계열 색 — 앞의 셋은 서로 다 구분되고, 여덟 색은 이웃끼리 색각 이상에도 구분된다 */
const CHART_COLORS: ReadonlyArray<readonly [string, string]> = [
  ["#2a78d6", "#3987e5"], ["#eb6834", "#d95926"], ["#1baf7a", "#199e70"], ["#eda100", "#c98500"],
  ["#e87ba4", "#d55181"], ["#008300", "#0ca30c"], ["#6250d6", "#9085e9"], ["#e34948", "#e66767"],
];
const OTHER_COLOR = "var(--koko-chart-other, color-mix(in srgb, currentColor 32%, transparent))";

/**
 * 계열 순서의 기본 색 — `--koko-chart-1`…`8` 을 먼저 보고, 없으면 밝은 · 어두운 화면에 맞춘 기본 색.
 * 여덟을 넘는 계열은 돌려 쓰지 않고 회색이다(차트 추천이 열 개 넘는 계열을 '기타'로 접는다).
 * @param index - 계열 순서(0 부터).
 */
export function pivotChartColor(index: number): string {
  const pair = CHART_COLORS[index];
  return pair ? `var(--koko-chart-${index + 1}, light-dark(${pair[0]}, ${pair[1]}))` : OTHER_COLOR;
}

/** 0 을 포함한 범위의 깔끔한 눈금 — 4~6개 */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const start = Math.floor(lo / step) * step;
  const out: number[] = [];
  for (let v = start; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
  if (out[out.length - 1]! < hi) out.push(Number((out[out.length - 1]! + step).toPrecision(12)));
  return out;
}

/**
 * 피벗 차트 추천(`pivot.chart()`)을 그리기 좋은 꼴로 — 눈금마다 계열 값, 색, 범위, 눈금 글, 안내 문구.
 * 그리는 부품(`PivotChart`)은 이 값만 읽고 모양을 정한다. 앱 차트 라이브러리로 그릴 때도 이것을 쓸 수 있다.
 */
export function usePivotChartModel({ plan, result, valueKey, formatValue, seriesColor }: UsePivotChartModelOptions): PivotChartModel {
  const ui = useTableLabels().ui;
  const locale = useAppDefaults().locale;
  const numberFormat = pivotNumberFormat(result, valueKey ?? result?.valueKeys[0] ?? "", locale);
  const format = (value: number | null | undefined) => {
    if (value === null || value === undefined || !Number.isFinite(value)) return "—";
    if (formatValue) return formatValue(value);
    if (numberFormat) return numberFormat(value);
    // 평균처럼 소수가 붙는 큰 값은 막대 옆에서 읽기 어렵다 — 100 이상은 정수로, 그 아래는 둘째 자리까지
    return formatLocaleNumber(value, { maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 2 }, locale);
  };
  const formatAxis = numberFormat ?? ((value: number) => Math.abs(value) >= 10_000
    ? formatLocaleNumber(value, { notation: "compact", maximumFractionDigits: 1 }, locale)
    : formatLocaleNumber(value, { maximumFractionDigits: 2 }, locale));
  const empty: PivotChartModel = {
    mark: "empty", series: [], ticks: [], domain: [0, 1], axisTicks: [0, 1], legend: false, notes: [], format, formatAxis,
    span: () => [0, 0],
  };
  if (!plan) return empty;

  const series: PivotChartSeries[] = (plan.series.length ? plan.series : [{ key: "", label: "" }]).map((s, i) => ({
    key: s.key,
    label: "other" in s && s.other ? ui.pivotChartOther : s.key === "" && s.label ? ui.pivotAll : s.label,
    other: !!("other" in s && s.other),
    color: seriesColor ? seriesColor(s, i) : "other" in s && s.other ? OTHER_COLOR : pivotChartColor(i),
  }));
  const index = new Map(series.map((s, i) => [s.key, i]));
  const byTick = new Map<string, Array<number | null>>();
  for (const row of plan.rows) {
    const list = byTick.get(row.x) ?? series.map(() => null);
    const i = index.get(row.color ?? series[0]!.key) ?? 0;
    list[i] = row.value;
    byTick.set(row.x, list);
  }
  const ticks: PivotChartTick[] = plan.ticks.map((t) => {
    const values = byTick.get(t.key) ?? series.map(() => null);
    const short = t.other ? ui.pivotChartOther : t.key === "" ? ui.pivotAll : t.label;
    return {
      key: t.key, short, label: t.band ? `${t.band} ${short}` : short, values,
      total: values.reduce<number>((sum, v) => sum + (v ?? 0), 0),
    };
  });
  const any = ticks.some((t) => t.values.some((v) => v !== null));
  if (!any) return { ...empty, series, ticks };

  // 쌓은 막대에 음수가 섞이면 부분의 합이 길이가 아니다 — 나란히 그린다
  let mark: PivotChartMark = plan.mark;
  const negative = ticks.some((t) => t.values.some((v) => (v ?? 0) < 0));
  if (negative && !plan.explicit && mark === "stackedBar") mark = "groupedBar";
  if (negative && !plan.explicit && mark === "stackedArea") mark = "line";
  const stacked = mark === "stackedBar" || mark === "stackedArea";
  // 고른 누적 모양은 양수와 음수를 0 위 · 아래로 따로 쌓는다.
  let lo = 0;
  let hi = 0;
  for (const tick of ticks) {
    let positive = 0;
    let negative = 0;
    for (const v of tick.values) {
      if (v === null) continue;
      if (v < 0) negative = stacked ? negative + v : Math.min(negative, v);
      else positive = stacked ? positive + v : Math.max(positive, v);
    }
    lo = Math.min(lo, negative);
    hi = Math.max(hi, positive);
  }
  const axisTicks = niceTicks(lo, hi === lo ? lo + 1 : hi);
  const domain: [number, number] = mark === "line" || mark === "area" || mark === "stackedArea"
    ? [Math.min(axisTicks[0]!, lo), Math.max(axisTicks[axisTicks.length - 1]!, hi)]
    : [lo, hi === lo ? lo + 1 : hi];
  const width = domain[1] - domain[0] || 1;
  const pos = (v: number) => (v - domain[0]) / width;

  const notes: string[] = [];
  if (mark === "bar" && series.length > 1) notes.push(ui.pivotChartMultipleBars);
  if (mark === "heatmap" && !plan.explicit) notes.push(ui.pivotChartHeatmap);
  if (plan.noteKind === "notAdditive") notes.push(ui.pivotChartNoteNotAdditive);
  else if (plan.noteKind === "ordered") notes.push(ui.pivotChartNoteOrdered);
  else if (plan.noteKind === "stackedNotAdditive") notes.push(ui.pivotChartNoteStackedNotAdditive);
  else if (plan.noteKind === "stackedOrdered") notes.push(ui.pivotChartNoteStackedOrdered);
  else if (plan.note) notes.push(plan.note);
  const folded = (plan.ticks.some(t => t.other) ? plan.folded.ticks : 0)
    + (plan.series.some(s => s.other) ? plan.folded.series : 0);
  const omitted = plan.folded.ticks + plan.folded.series - folded;
  if (folded > 0) notes.push(ui.pivotChartFolded(folded));
  if (omitted > 0) notes.push(ui.pivotChartOmitted(omitted));

  return {
    mark, series, ticks, domain, axisTicks, legend: series.length > 1, notes, format, formatAxis,
    span: (value) => {
      const a = pos(0), b = pos(value);
      return a <= b ? [a, b] : [b, a];
    },
  };
}
