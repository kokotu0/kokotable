import { calendarComparison, orderPivotColumns, pivotColumnRef, pivotCriteria, resolvePivotLeaf, visibleAnalysis } from "./analysis";
import { columnKey } from "../filters/deriveOperators";
import { cellText, formatNumberText, hasNumberFormat, numberFormatOf } from "../columns/cellDecor";
import { columnDataType, flattenColumnDefs, type ColumnMetaSource } from "../columns/read";
import { formatLocaleNumber } from "../defaults";
import type { TableColumnDefs } from "../types/column";
import { bucketLabel, relabelBucket, type BucketLabel } from "../grouping/transforms";
import { relabelPivot, underParent } from "./axes";
import type { PivotAxisNode, PivotColumnSpec, PivotResult, PivotRowNode, PivotSpec, PivotValueFormat } from "./runClientPivot";

type Cell = Record<string, unknown>;
type Group = Pick<PivotRowNode, "cells" | "total">;
const numeric = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** 화면에 보이는 이름과 엔진의 기본 이름 어느 쪽에 맞아도 남긴다 — 저장한 조건은 언어가 바뀌어도 통한다 */
function matches(node: PivotAxisNode, axis: PivotColumnSpec[], format: BucketLabel) {
  const filter = axis[node.depth]?.filter;
  if (!filter?.text) return true;
  const text = filter.text.toLowerCase();
  const shown = relabelBucket(node.label, node.value, node.transform ?? "none", format, underParent(axis[node.depth], axis[node.depth - 1]));
  return [node.label, shown].some((label) => filter.operator === "startsWith" ? label.toLowerCase().startsWith(text) : label.toLowerCase().includes(text));
}

/** 두 엔진이 막 만든 결과만 고친다. 분모가 바뀌기 전에 자식부터 처리한다. */
export function finishPivot<T>(spec: PivotSpec, result: PivotResult, columns: TableColumnDefs<T> | undefined, columnSubtotal: (key: string, depth: number) => Cell, request: PivotSpec, format: BucketLabel = bucketLabel): PivotResult {
  if (request.path?.columns?.length) result.columnPath = request.path.columns;
  const analysis = visibleAnalysis(request);
  spec = { ...analysis, axes: spec.axes };
  applyValueFormats(spec, result, columns);
  if (spec.having?.length || spec.valueFilters?.length) result.hasHaving = true;
  const root = { cells: result.colTotals, total: result.grandTotal };
  const ratios = spec.values.flatMap(({ ratio }, i) => ratio ? [{ ...ratio, key: result.valueKeys[i]! }] : []);
  const conditions = spec.having?.filter(c => c.valueKey !== undefined) ?? [];
  // 사라지거나 합쳐진 열은 합계·다른 열·입력 순서로 대체하지 않는다.
  function resolve<Target extends { leafKey?: string; column?: Record<string, unknown> }>(target?: Target) {
    if (!target) return;
    const key = resolvePivotLeaf(result, request, target);
    if (key === null) return;
    if (key === undefined) return { applied: target, saved: target };
    const column = pivotColumnRef(result, request, key);
    const applied = { ...target, leafKey: key };
    // 날짜 객체처럼 새 경로를 저장할 수 없는 경우에도 실행은 현재 키로, 재사용은 원래 키로 한다.
    return { applied, saved: column ? { ...applied, column } : target };
  }
  const resolvedSort = spec.prioritySort?.length ? undefined : resolve(spec.rowSort);
  const sort = resolvedSort?.applied;
  if (resolvedSort) result.rowSort = resolvedSort.saved;
  const top = resolve(spec.topN)?.applied;
  function order(rows: PivotRowNode[], by: NonNullable<PivotSpec["rowSort"]>) {
    const { valueKey, leafKey, direction } = by;
    const sign = direction === "asc" ? 1 : -1;
    const read = (row: PivotRowNode) => (leafKey === undefined ? row.total : row.cells[leafKey])?.[valueKey!];
    rows.sort((a, b) => {
      if (valueKey === undefined) return sign * a.label.localeCompare(b.label, "ko", { numeric: true });
      const x = read(a), y = read(b);
      if (!numeric(x) || !numeric(y)) return Number(numeric(y)) - Number(numeric(x));
      return sign * (x - y);
    });
  }
  function calculate(row: Group) {
    for (const { numerator, denominator, scope, key } of ratios) {
      function divide(cell: Cell, column: Cell | undefined) {
        const n = cell[numerator];
        const d = (scope === "cell" ? cell : scope === "row" ? row.total
          : scope === "column" ? column : root.total)?.[denominator];
        cell[key] = numeric(n) && numeric(d) && d !== 0 ? n / d : null;
      }
      for (const [leaf, cell] of Object.entries(row.cells)) divide(cell, root.cells[leaf]);
      divide(row.total, root.total);
    }
  }
  function ratiosOf(rows: PivotRowNode[]) {
    for (const row of rows) {
      calculate(row);
      if (row.children) ratiosOf(row.children);
    }
  }
  if (ratios.length) {
    calculate(root);
    ratiosOf(result.rows);
  }
  const criteria = spec.prioritySort?.length || spec.valueFilters?.length ? pivotCriteria(result, spec, request.axes[1]) : undefined;
  const compare = calendarComparison(spec, result);
  function prepare(rows: PivotRowNode[]): PivotRowNode[] {
    const filter = spec.axes[0][rows[0]?.depth ?? 0]?.filter;
    let kept = rows.filter(row => {
      if (!matches(row, spec.axes[0], format)) return false;
      if (row.children) {
        row.children = prepare(row.children);
        return row.children.length > 0;
      }
      return conditions.every(({ valueKey, operator, value }) => {
        const v = row.total[valueKey!];
        return numeric(v) && (operator === "eq" ? v === value : operator === "ne" ? v !== value
          : operator === "lt" ? v < value : operator === "lte" ? v <= value
          : operator === "gt" ? v > value : v >= value);
      });
    });
    // 첫 행 축 그룹에 수치 조건을 먼저 적용하고 같은 모집단에서 각 비율 순위를 구한다.
    if (criteria && kept[0]?.depth === 0) kept = criteria.select(kept);
    const limit = filter?.topN;
    if (limit && Number.isFinite(limit.count) && limit.count >= 1) {
      order(kept, { ...limit, direction: limit.bottom ? "asc" : "desc" });
      kept.splice(Math.floor(limit.count));
    }
    if (top && kept[0]?.depth === 0 && Number.isFinite(top.count) && top.count >= 1) {
      order(kept, { ...top, direction: top.bottom ? "asc" : "desc" });
      kept.splice(Math.floor(top.count));
    }
    if (sort) order(kept, sort);
    criteria?.order(kept);
    return kept;
  }
  if (criteria || conditions.length || sort || top || spec.axes[0].some(a => a.filter)) {
    result.rows = prepare(result.rows);
  }
  if (spec.axes[1].some(a => a.filter)) {
    function select(nodes: PivotAxisNode[]): PivotAxisNode[] {
      const filter = spec.axes[1][nodes[0]?.depth ?? 0]?.filter;
      const kept = nodes.filter(node => {
        if (!matches(node, spec.axes[1], format)) return false;
        if (!node.children) return true;
        node.children = select(node.children);
        return node.children.length > 0;
      });
      const limit = filter?.topN;
      if (!limit || !Number.isFinite(limit.count) || limit.count < 1) return kept;
      // 평균과 고유 개수는 자식 열을 더하지 않고, 열 묶음 자체의 집계를 쓴다.
      const metrics = new Map(kept.map(node => {
        if (!node.children) return [node, root.cells[node.key]?.[limit.valueKey]];
        const total = columnSubtotal(node.key, node.depth);
        for (const { numerator, denominator, scope, key } of ratios) {
          const n = total[numerator];
          const d = (scope === "column" || scope === "cell" ? total : root.total)[denominator];
          total[key] = numeric(n) && numeric(d) && d !== 0 ? n / d : null;
        }
        return [node, total[limit.valueKey]];
      }));
      return kept.sort((a, b) => {
        const x = metrics.get(a), y = metrics.get(b);
        if (!numeric(x) || !numeric(y)) return Number(numeric(y)) - Number(numeric(x));
        return limit.bottom ? x - y : y - x;
      }).slice(0, limit.count);
    }
    result.columns = select(result.columns);
    const leaves = (nodes: PivotAxisNode[]): string[] => nodes.flatMap(n => n.children ? leaves(n.children) : [n.key]);
    result.leafKeys = leaves(result.columns);
    const keep = new Set(result.leafKeys);
    // 정렬·순위는 열을 가리기 전에 계산한다. 남은 열 중 같은 좌표를 가진 형제로 바뀌지 않게 한다.
    function retain(target: { leafKey?: string; column?: Record<string, unknown> } | undefined, appliedKey?: string) {
      if (target && appliedKey !== undefined && !keep.has(appliedKey)) {
        (result.filteredTargets ??= []).push({ leafKey: target.leafKey, column: target.column, appliedKey });
      }
    }
    retain(spec.rowSort, sort?.leafKey);
    retain(spec.topN, top?.leafKey);
    function prune(row: Group) {
      for (const leaf of Object.keys(row.cells)) if (!keep.has(leaf)) delete row.cells[leaf];
      (row as PivotRowNode).children?.forEach(prune);
    }
    prune(root);
    result.rows.forEach(prune);
    for (const leaf of Object.keys(result.leafLabels)) if (!keep.has(leaf)) delete result.leafLabels[leaf];
  }
  spec.values.forEach(({ showAs }, i) => {
    if (!showAs || showAs === "value") return;
    const key = result.valueKeys[i]!;
    (result.showAs ??= {})[key] = showAs;
    function visit(rows: Group[], parent: Group) {
      for (const row of rows) {
        const children = (row as PivotRowNode).children;
        if (children) visit(children, row);
      }
      function transform(get: (row: Group) => Cell | undefined) {
        const values = rows.map(row => get(row)?.[key]);
        const ranks = new Map<number, number>();
        if (showAs === "rank") {
          values.filter(numeric).sort((a, b) => b - a).forEach((v, index) => {
            if (!ranks.has(v)) ranks.set(v, index + 1);
          });
        }
        let sum = 0;
        rows.forEach((row, index) => {
          const cell = get(row);
          if (!cell) return;
          const v = values[index];
          if (!numeric(v)) { cell[key] = null; return; }
          const prev = values[index - 1];
          if (showAs === "running") cell[key] = sum += v;
          else if (showAs === "rank") cell[key] = ranks.get(v);
          else if (showAs === "difference") cell[key] = numeric(prev) ? v - prev : null;
          else {
            const d = (showAs === "row" ? row.total : showAs === "column" ? get(root)
              : showAs === "parent" ? get(parent) : root.total)?.[key];
            cell[key] = numeric(d) && d !== 0 ? v / d : null;
          }
        });
      }
      for (const leaf of result.leafKeys) transform(row => row.cells[leaf]);
      transform(row => row.total);
    }
    // 빈 축에서는 단일 행이 총계와 같은 객체를 가리킨다.
    for (const row of result.rows) {
      if (row.cells === root.cells) row.cells = Object.fromEntries(Object.entries(row.cells).map(([k, v]) => [k, { ...v }]));
      if (row.total === root.total) row.total = { ...row.total };
    }
    visit(result.rows, root);
    visit([root], root);
  });
  compare?.();
  // 이름은 맨 끝에 바꾼다 — 이름순 정렬이 언어를 따라 달라지지 않게
  return relabelPivot(orderPivotColumns(result, analysis), format);
}

/** 새 집계 결과 또는 별도 복사본에만 서식 함수를 붙인다. */
function applyValueFormats<T>(spec: PivotSpec, result: PivotResult, columns?: TableColumnDefs<T>) {
  const bySource = new Map(flattenColumnDefs(columns ?? []).map(c => [columnKey(c), c]));
  const formats = new Map<string, PivotValueFormat>();
  // 날짜 열의 최소 · 최대는 숫자 표기가 아니라 그 열의 날짜 표기로 적는다
  const dates = new Map<string, ColumnMetaSource>();
  spec.values.forEach(({ source, agg, showAs, ratio, format }, i) => {
    const percent = spec.compare?.mode === "pct" || showAs && ["row", "column", "grand", "parent"].includes(showAs);
    const inherit = !ratio && !agg.toLowerCase().startsWith("count") && showAs !== "rank";
    const f: PivotValueFormat = showAs === "rank" ? { decimals: format?.decimals } : percent ? { decimals: format?.decimals, percent: true }
      : format ?? (inherit ? numberFormatOf(bySource.get(source)) : {});
    // 단위는 표시할 때만 나눈다. 백분율과 순위에는 원래 값의 단위를 쓰지 않는다.
    const scaled = !f.percent && showAs !== "rank" && numeric(f.scale) && f.scale > 0;
    if (scaled || f.percent || hasNumberFormat(f)) {
      formats.set(result.valueKeys[i]!, scaled || f.scale === undefined ? f : { ...f, scale: undefined });
    }
    const column = bySource.get(source);
    const dataType = column && columnDataType(column);
    if (inherit && (!showAs || showAs === "value") && !spec.compare && (dataType === "date" || dataType === "datetime")) dates.set(result.valueKeys[i]!, column);
  });
  if (formats.size) result.formats = Object.fromEntries(formats);
  if (formats.size || dates.size) {
    result.formatValue = (key, value, locale) => {
      if (dates.has(key)) return cellText(dates.get(key), value, undefined, locale);
      const f = formats.get(key);
      if (!f) return undefined;
      if (!numeric(value)) return "";
      const decimals = f.decimals === undefined ? undefined : Math.min(20, Math.max(0, Math.floor(f.decimals) || 0));
      return f.percent
        ? formatLocaleNumber(value, { style: "percent", minimumFractionDigits: decimals, maximumFractionDigits: decimals ?? 1 }, locale)
        : formatNumberText(value / (f.scale ?? 1), { ...f, decimals }, locale);
    };
  }
}

/** 실제 집계 깊이에서 유효한 분석만 서식에 반영한다. JSON에는 서식 함수가 없으므로 페이지 응답에도 쓴다. */
export function withValueFormats<T>(result: PivotResult, view: PivotSpec, columns?: TableColumnDefs<T>): PivotResult {
  if (!view.values.some(v => v.format) && (result.formatValue || !result.formats)) return result;
  const copy = { ...result };
  const values = view.values.map((v, i) => ({ ...v, format: v.format ?? result.formats?.[result.valueKeys[i]!] }));
  applyValueFormats({ ...visibleAnalysis(view), values }, copy, columns);
  return copy;
}
