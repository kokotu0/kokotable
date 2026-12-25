/** 내장 필터 kind — 연산자 이름이 백엔드 목록(`filters/operators.ts`)과 같은지, codec 과 직접 만든 kind 가 규칙대로인지 본다. */
import { describe, expect, it } from "vitest";
import type { TableColumnDefs } from "../../types/column";
import type { FilterOperatorDef } from "../filterKind";
import {
  BOOLEAN_OPERATORS, DATE_OPERATORS, LINEAR_OPERATORS, LIST_OPERATORS, NUMBER_OPERATORS,
  RELATION_OPERATORS, TEXT_OPERATORS, VALUELESS_OPERATORS, type FilterOperator,
} from "../operators";
import { matchColumnFilter } from "../registry";
import { defineFilterKind, filterKinds, filterSpec, isFilterKind, resolveFilterKind } from "../kind";
import { describeFilter } from "../describe";
import { decodeFilterValues, encodeFilterValues } from "../codec";
import { deriveOperators, resolveOperatorOptions, resolveVariant } from "../deriveOperators";
import { defineColumns } from "../../columns/defineColumns";
import {
  BUILTIN_FILTER_KINDS, booleanKind, dateKind, linearKind, numberKind, periodKind, relationKind,
  textKind,
} from "./index";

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

describe("codec", () => {
  it("date codec — ISO 시각·Date 객체 → YYYY-MM-DD, 그 외 kind 는 codec 없음(그대로)", () => {
    expect(dateKind.codec?.encode(new Date(2025, 0, 31, 10))).toBe("2025-01-31");
    expect(dateKind.codec?.encode(["2025-01-01T15:00:00+09:00", null])).toEqual(["2025-01-01", null]);
    expect(dateKind.codec?.decode("2025-01-31T00:00:00.000+09:00")).toBe("2025-01-31");
    expect(dateKind.codec?.decode(null)).toBeUndefined();
    expect(relationKind.codec).toBeUndefined();
    expect(linearKind.codec).toBeUndefined();
  });

  it("encodeFilterValues/decodeFilterValues — codec 있는 컬럼만, 바뀐 것이 없으면 같은 참조", () => {
    const columns = defineColumns<{ ordered_at: string; name: string }>([
      { type: "date", key: "ordered_at", header: "주문일" },
      { type: "text", key: "name", header: "이름" },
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

  it("defineFilterKind 는 기본 연산자·offered 가 operators 에 없으면 던진다", () => {
    expect(() => defineFilterKind({ id: "x", operators: { a: { client: () => true, describe: () => "" } }, defaultOperator: "b" as "a" })).toThrow(/defaultOperator/);
    expect(() => defineFilterKind({ id: "x", operators: { a: { client: () => true, describe: () => "" } }, defaultOperator: "a", offered: ["b" as "a"] })).toThrow(/offered/);
  });
});
