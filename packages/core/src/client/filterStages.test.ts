import { expect, it } from "vitest";
import { columns, ids, rows } from "../__tests__/queryRows";
import { FilterValueError } from "../columnFilters/applyColumnFilters";
import type { FilterStage } from "../contract";
import { defineFilterKind, filterSpec } from "../filters/kind";
import { runClientQuery } from "./runClientQuery";

const completed: FilterStage = {
  columnFilters: [{ id: "status", value: ["완료"] }],
  columnFilterFns: { status: "inArray" },
};
const minimum: FilterStage = {
  columnFilters: [{ id: "amount", value: 1000 }],
  columnFilterFns: { amount: "greaterThanOrEqualTo" },
};
const together: FilterStage = {
  columnFilters: [...completed.columnFilters, ...minimum.columnFilters],
  columnFilterFns: { ...completed.columnFilterFns, ...minimum.columnFilterFns },
};

it("한 단계에서 조건의 입력 순서를 바꿔도 결과가 같다", () => {
  const reversed = { ...together, columnFilters: [...together.columnFilters].reverse() };
  for (const stage of [together, reversed]) {
    expect(ids(runClientQuery(rows, columns, { filterStages: [stage] }).rows)).toEqual([1]);
  }
  expect(ids(runClientQuery(rows, columns, { filterStages: [completed, minimum] }).rows)).toEqual([1]);
  expect(ids(runClientQuery(rows, columns, together).rows)).toEqual([1]);
  expect(ids(runClientQuery(rows, columns, { ...completed, filterStages: [minimum] }).rows)).toEqual([1]);
});

it.each(["topPercent", "bottomPercent", "unknownOperator"])("일반 조건과 단계에서 지원하지 않는 %s를 거절한다", (operator) => {
  const invalid = {
    columnFilters: [{ id: "amount", value: 10 }],
    columnFilterFns: { amount: operator },
  } as FilterStage;
  for (const input of [rows, []]) {
    expect(() => runClientQuery(input, columns, { globalfilterFns: operator as never })).toThrow(FilterValueError);
    expect(() => runClientQuery(input, columns, invalid)).toThrow(FilterValueError);
    expect(() => runClientQuery(input, columns, { filterStages: [completed, invalid] })).toThrow(FilterValueError);
  }
});

it("등록한 열의 사용자 연산자와 호출부에서 처리하는 custom을 허용한다", () => {
  const kind = defineFilterKind({
    id: "test-minimum",
    operators: {
      atLeast: {
        client: (cell, value: number) => Number(cell) >= value,
        describe: (value) => `${value} 이상`,
      },
    },
    defaultOperator: "atLeast",
  });
  const defs = [{ id: "amount", header: "금액", filter: filterSpec(kind) }];
  const request = { ...minimum, columnFilterFns: { amount: "atLeast" as never } };
  expect(ids(runClientQuery(rows, defs, request).rows)).toEqual([1, 2]);
  expect(() => runClientQuery(rows, columns, request)).toThrow(FilterValueError);
  expect(runClientQuery(rows, columns, { ...minimum, columnFilterFns: { amount: "custom" } }).total).toBe(rows.length);
});

it("필터 단계의 개수, 필수 키, 열 ID 중복과 연산자 이름을 확인한다", () => {
  expect(runClientQuery(rows, columns, { filterStages: Array(8).fill(minimum) }).total).toBe(2);
  for (const invalid of [
    null, [], Array(9).fill(minimum), [{}], [{ ...minimum, extra: true }], [{ columnFilters: [] }],
    [{ columnFilters: [{ id: "amount" }] }], [{ columnFilters: [{ id: " ", value: 1 }] }],
    [{ columnFilters: [{ id: "amount", value: 1, extra: true }] }],
    [{ columnFilters: [...minimum.columnFilters, ...minimum.columnFilters] }],
    [{ ...minimum, columnFilterFns: { amount: "unknown" } }],
  ]) {
    expect(() => runClientQuery(rows, columns, { filterStages: invalid as FilterStage[] })).toThrow(FilterValueError);
  }
});

it("전체 선택은 일반 조건과 단계 모두 건너뛴다", () => {
  const all = { ...minimum, columnFilters: [{ id: "amount", value: [10, "_ALL_SELECTED"] }] };
  expect(runClientQuery(rows, columns, { filterStages: [all] }).total).toBe(rows.length);
  expect(runClientQuery(rows, columns, all).total).toBe(rows.length);
});
