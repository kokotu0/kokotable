import { compareValues } from "../utils/compare";
import { describe, expect, it } from "vitest";
import { runClientQuery } from "../client/runClientQuery";
import type { TableColumnDefs } from "../types/column";
import { ids, req, rows } from "../__tests__/queryRows";
import { applySorting } from "./applySorting";
import { matchListBetween } from "../filters/list";
import { groupRows } from "../grouping/groupRows";
import { runClientPivot } from "../pivot/runClientPivot";
import { serverPivotResult } from "../server/serverPivot";

describe("정렬", () => {
  it("중첩 경로와 계산 열의 문자열을 비교하고 편집한 값을 다음 조회에서 다시 읽는다", () => {
    const data = [
      { buyer: { name: " a " }, number: "10" },
      { buyer: { name: "A" }, number: "2" },
      { buyer: null, number: "1" },
      { buyer: { name: "A" }, number: "02" },
    ];
    const defs: TableColumnDefs<(typeof data)[number]> = [
      { id: "item.value", header: "번호", accessorFn: (row) => row.number },
    ];
    const sorted = () => runClientQuery(data, defs, {
      sorting: [{ id: "buyer", key: "buyer.name", desc: true }, { id: "item.value", desc: false }],
    }).rows.map((row) => row.number);
    expect(sorted()).toEqual(["2", "02", "10", "1"]);
    data[0]!.buyer!.name = "z";
    data[1]!.number = "20";
    expect(sorted()).toEqual(["10", "02", "20", "1"]);
  });

  it("사용자 값 읽기는 정렬 단계마다 행 하나에 한 번만 부른다", () => {
    const data = [" B", "a", "A", "b", "b"];
    const visits: string[] = [];
    const result = applySorting(data, { sorting: [{ id: "label", key: "item.label", desc: false }] }, (row, path) => {
      visits.push(`${path}=${row}`);
      return row;
    });
    const reference = [...data].sort((a, b) => a.trim().toLowerCase().charCodeAt(0) - b.trim().toLowerCase().charCodeAt(0));
    expect(result).toEqual(reference);
    expect(visits).toEqual(data.map((row) => `item.label=${row}`));
  });

  it("오름차순에서 NULL 은 뒤로 (PostgreSQL 기본)", () => {
    const sorted = applySorting(rows, req({ sorting: [{ id: "amount", desc: false }] }));
    expect(ids(sorted)).toEqual([4, 1, 2, 3]);
  });

  it("내림차순에서도 NULL 은 맨 뒤 (서버와 같음)", () => {
    const sorted = applySorting(rows, req({ sorting: [{ id: "amount", desc: true }] }));
    expect(ids(sorted)).toEqual([2, 1, 4, 3]);
  });

  it("다중 정렬은 앞 키가 우선", () => {
    const sorted = applySorting(rows, req({
      sorting: [{ id: "status", desc: false }, { id: "amount", desc: true }],
    }));
    // 완료(1,4) → 진행(2) → NULL(3), 완료 안에서는 금액 내림차순
    expect(ids(sorted)).toEqual([1, 4, 2, 3]);
  });

  it("key 가 있으면 그 필드로 정렬한다 (가상 열)", () => {
    const sorted = applySorting(rows, req({
      sorting: [{ id: "가상컬럼", desc: false, key: "amount" }],
    }));
    expect(ids(sorted)).toEqual([4, 1, 2, 3]);
  });

  it("원본 배열을 변형하지 않는다", () => {
    const before = ids(rows);
    applySorting(rows, req({ sorting: [{ id: "amount", desc: true }] }));
    expect(ids(rows)).toEqual(before);
  });
});

describe("숫자와 글자가 섞인 열 — 행이 어떤 차례로 와도 한 순서다", () => {
  const permutations = (list: unknown[]): unknown[][] => list.length < 2 ? [list]
    : list.flatMap((item, i) => permutations(list.filter((_, j) => j !== i)).map((rest) => [item, ...rest]));
  const orders: Record<string, (data: Array<{ code: unknown }>) => unknown[]> = {
    행: (data) => applySorting(data, { sorting: [{ id: "code", desc: false }] }).map((row) => row.code),
    "내림차순 행": (data) => applySorting(data, { sorting: [{ id: "code", desc: true }] }).map((row) => row.code).reverse(),
    그룹: (data) => groupRows(data, { grouping: ["code"] }).map((node) => node.groupValue),
    "피벗 축": (data) => runClientPivot(data, { axes: [[{ source: "code" }], []], values: [{ source: "code", agg: "count" }] }).rows.map((node) => node.value),
    "서버 피벗 축": (data) => serverPivotResult({ data, columns: [{ key: "code", label: "코드", type: "row" }] }).rows.map((node) => node.value),
  };

  it.each<[string, unknown[]]>([
    ["숫자로 시작하는 코드는 그 숫자 자리에 선다", ["1a", "2", "10", "10a", "10b", "101"]],
    ["호실 — 102A 는 102 옆이다", ["101", "102", "102A", "103", "201"]],
    ["기호로 시작하는 글자 · 숫자 · 그 밖의 글자", ["-", -5, 0, "3개", "N/A"]],
    ["2^53 을 넘는 번호", ["9007199254740992", "9007199254740993", "9007199254740993A", "10000000000000000"]],
    ["epoch ms · Date · 날짜 글자", [Date.UTC(2025, 11, 31), new Date(Date.UTC(2026, 0, 1)), "2026-01-02", "2026-01-02T12:00:00.123456", "2026-01-02T12:00:00.123789", "N/A"]],
  ])("%s", (_, expected) => {
    for (const [name, order] of Object.entries(orders)) {
      for (const values of permutations(expected)) expect(order(values.map((code) => ({ code }))), name).toEqual(expected);
    }
  });

  it("빈 글자는 기호보다 앞이다 — 그룹만 빈 값 그룹(null)에 넣어 맨 뒤에 둔다", () => {
    for (const [name, order] of Object.entries(orders)) {
      for (const values of permutations(["", "-", 0])) expect(order(values.map((code) => ({ code }))), name).toEqual(name === "그룹" ? ["-", 0, null] : ["", "-", 0]);
    }
  });

  it("목록 필터의 between 은 서버와 같은 글자 순서 그대로다", () => {
    expect(["1층", "2층", "10층"].filter((floor) => matchListBetween(floor, ["10층", "1층"]))).toEqual(["1층", "10층"]);
  });
});

describe("결함 9 — Date 객체는 시각으로 비교한다 (SO09)", () => {
  it("Date vs ISO 문자열", () => {
    const d = new Date(2025, 2, 1, 12, 0, 0);
    expect(compareValues(d, "2025-01-31T14:30:00")).toBeGreaterThan(0);
    expect(compareValues("2025-01-31T14:30:00", d)).toBeLessThan(0);
    expect(compareValues(d, "2025-12-01")).toBeLessThan(0);
  });

  it("Date vs Date", () => {
    expect(compareValues(new Date(2025, 0, 1), new Date(2025, 0, 2))).toBeLessThan(0);
    expect(compareValues(new Date(2025, 0, 1), new Date(2025, 0, 1))).toBe(0);
  });

  it("상대편이 날짜로 읽히지 않으면 문자열 비교로 떨어진다", () => {
    const d = new Date(2025, 2, 1);
    expect(typeof compareValues(d, "abc")).toBe("number");
  });

  it("문자열끼리·숫자끼리는 예전 규칙 그대로", () => {
    expect(compareValues("10", 9)).toBeGreaterThan(0);
    expect(compareValues("b", "a")).toBeGreaterThan(0);
    expect(compareValues("2025-01-31T14:30:00", "2025-01-31")).toBeGreaterThan(0);
  });

  it("정렬에서 Date 셀이 ISO 셀 사이에 시각 순으로 낀다", () => {
    const rows = [
      { idx: 1, name: "a", status: null, amount: null, active: true, ordered_at: "2025-01-31T14:30:00" },
      { idx: 2, name: "b", status: null, amount: null, active: true, ordered_at: new Date(2025, 2, 1, 12) },
      { idx: 3, name: "c", status: null, amount: null, active: true, ordered_at: "2025-12-01" },
      { idx: 4, name: "d", status: null, amount: null, active: true, ordered_at: null },
    ];
    const columns: TableColumnDefs<(typeof rows)[number]> = [{ id: "ordered_at", header: "주문일", meta: { dataType: "datetime" } }];
    const result = runClientQuery(rows, columns, { sorting: [{ id: "ordered_at", desc: false }] });
    expect(result.rows.map((r) => r.idx)).toEqual([1, 2, 3, 4]);
  });
});
