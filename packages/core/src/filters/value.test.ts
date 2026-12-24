import { describe, expect, it } from "vitest";
import { matchNumber, matchRange, toNumber } from "./number";
import { matchList, matchListBetween, EMPTY_FILTER_VALUE } from "./list";
import { LIST_OPERATORS, OPERATORS_BY_VARIANT } from "./operators";
import { matchRelation, type RelationFilterValue } from "./relation";
import { matchLinear, type LinearFilterValue } from "./linear";
import { relationKind, relationTreeKind } from "./kinds/relation";
import { toRequestFilters } from "../columnFilters/request";

describe("number — 백엔드 NumberFilter 대응", () => {
  it("toNumber 는 실패 시 원본을 유지한다", () => {
    expect(toNumber("12")).toBe(12);
    expect(toNumber("1.5")).toBe(1.5);
    expect(toNumber("  ")).toBeNull();
    expect(toNumber("abc")).toBe("abc");
  });

  it("between 은 열린 구간", () => {
    expect(matchRange(10, [10, 20], "between")).toBe(false);
    expect(matchRange(15, [10, 20], "between")).toBe(true);
    expect(matchRange(20, [10, 20], "between")).toBe(false);
  });

  it("betweenInclusive 는 닫힌 구간", () => {
    expect(matchRange(10, [10, 20], "betweenInclusive")).toBe(true);
    expect(matchRange(20, [10, 20], "betweenInclusive")).toBe(true);
    expect(matchRange(21, [10, 20], "betweenInclusive")).toBe(false);
  });

  it("한쪽 경계만 있으면 열림/닫힘 구분 없이 포함 비교 (백엔드와 동일)", () => {
    expect(matchRange(10, [10, null], "between")).toBe(true);
    expect(matchRange(9, [10, null], "between")).toBe(false);
    expect(matchRange(20, [null, 20], "between")).toBe(true);
    expect(matchRange(21, [null, 20], "between")).toBe(false);
  });

  it("양쪽 다 비면 전행 통과", () => {
    expect(matchRange(999, [null, null], "betweenInclusive")).toBe(true);
  });

  it("outsideRange 는 범위 안의 여집합 — 경계값은 범위 밖이 아니다", () => {
    expect(matchRange(5, [10, 20], "outsideRange")).toBe(true);
    expect(matchRange(25, [10, 20], "outsideRange")).toBe(true);
    expect(matchRange(15, [10, 20], "outsideRange")).toBe(false);
    expect(matchRange(10, [10, 20], "outsideRange")).toBe(false);
  });

  it("outsideRange 한쪽 경계 — 하한만이면 < lo, 상한만이면 > hi, NULL 은 걸리지 않는다 (서버와 같다)", () => {
    expect(matchRange(9, [10, null], "outsideRange")).toBe(true);
    expect(matchRange(10, [10, null], "outsideRange")).toBe(false);
    expect(matchRange(21, [null, 20], "outsideRange")).toBe(true);
    expect(matchRange(20, [null, 20], "outsideRange")).toBe(false);
    expect(matchRange(null, [10, null], "outsideRange")).toBe(false);
    expect(matchRange(null, [null, null], "outsideRange")).toBe(true);
  });

  it("NULL 셀은 범위 필터를 통과하지 못한다", () => {
    expect(matchRange(null, [10, 20], "betweenInclusive")).toBe(false);
  });

  it("isEmpty 는 boolean 방향을 가진다", () => {
    expect(matchNumber(null, true, "isEmpty")).toBe(true);
    expect(matchNumber(0, true, "isEmpty")).toBe(false);
    expect(matchNumber(0, false, "isEmpty")).toBe(true);
  });

  it("스칼라 비교", () => {
    expect(matchNumber(10, "10", "equals")).toBe(true);
    expect(matchNumber(10, 11, "notEquals")).toBe(true);
    expect(matchNumber(10, 11, "lessThan")).toBe(true);
    expect(matchNumber(10, 10, "lessThanOrEqualTo")).toBe(true);
    expect(matchNumber(10, 9, "greaterThan")).toBe(true);
    expect(matchNumber(10, 10, "greaterThanOrEqualTo")).toBe(true);
  });

  it("리스트가 오면 첫 값을 쓴다 (백엔드와 동일)", () => {
    expect(matchNumber(10, [10], "equals")).toBe(true);
  });
});

describe("list — EMPTY 센티널 규칙", () => {
  it("포함 모드", () => {
    expect(matchList("A", ["A", "B"], false)).toBe(true);
    expect(matchList("C", ["A", "B"], false)).toBe(false);
  });

  it("제외 모드", () => {
    expect(matchList("A", ["A", "B"], true)).toBe(false);
    expect(matchList("C", ["A", "B"], true)).toBe(true);
  });

  it("EMPTY 를 고르면 NULL 과 빈 문자열이 포함된다", () => {
    expect(matchList(null, [EMPTY_FILTER_VALUE, "A"], false)).toBe(true);
    expect(matchList("", [EMPTY_FILTER_VALUE, "A"], false)).toBe(true);
    expect(matchList(null, ["A"], false)).toBe(false);
  });

  it("EMPTY 만 고르면 비어 있지 않은 값은 포함 모드에서 탈락", () => {
    expect(matchList("A", [EMPTY_FILTER_VALUE], false)).toBe(false);
    expect(matchList("A", [EMPTY_FILTER_VALUE], true)).toBe(true);
  });

  it("제외 모드 + EMPTY 는 NULL 을 걸러낸다", () => {
    expect(matchList(null, [EMPTY_FILTER_VALUE, "A"], true)).toBe(false);
  });

  it("빈 문자열 값은 목록에서 제거된다", () => {
    expect(matchList("A", ["", "A"], false)).toBe(true);
    expect(matchList(null, [""], false)).toBe(true); // 남은 값이 없으면 전행 통과
  });

  it("빈 배열은 필터 미적용", () => {
    expect(matchList("A", [], false)).toBe(true);
  });

  it("between 은 닫힌 구간", () => {
    expect(matchListBetween(5, [1, 10])).toBe(true);
    expect(matchListBetween(11, [1, 10])).toBe(false);
  });

  it("배열 연산자 셋(arrIncludes*)은 없다 — 모드마다 뜻이 달라 지웠다", () => {
    expect(LIST_OPERATORS as readonly string[]).not.toContain("arrIncludes");
    expect(LIST_OPERATORS as readonly string[]).not.toContain("arrIncludesSome");
    expect(LIST_OPERATORS as readonly string[]).not.toContain("arrIncludesAll");
    expect(OPERATORS_BY_VARIANT.multiSelect as readonly string[]).toEqual(["inArray", "notInArray"]);
  });
});

describe("relation — 그룹 내 AND, 그룹 간 OR/AND", () => {
  const row = {
    items: [
      { name: "볼트", quantity: 5 },
      { name: "너트", quantity: 1 },
    ],
  };
  const empty = { items: [] };

  const groups = (...gs: RelationFilterValue["groups"]): RelationFilterValue => ({ groups: gs });

  it("hasChild / hasNotChild", () => {
    expect(matchRelation(row, "items", undefined, "hasChild")).toBe(true);
    expect(matchRelation(empty, "items", undefined, "hasChild")).toBe(false);
    expect(matchRelation(empty, "items", undefined, "hasNotChild")).toBe(true);
  });

  it("hasAny 는 그룹 하나만 맞아도 통과", () => {
    const value = groups(
      { conditions: [{ column: "name", operator: "equals", value: "없음" }] },
      { conditions: [{ column: "name", operator: "equals", value: "볼트" }] },
    );
    expect(matchRelation(row, "items", value, "hasAny")).toBe(true);
  });

  it("hasAll 은 모든 그룹이 맞아야 통과", () => {
    const value = groups(
      { conditions: [{ column: "name", operator: "equals", value: "볼트" }] },
      { conditions: [{ column: "name", operator: "equals", value: "없음" }] },
    );
    expect(matchRelation(row, "items", value, "hasAll")).toBe(false);
  });

  it("그룹 내 조건은 같은 자식 행에서 모두 만족해야 한다", () => {
    const sameRow = groups({
      conditions: [
        { column: "name", operator: "equals", value: "볼트" },
        { column: "quantity", operator: "greaterThanOrEqual", value: 5 },
      ],
    });
    expect(matchRelation(row, "items", sameRow, "hasAny")).toBe(true);

    const crossRow = groups({
      conditions: [
        { column: "name", operator: "equals", value: "너트" },
        { column: "quantity", operator: "greaterThanOrEqual", value: 5 },
      ],
    });
    expect(matchRelation(row, "items", crossRow, "hasAny")).toBe(false);
  });

  it("크기 비교는 날짜와 글자도 견준다 — 서버처럼 값의 종류를 따른다", () => {
    const found = (values: unknown[], value: unknown, operators = ["greaterThan", "lessThan", "greaterThanOrEqualTo", "lessThanOrEqualTo"]) => operators
      .map((operator) => matchRelation({ items: values.map((at) => ({ at })) }, "items", { groups: [{ conditions: [{ column: "at", operator, value }] }] }, "hasAny"));
    const nothing = [false, false, false, false];
    expect(found(["2026-05-01", "2026-07-01"], "2026-06-01")).toEqual([true, true, true, true]);
    expect(found(["2026-07-01"], "2026-06-01")).toEqual([true, false, true, false]);
    // 날짜만 적은 조건은 그 날 0시다
    expect(found(["2026-06-01 00:00:00"], "2026-06-01")).toEqual([false, false, true, true]);
    expect(found(["2026-06-01T00:00:00"], "2026-06-01", ["equals", "notEquals"])).toEqual([true, false]);
    expect(found([new Date(2026, 5, 1, 9)], "2026-06-01T10:00:00")).toEqual([false, true, false, true]);
    // 조건의 시간대 표기는 서버처럼 버린다
    expect(found(["2026-06-01T10:00:00"], "2026-06-01T10:00:00Z")).toEqual([false, false, true, true]);
    expect(found(["나"], "가")).toEqual([true, false, true, false]);
    expect(found(["10A"], "9")).toEqual([false, true, false, true]);
    // 대문자는 소문자보다 앞이다
    expect(found(["A"], "a")).toEqual([false, true, false, true]);
    expect(found(["b"], "B")).toEqual([true, false, true, false]);
    expect(found(["10"], "9")).toEqual([true, false, true, false]);
    expect(found([5], "3")).toEqual([true, false, true, false]);
    expect(found([null], "2026-06-01")).toEqual(nothing);
    // 빈 값보다 크거나 작은 값은 없다
    for (const [cell, value] of [[5, ""], [5, null], ["A", null], ["2026-06-01", ""], [5, "abc"]]) expect(found([cell], value)).toEqual(nothing);
  });

  it("자식이 없으면 조건과 무관하게 탈락", () => {
    expect(matchRelation(empty, "items", { groups: [] }, "hasAny")).toBe(false);
  });

  it("조건 경로가 목록을 지나면 그 안의 하나만 맞아도 맞는다 — Python 서버와 같다", () => {
    const order = { items: [{ product: { tags: [{ name: "red" }, { name: "blue" }] } }, { product: null }] };
    const tag = (operator: "equals" | "isNull", value: string | boolean) =>
      matchRelation(order, "items", groups({ conditions: [{ column: "product.tags.name", operator, value }] }), "hasAny");
    expect(tag("equals", "blue")).toBe(true);
    expect(tag("equals", "green")).toBe(false);
    expect(tag("isNull", false)).toBe(true);
    expect(tag("isNull", true)).toBe(true); // 제품이 없는 품목
    order.items.pop();
    expect(tag("isNull", true)).toBe(false);
    order.items = [{ product: { tags: [] } }];
    expect(tag("isNull", true)).toBe(false);
  });

  it("조건 경로의 번호와 length 는 목록 자체를 읽는다 — 안의 행에 length 칸이 있으면 그 칸이다", () => {
    const matches = (items: unknown[], column: string, operator: "equals" | "isNull", value: string | number | boolean) =>
      matchRelation({ items }, "items", groups({ conditions: [{ column, operator, value }] }), "hasAny");
    const tagged = [{ tags: [{ name: "A" }, { name: "B" }] }];
    expect(matches(tagged, "tags.0.name", "equals", "A")).toBe(true);
    expect(matches(tagged, "tags.1.name", "equals", "A")).toBe(false);
    expect(matches(tagged, "tags.5.name", "isNull", true)).toBe(true);
    expect(matches(tagged, "tags.length", "equals", 2)).toBe(true);
    expect(matches([{ tags: ["빨강"] }], "tags.length", "equals", 1)).toBe(true);
    expect(matches([{ parts: [{ length: 30 }, { length: 5 }] }], "parts.length", "equals", 30)).toBe(true);
  });

  it("크기 비교는 열 필터 이름(…OrEqualTo)과 계약 이름(…OrEqual)이 같은 판정 · 같은 요청이다", () => {
    const app = groups({ conditions: [{ column: "quantity", operator: "greaterThanOrEqualTo", value: 5 }, { column: "quantity", operator: "lessThanOrEqualTo", value: 7 }] });
    const wire = groups({ conditions: [{ column: "quantity", operator: "greaterThanOrEqual", value: 5 }, { column: "quantity", operator: "lessThanOrEqual", value: 7 }] });
    for (const op of ["hasAny", "hasAll"] as const) {
      expect(matchRelation(row, "items", app, op)).toBe(matchRelation(row, "items", wire, op));
    }
    expect(matchRelation(row, "items", app, "hasAny")).toBe(true);
    // 요청에는 네 백엔드가 받는 계약 이름으로 실린다 — 나무 하위 컬럼이 있는 kind 도 같다
    for (const kind of [relationKind, relationTreeKind(new Map())]) {
      const request = (value: RelationFilterValue) =>
        toRequestFilters([{ id: "items", value }], { items: "hasAny" }, new Map([["items", kind]]));
      expect(request(app)).toEqual(request(wire));
      expect(request(app)).toEqual([{ id: "items", value: wire }]);
    }
    // 바꿀 것이 없으면 같은 참조를 둔다(요청 메모가 깨지지 않게)
    expect(relationKind.operators.hasAny!.serialize!(wire)).toBe(wire);
  });

  it("「값 있음」(isNotNull)은 네 서버가 받는 꼴(값이 false 인 isNull)로 실리고 판정이 같다", () => {
    const app = groups({ conditions: [{ column: "name", operator: "isNotNull", value: true }] });
    const wire = groups({ conditions: [{ column: "name", operator: "isNull", value: false }] });
    for (const kind of [relationKind, relationTreeKind(new Map())]) {
      expect(kind.operators.hasAny!.serialize!(app)).toEqual(wire);
    }
    // kind 없이 variant 만 적은 관계 열(`filter: { variant: "relation", operators: ["hasAny"] }`)도 같다
    for (const operator of ["hasAny", "hasAll"] as const) {
      expect(toRequestFilters([{ id: "items", value: app }], { items: operator })).toEqual([{ id: "items", value: wire }]);
    }
    const sent = [{ id: "items", value: wire }];
    expect(toRequestFilters(sent, { items: "hasAny" })).toBe(sent);
    for (const value of [app, wire]) {
      expect(matchRelation(row, "items", value, "hasAny")).toBe(true);
      expect(matchRelation({ items: [{ name: null, quantity: 1 }] }, "items", value, "hasAny")).toBe(false);
    }
  });
});

describe("linear — 선형결합 필터", () => {
  const row = {
    composition: { items: [{ sku_idx: 1, quantity: 3 }, { sku_idx: 2, quantity: 1 }] },
  };
  const base: LinearFilterValue = {
    relation: "composition.items",
    mode: "contains",
    terms: [],
    match_all: true,
    target_fk: "sku_idx",
    quantity_field: "quantity",
  };

  it("linearExists 는 수량을 보지 않는다", () => {
    const value = { ...base, terms: [{ target_idx: 1, quantity: 999 }] };
    expect(matchLinear(row, "composition.items", value, "linearExists")).toBe(true);
  });

  it("linearContains 는 수량 조건을 본다", () => {
    expect(matchLinear(row, "x", { ...base, terms: [{ target_idx: 1, quantity: 3 }] }, "linearContains")).toBe(true);
    expect(matchLinear(row, "x", { ...base, terms: [{ target_idx: 1, quantity: 4 }] }, "linearContains")).toBe(false);
  });

  it("수량 연산자", () => {
    const mk = (quantity: number, quantity_op: LinearFilterValue["terms"][number]["quantity_op"]) =>
      ({ ...base, terms: [{ target_idx: 1, quantity, quantity_op }] });
    expect(matchLinear(row, "x", mk(3, "eq"), "linearContains")).toBe(true);
    expect(matchLinear(row, "x", mk(3, "gt"), "linearContains")).toBe(false);
    expect(matchLinear(row, "x", mk(4, "lt"), "linearContains")).toBe(true);
  });

  it("match_all=false 면 하나만 맞아도 통과", () => {
    const value = { ...base, match_all: false, terms: [{ target_idx: 1 }, { target_idx: 99 }] };
    expect(matchLinear(row, "x", value, "linearExists")).toBe(true);
    expect(matchLinear(row, "x", { ...value, match_all: true }, "linearExists")).toBe(false);
  });

  it("linearExact 는 여분 항목을 허용하지 않는다", () => {
    const exactBoth = { ...base, terms: [{ target_idx: 1 }, { target_idx: 2 }] };
    expect(matchLinear(row, "x", exactBoth, "linearExact")).toBe(true);
    const onlyOne = { ...base, terms: [{ target_idx: 1 }] };
    expect(matchLinear(row, "x", onlyOne, "linearExact")).toBe(false);
  });

  it("항이 없으면 필터 미적용", () => {
    expect(matchLinear(row, "x", base, "linearContains")).toBe(true);
  });
});
