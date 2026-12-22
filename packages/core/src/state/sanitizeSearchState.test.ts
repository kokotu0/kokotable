import { describe, expect, it } from "vitest";
import { sanitizeSearchState, type SearchState } from "../engine";
import { columns } from "../__tests__/restoreColumns";
import { deriveOperators } from "../engine";

const MALFORMED: unknown[] = [
  null, undefined, 1, "x", true, [], [1, 2],
  { columnFilters: "abc" },
  { columnFilters: [null, 1, "x", [], { id: 3 }, { value: 1 }] },
  { sorting: { a: 1 } },
  { sorting: [null, "x", { id: {} }] },
  { grouping: "abc" },
  { grouping: [1, null, {}] },
  { pagination: null },
  { pagination: "x" },
  { pagination: { pageIndex: "a", pageSize: {} } },
  { columnFilterFns: "x" },
  { columnFilterFns: [1, 2] },
  { virtualColumns: [1] },
  { virtualColumns: { vc_1: "x", vc_2: null, vc_3: { expr: 1 } } },
  { globalFilter: { a: 1 } },
  { aggregation: "x" },
  { aggregation: { amount: "sum" } },
];

describe("sanitizeSearchState — 모양", () => {
  it("어떤 입력에도 throw 하지 않고 객체를 돌려준다", () => {
    for (const raw of MALFORMED) {
      expect(() => sanitizeSearchState(raw)).not.toThrow();
      expect(() => sanitizeSearchState(raw, columns())).not.toThrow();
      expect(typeof sanitizeSearchState(raw, columns())).toBe("object");
    }
  });

  it("모양이 틀린 필드는 버리고, 맞는 항목만 남긴다", () => {
    expect(sanitizeSearchState({ columnFilters: "abc" })).toEqual({});
    expect(sanitizeSearchState({ sorting: { a: 1 } })).toEqual({});
    expect(sanitizeSearchState({ grouping: "abc" })).toEqual({});
    expect(sanitizeSearchState({ globalFilter: { a: 1 } })).toEqual({});
    expect(sanitizeSearchState({ columnFilters: [null, 1, { id: "name", value: "a" }, { id: 3 }] }))
      .toEqual({ columnFilters: [{ id: "name", value: "a" }] });
    expect(sanitizeSearchState({ sorting: [null, { id: "name", desc: true }, { id: {} }] }))
      .toEqual({ sorting: [{ id: "name", desc: true }] });
  });

  it("아주 깊게 중첩된 값도 스택을 넘기지 않는다 (깊은 부분은 버린다)", () => {
    let deep: unknown = "leaf";
    for (let i = 0; i < 5000; i += 1) deep = { a: deep };
    const out = sanitizeSearchState({ columnFilters: [{ id: "name", value: deep }] });
    expect(out.columnFilters?.[0]?.id).toBe("name");
  });

  it("컬럼 없이는 모양만 고친다 — 잘 생긴 상태는 그대로 왕복한다 (가상 열만 빠진다)", () => {
    const state: SearchState = {
      columnFilters: [{ id: "name", value: "샤워 ∨ 도담" }, { id: "created_at", value: ["2026-06-30", "2026-07-01"] }],
      columnFilterFns: { name: "fuzzy", created_at: "dateBetween", whatever: "equals" },
      globalFilter: "",
      pagination: { pageIndex: 2, pageSize: 50 },
      sorting: [{ id: "idx", desc: true }, { id: "name", desc: false, key: "name_sort" }],
      grouping: ["channel"],
      aggregation: { amount: ["sum", "avg"] },
      virtualColumns: { vc_1: { expr: "{amount} * 2" } },
    };
    const { virtualColumns, ...rest } = state;
    expect(sanitizeSearchState(JSON.parse(JSON.stringify(state)))).toEqual(rest);
    expect(virtualColumns).toBeDefined();
  });

  it("멱등 — 정규화한 값을 다시 넣으면 같다", () => {
    const raw = {
      columnFilters: [{ id: "name", value: "a" }, { id: "nope", value: 1 }, { id: "name", value: "dup" }],
      columnFilterFns: { name: "equals", created_at: "fuzzy" },
      sorting: [{ id: "idx", desc: 1 }, { id: "secret", desc: false }],
      grouping: ["channel", "name", "amount", "channel"],
      pagination: { pageIndex: -3, pageSize: 10_000_000 },
      virtualColumns: { vc_1: { expr: "{amount} * 2" }, vc_2: { expr: "{password_hash}", type: "string" } },
    };
    const once = sanitizeSearchState(raw, columns());
    expect(sanitizeSearchState(once, columns())).toEqual(once);
  });
});

describe("sanitizeSearchState — 컬럼 기준", () => {
  it("정의에 없는 컬럼·필터를 끈 열의 조건은 버리고, 필터만 숨긴 열·cascade 레벨 키는 살린다", () => {
    const out = sanitizeSearchState({
      columnFilters: [
        { id: "name", value: "샤워" },
        { id: "password_hash", value: "x" },
        { id: "locked", value: "y" },
        { id: "memo", value: "숨은 조건" },
        { id: "category_l1", value: ["A"] },
      ],
    }, columns());
    expect(out.columnFilters).toEqual([
      { id: "name", value: "샤워" },
      { id: "memo", value: "숨은 조건" },
      { id: "category_l1", value: ["A"] },
    ]);
  });

  it("연산자는 그 컬럼이 허용하는 것만 — 파생 기본값 전체 맵은 그대로 통과한다", () => {
    const cols = columns();
    const derived = deriveOperators(cols);
    expect(sanitizeSearchState({ columnFilterFns: derived }, cols).columnFilterFns).toEqual(derived);

    const out = sanitizeSearchState({
      columnFilterFns: {
        name: "equals", // text 허용
        created_at: "dateBetween", // 옛 날짜 연산자 — date kind 가 받는다
        amount: "fuzzy", // number 에 text 연산자 — 버린다
        channel: "whatever", // 모르는 연산자
        category_l1: "notInArray",
        password_hash: "equals", // 모르는 컬럼
        locked: "equals", // 필터를 끈 열
      },
    }, cols);
    expect(out.columnFilterFns).toEqual({ name: "equals", created_at: "dateBetween", category_l1: "notInArray" });
  });

  it("정렬은 정렬 가능한 열만, key 는 안전한 식별자 경로만", () => {
    const out = sanitizeSearchState({
      sorting: [
        { id: "amount", desc: true, key: "__proto__" },
        { id: "locked", desc: false },
        { id: "password_hash", desc: false },
        { id: "name", desc: false, key: "name_sort" },
        { id: "idx", desc: "true", key: "a._b" },
      ],
    }, columns());
    expect(out.sorting).toEqual([
      { id: "amount", desc: true },
      { id: "name", desc: false, key: "name_sort" },
      { id: "idx", desc: true },
    ]);
  });

  it("그룹은 isGroupableColumn 인 열만 — 전부 버려지면 키째 빠지고(기본값이 산다), 원래 비었으면 빈 배열", () => {
    expect(sanitizeSearchState({ grouping: ["channel", "amount", "name", "channel"] }, columns()).grouping)
      .toEqual(["channel", "name"]);
    expect("grouping" in sanitizeSearchState({ grouping: ["amount", "password_hash"] }, columns())).toBe(false);
    expect(sanitizeSearchState({ grouping: [] }, columns()).grouping).toEqual([]);
  });

  it("집계는 집계를 끄지 않은 열만, 함수 이름 모양만", () => {
    const out = sanitizeSearchState({
      aggregation: { amount: ["sum", "sum", "avg", 3, "x;drop"], locked: ["count"], password_hash: ["max"] },
    }, columns());
    expect(out.aggregation).toEqual({ amount: ["sum", "avg"] });
  });
});

describe("sanitizeSearchState — 프로토타입 오염", () => {
  it("__proto__·constructor·prototype 키는 어디서도 받지 않고 Object.prototype 은 그대로다", () => {
    const raw = JSON.parse(`{
      "__proto__": { "polluted": 1 },
      "columnFilterFns": { "__proto__": "equals", "constructor": "equals", "name": "equals" },
      "columnFilters": [
        { "id": "__proto__", "value": 1 },
        { "id": "name", "value": { "__proto__": { "polluted": 2 }, "nested": [{ "constructor": { "prototype": 1 } }], "ok": 1 } }
      ],
      "aggregation": { "__proto__": ["sum"] },
      "virtualColumns": { "__proto__": { "expr": "{amount}" } }
    }`);
    for (const cols of [undefined, columns()]) {
      const out = sanitizeSearchState(raw, cols);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      expect(Object.keys(out.columnFilterFns ?? {})).toEqual(["name"]);
      expect(out.columnFilters).toEqual([{ id: "name", value: { nested: [{}], ok: 1 } }]);
      expect(Object.getPrototypeOf(out.columnFilters![0]!.value)).toBe(Object.prototype);
      expect(Object.prototype.hasOwnProperty.call(out, "__proto__")).toBe(false);
    }
  });
});
