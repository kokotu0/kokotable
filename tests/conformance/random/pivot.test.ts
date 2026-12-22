import { describe, expect, it } from "vitest";
import { runClientPivot, type PivotSpec } from "../../../packages/core/src/pivot/runClientPivot";
import { fromPivotResponse } from "../compare.mjs";
import { comparePivot } from "./pivot";
import { type Outcomes, type PivotDraw } from "./types";

const spec = {
  axes: [[{ source: "region" }], [{ source: "status" }]],
  values: [{ source: "amount", agg: "SUM" }, { source: "amount", agg: "COUNT" }],
} satisfies PivotSpec;
const draw: PivotDraw = { table: "orders", kind: "pivot", spec, request: {}, features: [], clientExclusion: null };
const dims = { region: "서울", status: "완료" };
const server = {
  total_source_rows: 1,
  dimensions: Object.entries(dims).map(([source, raw]) => ({ source, label: source, values: [{ raw, label: raw }] })),
  values_meta: [{ source: "amount", label: "금액" }],
  facts: [{ dim_values: dims, values: { "amount@@SUM": 2, "amount@@COUNT": 1 } }],
};
const client = runClientPivot([{ ...dims, amount: 2 }], spec);
const ok = { ok: true as const, raw: server, result: fromPivotResponse(server), ms: 0 };

function compare(raw: unknown) {
  const outcomes: Outcomes = {
    client: { ok: true, raw: client, result: { pivot: [{ dims, values: server.facts[0].values }] }, ms: 0 },
    python: ok, rust: ok, node: { ...ok, raw },
  };
  return comparePivot(draw, outcomes);
}

describe("피벗 네 구현 비교", () => {
  it("축과 두 측정값 및 합계가 맞는다", () => expect(compare(server)).toBe(true));
  it("좌표 중복은 셀을 합쳐도 실패한다", () => {
    expect(() => compare({ ...server, facts: [...server.facts, ...server.facts] })).toThrow(/중복 좌표/);
  });
  it("하나라도 측정값이 다르거나 빠지면 실패한다", () => {
    const fact = server.facts[0];
    for (const values of [{ "amount@@SUM": 2 }, { ...fact.values, "amount@@SUM": 3 }]) {
      expect(() => compare({ ...server, facts: [{ ...fact, values }] })).toThrow(/불일치/);
    }
  });
  it("결과나 축이 빠지면 실패한다", () => {
    expect(() => compare({})).toThrow(/응답 누락/);
    expect(() => compare({ ...server, facts: [] })).toThrow();
    expect(() => compare({ ...server, dimensions: [] })).toThrow();
  });
});
