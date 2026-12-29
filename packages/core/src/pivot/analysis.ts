import { axisKeyOf, expandPivotSpec, PIVOT_SEPARATOR, valueKeyOf } from "./axes";
import type { PivotAxisNode, PivotColumnRef, PivotColumnSpec, PivotResult, PivotRowNode, PivotSpec } from "./runClientPivot";

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const scalar = (v: unknown) => v === null || typeof v === "string" || typeof v === "boolean" || finite(v);
const operators = new Set(["eq", "ne", "gt", "gte", "lt", "lte", "top_pct", "bottom_pct"]);
const list = <T>(items?: T[]): T[] => Array.isArray(items) ? items : [];

function reference(raw: PivotColumnRef, names: string[]): PivotColumnRef | undefined {
  if (!names.length || !raw || typeof raw !== "object" || Array.isArray(raw) ||
    Object.keys(raw).length !== names.length || !names.every(name => Object.hasOwn(raw, name) && scalar(raw[name]))) return;
  return Object.fromEntries(names.map(name => [name, raw[name]!]));
}

/** 주소·프리셋·편집기에서 현재 축이나 값과 맞지 않는 조건을 제거한다. */
export function sanitizePivotAnalysis(spec: PivotSpec): PivotSpec {
  const { prioritySort: sort, valueFilters, columnOrder, compare, ...rest } = spec;
  const next: PivotSpec = rest;
  const axes = expandPivotSpec(spec).axes;
  const names = axes[1].map(axisKeyOf);
  const keys = new Set(spec.values.map(valueKeyOf));
  // 접은 결과의 기준은 보이는 열 단계까지의 경로다. 전체 열 순서와 달리 앞부분만 저장할 수 있다.
  const visibleRef = (column: PivotColumnRef) => reference(column, names.slice(0, Object.keys(column).length));
  const order = new Map<string, PivotColumnRef>();
  for (const raw of list(columnOrder)) {
    const column = reference(raw, names);
    if (column) order.set(JSON.stringify(column), column);
  }
  if (order.size) next.columnOrder = [...order.values()];
  const seen = new Set<string>();
  let specific = !!(spec.rowSort?.column || spec.rowSort?.leafKey !== undefined || spec.topN?.column || spec.topN?.leafKey !== undefined);
  for (const item of list(sort)) {
    if (!item || !["asc", "desc"].includes(item.direction)) continue;
    const { valueKey, direction, axis } = item;
    if (axis !== undefined && (valueKey !== undefined || !axes[0].some(a => axisKeyOf(a) === axis))) continue;
    const column = item.column && visibleRef(item.column);
    if ((item.column !== undefined && (!column || !valueKey)) || (valueKey !== undefined && !keys.has(valueKey))) continue;
    const id = JSON.stringify([axis, valueKey, column]);
    if (seen.has(id)) continue;
    seen.add(id);
    if (column) specific = true;
    (next.prioritySort ??= []).push({ direction, ...(axis && { axis }), ...(valueKey && { valueKey }), ...(column && { column }) });
  }
  for (const item of list(valueFilters)) {
    if (!item || !keys.has(item.valueKey) || !operators.has(item.operator) || !finite(item.value)) continue;
    const { valueKey, operator, value } = item;
    const column = item.column && visibleRef(item.column);
    if (item.column !== undefined && !column) continue;
    if (operator.endsWith("_pct") && (value <= 0 || value > 100)) continue;
    if (column) specific = true;
    (next.valueFilters ??= []).push({ valueKey, operator, value, ...(column && { column }) });
  }
  if (!specific && compare && ["month", "year"].includes(compare.period) && ["diff", "pct"].includes(compare.mode)
    && axes.flat().some(a => a.transform === (compare.period === "month" ? "year_month" : "year"))
    && spec.values.every(v => !v.showAs || v.showAs === "value")) {
    next.compare = { period: compare.period, mode: compare.mode };
  }
  return next;
}

/** 갈래로 들어가 비교할 기간이 사라지면 계산과 서식에서 함께 뺀다. 원래 설정은 돌아갈 때 쓴다. */
export function visibleAnalysis(view: PivotSpec) {
  const analysis = sanitizePivotAnalysis(view);
  if (analysis.compare) {
    const period = analysis.compare.period === "year" ? "year" : "year_month";
    const visible = view.axes.some((axis, i) => axis.slice(view.path?.[i === 0 ? "rows" : "columns"]?.length ?? 0)
      .some(step => step.transform === period));
    if (!visible) delete analysis.compare;
  }
  return analysis;
}

function columnRefs(result: PivotResult, names: string[], savedKey?: string) {
  const refs = new Map<string, PivotColumnRef>();
  function visit(nodes: PivotAxisNode[], path: unknown[]) {
    for (const node of nodes) {
      const values = [...path, node.value];
      if (node.children?.length) visit(node.children, values);
      else if (names.length >= values.length) {
        // 이전 정렬을 JSON으로 저장하면 Date는 ISO 문자열이 된다. 저장 키를 확인할 때만 비교한다.
        const parts = node.key === savedKey ? values.map(value => value instanceof Date && Number.isFinite(+value) ? value.toISOString() : value) : values;
        if (parts.every(scalar)) refs.set(node.key, Object.fromEntries(parts.map((value, i) => [names[i]!, value])) as PivotColumnRef);
      }
    }
  }
  visit(result.columns, [...result.columnPath ?? []]);
  return refs;
}

/** 전체 머리 메뉴에 사용할 열 경로를 한 번에 만든다. */
export function pivotColumnRefs(result: PivotResult, spec: PivotSpec): Map<string, PivotColumnRef> {
  return columnRefs(result, expandPivotSpec(spec).axes[1].map(axisKeyOf));
}

/** 화면의 열 키에서 저장할 원본 경로를 얻는다. */
export function pivotColumnRef(result: PivotResult, spec: PivotSpec, leafKey: string): PivotColumnRef | undefined {
  return pivotColumnRefs(result, spec).get(leafKey);
}

/** 저장된 정렬·순위 대상의 현재 열 키. undefined는 행 합계, null은 찾을 수 없는 열이다. */
export function resolvePivotLeaf(result: PivotResult, spec: PivotSpec, target: { leafKey?: string; column?: Record<string, unknown> }): string | null | undefined {
  const { column, leafKey } = target;
  // 이미 적용한 기준은 필터로 줄어든 열 목록에서 다시 추측하지 않는다.
  for (const saved of result.filteredTargets ?? []) {
    if (saved.leafKey !== leafKey) continue;
    if (saved.column === column || (saved.column && column && Object.keys(saved.column).length === Object.keys(column).length
      && Object.entries(saved.column).every(([name, value]) => Object.hasOwn(column, name) && column[name] === value))) {
      return saved.appliedKey;
    }
  }
  const keys = result.legacyLeafKeys;
  const key = leafKey !== undefined && keys && Object.hasOwn(keys, leafKey) ? keys[leafKey] : leafKey;
  if (!column) return key === undefined || (key !== null && result.leafKeys.includes(key)) ? key : null;

  const names = Object.keys(column);
  // 누락 값이 JSON에서 빠지면 자식의 경로가 접힌 부모와 같아 보여도, 저장한 키는 더 깊다.
  const steps = leafKey?.split(PIVOT_SEPARATOR) ?? [];
  const refs = columnRefs(result, expandPivotSpec(spec).axes[1].map(axisKeyOf), key ?? undefined);
  const matches = (ref: PivotColumnRef) => names.every(name => Object.hasOwn(ref, name) && ref[name] === column[name]);
  // Date와 같은 ISO 문자열이 함께 있으면 경로만으로 두 열을 구별할 수 없다.
  // 저장 키의 경로까지 일치할 때만 그 키를 우선하고, 아니면 원본 경로를 따른다.
  const exact = (ref: PivotColumnRef) => steps.length <= names.length && names.length === Object.keys(ref).length && matches(ref);
  const saved = key != null && refs.get(key);
  if (saved && exact(saved)) return key;
  for (const [current, ref] of refs) if (exact(ref)) return current;
  // 1.11.0의 JSON은 undefined였던 단계만 빼고 저장한다. 남은 좌표까지 맞아야 복구한다.
  if (key == null || !leafKey || !keys || !Object.hasOwn(keys, leafKey)) return null;
  const ref = refs.get(key);
  if (!ref || !matches(ref)) return null;
  const prefix = result.columnPath?.length ?? 0;
  const entries = Object.entries(ref);
  if (entries.length !== prefix + steps.length) return null;
  return entries.every(([name, value], i) => Object.hasOwn(column, name)
    || (value === null && steps[i - prefix] === "undefined")) ? key : null;
}

/** 집계·셀·행은 그대로 두고 형제 열만 재배치한다. 새 열은 같은 부모의 뒤에 붙인다. */
export function orderPivotColumns(result: PivotResult, spec: PivotSpec): PivotResult {
  if (!spec.columnOrder?.length) return result;
  const names = expandPivotSpec(spec).axes[1].map(axisKeyOf);
  const refs = columnRefs(result, names);
  const ranks = new Map(spec.columnOrder.map((raw, i) => [JSON.stringify(reference(raw, names)), i]));
  function arrange(nodes: PivotAxisNode[]): PivotAxisNode[] {
    const rank = (node: PivotAxisNode): number => node.children?.length ? rank(node.children[0]!)
      : ranks.get(JSON.stringify(refs.get(node.key))) ?? Infinity;
    return nodes.map(node => node.children?.length ? { ...node, children: arrange(node.children) } : node)
      .sort((a, b) => rank(a) - rank(b));
  }
  const columns = arrange(result.columns);
  const leaves = (nodes: PivotAxisNode[]): string[] => nodes.flatMap(n => n.children?.length ? leaves(n.children) : [n.key]);
  return { ...result, columns, leafKeys: leaves(columns) };
}

/**
 * 화면에 놓인 잎 열 순서를 명세의 `columnOrder` 로 옮긴다. 들어간 갈래 밖의 형제는 이전 자리를 유지한다.
 * 원래 경로를 모르는 열(축보다 얕게 접은 결과)이 있으면 저장할 수 없어 `undefined` 다.
 */
export function withPivotColumnOrder(result: PivotResult, spec: PivotSpec, leafKeys: readonly string[]): PivotSpec | undefined {
  const refs = pivotColumnRefs(result, spec);
  const depth = expandPivotSpec(spec).axes[1].length;
  const order: PivotColumnRef[] = [];
  for (const key of leafKeys) {
    const ref = refs.get(key);
    if (!ref || Object.keys(ref).length !== depth) return undefined;
    order.push(ref);
  }
  const visible = new Set(order.map(ref => JSON.stringify(ref)));
  let next = 0;
  const merged = (spec.columnOrder ?? []).map(ref => visible.has(JSON.stringify(ref)) ? order[next++]! : ref);
  return { ...spec, columnOrder: [...merged, ...order.slice(next)] };
}

/** 비율 조건별로 같은 후보 집합의 경계값을 정한다. 동점은 함께 남긴다. */
export function pivotCriteria(result: PivotResult, spec: PivotSpec, columns: PivotColumnSpec[]) {
  const refs = columnRefs(result, columns.map(axisKeyOf));
  const leaves = new Map(Array.from(refs, ([key, ref]) => [JSON.stringify(ref), key]));
  const resolve = (column?: PivotColumnRef) => column && leaves.get(JSON.stringify(column));
  function reader(key: string, leaf?: string) {
    return (row: PivotRowNode) => (leaf === undefined ? row.total : row.cells[leaf])?.[key];
  }
  const scalar: ((row: PivotRowNode) => boolean)[] = [];
  const ranks: ((rows: PivotRowNode[]) => Set<PivotRowNode>)[] = [];
  for (const { valueKey, column, operator, value } of spec.valueFilters ?? []) {
    const leaf = resolve(column);
    if (column && leaf === undefined) continue;
    const read = reader(valueKey, leaf);
    if (operator === "top_pct" || operator === "bottom_pct") {
      const sign = operator === "top_pct" ? -1 : 1;
      ranks.push(rows => {
        // SQL RANK NULLS LAST. 빈 그룹도 전체 수에 포함하고 같은 순위면 함께 남긴다.
        const sorted = rows.map(row => {
          const metric = read(row);
          return { row, metric: finite(metric) ? metric : null };
        }).sort((a, b) => a.metric === null ? Number(b.metric !== null)
          : b.metric === null ? -1 : sign * (a.metric - b.metric));
        const keep = new Set<PivotRowNode>();
        for (const [i, entry] of sorted.entries()) {
          if (i * 100 >= value * rows.length && entry.metric !== sorted[i - 1]?.metric) break;
          keep.add(entry.row);
        }
        return keep;
      });
    } else {
      scalar.push(row => {
        const n = read(row);
        return finite(n) && (operator === "eq" ? n === value : operator === "ne" ? n !== value :
          operator === "lt" ? n < value : operator === "lte" ? n <= value : operator === "gt" ? n > value : n >= value);
      });
    }
  }
  const sorts = (spec.prioritySort ?? []).flatMap(({ column, valueKey, direction, axis }) => {
    const leaf = resolve(column);
    if (column && leaf === undefined) return [];
    const read = reader(valueKey!, leaf);
    const sign = direction === "asc" ? 1 : -1;
    return [(a: PivotRowNode, b: PivotRowNode) => {
      if (axis && axis !== axisKeyOf(spec.axes[0][a.depth]!)) return 0;
      if (!valueKey) return sign * a.label.localeCompare(b.label, "ko", { numeric: true });
      const x = read(a), y = read(b);
      return finite(x) && finite(y) ? sign * (x - y) : Number(finite(y)) - Number(finite(x));
    }];
  });
  return {
    select(rows: PivotRowNode[]) {
      const eligible = rows.filter(row => scalar.every(test => test(row)));
      const sets = ranks.map(rank => rank(eligible));
      return eligible.filter(row => sets.every(set => set.has(row)));
    },
    order: (rows: PivotRowNode[]) => rows.sort((a, b) => {
      for (const compare of sorts) {
        const diff = compare(a, b);
        if (diff) return diff;
      }
      return 0;
    }),
  };
}

type Cell = Record<string, unknown>;
type Group = Pick<PivotRowNode, "cells" | "total">;

/** 같은 축의 다른 값은 유지하고 해당 날짜만 직전 구간으로 돌린다. */
function previousPath(axis: PivotColumnSpec[], path: unknown[], index: number, month: boolean) {
  const current = Number(path[index]);
  if (!Number.isInteger(current) || current <= 0) return;
  const next = [...path];
  const year = month ? Math.floor(current / 100) : current;
  const before = month && current % 100 !== 1 ? year : year - 1;
  const source = axis[index]!.source;
  for (let i = 0; i < path.length; i++) {
    if (axis[i]!.source !== source) continue;
    const transform = axis[i]!.transform;
    if (transform === "year") next[i] = before;
    if (transform === "year_month") next[i] = month ? before * 100 + (current % 100 === 1 ? 12 : current % 100 - 1) : Number(path[i]) - 100;
    if (transform === "year_quarter") next[i] = Number(path[i]) - 10;
    if (transform === "date") {
      const parts = String(path[i]).split("-");
      const m = month ? String(Number(next[index]) % 100).padStart(2, "0") : parts[1];
      next[i] = [before, m, parts[2]].join("-");
    }
  }
  return JSON.stringify(next);
}

/** 원래 수치로 조건과 정렬을 마친 다음, 표시 칸만 한꺼번에 교체한다. */
export function calendarComparison(spec: PivotSpec, result: PivotResult) {
  if (!spec.compare) return;
  const { period, mode } = spec.compare;
  const month = period === "month";
  const level = (a: PivotColumnSpec) => a.transform === (month ? "year_month" : "year");
  const byRow = spec.axes[0].some(level);
  const axis = spec.axes[byRow ? 0 : 1];
  const index = axis.findIndex(level);
  if (index < 0) return;
  const nodes = new Map<string, PivotAxisNode>();
  const previous = new Map<PivotAxisNode, string | undefined>();
  function collect(items: PivotAxisNode[], parent: unknown[]) {
    for (const node of items) {
      const path = [...parent, node.value];
      nodes.set(JSON.stringify(path), node);
      previous.set(node, previousPath(axis, path, index, month));
      if (node.children?.length) collect(node.children, path);
    }
  }
  collect(byRow ? result.rows : result.columns, []);
  const updates = new Map<Cell, Cell>();
  function calculate(cell?: Cell, base?: Cell) {
    if (!cell) return;
    const values: Cell = {};
    for (const key of result.valueKeys) {
      const x = cell[key], y = base?.[key];
      values[key] = !finite(x) || !finite(y) ? null : mode === "diff" ? x - y : y === 0 ? null : (x - y) / Math.abs(y);
    }
    updates.set(cell, values);
  }
  const root = { cells: result.colTotals, total: result.grandTotal };
  if (byRow) {
    for (const [node, path] of previous) {
      const row = node as PivotRowNode;
      const base = nodes.get(path ?? "") as PivotRowNode | undefined;
      calculate(row.total, base?.total);
      for (const key of Object.keys(row.cells)) calculate(row.cells[key], base?.cells[key]);
    }
    for (const cell of Object.values(root.cells)) calculate(cell);
  } else {
    const pairs = [...previous].filter(([node]) => !node.children).map(([node, path]) => [node.key, nodes.get(path ?? "")?.key] as const);
    function visit(row: Group) {
      calculate(row.total);
      for (const [key, prior] of pairs) calculate(row.cells[key], prior !== undefined ? row.cells[prior] : undefined);
      (row as PivotRowNode).children?.forEach(visit);
    }
    visit(root);
    result.rows.forEach(visit);
  }
  calculate(root.total);
  return () => updates.forEach((values, cell) => Object.assign(cell, values));
}
