/**
 * 서버와의 동작 차이를 막는 회귀 시험 (순수 함수).
 * 훅 경로 재현은 `state/requestParity.dom.test.tsx`.
 */
import { describe, expect, it } from "vitest";
import { defineColumns } from "../columns/defineColumns";
import { isVirtualColumn, resolveDataKind } from "./registry";
import { looseEquals } from "./relation";
import { matchLinear, type LinearFilterValue } from "./linear";

interface Row {
  name: string | null;
  items?: Array<{ item_idx: number; quantity: number }>;
}

describe("결함 1 — resolveDataKind 는 filter.variant 의 가상 경로를 dataType 보다 먼저 본다", () => {
  it("relation 열 (meta.dataType = text) → relation", () => {
    const column = defineColumns<Row>([{ type: "relation", key: "items", header: "품목", fields: [] }])[0]!;
    expect(column.meta?.dataType).toBe("text");
    expect(resolveDataKind(column)).toBe("relation");
  });

  it("dataType 이 number 라도 variant relation 이면 relation", () => {
    expect(resolveDataKind({ id: "x", meta: { dataType: "number" }, filter: { variant: "relation" } }))
      .toBe("relation");
  });

  it("linear 는 가상 열로 판정된다 (전역검색 제외 근거)", () => {
    const linear = defineColumns<Row>([{ type: "linear", id: "linear", header: "구성", value: (row) => row.items, config: {} }])[0]!;
    expect(isVirtualColumn(linear)).toBe(true);
    expect(isVirtualColumn(defineColumns<Row>([{ type: "text", key: "name", header: "이름" }])[0]!)).toBe(false);
  });

  it("dataType 우선 규칙은 나머지에서 그대로다", () => {
    expect(resolveDataKind({ id: "x", meta: { dataType: "number" }, filter: { variant: "text" } })).toBe("number");
    expect(resolveDataKind({ id: "x", meta: { dataType: "enum" } })).toBe("text");
    expect(resolveDataKind(undefined)).toBe("text");
  });
});

describe("결함 11 — 관계 조건 equals 는 숫자·문자열 느슨 비교", () => {
  it("looseEquals", () => {
    expect(looseEquals(2, "2")).toBe(true);
    expect(looseEquals("2", 2)).toBe(true);
    expect(looseEquals(2.0, "2.00")).toBe(true);
    expect(looseEquals("abc", "abc")).toBe(true);
    expect(looseEquals("abc", "ABC")).toBe(false);
    expect(looseEquals(true, "true")).toBe(true);
    expect(looseEquals(1, true)).toBe(false);
    expect(looseEquals("", 0)).toBe(false);
  });
});

describe("결함 7 — 선형 수량 0 과 빈 값", () => {
  const value = (terms: LinearFilterValue["terms"]): LinearFilterValue => ({
    relation: "items", mode: "exact", terms, match_all: true,
    target_fk: "item_idx", quantity_field: "quantity",
  });

  it("linearExact에서 정확히 0개는 수량 누락이나 NULL과 구분한다", () => {
    const zero = value([{ target_idx: 1, quantity: 0, quantity_op: "gte" }]);
    const missing = { item_idx: 1 };
    const empty = { item_idx: 1, quantity: null };
    const actual = { item_idx: 1, quantity: 0 };
    for (const item of [missing, empty, { item_idx: 1, quantity: 1 }]) {
      expect(matchLinear({ items: [item] }, "items", zero, "linearExact")).toBe(false);
    }
    expect(matchLinear({ items: [empty, actual] }, "items", zero, "linearExact")).toBe(true);
    expect(matchLinear({ items: [missing] }, "items", value([{ target_idx: 1 }]), "linearExact")).toBe(true);
  });

  it("linearContains의 수량 비교에서 NULL은 0으로 계산하지 않는다", () => {
    const filter: LinearFilterValue = { ...value([{ target_idx: 1, quantity: 0, quantity_op: "eq" }]), mode: "contains" };
    const items = [{ item_idx: 1, quantity: null }];
    expect(matchLinear({ items }, "items", filter, "linearContains")).toBe(false);
    expect(matchLinear({ items: [...items, { item_idx: 1, quantity: 0 }] }, "items", filter, "linearContains")).toBe(true);
  });
});
