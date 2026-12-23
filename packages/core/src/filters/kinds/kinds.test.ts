/**
 * 내장 필터 kind — 기존 판정 함수와 같은 결과를 내는지(parity 케이스 재사용), 연산자 이름이
 * 백엔드 목록(`filters/operators.ts`)과 1:1 인지, describe/serialize/codec 이 규칙대로인지 대조한다.
 */
import { describe, expect, it } from "vitest";
import type { TableColumnDefs } from "../../types/column";
import type { FilterOperatorDef } from "../filterKind";
import {
  BOOLEAN_OPERATORS, DATE_OPERATORS, LINEAR_OPERATORS, LIST_OPERATORS, NUMBER_OPERATORS,
  RELATION_OPERATORS, TEXT_OPERATORS, VALUELESS_OPERATORS, type FilterOperator,
} from "../operators";
import { matchText } from "../text";
import { matchNumber } from "../number";
import { matchDate } from "../date";
import { matchList, EMPTY_FILTER_VALUE } from "../list";
import { matchRelation, type RelationFilterValue } from "../relation";
import { matchLinear, type LinearFilterValue } from "../linear";
import { matchColumnFilter, resolveDataKind } from "../registry";
import { createFilterKindStore, defineFilterKind, filterKinds, filterSpec, isFilterKind, resolveFilterKind } from "../kind";
import { describeFilter, DEFAULT_DESCRIBE_LABELS } from "../describe";
import { decodeFilterValues, encodeFilterValues } from "../codec";
import { deriveOperators, resolveOperatorOptions, resolveVariant } from "../../columnFilters/deriveOperators";
import { createColumnHelper } from "../../columns/helper";
import { cascade } from "../../columns/props";
import { buildColumns } from "../../columns/ColumnBuilder";
import {
  BUILTIN_FILTER_KINDS, booleanKind, cascadeKind, dateKind, enumKind, linearKind,
  numberKind, periodKind, relationKind, textKind,
} from "./index";

const ctx = { row: {}, columnId: "x" };
/** 테스트 편의 — 연산자 표를 문자열로 인덱싱 */
const opDef = (kind: { operators: object }, op: string) =>
  (kind.operators as Record<string, FilterOperatorDef<any, any>>)[op]!;
const ALL_OPERATORS = new Set<string>([
  ...TEXT_OPERATORS, ...NUMBER_OPERATORS, ...DATE_OPERATORS, ...LIST_OPERATORS, ...BOOLEAN_OPERATORS,
  ...RELATION_OPERATORS, ...LINEAR_OPERATORS,
]);

describe("연산자 이름 — 백엔드 목록과 1:1", () => {
  it("text/number/date/boolean/relation/linear 는 백엔드 목록과 집합이 같다", () => {
    expect([...textKind.operatorNames].sort()).toEqual([...TEXT_OPERATORS].sort());
    expect([...numberKind.operatorNames].sort()).toEqual([...NUMBER_OPERATORS].sort());
    // isEmpty 는 백엔드가 날짜 필터보다 먼저 처리해 그 목록에 없다
    expect([...dateKind.operatorNames].sort()).toEqual([...DATE_OPERATORS, "isEmpty"].sort());
    expect(booleanKind.operatorNames).toEqual([...BOOLEAN_OPERATORS]);
    expect([...relationKind.operatorNames].sort()).toEqual([...RELATION_OPERATORS].sort());
    expect([...linearKind.operatorNames].sort()).toEqual([...LINEAR_OPERATORS].sort());
    expect(periodKind.operatorNames).toEqual(["inPeriod"]);
  });

  it("enum/cascade 는 리스트 연산자 전부 + equals/notEquals", () => {
    for (const kind of [enumKind, cascadeKind]) {
      for (const op of LIST_OPERATORS) expect(kind.operatorNames).toContain(op);
      expect(kind.operatorNames).toContain("equals");
      expect(kind.operatorNames).toContain("notEquals");
    }
  });

  it("모든 내장 kind 의 연산자·offered·기본 연산자는 백엔드가 아는 이름이다", () => {
    for (const kind of BUILTIN_FILTER_KINDS) {
      for (const op of kind.operatorNames) expect(ALL_OPERATORS.has(op)).toBe(true);
      for (const op of kind.offered ?? []) expect(kind.operatorNames).toContain(op);
      expect(kind.operatorNames).toContain(kind.defaultOperator);
      expect(isFilterKind(kind)).toBe(true);
      expect(filterKinds.get(kind.id)).toBe(kind);
    }
  });

  it("값 없는 연산자는 VALUELESS_OPERATORS 와 같다", () => {
    const valueless = new Set<string>();
    for (const kind of BUILTIN_FILTER_KINDS) {
      for (const op of kind.operatorNames) if (opDef(kind, op).valueless) valueless.add(op);
    }
    expect([...valueless].sort()).toEqual([...VALUELESS_OPERATORS].sort());
  });
});

describe("client 판정 — 기존 함수와 같은 결과", () => {
  it("text: fuzzy/equals/empty (parity 결함 8 케이스 포함)", () => {
    const cases: Array<[unknown, unknown, string]> = [
      ["도 담 상사", "도담", "fuzzy"], ["도 담", "  ", "fuzzy"], ["a  b", "  ", "fuzzy"],
      ["Abc", "abc", "equals"], ["Abc", "ab", "startsWith"], [null, "x", "notContains"],
      ["  ", true, "empty"], ["x", false, "empty"], [null, true, "notEmpty"], ["배추김치", "배추 ∨ ¬김치", "contains"],
    ];
    for (const [cell, value, op] of cases) {
      expect(opDef(textKind, op).client(cell, value, ctx)).toBe(matchText(cell, value, op));
    }
  });

  it("number: 범위·단일·isEmpty", () => {
    const cases: Array<[unknown, unknown, string]> = [
      [10, [10, 20], "between"], [10, [10, 20], "betweenInclusive"], [5, [10, 20], "outsideRange"],
      [9, [10, null], "between"], [null, true, "isEmpty"], [3, false, "isEmpty"], ["12", 12, "equals"], [null, 1, "lessThan"],
    ];
    for (const [cell, value, op] of cases) {
      expect(opDef(numberKind, op).client(cell, value, ctx)).toBe(matchNumber(cell, value, op));
    }
  });

  it("date: 반열림 경계·inPeriod(now 주입)", () => {
    const now = new Date(2025, 2, 15);
    const cases: Array<[unknown, unknown, string]> = [
      ["2025-01-31T10:00:00", ["2025-01-01", "2025-01-31"], "betweenInclusive"],
      ["2025-01-31T10:00:00", "2025-01-31", "equals"], ["2025-02-01", "2025-01-31", "greaterThan"],
      ["2025-03-01", "thisMonth", "inPeriod"], ["2025-02-28", "thisMonth", "inPeriod"],
    ];
    for (const [cell, value, op] of cases) {
      expect(opDef(dateKind, op).client(cell, value, { ...ctx, now })).toBe(matchDate(cell, value, op, now));
    }
    expect(periodKind.operators.inPeriod.client("2025-03-01", "thisMonth", { ...ctx, now })).toBe(true);
    expect(periodKind.operators.inPeriod.client("2025-02-28", "thisMonth", { ...ctx, now })).toBe(false);
  });

  it("enum: notInArray 는 NULL 행을 제외 (parity 결함 10), EMPTY 센티널", () => {
    const cases: Array<[unknown, unknown, string, boolean]> = [
      [null, ["완료"], "notInArray", true], ["", ["완료"], "notInArray", true],
      [null, [EMPTY_FILTER_VALUE, "완료"], "inArray", false], ["완료", "완료", "inArray", false],
    ];
    for (const [cell, value, op, negate] of cases) {
      expect(opDef(enumKind, op).client(cell, value, ctx)).toBe(matchList(cell, value, negate));
    }
    expect(enumKind.operators.equals.client("완료", "완료", ctx)).toBe(true);
    expect(cascadeKind.operators.between.client(5, [1, 9], ctx)).toBe(true);
  });

  it("relation/linear 는 행 문맥으로 판정한다", () => {
    const row = { items: [{ name: "볼트", quantity: 2, item_idx: 1 }] };
    const rel: RelationFilterValue = { groups: [{ conditions: [{ column: "quantity", operator: "equals", value: "2" }] }] };
    expect(relationKind.operators.hasAny.client(undefined, rel, { row, columnId: "items" })).toBe(matchRelation(row, "items", rel, "hasAny"));
    expect(relationKind.operators.hasChild.client(undefined, true, { row, columnId: "items" })).toBe(true);
    expect(relationKind.operators.hasNotChild.client(undefined, true, { row, columnId: "none" })).toBe(true);

    const lin: LinearFilterValue = { relation: "items", mode: "exact", terms: [{ target_idx: 1, quantity: 1, quantity_op: "gte" }], match_all: true, target_fk: "item_idx", quantity_field: "quantity" };
    expect(linearKind.operators.linearExact.client(undefined, lin, { row, columnId: "items" })).toBe(matchLinear(row, "items", lin, "linearExact"));
    expect(linearKind.operators.linearContains.client(undefined, { ...lin, mode: "contains" }, { row, columnId: "items" })).toBe(true);
  });

  it("boolean: 문자열 비교", () => {
    expect(booleanKind.operators.equals.client(true, "true", ctx)).toBe(true);
    expect(booleanKind.operators.equals.client(false, true, ctx)).toBe(false);
  });
});

describe("serialize / isEmpty / describe / codec", () => {
  const labels = DEFAULT_DESCRIBE_LABELS;
  it("리스트 연산자는 스칼라를 배열로 감싼다, equals 는 그대로", () => {
    expect(enumKind.operators.inArray.serialize?.("완료")).toEqual(["완료"]);
    expect(enumKind.operators.equals.serialize).toBeUndefined();
    expect(textKind.operators.fuzzy.serialize).toBeUndefined();
  });

  it("isEmpty — 공통 규칙, linear 는 terms, period 는 토큰", () => {
    expect(textKind.isEmpty?.("")).toBe(true);
    expect(numberKind.isEmpty?.([null, null])).toBe(true);
    expect(numberKind.isEmpty?.([1, null])).toBe(false);
    expect(linearKind.isEmpty?.({ relation: "items", mode: "exists", terms: [], match_all: false })).toBe(true);
    expect(periodKind.isEmpty?.("nope")).toBe(true);
    expect(periodKind.isEmpty?.("thisMonth")).toBe(false);
  });

  it("describe — 값 없는 연산자 · 빈 값 · 범위 · 목록 라벨 · 관계 · 선형 · 기간", () => {
    expect(describeFilter(textKind, "empty", "x")).toBe("-");
    expect(describeFilter(textKind, "fuzzy", "")).toBe("(없음)");
    expect(describeFilter(textKind, "fuzzy", "도담")).toBe("도담");
    expect(describeFilter(numberKind, "betweenInclusive", [100, null])).toBe("100 ~ …");
    expect(describeFilter(numberKind, "equals", 5)).toBe("5");
    expect(describeFilter(dateKind, "betweenInclusive", ["2025-01-01", "2025-02-01T00:00:00"])).toBe("2025-01-01 ~ 2025-02-01");
    expect(describeFilter(dateKind, "inPeriod", "thisMonth", { labels: { ...labels, periods: { thisMonth: "이번 달" } } })).toBe("이번 달");
    expect(describeFilter(periodKind, "inPeriod", "lastWeek")).toBe("lastWeek");
    expect(describeFilter(enumKind, "inArray", ["a", "b"], { options: [{ label: "에이", value: "a" }] })).toBe("에이, b");
    expect(describeFilter(enumKind, "inArray", ["a", "b", "c", "d", "e", "f", "g"])).toBe("a, b, c, d, e 외 2개");
    expect(describeFilter(booleanKind, "equals", "true")).toBe("예");
    expect(describeFilter(relationKind, "hasChild", true)).toBe("-");
    expect(describeFilter(relationKind, "hasAny", { groups: [{ conditions: [{ column: "name", operator: "equals", value: "볼트" }] }] }, { relationColumns: [{ key: "name", label: "품목명" }] })).toBe("품목명: 볼트");
    expect(describeFilter(linearKind, "linearContains", { relation: "items", mode: "contains", terms: [{ target_idx: 1, target_name: "볼트", quantity: 2 }], match_all: true })).toBe("볼트 ≥2 (모두 충족)");
    // kind 가 없거나 연산자가 kind 에 없으면 일반 규칙
    expect(describeFilter(undefined, "between", ["2025-01-01", "2025-02-01"])).toBe("2025-01-01 ~ 2025-02-01");
    expect(describeFilter(textKind, "inArray", ["a"])).toBe("a");
  });

  it("date codec — ISO 시각·Date 객체 → YYYY-MM-DD, 그 외 kind 는 codec 없음(그대로)", () => {
    expect(dateKind.codec?.encode(new Date(2025, 0, 31, 10))).toBe("2025-01-31");
    expect(dateKind.codec?.encode(["2025-01-01T15:00:00+09:00", null])).toEqual(["2025-01-01", null]);
    expect(dateKind.codec?.decode("2025-01-31T00:00:00.000+09:00")).toBe("2025-01-31");
    expect(dateKind.codec?.decode(null)).toBeUndefined();
    expect(relationKind.codec).toBeUndefined();
    expect(linearKind.codec).toBeUndefined();
  });

  it("encodeFilterValues/decodeFilterValues — codec 있는 컬럼만, 바뀐 것이 없으면 같은 참조", () => {
    const helper = createColumnHelper<{ ordered_at: string; name: string }>();
    const columns = buildColumns([
      helper.date({ key: "ordered_at", header: "주문일" }),
      helper.text({ key: "name", header: "이름" }),
    ]);
    const filters = [{ id: "ordered_at", value: ["2025-01-01T15:00:00.000Z", "2025-01-31"] }, { id: "name", value: "x" }];
    const encoded = encodeFilterValues(columns, filters);
    expect(encoded[0]!.value).toEqual([new Date("2025-01-01T15:00:00.000Z").getDate() === 1 ? "2025-01-01" : "2025-01-02", "2025-01-31"]);
    expect(encoded[1]).toBe(filters[1]);
    const same = [{ id: "name", value: "x" }, { id: "ordered_at", value: ["2025-01-01", "2025-01-31"] }];
    expect(encodeFilterValues(columns, same)).toBe(same);
    expect(decodeFilterValues(columns, same)).toBe(same);
    expect(decodeFilterValues(columns, [{ id: "ordered_at", value: null }])).toEqual([]);
  });
});

describe("컬럼 연결 — kind 가 있으면 kind 가, 없으면 variant 경로가", () => {
  interface Row { name: string; amount: number; status: string; tags: string[] }
  const helper = createColumnHelper<Row>();

  it("helper 프리셋은 내장 kind 를 filter.kind 에 넣는다 (dogfooding)", () => {
    const [text, num, en, rel, lin, casc] = [
      helper.text({ key: "name", header: "이름" }).build(),
      helper.number({ key: "amount", header: "금액" }).build(),
      helper.text({ key: "status", header: "상태", options: [], filter: { variant: "multiSelect" } }).build(),
      helper.relation({ key: "tags", header: "태그", innerColumns: [] }).build(),
      helper.linear({ key: "tags", header: "구성", config: {} }).build(),
      helper.text({ key: "status", header: "분류", options: cascade<string>({ levels: ["a", "b"], items: [] }) }).build(),
    ];
    expect(resolveFilterKind(text)).toBe(textKind);
    expect(resolveFilterKind(num)).toBe(numberKind);
    expect(resolveFilterKind(en)).toBe(enumKind);
    expect(resolveVariant(en)).toBe("multiSelect");
    expect(resolveFilterKind(rel)).toBe(relationKind);
    expect(resolveFilterKind(lin)).toBe(linearKind);
    expect(resolveFilterKind(casc)).toBe(cascadeKind);
    expect(resolveOperatorOptions(casc)).toEqual(["inArray", "notInArray"]);
    expect(resolveDataKind(rel)).toBe("relation");
    expect(resolveDataKind(num)).toBe("number");
  });

  it("문자열 id · 미등록 id · 커스텀 kind 객체", () => {
    const money = defineFilterKind({
      id: "money-test",
      operators: {
        gte: {
          client: (cell, value: { amount: number }) => Number(cell) >= value.amount,
          serialize: (value) => value.amount,
          describe: (value) => `${value.amount}원 이상`,
          wire: "greaterThanOrEqualTo",
        },
      },
      defaultOperator: "gte",
    });
    const columns: TableColumnDefs<Row> = [
      { id: "name", header: "이름", filter: { kind: "text", defaultOperator: "startsWith" } },
      { id: "status", header: "상태", meta: { dataType: "enum" }, filter: { kind: "nope" as never } },
      { id: "amount", header: "금액", meta: { dataType: "number" }, filter: filterSpec(money, { defaultValue: { amount: 1 } }) },
    ];
    expect(resolveFilterKind(columns[0])).toBe(textKind);
    expect(resolveOperatorOptions(columns[0]!)).toEqual(["fuzzy", "equals", "empty"]);
    // 미등록 id 는 variant 경로로 폴백 (dataType enum → select)
    expect(resolveFilterKind(columns[1])).toBeUndefined();
    expect(resolveVariant(columns[1]!)).toBe("select");
    expect(resolveFilterKind(columns[2])).toBe(money);
    // kind 에 variant/dataKind 힌트가 없으면 custom (입력을 그리지 않는다)
    expect(resolveVariant(columns[2]!)).toBe("custom");
    expect(resolveOperatorOptions(columns[2]!)).toEqual(["gte"]);
    expect(deriveOperators(columns)).toEqual({ name: "startsWith", status: "inArray", amount: "gte" });

    const row = { amount: 500 };
    expect(matchColumnFilter(row, "amount", { amount: 100 }, "gte" as FilterOperator, columns[2])).toBe(true);
    expect(matchColumnFilter(row, "amount", { amount: 900 }, "gte" as FilterOperator, columns[2])).toBe(false);
    // kind 에 없는 연산자는 variant 경로 (number equals)
    expect(matchColumnFilter(row, "amount", 500, "equals", columns[2])).toBe(true);
    expect(describeFilter(money, "gte", { amount: 3 })).toBe("3원 이상");
  });

  it("deriveOperators — 명시 목록 첫 항목 > kind 기본 연산자, cascade 레벨 펼침 유지", () => {
    const columns: TableColumnDefs<Row> = [
      { id: "name", header: "이름", filter: { kind: textKind } },
      { id: "status", header: "상태", filter: { kind: enumKind, operators: ["notInArray", "inArray"] } },
      helper.text({ key: "tags", header: "분류", options: cascade<string>({ levels: ["l1", "l2"], items: [] }) }).build(),
    ];
    expect(deriveOperators(columns)).toEqual({ name: "fuzzy", status: "notInArray", tags: "inArray", l1: "inArray", l2: "inArray" });
  });

  it("defineFilterKind 는 기본 연산자·offered 가 operators 에 없으면 던진다", () => {
    expect(() => defineFilterKind({ id: "x", operators: { a: { client: () => true, describe: () => "" } }, defaultOperator: "b" as "a" })).toThrow(/defaultOperator/);
    expect(() => defineFilterKind({ id: "x", operators: { a: { client: () => true, describe: () => "" } }, defaultOperator: "a", offered: ["b" as "a"] })).toThrow(/offered/);
  });
});

describe("filterKinds 레지스트리", () => {
  it("register/get/has/list, with 는 원본을 바꾸지 않는다", () => {
    const store = createFilterKindStore([textKind, numberKind]);
    expect(store.list().map((k) => k.id)).toEqual(["text", "number"]);
    const editor = () => null;
    const next = store.with({ text: { editor }, extra: enumKind, missing: { editor } });
    expect(next.get("text")?.editor).toBe(editor);
    expect(next.get("text")?.operators).toBe(textKind.operators);
    expect(next.get("extra")?.id).toBe("extra");
    expect(next.has("missing")).toBe(false);
    expect(store.get("text")?.editor).toBeUndefined();
    expect(store.has("extra")).toBe(false);
    const fromArray = store.with([dateKind]);
    expect(fromArray.has("date")).toBe(true);
    expect(() => store.register({ id: "bad" } as never)).toThrow();
  });
});
