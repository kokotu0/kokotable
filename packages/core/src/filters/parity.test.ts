/**
 * 서버와의 동작 차이를 막는 회귀 테스트 (순수 함수).
 * 훅 경로 재현은 `state/requestParity.dom.test.tsx`.
 */
import { describe, expect, it } from "vitest";
import type { TableColumnDefs } from "../types/column";
import { createColumnHelper } from "../columns/helper";
import { buildColumns } from "../columns/ColumnBuilder";
import { runClientQuery } from "../client/runClientQuery";
import { isVirtualColumn, resolveDataKind } from "./registry";
import { matchList, EMPTY_FILTER_VALUE, toListFilterValue } from "./list";
import { looseEquals, matchRelation, type RelationFilterValue } from "./relation";
import { matchLinear, type LinearFilterValue } from "./linear";
import { matchTextTerm, matchText } from "./text";
import { isValuelessOperator, isListValueOperator } from "./operators";

interface Row {
  idx: number;
  name: string | null;
  status: string | null;
  amount: number | null;
  active: boolean;
  ordered_at: string | Date | null;
  items?: Array<{ item_idx: number; quantity: number }>;
}

const helper = createColumnHelper<Row>();

describe("결함 1 — resolveDataKind 는 filter.variant 의 가상 경로를 dataType 보다 먼저 본다", () => {
  it("relation 열 (meta.dataType = text) → relation", () => {
    const column = helper.relation({ key: "items", header: "품목", innerColumns: [] }).build();
    expect(column.meta?.dataType).toBe("text");
    expect(resolveDataKind(column)).toBe("relation");
  });

  it("dataType 이 number 라도 variant relation 이면 relation", () => {
    expect(resolveDataKind({ id: "x", meta: { dataType: "number" }, filter: { variant: "relation" } }))
      .toBe("relation");
  });

  it("linear 는 가상 열로 판정된다 (전역검색 제외 근거)", () => {
    const linear = helper.linear({ key: "linear", header: "구성", config: {} }).build();
    expect(isVirtualColumn(linear)).toBe(true);
    expect(isVirtualColumn(helper.text({ key: "name", header: "이름" }).build())).toBe(false);
  });

  it("dataType 우선 규칙은 나머지에서 그대로다", () => {
    expect(resolveDataKind({ id: "x", meta: { dataType: "number" }, filter: { variant: "text" } })).toBe("number");
    expect(resolveDataKind({ id: "x", meta: { dataType: "enum" } })).toBe("text");
    expect(resolveDataKind(undefined)).toBe("text");
  });
});

describe("결함 2 — hasChild/hasNotChild 는 값 없는 연산자", () => {
  it("VALUELESS_OPERATORS 에 포함된다", () => {
    expect(isValuelessOperator("hasChild")).toBe(true);
    expect(isValuelessOperator("hasNotChild")).toBe(true);
    expect(isValuelessOperator("hasAny")).toBe(false);
  });
});

describe("결함 3 — 리스트 연산자 값은 배열", () => {
  it("LIST 계열 판정 (between 제외)", () => {
    for (const op of ["in", "notIn", "inArray", "notInArray", "inArrayFilter"] as const) {
      expect(isListValueOperator(op)).toBe(true);
    }
    expect(isListValueOperator("between")).toBe(false);
    expect(isListValueOperator("equals")).toBe(false);
  });

  it("toListFilterValue — 스칼라는 감싸고 배열은 그대로", () => {
    expect(toListFilterValue("완료")).toEqual(["완료"]);
    expect(toListFilterValue(["완료"])).toEqual(["완료"]);
    expect(toListFilterValue(EMPTY_FILTER_VALUE)).toEqual([EMPTY_FILTER_VALUE]);
    expect(toListFilterValue(null)).toEqual([]);
  });

  it("matchList 도 스칼라를 배열과 같은 규칙으로 본다 (EMPTY 스칼라 = NULL 행)", () => {
    expect(matchList("완료", "완료", false)).toBe(true);
    expect(matchList(null, EMPTY_FILTER_VALUE, false)).toBe(true);
    expect(matchList("완료", EMPTY_FILTER_VALUE, false)).toBe(false);
  });
});

describe("결함 10 — notIn/notInArray 는 NULL 행을 제외한다 (E03/L02)", () => {
  it("NULL 셀은 제외 목록에 없어도 통과하지 못한다 (`~column.in_()` 3값 논리)", () => {
    expect(matchList(null, ["완료"], true)).toBe(false);
    expect(matchList(undefined, ["완료"], true)).toBe(false);
  });

  it("빈 문자열 셀은 값이므로 비교된다 — 목록에 없으면 통과", () => {
    expect(matchList("", ["완료"], true)).toBe(true);
  });

  it("EMPTY 가 제외 목록에 있으면 NULL·빈 문자열 모두 탈락 (`IS NOT NULL AND != ''`)", () => {
    expect(matchList(null, [EMPTY_FILTER_VALUE, "완료"], true)).toBe(false);
    expect(matchList("", [EMPTY_FILTER_VALUE, "완료"], true)).toBe(false);
    expect(matchList("진행", [EMPTY_FILTER_VALUE, "완료"], true)).toBe(true);
    expect(matchList("완료", [EMPTY_FILTER_VALUE, "완료"], true)).toBe(false);
  });

  it("EMPTY 만 제외하면 비어 있지 않은 값은 전부 통과, NULL 은 탈락", () => {
    expect(matchList("완료", [EMPTY_FILTER_VALUE], true)).toBe(true);
    expect(matchList(null, [EMPTY_FILTER_VALUE], true)).toBe(false);
  });

  it("포함 모드는 그대로 — NULL 은 EMPTY 를 골라야 통과", () => {
    expect(matchList(null, ["완료"], false)).toBe(false);
    expect(matchList(null, [EMPTY_FILTER_VALUE, "완료"], false)).toBe(true);
  });

  it("runClientQuery 로 E03 재현: notInArray [완료] 는 NULL 행을 뺀다", () => {
    const columns: TableColumnDefs<Row> = [
      { id: "status", header: "상태", meta: { dataType: "enum" }, filter: { variant: "select" } },
    ];
    const rows: Row[] = [
      { idx: 1, name: "a", status: "완료", amount: 1, active: true, ordered_at: null },
      { idx: 2, name: "b", status: "진행", amount: 1, active: true, ordered_at: null },
      { idx: 3, name: "c", status: null, amount: 1, active: true, ordered_at: null },
    ];
    const result = runClientQuery(rows, columns, {
      columnFilters: [{ id: "status", value: ["완료"] }],
      columnFilterFns: { status: "notInArray" },
    });
    expect(result.rows.map((r) => r.idx)).toEqual([2]);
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

  const row = { items: [{ name: "볼트", quantity: 2 }, { name: null, quantity: 1 }] };
  const groups = (...gs: RelationFilterValue["groups"]): RelationFilterValue => ({ groups: gs });

  it("hasAny quantity equals '2' 가 숫자 2 셀과 일치", () => {
    expect(matchRelation(row, "items", groups({ conditions: [{ column: "quantity", operator: "equals", value: "2" }] }), "hasAny")).toBe(true);
  });

  it("notEquals 도 같은 규칙 — 숫자 2 와 '2' 는 다르지 않다", () => {
    const value = groups({ conditions: [{ column: "quantity", operator: "notEquals", value: "1" }] });
    expect(matchRelation(row, "items", value, "hasAny")).toBe(true);
    const only = { items: [{ quantity: 1 }] };
    expect(matchRelation(only, "items", groups({ conditions: [{ column: "quantity", operator: "notEquals", value: "1" }] }), "hasAny")).toBe(false);
  });

  it("NULL 자식 값은 notEquals/notContains 로도 살아나지 않는다 (SQL 3값 논리)", () => {
    const nullOnly = { items: [{ name: null }] };
    expect(matchRelation(nullOnly, "items", groups({ conditions: [{ column: "name", operator: "notEquals", value: "x" }] }), "hasAny")).toBe(false);
    expect(matchRelation(nullOnly, "items", groups({ conditions: [{ column: "name", operator: "notContains", value: "x" }] }), "hasAny")).toBe(false);
    expect(matchRelation(nullOnly, "items", groups({ conditions: [{ column: "name", operator: "isNull", value: true }] }), "hasAny")).toBe(true);
  });
});

describe("결함 7 — linearExact 수량은 == (LN04)", () => {
  const value = (terms: LinearFilterValue["terms"]): LinearFilterValue => ({
    relation: "items", mode: "exact", terms, match_all: true,
    target_fk: "item_idx", quantity_field: "quantity",
  });

  it("quantity_op gte 를 줘도 exact 는 정확히 그 수량만", () => {
    const row2 = { items: [{ item_idx: 1, quantity: 5 }] };
    const row8 = { items: [{ item_idx: 1, quantity: 2 }] };
    const exact = value([{ target_idx: 1, quantity: 1, quantity_op: "gte" }]);
    expect(matchLinear(row2, "items", exact, "linearExact")).toBe(false);
    expect(matchLinear(row8, "items", exact, "linearExact")).toBe(false);
    expect(matchLinear({ items: [{ item_idx: 1, quantity: 1 }] }, "items", exact, "linearExact")).toBe(true);
  });

  it("LN03 — 두 항 정확히 + 여분 없음", () => {
    const row = { items: [{ item_idx: 1, quantity: 2 }, { item_idx: 2, quantity: 1 }] };
    const exact = value([
      { target_idx: 1, quantity: 2, quantity_op: "gte" },
      { target_idx: 2, quantity: 1, quantity_op: "gte" },
    ]);
    expect(matchLinear(row, "items", exact, "linearExact")).toBe(true);
    expect(matchLinear({ items: [...row.items, { item_idx: 3, quantity: 1 }] }, "items", exact, "linearExact")).toBe(false);
  });

  it("수량 미지정 항은 존재만 본다", () => {
    expect(matchLinear({ items: [{ item_idx: 1, quantity: 9 }] }, "items", value([{ target_idx: 1 }]), "linearExact")).toBe(true);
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

  it("linearContains는 같은 대상 중 한 행에서 수량까지 맞으면 순서와 무관하게 통과한다", () => {
    const filter: LinearFilterValue = { ...value([{ target_idx: 1, quantity: 3 }]), mode: "contains" };
    const matches = (...quantities: number[]) => matchLinear({
      items: [...quantities.map(quantity => ({ item_idx: 1, quantity })), { item_idx: 2, quantity: 4 }],
    }, "items", filter, "linearContains");
    expect(matches(1, 4)).toBe(true);
    expect(matches(4, 1)).toBe(true);
    expect(matches(1, 3)).toBe(true);
    expect(matches(1, 2)).toBe(false);
  });

  it("linearContains의 수량 비교에서 NULL은 0으로 계산하지 않는다", () => {
    const filter: LinearFilterValue = { ...value([{ target_idx: 1, quantity: 0, quantity_op: "eq" }]), mode: "contains" };
    const items = [{ item_idx: 1, quantity: null }];
    expect(matchLinear({ items }, "items", filter, "linearContains")).toBe(false);
    expect(matchLinear({ items: [...items, { item_idx: 1, quantity: 0 }] }, "items", filter, "linearContains")).toBe(true);
  });

  it("linearContains 는 여전히 quantity_op 를 따른다", () => {
    const contains: LinearFilterValue = { ...value([{ target_idx: 1, quantity: 1, quantity_op: "gte" }]), mode: "contains" };
    expect(matchLinear({ items: [{ item_idx: 1, quantity: 5 }] }, "items", contains, "linearContains")).toBe(true);
  });
});

describe("결함 8 — fuzzy 공백만 검색어 (T19)", () => {
  it("정규화 결과가 비면 원문 contains 로 폴백한다 (ILIKE '%  %')", () => {
    expect(matchTextTerm("도  담 상사", "  ", "fuzzy")).toBe(true);
    // 한 칸 공백만 있는 셀은 두 칸 원문을 포함하지 않는다 — 전행 통과가 아니다
    expect(matchTextTerm("도 담 상사", "  ", "fuzzy")).toBe(false);
    expect(matchTextTerm("도담상사", "  ", "fuzzy")).toBe(false);
    expect(matchTextTerm("a b", " ", "fuzzy")).toBe(true);
    expect(matchTextTerm("ab", " ", "fuzzy")).toBe(false);
  });

  it("matchText 경로에서도 같다", () => {
    expect(matchText("도 담", "  ", "fuzzy")).toBe(false);
    expect(matchText("a  b", "  ", "fuzzy")).toBe(true);
  });

  it("보통 fuzzy 는 여전히 공백 무시", () => {
    expect(matchTextTerm("도 담 상사", "도담", "fuzzy")).toBe(true);
  });
});
