import { visibleAnalysis } from "./analysis";
import { PIVOT_SEPARATOR, contractAggOf, valueKeyOf } from "./axes";
import { pivotSpecAtDepth, splitPivotPath, type PivotColumnSpec, type PivotResult, type PivotRowNode, type PivotSpec } from "./runClientPivot";
import type { ColumnTransform } from "./transforms";
import { bucketLabel, type BucketLabel } from "../grouping/transforms";

/** 차트 모양 — 그리기는 앱의 차트 라이브러리가 한다 */
export type PivotChartMark = "bar" | "stackedBar" | "groupedBar" | "line" | "area" | "stackedArea" | "heatmap";

/** 차트만 바꾼다 — 명세와 표의 축은 그대로 둔다 */
export interface PivotChartOptions {
  /** 지정하지 않으면 모양을 추천한다 */
  mark?: PivotChartMark;
  /** 가로축으로 쓸 그룹 — 기본은 행, 한 축만 있으면 그 축 */
  x?: "rows" | "columns";
}

/** `planChart` 의 결과 — 그릴 모양과 긴 꼴 자료 */
export interface PivotChartPlan {
  /** 그릴 모양. */
  mark: PivotChartMark;
  /** 지정한 모양이면 추천과 달리 음수가 있어도 쌓는 등 그대로 그린다 */
  explicit?: true;
  /** 가로축이 된 피벗 축 */
  x: { axis: "rows" | "columns"; time: boolean };
  /** 색(계열)이 된 축 — 한 갈래뿐이면 없다 */
  color?: { axis: "rows" | "columns" };
  /** 쌓지 않은 이유 또는 직접 쌓기를 골랐을 때 주의할 점 */
  note?: string;
  /** 더할 수 없는 값 · 순서 있는 계열. 직접 쌓기를 고르면 `stacked` 로 시작한다 */
  noteKind?: "notAdditive" | "ordered" | "stackedNotAdditive" | "stackedOrdered";
  /** 가로축 눈금 순서대로 — `band` 는 위 단계 이름(2026년 › 4분기의 "2026년"), `other` 는 넘쳐서 접은 "기타" */
  ticks: Array<{ key: string; label: string; band?: string; other?: boolean }>;
  /** 계열 순서대로 — `other` 는 넘쳐서 접은 "기타" */
  series: Array<{ key: string; label: string; other?: boolean }>;
  /** 긴 꼴 — 눈금 × 계열마다 한 줄. 값이 없으면 `null`(시간 축의 빈 칸은 합계 · 개수면 0) */
  rows: Array<{ x: string; color?: string; value: number | null }>;
  /** 넘쳐서 기타로 접었거나(더하는 값) 뺀(더할 수 없는 값) 눈금 · 계열 수 */
  folded: { ticks: number; series: number };
}

/** 계열이 이보다 많으면 상위 9 + 기타 */
const MAX_SERIES = 10;
/** 명목형 가로축이 이보다 많으면 상위 30 + 기타 */
const MAX_NOMINAL_TICKS = 50;
const KEEP_NOMINAL_TICKS = 30;
/** 순서형 가로축 눈금이 이보다 많으면 막대 대신 선 · 면적 */
const LINE_TICKS = 30;

const TIME: ReadonlySet<ColumnTransform> = new Set(["year", "quarter", "month", "week", "date", "year_month", "year_quarter"]);
const ORDERED: ReadonlySet<ColumnTransform> = new Set([...TIME, "day_of_week", "range_10k", "range_100k", "range_1m", "range_10m", "range_100m"]);
const OTHER_KEY = "__other__";

interface Leaf { key: string; label: string; band?: string; other?: boolean }

const transformOf = (axis: readonly PivotColumnSpec[]) => (axis[axis.length - 1]?.transform ?? "none") as ColumnTransform;

/**
 * 피벗 결과 → 차트 추천 모양 + 긴 꼴 자료. 지금 보이는 깊이 · 갈래 그대로(P1: 같은 레벨끼리만 견준다).
 *
 * - 가로축: 한 축만 있으면 그 축, 둘이면 행 그룹(`x: "columns"` 면 열 그룹). 색: 남은 축
 * - 넘침: 계열 10개 넘으면 상위 9 + 기타, 명목형 가로축 50개 넘으면 상위 30 + 기타, 둘 다 넘치면 히트맵
 * - 쌓기 추천: 합계 · 개수이고 색 축이 명목형일 때만(그 외는 `note` 로 안내)
 * - 겹치는 관계 갈래(한 주문의 여러 품목): 갈래의 합이 원본 소계와 다르거나 확인할 수 없으면 쌓지도 기타로 더하지도 않는다
 * - 모양: 고른 대로, 없으면 추천(순서형 가로축 눈금이 30개 넘으면 선 · 면적)
 * - 시간 축(연도 · 연-월 · 연-분기와 그 연도 띠)은 빈 기간을 채운다 — 합계 · 개수는 0
 *
 * @param result - 그 명세로 센 피벗 결과(`usePivot().result`).
 * @param spec - 깊이 · 경로를 담은 명세(`usePivot` 에 준 것 + 지금 깊이 · 경로면 결과와 맞는다).
 * @param options - 그릴 값 키(없으면 첫 값) · 모양 · 가로축 · 채운 기간의 이름(결과에 준 `bucketLabel` 과 같은 것).
 */
export function planChart(result: PivotResult, spec: PivotSpec, options: PivotChartOptions & { valueKey?: string; bucketLabel?: BucketLabel } = {}): PivotChartPlan {
  const request = pivotSpecAtDepth(spec);
  const { view } = splitPivotPath(request);
  const valueKey = options.valueKey ?? result.valueKeys[0]!;
  const value = spec.values.find((v) => valueKeyOf(v) === valueKey) ?? spec.values[0]!;
  const agg = contractAggOf(value.agg);
  const derived = !!visibleAnalysis(request).compare || !!value.ratio || (!!value.showAs && value.showAs !== "value");
  const additive = !derived && (agg === "SUM" || agg === "COUNT");

  // 두 축의 잎 — 행은 트리의 잎(지금 깊이), 열은 leaf 키
  const rowLeaves: Array<Leaf & { node: PivotRowNode }> = [];
  const walk = (nodes: PivotRowNode[], band: string[]) => {
    for (const node of nodes) {
      if (node.children?.length) walk(node.children, [...band, node.label]);
      else rowLeaves.push({ key: node.key, label: node.label, ...(band.length && { band: band.join(" ") }), node });
    }
  };
  walk(result.rows, []);
  const colLeaves: Leaf[] = result.leafKeys.map((key) => {
    const labels = result.leafLabels[key] ?? [key];
    return { key, label: labels[labels.length - 1]!, ...(labels.length > 1 && { band: labels.slice(0, -1).join(" ") }) };
  });
  const rowByKey = new Map(rowLeaves.map((r) => [r.key, r.node]));
  const cell = (rowKey: string, colKey: string): number | null => {
    const v = rowByKey.get(rowKey)?.cells[colKey]?.[valueKey];
    return typeof v === "number" ? v : null;
  };

  const rowT = transformOf(view.axes[0]);
  const colT = transformOf(view.axes[1]);
  const xAxis = !view.axes[1].length ? "rows" : !view.axes[0].length ? "columns" : options.x ?? "rows";
  const xT = xAxis === "rows" ? rowT : colT;
  const cT = xAxis === "rows" ? colT : rowT;
  let ticks: Leaf[] = xAxis === "rows" ? rowLeaves.map(({ key, label, band }) => ({ key, label, ...(band && { band }) })) : colLeaves;
  let series: Leaf[] = (xAxis === "rows" ? colLeaves : rowLeaves)
    .map(({ key, label, band }) => ({ key, label: band ? `${band} ${label}` : label }));
  const leafAxes = { ticks: view.axes[xAxis === "rows" ? 0 : 1], series: view.axes[xAxis === "rows" ? 1 : 0] };
  const totalOf = (axis: "rows" | "columns", key: string) =>
    (axis === "rows" ? rowByKey.get(key)?.total : result.colTotals[key])?.[valueKey];
  const at = (tick: string, s: string) => xAxis === "rows" ? cell(tick, s) : cell(s, tick);
  const ranked = !!spec.prioritySort?.length || !!spec.rowSort || !!spec.topN || view.axes[0].some(step => step.filter);
  const filteredCols = view.axes[1].some(step => step.filter);
  const customTicks = xAxis === "rows" ? ranked : filteredCols;
  const xOrdered = !customTicks && ORDERED.has(xT);
  const hasColor = series.length > 1;

  // 연도 띠가 있어도 월 · 분기가 연도를 담으면 해를 넘겨 빈 기간을 채울 수 있다.
  const axis = leafAxes.ticks;
  const yearBand = axis.length === 2 && axis[0]?.transform === "year" && axis[0].source === axis[1]?.source
    && (xT === "year_month" || xT === "year_quarter");
  if (!customTicks && (axis.length === 1 || yearBand) && (xT === "year" || xT === "year_month" || xT === "year_quarter") && ticks.length > 1) {
    ticks = fillPeriods(ticks, xT, yearBand, options.bucketLabel ?? bucketLabel);
  }

  const seriesOver = !(xAxis === "columns" ? ranked : filteredCols) && series.length > MAX_SERIES;
  const ticksOver = !customTicks && !xOrdered && ticks.length > MAX_NOMINAL_TICKS;
  const folded = { ticks: 0, series: 0 };
  const values = new Map<string, number | null>();
  const keyOf = (t: string, s: string) => `${t}\u0000${s}`;
  for (const t of ticks) for (const s of series) values.set(keyOf(t.key, s.key), at(t.key, s.key));

  // 관계 축에서는 한 원본 행이 여러 갈래에 들 수 있다 — 갈래의 합이 원본 소계와 같을 때만 더한다.
  const seriesAxis = xAxis === "rows" ? "columns" : "rows";
  const related = (steps: readonly PivotColumnSpec[]) => steps.some(step => step.source.includes("."));
  // 빠진 갈래의 값과 중복 금액이 우연히 같으면 합만으로는 겹침을 알 수 없다.
  // 행을 줄여도 남은 행마다 열은 전부 있을 수 있다. 실제로 더할 축만 검사한다.
  const complete = {
    rows: !result.partialRows && !result.hasHaving && !spec.topN && !spec.valueFilters?.length
      && !spec.having?.length && !view.axes[0].some(step => step.filter?.text || step.filter?.topN),
    columns: !result.droppedColumns && !view.axes[1].some(step => step.filter?.text || step.filter?.topN),
  };
  const seriesAdditive = additive && (!hasColor || !related(leafAxes.series) || (complete[seriesAxis] && ticks.every(t =>
    addsUp(totalOf(xAxis, t.key), series.map(s => at(t.key, s.key))))));
  const ticksAdditive = additive && (!ticksOver || !related(leafAxes.ticks) || (complete[xAxis] && series.every(s =>
    addsUp(totalOf(seriesAxis, s.key), ticks.map(t => at(t.key, s.key))))));
  // 실제 갈래의 이름이 "__other__" 여도 값이 섞이지 않게 비어 있는 키를 쓴다
  const used = new Set([...ticks, ...series].map((leaf) => leaf.key));
  let otherKey = OTHER_KEY;
  while (used.has(otherKey)) otherKey = `_${otherKey}`;

  let mark: PivotChartMark;
  let note: string | undefined;
  let noteKind: PivotChartPlan["noteKind"];
  if (options.mark === "heatmap" || (!options.mark && seriesOver && ticksOver)) {
    mark = "heatmap";
  } else {
    if (seriesOver) {
      const kept = topBy(series, (s) => ticks.reduce((sum, t) => sum + Math.abs(values.get(keyOf(t.key, s.key)) ?? 0), 0), MAX_SERIES - 1);
      folded.series = series.length - kept.length;
      if (seriesAdditive) {
        for (const t of ticks) {
          const rest = series.filter((s) => !kept.includes(s)).map((s) => values.get(keyOf(t.key, s.key)));
          values.set(keyOf(t.key, otherKey), rest.some((v) => v !== null && v !== undefined) ? rest.reduce<number>((a, v) => a + (v ?? 0), 0) : null);
        }
        series = [...kept, { key: otherKey, label: "기타", other: true }];
      } else series = kept;
    }
    if (ticksOver) {
      const kept = topBy(ticks, (t) => series.reduce((sum, s) => sum + Math.abs(values.get(keyOf(t.key, s.key)) ?? 0), 0), KEEP_NOMINAL_TICKS);
      folded.ticks = ticks.length - kept.length;
      if (ticksAdditive) {
        for (const s of series) {
          const rest = ticks.filter((t) => !kept.includes(t)).map((t) => values.get(keyOf(t.key, s.key)));
          values.set(keyOf(otherKey, s.key), rest.some((v) => v !== null && v !== undefined) ? rest.reduce<number>((a, v) => a + (v ?? 0), 0) : null);
        }
        ticks = [...kept, { key: otherKey, label: "기타", other: true }];
      } else ticks = kept;
    }
    // 쌓기 추천 — 연도처럼 순서가 있는 계열은 부분이 아니라 비교 대상이다
    const stackable = seriesAdditive && !(hasColor && ORDERED.has(cT));
    const stack = hasColor && stackable;
    const many = xOrdered && ticks.length > LINE_TICKS;
    if (options.mark) mark = options.mark;
    else if (many) mark = stack ? "stackedArea" : hasColor ? "line" : additive ? "area" : "line";
    else if (hasColor) mark = stack ? "stackedBar" : xOrdered ? "line" : "groupedBar";
    else mark = "bar";

    // 겹치는 갈래를 쌓으면 같은 금액이 막대에 두 번 든다 — 직접 골라도 나란히 그린다
    const overlapping = additive && !seriesAdditive;
    if ((derived || overlapping) && (mark === "stackedBar" || mark === "stackedArea")) {
      mark = mark === "stackedBar" ? "groupedBar" : "line";
      noteKind = "notAdditive";
      note = "이 값은 더할 수 없어 쌓지 않고 나란히 그립니다";
    } else if (!stackable && (mark === "stackedBar" || mark === "stackedArea")) {
      noteKind = !additive ? "stackedNotAdditive" : "stackedOrdered";
      note = !additive ? "이 값은 더할 수 없어 누적 높이를 합계로 읽을 수 없습니다" : "기간 · 구간은 쌓기보다 나란히 견주는 편이 좋습니다";
    } else if (!options.mark && hasColor && !stackable) {
      noteKind = !seriesAdditive ? "notAdditive" : "ordered";
      note = !seriesAdditive ? "이 값은 더할 수 없어 쌓지 않고 나란히 그립니다" : "색이 순서 있는 갈래(기간 · 구간)라 쌓지 않고 견주어 그립니다";
    }
  }

  const fillZero = !customTicks && additive && TIME.has(xT);
  const rows: PivotChartPlan["rows"] = [];
  for (const t of ticks) {
    for (const s of series) {
      const v = values.get(keyOf(t.key, s.key)) ?? null;
      rows.push({ x: t.key, ...(hasColor && { color: s.key }), value: v === null && fillZero ? 0 : v });
    }
  }
  return {
    mark,
    ...(options.mark && { explicit: true as const }),
    x: { axis: xAxis, time: !customTicks && TIME.has(xT) },
    ...(hasColor && { color: { axis: xAxis === "rows" ? "columns" as const : "rows" as const } }),
    ...(note && { note }),
    ...(noteKind && { noteKind }),
    ticks,
    series: series.map(({ key, label, other }) => ({ key, label, ...(other && { other }) })),
    rows,
    folded,
  };
}

/** 갈래의 합이 원본에서 센 소계와 같은가. 소계가 없거나 숨은 갈래 때문에 다르면 확인할 수 없으므로 아니다 */
function addsUp(total: unknown, parts: ReadonlyArray<number | null>): boolean {
  const known = parts.filter((v) => v !== null);
  if (typeof total !== "number") return known.length === 0;
  // 양수와 음수가 서로 상쇄되면 합이 같아도 일부만 묶은 기타는 다를 수 있다.
  if (known.some(v => v < 0) && known.some(v => v > 0)) return false;
  const sum = known.reduce((a, v) => a + v, 0);
  const size = known.reduce((a, v) => a + Math.abs(v), Math.abs(total));
  return Math.abs(sum - total) <= size * Number.EPSILON * Math.max(1, known.length); // 소수 덧셈의 오차만 넘긴다
}

function topBy<T>(items: readonly T[], score: (item: T) => number, n: number): T[] {
  const top = new Set([...items].sort((a, b) => score(b) - score(a)).slice(0, n));
  return items.filter((item) => top.has(item)); // 원래 순서를 지킨다
}

/** 연도 · 연-월 · 연-분기 눈금 사이의 빈 기간을 채운다 — 키는 그 변환의 값(2026 · 202611 · 20264) */
function fillPeriods(all: Leaf[], transform: "year" | "year_month" | "year_quarter", yearBand: boolean, name: BucketLabel): Leaf[] {
  // 날짜 없는 행의 눈금(빈 값)은 채우기에서 빼고 맨 뒤에 둔다
  const period = (t: Leaf) => Number(yearBand ? t.key.split(PIVOT_SEPARATOR)[1] : t.key);
  const isPeriod = (t: Leaf) => t.key !== "" && Number.isInteger(period(t));
  const ticks = all.filter(isPeriod);
  const rest = all.filter((t) => !isPeriod(t));
  if (ticks.length < 2) return all;
  const nums = ticks.map(period);
  const toIndex = (n: number) => transform === "year" ? n : transform === "year_month" ? Math.floor(n / 100) * 12 + (n % 100) - 1 : Math.floor(n / 10) * 4 + (n % 10) - 1;
  const fromIndex = (i: number) => transform === "year" ? i : transform === "year_month" ? Math.floor(i / 12) * 100 + (i % 12) + 1 : Math.floor(i / 4) * 10 + (i % 4) + 1;
  const missing = (n: number): Leaf => {
    if (!yearBand) return { key: String(n), label: name(n, transform) };
    const year = Math.floor(n / (transform === "year_month" ? 100 : 10));
    return { key: `${year}${PIVOT_SEPARATOR}${n}`, label: name(n, transform, true), band: name(year, "year") };
  };
  const indexes = nums.map(toIndex);
  const lo = Math.min(...indexes), hi = Math.max(...indexes);
  if (hi - lo > 400) return all; // 너무 길면 채우지 않는다
  const byPeriod = new Map(ticks.map((t) => [period(t), t]));
  const out: Leaf[] = [];
  for (let i = lo; i <= hi; i++) {
    const n = fromIndex(i);
    out.push(byPeriod.get(n) ?? missing(n));
  }
  return [...out, ...rest];
}
