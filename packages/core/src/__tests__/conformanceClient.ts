/**
 * 공통 시험 묶음(tests/conformance/)을 클라이언트 모드 엔진으로 푸는 실행기 — `conformance.test.ts` 가 부른다.
 *
 * 서버가 하는 일 가운데 클라이언트 모드에서는 앱이 미리 해 두는 것을 여기서 대신한다: soft delete 된 행을 빼고
 * (클라이언트는 서버가 준 살아 있는 행만 받는다), N:1 · 1:N 관계를 행 안의 객체 · 배열로 붙이고, 숨긴 열을 지운다.
 * 계산 필드는 앱이 `accessorFn` 으로 두는 것과 같이 둔다.
 */
import type { RowData } from "@tanstack/react-table";
import { defineColumns, type KokoColumnInput } from "../columns/defineColumns";
import { FilterValueError } from "../filters/applyColumnFilters";
import { paginateRows } from "../pagination/paginateRows";
import { filterAndSortRows } from "../client/runClientQuery";
import { normalizeSearchText } from "../utils/compare";
import { aggregations, defineAggregation } from "../grouping/aggregate";
import { groupRows } from "../grouping/groupRows";
import { PIVOT_SEPARATOR, axisKeyOf, contractAggOf, valueKeyOf } from "../pivot/axes";
import { runClientPivot, type PivotAxisNode, type PivotRowNode, type PivotSpec } from "../pivot/runClientPivot";
import type { GroupTreeNode } from "../grouping/grouping";
import type { TableColumnDefs } from "../types/column";
import type { TableRequest } from "../contract";
import {
  loadRows, loadTables, type ActualResult, type ColumnDecl, type ConformanceCase, type RelationDecl, type TableDecl,
} from "../../../../tests/conformance/compare.mjs";

type Row = Record<string, unknown> & RowData;

const TABLES = loadTables();
const SEED = loadRows();
const registered = aggregations.with({ add: [defineAggregation({
  id: "p90", label: "90분위", shortLabel: "P90", server: true,
  applies: (type) => type === "number",
  compute: (values) => {
    const sorted = values.filter((v): v is number => typeof v === "number").sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.9)] ?? null;
  },
})] });

/** 계산 필드 식 — 씨앗의 식은 열 이름을 `*` 로 곱한 꼴뿐이라 그만큼만 읽는다(README '계산 필드'). */
function computedFn(expr: string): (row: Row) => unknown {
  const names = expr.split("*").map((part) => part.trim());
  if (names.some((name) => !/^[a-z_][a-z0-9_]*$/.test(name))) throw new Error(`읽지 못하는 계산 식: ${expr}`);
  return (row) => {
    let product = 1;
    for (const name of names) {
      const value = row[name];
      if (typeof value !== "number") return null;
      product *= value;
    }
    return product;
  };
}

function column(key: string, type: ColumnDecl["type"], value?: (row: Row) => unknown): KokoColumnInput<Row> {
  const p = { header: key, ...(value ? { id: key, value } : { key }) } as { key: string; header: string };
  switch (type) {
    case "integer":
    case "number": return { type: "number", ...p };
    case "boolean": return { type: "boolean", ...p };
    case "date": return { type: "date", ...p };
    case "datetime": return { type: "date", ...p, withTime: true };
    default: return { type: "text", ...p };
  }
}

/** 목록 하나의 열 — 관계 열과, 숫자 열마다 줄인 열 넷. 목록 안의 목록도 같게 둔다. */
function listColumns(path: string, relation: RelationDecl): Array<KokoColumnInput<Row>> {
  const target = TABLES[relation.table]!;
  const numbers = relation.columns.filter((key) => ["integer", "number"].includes(target.columns[key]!.type));
  const fields = relation.columns.map((key) => {
    const { type } = target.columns[key]!;
    // 날짜는 안쪽 필드의 종류에 없어 적지 않는다
    return { key, header: key, ...(type.startsWith("date") ? {} : { type: numbers.includes(key) ? "number" : type === "boolean" ? type : "text" }) };
  });
  return [
    { type: "relation", key: path, header: path, fields } as never,
    ...numbers.flatMap((key) => (["sum", "max", "min", "count"] as const).map((reduce) =>
      ({ type: "number", key: `${path}.${key}`, reduce, header: `${path}.${key}` }) as never)),
    ...Object.entries(target.relations ?? {}).flatMap(([name, child]) => listColumns(`${path}.${name}`, child)),
  ];
}

function columnsOf(decl: TableDecl): TableColumnDefs<Row> {
  const defs: Array<KokoColumnInput<Row>> = [];
  for (const [key, col] of Object.entries(decl.columns)) if (col.exposed !== false) defs.push(column(key, col.type));
  for (const [name, relation] of Object.entries(decl.relations ?? {})) {
    if (relation.kind === "oneToMany") {
      defs.push(...listColumns(name, relation));
      continue;
    }
    const target = TABLES[relation.table]!;
    for (const key of relation.columns) defs.push(column(`${name}.${key}`, target.columns[key]!.type));
    // 하나만 연결된 관계도 관계 조건을 받는다 — 줄인 열은 목록에만 있다
    defs.push(listColumns(name, relation)[0]!);
  }
  for (const [key, computed] of Object.entries(decl.computed ?? {})) {
    defs.push(column(key, computed.type, computedFn(computed.expr)));
  }
  return defineColumns<Row>(defs);
}

function pick(row: Record<string, unknown>, keys: string[]): Row {
  return Object.fromEntries(keys.map((key) => [key, row[key]])) as Row;
}

/** 관계를 붙인다 — 목록 안의 목록까지, 살아 있는 줄만(서버 응답 행과 같은 모양). */
function attach(decl: TableDecl, source: Record<string, unknown>, row: Row): Row {
  for (const [name, relation] of Object.entries(decl.relations ?? {})) {
    const target = TABLES[relation.table]!;
    const linked = SEED[relation.table]!
      .filter((other) => other[relation.remoteKey] === source[relation.localKey])
      .map((other) => [other, pick(other, relation.columns)] as const);
    row[name] = relation.kind === "manyToOne"
      ? linked[0]?.[1] ?? null
      : linked.filter(([other]) => !(relation.softDelete && other[relation.softDelete])).map(([other, child]) => attach(target, other, child));
  }
  return row;
}

/** 클라이언트가 받는 행 — 살아 있는 행 · 드러낸 열 · 관계를 붙인 모양. */
function liveRows(name: string): Row[] {
  const decl = TABLES[name]!;
  const exposed = Object.entries(decl.columns).filter(([, col]) => col.exposed !== false).map(([key]) => key);
  return SEED[name]!.filter((row) => !(decl.softDelete && row[decl.softDelete])).map((source) => attach(decl, source, pick(source, exposed)));
}

const TABLE_CACHE = new Map<string, { decl: TableDecl; columns: TableColumnDefs<Row>; rows: Row[] }>();

function table(name: string) {
  let entry = TABLE_CACHE.get(name);
  if (!entry) {
    const decl = TABLES[name];
    if (!decl) throw new Error(`씨앗에 없는 표: ${name}`);
    // 클라이언트 모드가 받는 행은 서버의 기본 차례(기본 키 내림차순) — 데모 `/all` 도 그렇게 준다. 안정 정렬이라 동점은 이 차례로 남는다
    const pk = decl.primaryKey;
    const rows = liveRows(name).sort((a, b) => Number(b[pk]) - Number(a[pk]));
    entry = { decl, columns: columnsOf(decl), rows };
    TABLE_CACHE.set(name, entry);
  }
  return entry;
}

/** 응답 행에 계산 필드 값을 싣는다 — 서버 응답이 계산 필드를 싣는 것과 같게. */
function withComputed(decl: TableDecl, row: Row): Row {
  const computed = Object.entries(decl.computed ?? {});
  if (computed.length === 0) return row;
  return { ...row, ...Object.fromEntries(computed.map(([key, def]) => [key, computedFn(def.expr)(row)])) };
}

function sameGroupValue(a: unknown, b: unknown): boolean {
  return a === b || (a !== null && b !== null && a !== undefined && b !== undefined && String(a) === String(b));
}

function runGrouped(
  decl: TableDecl, columns: TableColumnDefs<Row>, rows: Row[], request: TableRequest,
): ActualResult {
  const grouping = request.grouping ?? [];
  const pagination = request.pagination ?? { pageIndex: 0, pageSize: 10 };
  const expansion = request.groupExpansion ?? {
    path: [], offset: pagination.pageIndex * pagination.pageSize, limit: pagination.pageSize,
  };
  let nodes: Array<GroupTreeNode<Row>> = groupRows(rows, {
    grouping, columns,
    aggregations: decl === TABLES.orders || decl === TABLES.percentile_rows ? registered : undefined,
    aggregation: request.aggregation ?? undefined, sorting: request.sorting,
    transforms: request.groupingTransforms,
  });
  let leaf: Row[] | undefined;
  for (const item of expansion.path ?? []) {
    const node = nodes.find((candidate) => sameGroupValue(candidate.groupValue, item.value));
    if (!node) {
      nodes = [];
      leaf = expansion.path.length === grouping.length ? [] : undefined;
      break;
    }
    if (node.children) nodes = node.children;
    else leaf = node.rows ?? [];
  }
  const offset = expansion.offset ?? 0;
  const limit = expansion.limit ?? 250;
  if (leaf) {
    const page = leaf.slice(offset, offset + limit);
    return { ids: page.map((row) => row[decl.primaryKey]), rowCount: leaf.length, rows: page.map((row) => withComputed(decl, row)) };
  }
  return {
    ids: [],
    rowCount: nodes.length,
    rows: [],
    groups: nodes.slice(offset, offset + limit).map((node) => ({
      path: node.path, value: node.groupValue ?? null, count: node.count, aggregates: node.aggregates ?? {},
    })),
  };
}

function pivotFacts(spec: PivotSpec, result: ReturnType<typeof runClientPivot>): NonNullable<ActualResult["pivot"]> {
  const [rowAxis, colAxis] = spec.axes;
  const colLeaves = new Map<string, Record<string, unknown>>();
  const walkColumns = (list: PivotAxisNode[], dims: Record<string, unknown>) => {
    for (const node of list) {
      const next = colAxis.length ? { ...dims, [axisKeyOf(colAxis[node.depth]!)]: node.value ?? null } : dims;
      if (node.children?.length) walkColumns(node.children, next);
      else colLeaves.set(node.key, next);
    }
  };
  walkColumns(result.columns, {});
  const facts: NonNullable<ActualResult["pivot"]> = [];
  const walkRows = (list: PivotRowNode[], dims: Record<string, unknown>) => {
    for (const node of list) {
      const next = rowAxis.length ? { ...dims, [axisKeyOf(rowAxis[node.depth]!)]: node.value ?? null } : dims;
      if (node.children?.length) {
        walkRows(node.children, next);
        continue;
      }
      for (const [leafKey, cell] of Object.entries(node.cells)) {
        const values = Object.fromEntries(
          spec.values.map((value) => [`${value.source}@@${contractAggOf(value.agg)}`, cell[valueKeyOf(value)]]),
        );
        facts.push({ dims: { ...next, ...colLeaves.get(leafKey) }, values });
      }
    }
  };
  walkRows(result.rows, {});
  return facts;
}

/**
 * `subtotals: true` 의 꼭짓점 fact — 행 앞 r 단계 × 열 앞 c 단계로 자른 축을 원본에서 다시 센다(서버와 같은 뜻).
 * r · c 가 0 인 꼭짓점은 한 단계로 자른 피벗의 행 합계 · 열 합계 · 총계다.
 */
function vertexFacts(rows: Row[], spec: PivotSpec, columns: TableColumnDefs<Row>): NonNullable<ActualResult["pivot"]> {
  const [rowAxis, colAxis] = spec.axes;
  const facts: NonNullable<ActualResult["pivot"]> = [];
  const valuesOf = (cell: Record<string, unknown>) =>
    Object.fromEntries(spec.values.map((value) => [`${value.source}@@${contractAggOf(value.agg)}`, cell[valueKeyOf(value)]]));
  for (let r = rowAxis.length; r >= 0; r--) {
    for (let c = colAxis.length; c >= 0; c--) {
      if (r === rowAxis.length && c === colAxis.length) continue;
      const cut: PivotSpec = { values: spec.values, axes: [rowAxis.slice(0, Math.max(r, 1)), colAxis.slice(0, Math.max(c, 1))], maxPivotValues: Number.MAX_SAFE_INTEGER };
      const result = runClientPivot(rows, cut, { columns });
      if (r > 0 && c > 0) {
        facts.push(...pivotFacts(cut, result));
      } else if (r > 0) {
        const walk = (list: PivotRowNode[], dims: Record<string, unknown>) => {
          for (const node of list) {
            const next = { ...dims, [axisKeyOf(rowAxis[node.depth]!)]: node.value ?? null };
            if (node.children?.length) walk(node.children, next);
            else facts.push({ dims: next, values: valuesOf(node.total) });
          }
        };
        walk(result.rows, {});
      } else if (c > 0) {
        const walk = (list: PivotAxisNode[], dims: Record<string, unknown>) => {
          for (const node of list) {
            const next = { ...dims, [axisKeyOf(colAxis[node.depth]!)]: node.value ?? null };
            if (node.children?.length) walk(node.children, next);
            else if (result.colTotals[node.key]) facts.push({ dims: next, values: valuesOf(result.colTotals[node.key]!) });
          }
        };
        walk(result.columns, {});
      } else {
        facts.push({ dims: {}, values: valuesOf(result.grandTotal) });
      }
    }
  }
  return facts;
}

/**
 * 전역 검색 대상 — 요청이 `globalFilterFields` 를 실었으면 표 선언(허용 목록)과 겹치는 것만.
 * 앱에서는 정의의 같은 목록이 요청과 엔진에 함께 가므로, 여기서 서버와 같은 규칙으로 겹침을 만든다.
 */
function searchFields(decl: TableDecl, request: TableRequest): string[] {
  const requested = request.globalFilterFields;
  return requested ? decl.globalSearch.filter((field) => requested.includes(field)) : decl.globalSearch;
}

/** 공통 시험의 서버 요청은 이미 보낼 단계가 정해져 있어, 적힌 단계 그대로 센다. */
function wirePivotSpec(spec: PivotSpec & { sort?: {
  value: string; agg: string; direction: "asc" | "desc"; column?: Record<string, unknown>;
} }): PivotSpec {
  const axis = (steps: PivotSpec["axes"][number]) => steps.map(step => ({ ...step, hierarchy: false }));
  const { sort, ...rest } = spec;
  const value = spec.values.find(v => v.source === sort?.value && contractAggOf(v.agg) === sort.agg);
  const column = sort?.column;
  return { ...rest, axes: [axis(spec.axes[0]), axis(spec.axes[1])], ...(sort && value && {
    rowSort: {
      valueKey: valueKeyOf(value), direction: sort.direction,
      ...(column && { leafKey: spec.axes[1].map(step => String(column[axisKeyOf(step)])).join(PIVOT_SEPARATOR) }),
    },
  }) };
}

/** 케이스 하나를 클라이언트 모드 엔진으로 푼다 — 비교 모양(`compare.mjs` 의 actual)으로 돌려준다. */
export function runClientCase(c: ConformanceCase, capturePivot?: (value: ReturnType<typeof runClientPivot>) => void): ActualResult {
  const { decl, columns, rows } = table(c.table);
  const request = c.request as TableRequest;
  try {
    const filtered = filterAndSortRows(rows, columns, request, { globalFilterFields: searchFields(decl, request), now: new Date("2026-02-15T12:00:00") });
    if (c.pivot) {
      const spec = wirePivotSpec(c.pivot as unknown as PivotSpec);
      const result = runClientPivot(filtered, spec, { columns });
      capturePivot?.(result);
      const subtotals = (c.pivot as { subtotals?: boolean }).subtotals ? vertexFacts(filtered, spec, columns) : [];
      return { pivot: [...pivotFacts(spec, result), ...subtotals] };
    }
    if (request.grouping && request.grouping.length > 0) return runGrouped(decl, columns, filtered, request);
    const page = paginateRows(filtered, request.pagination);
    return {
      ids: page.map((row) => row[decl.primaryKey]),
      rowCount: filtered.length,
      // 서버가 돌려주는 '실제로 본 열' 과 같은 값 — 검색어와 목록이 함께 있을 때만
      ...(request.globalFilterFields && normalizeSearchText(request.globalFilter ?? "") && { globalFilterFields: searchFields(decl, request) }),
      rows: page.map((row) => withComputed(decl, row)),
    };
  } catch (error) {
    if (error instanceof FilterValueError) return { error: { status: error.status, detail: error.message } };
    throw error;
  }
}

/** 행이 하나도 없는 표로 푼다 — 오류 케이스는 행과 상관없이 같은 오류여야 한다(서버는 행을 보기 전에 400). */
export function runClientCaseOnEmpty(c: ConformanceCase): ActualResult {
  const { decl, columns } = table(c.table);
  try {
    filterAndSortRows([], columns, c.request as TableRequest, { globalFilterFields: searchFields(decl, c.request as TableRequest), now: new Date("2026-02-15T12:00:00") });
    return { ids: [], rowCount: 0 };
  } catch (error) {
    if (error instanceof FilterValueError) return { error: { status: error.status, detail: error.message } };
    throw error;
  }
}
