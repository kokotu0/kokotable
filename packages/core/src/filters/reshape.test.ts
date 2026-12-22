import { describe, expect, it } from "vitest";
import { reshapeForOperator } from "./reshape";

describe("reshapeForOperator — 연산자를 바꿀 때 값 모양", () => {
  it("모양이 같으면 그대로", () => {
    expect(reshapeForOperator("듀", "contains", "equals")).toBe("듀");
    expect(reshapeForOperator([1, 2], "between", "betweenInclusive")).toEqual([1, 2]);
  });

  it("뜻이 같은 것은 옮긴다 — 스칼라 ↔ 한 개짜리 목록", () => {
    expect(reshapeForOperator("쿠팡", "equals", "inArray")).toEqual(["쿠팡"]);
    expect(reshapeForOperator(["쿠팡"], "inArray", "equals")).toBe("쿠팡");
    expect(reshapeForOperator(["쿠팡", "네이버"], "inArray", "equals")).toBeUndefined();
  });

  it("옮길 수 없는 모양이면 지운다 — 옛 모양이 남으면 조건이 빠지거나 서버가 400", () => {
    expect(reshapeForOperator(["2026-01-01", "2026-01-31"], "betweenInclusive", "inPeriod")).toBeUndefined();
    expect(reshapeForOperator("thisMonth", "inPeriod", "betweenInclusive")).toBeUndefined();
    expect(reshapeForOperator(["2026-01-01", "2026-01-31"], "betweenInclusive", "equals")).toBeUndefined();
    expect(reshapeForOperator(1500, "equals", "betweenInclusive")).toBeUndefined();
  });

  it("값이 이미 새 모양이면 그대로 — 값 먼저, 연산자 나중 · 스칼라를 inArray 로 두는 단일 선택", () => {
    expect(reshapeForOperator([100, 200], "equals", "betweenInclusive")).toEqual([100, 200]);
    expect(reshapeForOperator(["a", "b"], "equals", "inArray")).toEqual(["a", "b"]);
    expect(reshapeForOperator("쿠팡", "inArray", "equals")).toBe("쿠팡");
    expect(reshapeForOperator("thisMonth", "inPeriod", "equals")).toBeUndefined();
  });

  it("객체(사용자 kind 의 값)는 건드리지 않는다", () => {
    const money = { amount: 1, currency: "KRW" };
    expect(reshapeForOperator(money, "between", "greaterThanOrEqualTo")).toBe(money);
    expect(reshapeForOperator(money, "equals", "inArray")).toBe(money);
  });

  it("kind 가 값을 정하는 연산자(관계·선형 등)는 건드리지 않는다", () => {
    const linear = { terms: [{ target_idx: 1 }] };
    expect(reshapeForOperator(linear, "linearContains", "linearExact")).toBe(linear);
    const relation = { groups: [] };
    expect(reshapeForOperator(relation, "hasAny", "hasAll")).toBe(relation);
  });
});
