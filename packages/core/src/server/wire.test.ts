/**
 * 서버로 보내는 본문(`toWireRequest`) — 서버가 계산하지 않는 집계 함수는 요청에서 빠진다.
 * 서버는 모르는 함수를 경고만 남기고 건너뛰어, 보낸 것과 받은 것이 달랐다.
 */
import { describe, expect, it } from "vitest";
import type { TableRequest } from "../contract";
import { aggregations, defineAggregation } from "../grouping/aggregate";
import { toWireRequest } from "./wire";

describe("toWireRequest — 서버가 모르는 집계를 뺀다", () => {
  it("중간값·표준편차·점유율·최빈값을 빼고, 빈 열은 지운다", () => {
    const request: TableRequest = {
      aggregation: { amount: ["sum", "median", "stddev"], status: ["ratio", "mode"], qty: ["avg"] },
    };
    expect(toWireRequest(request).aggregation).toEqual({ amount: ["sum"], qty: ["avg"] });
  });

  it("남는 것이 없으면 키를 뺀다", () => {
    const wire = toWireRequest({ aggregation: { amount: ["median"] } });
    expect("aggregation" in wire).toBe(false);
  });

  it("바꿀 것이 없고 묶지 않았으면 같은 객체", () => {
    const request: TableRequest = { aggregation: { amount: ["sum", "avg"] }, globalFilter: "a" };
    expect(toWireRequest(request)).toBe(request);
  });

  it("Provider 로 등록한 서버 집계는 레지스트리를 넘기면 남는다", () => {
    const p90 = defineAggregation({
      id: "p90", label: "90%", shortLabel: "p90", applies: () => true, compute: () => null, server: true,
    });
    const registry = aggregations.with({ add: [p90] });
    const request: TableRequest = { aggregation: { amount: ["p90", "median"] } };
    expect(toWireRequest(request, { aggregations: registry }).aggregation).toEqual({ amount: ["p90"] });
    expect(toWireRequest(request).aggregation).toBeUndefined();
  });

  it("묶으면 걸러진 명세와 함께 맨 위 groupExpansion 을 싣는다", () => {
    const wire = toWireRequest({
      grouping: ["dept"], aggregation: { amount: ["sum", "median"] }, pagination: { pageIndex: 2, pageSize: 10 },
    });
    expect(wire.aggregation).toEqual({ amount: ["sum"] });
    expect(wire.groupExpansion).toEqual({ path: [], offset: 20, limit: 10 });
  });
});

it("전역 연산자는 명시한 경우만 정확한 계약 키로 보낸다", () => {
  const request: TableRequest = { globalFilter: "노트", grouping: ["category"] };
  expect(toWireRequest(request)).not.toHaveProperty("globalfilterFns");
  const wire = toWireRequest({ ...request, globalfilterFns: "startsWith" });
  expect(wire.globalfilterFns).toBe("startsWith");
  expect(wire).not.toHaveProperty("globalFilterFns");
  expect(wire.groupExpansion?.path).toEqual([]);
});
