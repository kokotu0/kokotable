/**
 * 계획 doc-found-bugs 에서 고친 결함의 회귀 시험 (코어 · node).
 *
 * - 그룹 순서가 그룹 열의 정렬 방향을 따름 · 점유율 분모 `totalCount` (`groupRows`)
 * - 묶었을 때 맨 위 그룹으로 쪽을 나눔 (`paginateTopGroups`)
 * - 참거짓 필터가 숫자 칸을 0 이 아니면 참으로 봄 (`matchBooleanFilter`)
 * - `defineColumns` 의 `filter: { kind }` 가 kind 의 기본 연산자를 넘김 (`deriveOperators`)
 */
import { describe, expect, it } from "vitest";
import { groupRows, paginateTopGroups } from "../grouping/groupRows";
import { matchBooleanFilter } from "../filters/list";
import { defineFilterKind } from "../filters/kind";
import { defineColumns } from "../columns/defineColumns";
import { deriveOperators } from "../filters/deriveOperators";

interface DeptRow {
  idx: number;
  dept: string | null;
  team: string;
  amount: number;
}

const deptRows: DeptRow[] = [
  { idx: 1, dept: "영업", team: "A", amount: 100 },
  { idx: 2, dept: null, team: "X", amount: 50 },
  { idx: 3, dept: "개발", team: "B", amount: 200 },
  { idx: 4, dept: "영업", team: "C", amount: 300 },
  { idx: 5, dept: "기획", team: "D", amount: 400 },
  { idx: 6, dept: "개발", team: "E", amount: 500 },
];

describe("groupRows — 그룹 순서가 그룹 열의 정렬 방향을 따르고, 빈 값 그룹은 늘 맨 뒤", () => {
  const values = (nodes: ReturnType<typeof groupRows<DeptRow>>) => nodes.map((n) => n.groupValue);

  it("다른 열의 정렬은 그룹 순서에 영향이 없다", () => {
    const tree = groupRows(deptRows, { grouping: ["dept"], sorting: [{ id: "amount", desc: true }] });
    expect(values(tree)).toEqual(["개발", "기획", "영업", null]);
  });

  it("하위 레벨도 그 열의 정렬 방향을 따른다", () => {
    const tree = groupRows(deptRows, {
      grouping: ["dept", "team"],
      sorting: [{ id: "dept", desc: false }, { id: "team", desc: true }],
    });
    const sales = tree.find((n) => n.groupValue === "영업")!;
    expect(sales.children!.map((n) => n.groupValue)).toEqual(["C", "A"]);
  });
});

describe("groupRows — totalCount 가 점유율(ratio)의 분모다", () => {
  it("쪽으로 자른 행을 묶을 때 넘긴 거른 전체 건수가 분모", () => {
    const tree = groupRows(deptRows, { grouping: ["dept"], aggregation: { amount: ["ratio"] }, totalCount: 20 });
    const sales = tree.find((n) => n.groupValue === "영업")!;
    expect(sales.aggregates?.amount?.ratio).toBeCloseTo(2 / 20);
    const dev = tree.find((n) => n.groupValue === "개발")!;
    expect(dev.aggregates?.amount?.ratio).toBeCloseTo(2 / 20);
  });
});

describe("paginateTopGroups — 묶었을 때 쪽은 맨 위 그룹 단위 (서버와 같음)", () => {
  const ids = (list: DeptRow[]) => list.map((r) => r.idx);

  it("그룹이 쪽 경계에서 갈라지지 않는다 — 쪽 크기 2면 그룹 둘이 통째로", () => {
    const page = paginateTopGroups(deptRows, "dept", { pagination: { pageIndex: 1, pageSize: 2 } });
    expect(page.groupCount).toBe(4);
    expect(ids(page.rows)).toEqual([1, 4, 2]); // 영업(1, 4) + 빈 값(2)
  });

  it("그룹 열이 내림차순이면 쪽도 내림차순 그룹 순서, 빈 값 그룹은 마지막 쪽", () => {
    const sorting = [{ id: "dept", desc: true }];
    const first = paginateTopGroups(deptRows, "dept", { sorting, pagination: { pageIndex: 0, pageSize: 1 } });
    expect(ids(first.rows)).toEqual([1, 4]); // 영업
    const second = paginateTopGroups(deptRows, "dept", { sorting, pagination: { pageIndex: 1, pageSize: 1 } });
    expect(ids(second.rows)).toEqual([5]); // 기획
    const last = paginateTopGroups(deptRows, "dept", { sorting, pagination: { pageIndex: 3, pageSize: 1 } });
    expect(ids(last.rows)).toEqual([2]); // 빈 값
  });
});

describe("예/아니오 필터", () => {
  it("matchBooleanFilter: 숫자 칸은 0 이 아니면 참 (서버 가상 열 `expr <> 0`)", () => {
    expect(matchBooleanFilter(2, true)).toBe(true);
    expect(matchBooleanFilter(1, "true")).toBe(true);
    expect(matchBooleanFilter(0, "true")).toBe(false);
    expect(matchBooleanFilter(0, "0")).toBe(true);
    expect(matchBooleanFilter("1", true)).toBe(true);
  });
});

interface PriceRow {
  idx: number;
  price: number;
}

/** 기본 연산자(between)가 offered 의 첫째(gte)와 다른 kind */
const priceKind = defineFilterKind({
  id: "doc-found-bugs-price",
  dataKind: "number",
  operators: {
    gte: {
      client: (cell, value: number) => Number(cell) >= value,
      describe: (value) => `${value} 이상`,
    },
    between: {
      client: (cell, value: number) => Number(cell) >= value,
      describe: (value) => `${value} 부터`,
    },
  },
  defaultOperator: "between",
  offered: ["gte", "between"],
});

describe("filter: { kind } — 후보를 kind 에서 채우면 기본 연산자도 kind 의 것", () => {
  it("kind 의 defaultOperator 가 offered 의 첫째보다 앞선다", () => {
    const column = defineColumns<PriceRow>([{ type: "number", key: "price", header: "단가", filter: { kind: priceKind } }])[0]!;
    expect(deriveOperators([column]).price).toBe("between");
  });

  it("후보(operators)를 명시하면 그 첫째가 기본 — 기존 규칙 그대로", () => {
    const column = defineColumns<PriceRow>([{ type: "number", key: "price", header: "단가", filter: { kind: priceKind, operators: ["gte", "between"] } }])[0]!;
    expect(deriveOperators([column]).price).toBe("gte");
  });
});
