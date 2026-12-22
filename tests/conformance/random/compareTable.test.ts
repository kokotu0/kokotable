import { describe, expect, it } from "vitest";
import { runClientCase } from "../../../packages/core/src/__tests__/conformanceClient";
import type { ConformanceCase } from "../compare.mjs";
import { compareTable } from "./compareTable";
import { ALL_IMPLS, type Outcomes, type TableDraw } from "./types";

const request = { pagination: { pageIndex: 0, pageSize: 2 } };
const plain: TableDraw = { kind: "table", table: "percentile_rows", features: [], clientExclusion: null, request };
const grouped = { ...plain, request: { ...request, grouping: ["name"], aggregation: { amount: ["p90", "sum"] } } };
function responses(draw: TableDraw): Outcomes {
  return Object.fromEntries(ALL_IMPLS.map((impl) => {
    const result = structuredClone(runClientCase({ table: draw.table, request: draw.request } as ConformanceCase));
    const nodes = result.groups?.map((node) => ({ group_key: "name", aggregates: node.aggregates }));
    return [impl, { ok: true, result, raw: { success: true, data: result.rows, groups: nodes && { nodes } }, ms: 0 }];
  }));
}
describe("일반 조회와 그룹의 차이를 잡는다", () => {
  it("기본 순서와 행 값, 총 건수, 빠진 답", () => {
    const outcomes = responses(plain);
    expect(compareTable(plain, outcomes)).toBe(true);
    if (!outcomes.rust?.ok) throw new Error();
    const result = outcomes.rust.result;
    result.rows!.reverse();
    expect(() => compareTable(plain, outcomes)).toThrow();
    result.rows!.reverse();
    result.rowCount!++;
    expect(() => compareTable(plain, outcomes)).toThrow();
    result.rowCount!--;
    result.rows![0]!.amount = -5;
    expect(() => compareTable(plain, outcomes)).toThrow();
    delete outcomes.rust;
    expect(() => compareTable(plain, outcomes)).toThrow();
  });

  it("경로를 바꾸거나 네 곳에서 똑같이 집계를 누락해도 실패한다", () => {
    const outcomes = responses(grouped);
    expect(compareTable(grouped, outcomes)).toBe(true);
    if (!outcomes.client?.ok) throw new Error();
    const path = outcomes.client.result.groups![0]!.path!;
    path[0]!.key = "amount";
    expect(() => compareTable(grouped, outcomes)).toThrow();
    path[0]!.key = "name";
    for (const outcome of Object.values(outcomes)) {
      if (outcome.ok) outcome.result.groups![0]!.aggregates!.amount!.p90 = null;
    }
    expect(() => compareTable(grouped, outcomes)).toThrow();
    for (const outcome of Object.values(outcomes)) {
      if (outcome.ok) delete outcome.result.groups![0]!.aggregates!.amount!.p90;
    }
    expect(() => compareTable(grouped, outcomes)).toThrow();
  });
});
