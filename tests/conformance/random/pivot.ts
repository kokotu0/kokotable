import * as fc from "fast-check";
import { axisKeyOf, contractAggOf, valueKeyOf } from "../../../packages/core/src/pivot/axes";
import { AGG_FUNCS_BY_TYPE, type PivotResult, type PivotSpec, type PivotRowNode } from "../../../packages/core/src/pivot/runClientPivot";
import { TRANSFORMS_BY_TYPE } from "../../../packages/core/src/pivot/transforms";
import { serverPivotResultFromLong, type ServerPivotLongResponse } from "../../../packages/core/src/pivot/serverPivot";
import { sameValue } from "../compare.mjs";
import type { ColumnInfo, Domain } from "./domain";
import { filterPartArb } from "./filterArb";
import { ALL_IMPLS, type Outcomes, type PivotDraw } from "./types";

const kind = (column: ColumnInfo) => column.type === "integer" ? "number" : column.type;

/** long 응답의 값은 숫자다. 날짜는 축 변환 또는 건수로 대조한다. */
export function pivotArb(domain: Domain): fc.Arbitrary<PivotDraw> {
  const tables = Object.values(domain.tables);
  return fc.constantFrom(...tables, domain.tables.orders, domain.tables.orders).chain((table) => {
    const columns = table.columns.filter((c) => c.origin !== "oneToMany");
    const axes = fc.uniqueArray(fc.constantFrom(...columns), {
      minLength: 2, maxLength: Math.min(4, columns.length), selector: (c) => c.id,
    }).chain((selected) => fc.tuple(...selected.map((c) =>
      fc.constantFrom("none" as const, ...TRANSFORMS_BY_TYPE[kind(c)]).map((transform) => ({ source: c.id, transform })),
    )).chain((levels) => fc.integer({ min: 1, max: levels.length - 1 }).map((split) => [levels.slice(0, split), levels.slice(split)])));
    const metrics = fc.uniqueArray(fc.constantFrom(...columns), {
      minLength: 1, maxLength: 3, selector: (c) => c.id,
    }).map((selected) => selected.flatMap((c) => {
      const aggs = AGG_FUNCS_BY_TYPE[kind(c) === "number" ? "number" : "text"].map(contractAggOf);
      // 날짜 열의 MIN·MAX는 숫자형 long 응답으로 나갈 수 없어 서버에도 두 COUNT만 명시한다.
      return aggs.map((agg) => ({ source: c.id, agg, aggs }));
    }));
    return fc.tuple(axes, metrics, filterPartArb(table, { oneToMany: false, maxFilters: 2 })).map(([axes, values, source]) => {
      const { columnFilters, columnFilterFns, globalFilter, features } = source;
      const filtered = columnFilters.length > 0 || Boolean(globalFilter);
      return {
        kind: "pivot" as const, table: table.name, clientExclusion: null,
        // 값마다 고유 개수가 있으므로 소계 꼭짓점도 받아 상위 행 · 합계까지 클라이언트와 견준다
        spec: { axes, values, subtotals: true }, request: { columnFilters, columnFilterFns, globalFilter },
        features: [...new Set([
          ...features, filtered ? "pivot:filtered" : "pivot:all",
          ...axes.flat().map((axis) => `pivot:transform:${axis.transform}`),
          ...values.map((value) => `pivot:agg:${value.agg}`),
          ...(axes.flat().some((axis) => columns.find((c) => c.id === axis.source)?.nullable) ? ["pivot:nullable"] : []),
          ...(new Set(values.map((v) => v.source)).size > 1 ? ["pivot:multi"] : []),
          ...(axes.flat().length > 2 ? ["pivot:depth"] : []),
        ])],
      };
    });
  });
}

function check(condition: unknown, what: string): asserts condition {
  if (!condition) throw new Error(`피벗 ${what}`);
}

function equal(a: unknown, b: unknown, where: string) {
  check(sameValue(a, b), `${where} 불일치 ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
}

function validateLong(body: ServerPivotLongResponse, spec: PivotSpec, count: number, impl: string) {
  check(body && Array.isArray(body.dimensions) && Array.isArray(body.facts) && Array.isArray(body.values_meta), `${impl} long 응답 누락`);
  check(body.total_source_rows === count, `${impl} 원본 행 수 ${body.total_source_rows} ≠ ${count}`);
  const dims = spec.axes.flat().map(axisKeyOf);
  const keys = spec.values.map((v) => `${v.source}@@${v.agg}`).sort();
  equal(body.dimensions.map((d) => d.source).sort(), [...dims].sort(), impl + " 축");
  equal(body.values_meta.map((v) => v.source).sort(), [...new Set(spec.values.map((v) => v.source))].sort(), impl + " 값 열");
  const seen = new Set<string>();
  const leaf = body.facts.filter((fact) => !fact.rolled_up?.length);
  for (const fact of body.facts) {
    // 꼭짓점 fact 는 접은 축(rolled_up)을 뺀 축만 싣는다
    const kept = dims.filter((key) => !fact.rolled_up?.includes(key));
    equal(Object.keys(fact.dim_values).sort(), [...kept].sort(), impl + " 축 키");
    equal(Object.keys(fact.values).sort(), keys, impl + " 값 키");
    const tuple = JSON.stringify([fact.rolled_up ?? [], kept.map((key) => fact.dim_values[key])]);
    check(!seen.has(tuple), `${impl} 중복 좌표 ${tuple}`);
    seen.add(tuple);
    for (const [key, value] of Object.entries(fact.values)) {
      check(Number.isFinite(value), `${impl} ${tuple} ${key} 숫자 누락`);
      if (!key.includes("@@COUNT") && fact.values[key.split("@@")[0] + "@@COUNT"] === 0) {
        check(value === 0, `${impl} ${tuple} ${key} 빈 셀에 값이 있음`);
      }
    }
  }
  for (const dim of body.dimensions) {
    const raw = leaf.map((f) => JSON.stringify(f.dim_values[dim.source]));
    equal(dim.values.map((v) => JSON.stringify(v.raw)).sort(), [...new Set(raw)].sort(), impl + " 축 원소");
  }
  return serverPivotResultFromLong(body, spec);
}

// 상위 행과 합계도 모든 측정값을 대조한다 — 고유 개수는 서버가 꼭짓점마다 다시 센 값(subtotals)이다.
function compareTree(client: PivotResult, server: PivotResult, spec: PivotSpec, impl: string) {
  const keys = spec.values.map(valueKeyOf);
  const measures = (a: Record<string, unknown>, b: Record<string, unknown>, label: string) => {
    check(a && b, `${impl} ${label} 누락`);
    equal(Object.keys(a).sort(), [...keys].sort(), "클라이언트 값 키");
    equal(Object.keys(b).sort(), [...keys].sort(), impl + " 값 키");
    for (const key of keys) equal(a[key], b[key], `${impl} ${label} ${key}`);
  };
  equal(client.leafKeys.slice().sort(), server.leafKeys.slice().sort(), impl + " 열 좌표");
  check(!client.droppedColumns && !server.droppedColumns, impl + " 열 잘림");
  const visit = (a: PivotRowNode[], b: PivotRowNode[]): string[] => {
    equal(a.map((r) => r.key).sort(), b.map((r) => r.key).sort(), impl + " 행 좌표");
    return a.flatMap((row) => {
      const got = b.find((other) => other.key === row.key)!;
      equal(row.value, got.value, impl + " 행 값");
      equal(Object.keys(row.cells).sort(), Object.keys(got.cells).sort(), impl + " 셀 좌표");
      const leaves = row.children ? visit(row.children, got.children ?? []) : Object.keys(row.cells);
      measures(row.total, got.total, `행 합계 ${row.key}`);
      for (const [key, values] of Object.entries(row.cells)) measures(values, got.cells[key], `셀 ${row.key} × ${key}`);
      return leaves;
    });
  };
  const leaves = visit(client.rows, server.rows);
  for (const key of client.leafKeys) measures(client.colTotals[key], server.colTotals[key], `열 합계 ${key}`);
  measures(client.grandTotal, server.grandTotal, "총계");
  return leaves.length;
}

export function comparePivot(draw: PivotDraw, outcomes: Outcomes): boolean {
  const spec = draw.spec as unknown as PivotSpec;
  const client = outcomes.client;
  check(client?.ok, "클라이언트 응답 누락");
  const result = client.raw as PivotResult;
  const count = result.rows.reduce((sum, row) => sum + row.count, 0);
  const dims = spec.axes.flat().map(axisKeyOf);
  // 꼭짓점(축 일부만 있는 칸)은 compareTree 의 합계 대조가 맡는다 — 여기서는 맨 아래 칸만
  const facts = client.result.pivot?.filter((f) => dims.every((d) => d in f.dims));
  check(facts && (facts.length > 0) === (count > 0), "클라이언트 셀 누락");
  const coordinate = (values: Record<string, unknown>) => JSON.stringify(dims.map((d) => values[d]));
  const expected = facts.map((f) => coordinate(f.dims)).sort();
  check(new Set(expected).size === facts.length, "클라이언트 중복 좌표");
  const implementations = new Map<string, Map<string, Record<string, unknown>>>();
  implementations.set("client", new Map(facts.map((f) => [coordinate(f.dims), f.values])));
  for (const impl of ALL_IMPLS) {
    if (impl === "client") continue;
    const outcome = outcomes[impl];
    check(outcome?.ok, `${impl} 응답 오류 ${JSON.stringify(outcome)}`);
    const body = outcome.raw as ServerPivotLongResponse;
    const server = validateLong(body, spec, count, impl);
    const leaf = body.facts.filter((f) => !f.rolled_up?.length);
    equal(expected, leaf.map((f) => coordinate(f.dim_values)).sort(), impl + " 전체 좌표");
    const actual = new Map<string, Record<string, unknown>>();
    for (const fact of leaf) {
      const values: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(fact.values)) {
        const [source, agg] = key.split("@@");
        values[key] = !agg.startsWith("COUNT") && fact.values[source + "@@COUNT"] === 0 ? null : value;
      }
      const tuple = coordinate(fact.dim_values);
      for (const [other, cells] of implementations) equal(cells.get(tuple), values, `${other} ↔ ${impl} ${tuple}`);
      actual.set(tuple, values);
    }
    implementations.set(impl, actual);
    check(compareTree(result, server, spec, impl) === facts.length, `${impl} 셀 수`);
  }
  if (facts.some((f) => Object.values(f.dims).includes(null))) draw.features.push("pivot:null");
  if (facts.length !== 1 && spec.values.some((v) => v.agg === "COUNT_DISTINCT")) {
    draw.features.push("pivot:distinct-rollup");
  }
  return count > 0;
}
