/**
 * 서버로 보내는 본문(`toWireRequest`) — 서버가 계산하지 않는 집계 함수는 요청에서 빠진다.
 * 서버는 모르는 함수를 경고만 남기고 건너뛰어, 보낸 것과 받은 것이 달랐다.
 */
import { describe, expect, it } from "vitest";
import type { TableRequest } from "../contract";
import { aggregations, defineAggregation } from "../grouping/aggregate";
import { toTableResponse, toWireRequest } from "./wire";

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

describe("toTableResponse — getRows 가 돌려준 것", () => {
  it.each([
    ["행 배열만", [{ id: 1 }]],
    ["다른 이름의 목록", { items: [{ id: 1 }], total: 1 }],
    ["다른 이름의 목록과 meta", { items: [{ id: 1 }], meta: { total_count: 1 } }],
    ["200 으로 온 오류 본문", { error: "권한이 없습니다" }],
    ["data 가 빈 오류 본문", { data: null, errors: [{ message: "x" }] }],
    ["배열이 아닌 data", { data: { items: [] }, meta: { total_count: 0 } }],
    ["비어 있는 rows", { rows: undefined, total: 5 }],
    ["배열이 아닌 rows", { rows: { 0: {} }, total: 1 }],
    ["배열이 아닌 groups", { groups: "abc", total: 1 }],
    ["목록이 아닌 nodes", { data: [], groups: { nodes: {} } }],
    ["묶음 자리에 온 오류", { data: [], groups: { error: "fail" } }],
    ["글자로 온 묶음", { data: [], groups: "fail" }],
    ["null 이 든 nodes", { data: [], groups: { nodes: [null] } }],
    ["null 이 든 groups", { groups: [null], total: 1 }],
    ["nodes 옆의 배열이 아닌 data", { data: { items: [] }, groups: { nodes: [] } }],
    ["건수 0 과 함께 온 오류", { error: "denied", rows: null, total: 0 }],
    ["건수 0 과 함께 온 오류 목록", { errors: [{ message: "denied" }], data: null, meta: { total_count: 0 } }],
    ["없음", undefined],
    ["null", null],
    ["글자", "<html>"],
  ])("읽을 수 없는 결과는 빈 표가 아니라 오류다 — %s", (_name, result) => {
    expect(() => toTableResponse(result as never)).toThrow(/getRows/);
  });

  it("세 꼴은 비어 있어도 받는다 — 빈 목록을 null 로 적는 서버도", () => {
    expect(toTableResponse({ rows: [] })).toEqual({ data: [], meta: { total_count: 0 } });
    expect(toTableResponse({ groups: [] })).toEqual({ data: [], meta: { total_count: 0 }, groups: { nodes: [] } });
    expect(toTableResponse({ data: [] })).toEqual({ data: [] });
    expect(toTableResponse({ rows: null, total: 0 } as never)).toEqual({ data: [], meta: { total_count: 0 } });
    expect(toTableResponse({ groups: null, total: 0 } as never)).toEqual({ data: [], meta: { total_count: 0 }, groups: { nodes: [] } });
    const empty = { data: null, meta: { total_count: 0 }, groups: null };
    expect(toTableResponse(empty as never)).toBe(empty);
    const nodes = { groups: { nodes: [] }, meta: { total_count: 0 } };
    expect(toTableResponse(nodes as never)).toBe(nodes);
    const nullNodes = { data: [{ id: 1 }], meta: { total_count: 1 }, groups: { nodes: null } };
    expect(toTableResponse(nullNodes as never)).toBe(nullNodes);
  });

  it("빈 목록을 아예 빼는 서버의 0건도 빈 표다 — 빈 오류 칸은 오류가 아니다", () => {
    expect(toTableResponse({ total: 0 } as never)).toEqual({ data: [], meta: { total_count: 0 } });
    expect(toTableResponse({ rows: null, total: 0, error: null, errors: [] } as never)).toEqual({ data: [], meta: { total_count: 0 } });
    const omitted = { meta: { total_count: 0 } };
    expect(toTableResponse(omitted as never)).toBe(omitted);
  });

  it("계약 응답에 total 이 더 있어도 받은 행을 버리지 않는다", () => {
    const response = { data: [{ id: "a" }], meta: { total_count: 1 }, groups: null, total: 0 };
    expect(toTableResponse(response as never)).toBe(response);
  });
});
