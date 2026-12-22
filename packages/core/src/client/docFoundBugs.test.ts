/**
 * 계획 doc-found-bugs 에서 고친 결함의 회귀 시험 (코어 · node).
 *
 * - 내림차순에서도 빈 값은 맨 뒤 (`applySorting`)
 * - 필터 id `a|b` 는 두 경로 중 하나라도 맞으면 남김 (`runClientQuery`)
 * - 그룹 순서가 그룹 열의 정렬 방향을 따름 · 점유율 분모 `totalCount` (`groupRows`)
 * - 묶었을 때 맨 위 그룹으로 쪽을 나눔 (`paginateTopGroups`)
 * - '예/아니오' 의 '(비어 있음)' 은 값 없는 행 (`matchBooleanFilter` · `matchColumnFilter`)
 * - 빌더 `setFilter({ kind })` 가 kind 의 기본 연산자를 넘김 (`deriveOperators`)
 */
import { describe, expect, it } from "vitest";
import type { TableColumnDef, TableColumnDefs } from "../types/column";
import type { TableRequest } from "../contract";
import { applySorting } from "../sorting/applySorting";
import { runClientQuery } from "./runClientQuery";
import { groupRows, paginateTopGroups } from "../grouping/groupRows";
import { matchColumnFilter } from "../filters/registry";
import { EMPTY_FILTER_VALUE, matchBooleanFilter } from "../filters/list";
import { defineFilterKind } from "../filters/kind";
import { createColumnHelper } from "../columns/helper";
import { deriveOperators } from "../columnFilters/deriveOperators";

const req = (r: Partial<TableRequest>): TableRequest => r;

// ─────────────────────────────────────────────────────────────
// 정렬 — 빈 값은 방향과 상관없이 맨 뒤
// ─────────────────────────────────────────────────────────────

interface SortRow {
  idx: number;
  amount: number | null | undefined;
}

describe("applySorting — 빈 값은 방향과 상관없이 맨 뒤 (서버 sorting.py 와 같음)", () => {
  const rows: SortRow[] = [
    { idx: 1, amount: 300 },
    { idx: 2, amount: null },
    { idx: 3, amount: 100 },
    { idx: 4, amount: undefined },
    { idx: 5, amount: 200 },
  ];
  const ids = (list: SortRow[]) => list.map((r) => r.idx);

  it("오름차순: 값 오름차순 뒤에 빈 값", () => {
    const sorted = applySorting(rows, req({ sorting: [{ id: "amount", desc: false }] }));
    expect(ids(sorted).slice(0, 3)).toEqual([3, 5, 1]);
    expect(ids(sorted).slice(3).sort()).toEqual([2, 4]);
  });

  it("내림차순: 값 내림차순 뒤에 빈 값 — 빈 행이 첫 쪽을 채우지 않는다", () => {
    const sorted = applySorting(rows, req({ sorting: [{ id: "amount", desc: true }] }));
    expect(ids(sorted).slice(0, 3)).toEqual([1, 5, 3]);
    expect(ids(sorted).slice(3).sort()).toEqual([2, 4]);
  });
});

// ─────────────────────────────────────────────────────────────
// 필터 id `a|b` — 두 경로 중 하나라도 맞으면 남긴다
// ─────────────────────────────────────────────────────────────

interface MailRow {
  idx: number;
  sender: string | null;
  receiver: string | null;
}

describe("runClientQuery — 필터 id `a|b` 는 경로마다 걸어 하나라도 맞으면 남긴다 (서버 _apply_any_of)", () => {
  const columns: TableColumnDefs<MailRow> = [
    { id: "sender", header: "보낸 곳", meta: { dataType: "text" } },
    { id: "receiver", header: "받는 곳", meta: { dataType: "text" } },
  ];
  const rows: MailRow[] = [
    { idx: 1, sender: "도담상사", receiver: "한빛물산" },
    { idx: 2, sender: "ACME", receiver: "도 담 상사" },
    { idx: 3, sender: "무진", receiver: "한빛물산" },
    { idx: 4, sender: null, receiver: "도담상사" },
    { idx: 5, sender: "무진", receiver: null },
  ];
  const ids = (list: MailRow[]) => list.map((r) => r.idx);

  it("contains: 보낸 곳 또는 받는 곳에 들어 있으면 남는다 (공백이 낀 '도 담' 은 안 맞음)", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "sender|receiver", value: "도담" }],
      columnFilterFns: { "sender|receiver": "contains" },
    }));
    expect(ids(result.rows)).toEqual([1, 4]);
  });

  it("fuzzy: 공백을 무시하는 규칙도 경로마다 같다", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "sender|receiver", value: "도담" }],
      columnFilterFns: { "sender|receiver": "fuzzy" },
    }));
    expect(ids(result.rows)).toEqual([1, 2, 4]);
  });

  it("어느 경로에도 없으면 빠진다", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "sender|receiver", value: "무진" }],
      columnFilterFns: { "sender|receiver": "contains" },
    }));
    expect(ids(result.rows)).toEqual([3, 5]);
  });

  it("경로가 하나인 필터는 그대로 그 경로만 본다", () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "sender", value: "도담" }],
      columnFilterFns: { sender: "fuzzy" },
    }));
    expect(ids(result.rows)).toEqual([1]);
  });
});

// ─────────────────────────────────────────────────────────────
// groupRows — 정렬 방향 · 점유율 분모
// ─────────────────────────────────────────────────────────────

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

  it("정렬이 없으면 오름차순, 빈 값 그룹은 맨 뒤", () => {
    const tree = groupRows(deptRows, { grouping: ["dept"] });
    expect(values(tree)).toEqual(["개발", "기획", "영업", null]);
  });

  it("그룹 열이 내림차순이면 그룹도 내림차순, 빈 값 그룹은 여전히 맨 뒤", () => {
    const tree = groupRows(deptRows, { grouping: ["dept"], sorting: [{ id: "dept", desc: true }] });
    expect(values(tree)).toEqual(["영업", "기획", "개발", null]);
  });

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
  it("미지정이면 묶는 행 수가 분모", () => {
    const tree = groupRows(deptRows, { grouping: ["dept"], aggregation: { amount: ["ratio"] } });
    const sales = tree.find((n) => n.groupValue === "영업")!;
    expect(sales.aggregates?.amount?.ratio).toBeCloseTo(2 / 6);
  });

  it("쪽으로 자른 행을 묶을 때 넘긴 거른 전체 건수가 분모", () => {
    const tree = groupRows(deptRows, { grouping: ["dept"], aggregation: { amount: ["ratio"] }, totalCount: 20 });
    const sales = tree.find((n) => n.groupValue === "영업")!;
    expect(sales.aggregates?.amount?.ratio).toBeCloseTo(2 / 20);
    const dev = tree.find((n) => n.groupValue === "개발")!;
    expect(dev.aggregates?.amount?.ratio).toBeCloseTo(2 / 20);
  });
});

// ─────────────────────────────────────────────────────────────
// paginateTopGroups — 맨 위 그룹으로 쪽을 나눈다
// ─────────────────────────────────────────────────────────────

describe("paginateTopGroups — 묶었을 때 쪽은 맨 위 그룹 단위 (서버와 같음)", () => {
  const ids = (list: DeptRow[]) => list.map((r) => r.idx);

  it("쪽 크기 1의 첫 쪽은 첫 그룹의 행 전부, groupCount 는 맨 위 그룹 수", () => {
    const page = paginateTopGroups(deptRows, "dept", { pagination: { pageIndex: 0, pageSize: 1 } });
    expect(page.groupCount).toBe(4);
    expect(ids(page.rows)).toEqual([3, 6]); // 개발
  });

  it("쪽 크기 1의 둘째 쪽은 둘째 그룹의 행", () => {
    const page = paginateTopGroups(deptRows, "dept", { pagination: { pageIndex: 1, pageSize: 1 } });
    expect(page.groupCount).toBe(4);
    expect(ids(page.rows)).toEqual([5]); // 기획
  });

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

  it("쪽이 없으면 행 전부, groupCount 는 그대로", () => {
    const page = paginateTopGroups(deptRows, "dept");
    expect(page.rows).toHaveLength(deptRows.length);
    expect(page.groupCount).toBe(4);
  });
});

// ─────────────────────────────────────────────────────────────
// 예/아니오 — '(비어 있음)' 은 값 없는 칸
// ─────────────────────────────────────────────────────────────

interface FlagRow {
  idx: number;
  done: boolean | null | undefined;
}

describe("예/아니오 필터 — '(비어 있음)'(EMPTY) 은 값이 없는 칸만 (서버 BooleanFilter 와 같음)", () => {
  it("matchBooleanFilter: EMPTY 는 null·undefined 만 맞는다", () => {
    expect(matchBooleanFilter(null, EMPTY_FILTER_VALUE)).toBe(true);
    expect(matchBooleanFilter(undefined, EMPTY_FILTER_VALUE)).toBe(true);
    expect(matchBooleanFilter(true, EMPTY_FILTER_VALUE)).toBe(false);
    expect(matchBooleanFilter(false, EMPTY_FILTER_VALUE)).toBe(false);
  });

  it("matchBooleanFilter: 목록 [\"true\", EMPTY] 는 참이거나 값이 없으면 맞는다", () => {
    const value = ["true", EMPTY_FILTER_VALUE];
    expect(matchBooleanFilter(true, value)).toBe(true);
    expect(matchBooleanFilter(null, value)).toBe(true);
    expect(matchBooleanFilter(undefined, value)).toBe(true);
    expect(matchBooleanFilter(false, value)).toBe(false);
  });

  it("matchBooleanFilter: \"true\" 는 참만 맞는다", () => {
    expect(matchBooleanFilter(true, "true")).toBe(true);
    expect(matchBooleanFilter(false, "true")).toBe(false);
    expect(matchBooleanFilter(null, "true")).toBe(false);
  });

  it("matchBooleanFilter: \"1\"/\"0\" · 1/0 도 참/거짓 (서버 `_to_bool` 과 같음)", () => {
    expect(matchBooleanFilter(true, "1")).toBe(true);
    expect(matchBooleanFilter(false, "1")).toBe(false);
    expect(matchBooleanFilter(false, "0")).toBe(true);
    expect(matchBooleanFilter(true, 0)).toBe(false);
    expect(matchBooleanFilter(true, 1)).toBe(true);
    expect(matchBooleanFilter(true, " TRUE ")).toBe(true);
    expect(matchBooleanFilter(null, "1")).toBe(false);
    expect(matchBooleanFilter(true, ["0", EMPTY_FILTER_VALUE])).toBe(false);
    expect(matchBooleanFilter(false, ["0", EMPTY_FILTER_VALUE])).toBe(true);
  });

  it("matchBooleanFilter: 숫자 칸은 0 이 아니면 참 (서버 가상 열 `expr <> 0`)", () => {
    expect(matchBooleanFilter(2, true)).toBe(true);
    expect(matchBooleanFilter(1, "true")).toBe(true);
    expect(matchBooleanFilter(0, "true")).toBe(false);
    expect(matchBooleanFilter(0, "0")).toBe(true);
    expect(matchBooleanFilter("1", true)).toBe(true);
  });

  describe("matchColumnFilter — boolean 열", () => {
    const column: TableColumnDef<FlagRow> = { id: "done", header: "완료", meta: { dataType: "boolean" } };
    const rows: FlagRow[] = [
      { idx: 1, done: true },
      { idx: 2, done: false },
      { idx: 3, done: null },
      { idx: 4, done: undefined },
    ];
    const pick = (value: unknown) =>
      rows.filter((row) => matchColumnFilter(row, "done", value, "equals", column)).map((r) => r.idx);

    it("EMPTY 는 값 없는 행만", () => {
      expect(pick(EMPTY_FILTER_VALUE)).toEqual([3, 4]);
    });

    it("[\"true\", EMPTY] 는 참이거나 값 없는 행", () => {
      expect(pick(["true", EMPTY_FILTER_VALUE])).toEqual([1, 3, 4]);
    });

    it("\"true\" 는 참인 행만", () => {
      expect(pick("true")).toEqual([1]);
    });

    it("runClientQuery 로 걸어도 같다", () => {
      const result = runClientQuery(rows, [column], req({
        columnFilters: [{ id: "done", value: [EMPTY_FILTER_VALUE] }],
        columnFilterFns: { done: "equals" },
      }));
      expect(result.rows.map((r) => r.idx)).toEqual([3, 4]);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// ColumnBuilder.setFilter({ kind }) — kind 의 기본 연산자
// ─────────────────────────────────────────────────────────────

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

describe("ColumnBuilder.setFilter({ kind }) — 후보를 kind 에서 채우면 기본 연산자도 kind 의 것", () => {
  const h = createColumnHelper<PriceRow>();

  it("kind 의 defaultOperator 가 offered 의 첫째보다 앞선다", () => {
    const column = h.number({ key: "price", header: "단가" }).setFilter({ kind: priceKind }).build();
    expect(deriveOperators([column]).price).toBe("between");
  });

  it("손으로 쓴 `{ filter: { kind } }` 와 결과가 같다", () => {
    const built = h.number({ key: "price", header: "단가" }).setFilter({ kind: priceKind }).build();
    const inline: TableColumnDefs<PriceRow> = [
      { id: "price", header: "단가", meta: { dataType: "number" }, filter: { kind: priceKind } },
    ];
    expect(deriveOperators([built])).toEqual(deriveOperators(inline));
  });

  it("명시한 defaultOperator 가 이긴다", () => {
    const column = h.number({ key: "price", header: "단가" })
      .setFilter({ kind: priceKind, defaultOperator: "gte" })
      .build();
    expect(deriveOperators([column]).price).toBe("gte");
  });

  it("후보(operators)를 명시하면 그 첫째가 기본 — 기존 규칙 그대로", () => {
    const column = h.number({ key: "price", header: "단가" })
      .setFilter({ kind: priceKind, operators: ["gte", "between"] })
      .build();
    expect(deriveOperators([column]).price).toBe("gte");
  });
});
