import { describe, expect, it } from "vitest";
import { defineColumns } from "./defineColumns";
import { cascade, load } from "./props";
import { footerTotal } from "../grouping/footerTotal";
import { relationColumnsOf } from "./presets/relation";
import { aggregationOf, columnPin, isFilterHidden, isNeverVisible } from "./read";
import { OPERATORS_BY_VARIANT } from "../filters/operators";

interface Line {
  idx: number;
  name: string;
  unit_price: number;
  quantity: number;
  ordered_at: string;
  customer: { name: string };
}
const row: Line = { idx: 1, name: "가", unit_price: 300, quantity: 2, ordered_at: "2026-12-01", customer: { name: "김" } };

/** 함수는 참조가 달라 같은지 못 본다 — 자리만 남기고, 필터 종류는 이름으로 비교한다 */
function shape(value: unknown): unknown {
  if (typeof value === "function") return "fn";
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === "object" && "__filterKind" in value) return (value as unknown as { id: string }).id;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]));
  return value;
}

describe("defineColumns — 객체 하나가 열 정의 하나", () => {
  it("키 열 · 날짜 · 묶음 · props 통과구 — 묶기 생략 유지 · 숫자 오른쪽이 기본", () => {
    const fromObjects = defineColumns<Line>([
      { type: "number", key: "idx", header: "번호", sort: false },
      { type: "text", key: "customer.name", header: "고객", group: true, filter: { variant: "multiSelect" } },
      { type: "date", key: "ordered_at", header: "주문일", withTime: true },
      { header: "값", columns: [{ type: "number", key: "unit_price", header: "단가", props: { enableResizing: false } }] },
    ]);
    const read = { accessorFn: "fn", cell: "fn" };
    expect(shape(fromObjects)).toEqual([
      { ...read, id: "idx", header: "번호", meta: { dataType: "number", align: "right" }, enableSorting: false,
        filter: { kind: "number", variant: "number", operators: ["betweenInclusive", "outsideRange", "isEmpty"] } },
      { ...read, id: "customer.name", header: "고객", meta: { dataType: "text" }, enableGrouping: true,
        filter: { kind: "enum", variant: "multiSelect", operators: ["inArray", "notInArray"] } },
      { ...read, id: "ordered_at", header: "주문일", meta: { dataType: "datetime" },
        filter: { kind: "date", variant: "datetime", operators: ["betweenInclusive", "inPeriod", "isEmpty"] } },
      { header: "값", columns: [{ ...read, id: "unit_price", header: "단가", meta: { dataType: "number", align: "right" }, enableResizing: false,
        filter: { kind: "number", variant: "number", operators: ["betweenInclusive", "outsideRange", "isEmpty"] } }] },
    ]);
  });

  it("줄임 꼴 — hidden · agg 이름 · 값 배열 선택지 · 필터 줄임 · 관계 fields", () => {
    const fromObjects = defineColumns<Line>([
      { type: "text", key: "name", header: "이름", hidden: true, options: ["가", "나"], filter: "multiSelect" },
      { type: "number", key: "quantity", header: "수량", agg: "avg", filter: false, group: false, align: "left" },
      { type: "number", key: "unit_price", header: "단가", agg: ["sum", "avg"], filter: { operators: "all" } },
      { type: "relation", key: "customer", header: "고객", hidden: "always",
        fields: [{ key: "name", header: "이름", type: "text" }] },
    ]);
    const read = { accessorFn: "fn", cell: "fn" };
    expect(shape(fromObjects)).toEqual([
      { ...read, id: "name", header: "이름",
        meta: { dataType: "text", visibility: "hidden", selectOptions: [
          { label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" }, { label: "가", value: "가" }, { label: "나", value: "나" }] },
        filter: { kind: "enum", variant: "multiSelect", operators: ["inArray", "notInArray"], hidden: false } },
      { ...read, id: "quantity", header: "수량", enableGrouping: false,
        meta: { dataType: "number", visibility: "visible", enableAgg: true, aggregations: ["avg"], align: "left" },
        filter: { kind: "number", variant: "number", operators: ["betweenInclusive", "outsideRange", "isEmpty"], hidden: true } },
      { ...read, id: "unit_price", header: "단가", meta: { dataType: "number", enableAgg: true, aggregations: ["sum", "avg"], align: "right" },
        filter: { kind: "number", variant: "number", operators: OPERATORS_BY_VARIANT.number } },
      { ...read, id: "customer", header: "고객", enableSorting: false,
        meta: { dataType: "text", visibility: "never", relationColumns: [{ key: "name", label: "이름", type: "string" }] },
        filter: { kind: "relation", variant: "relation", operators: ["hasAny", "hasAll", "hasChild", "hasNotChild"], hidden: false } },
    ]);
  });

  it("관계 fields 의 options: load(fn) 은 편집기가 열릴 때 부르는 안쪽 loadOptions 로 간다", async () => {
    const [col] = defineColumns<Line>([
      { type: "relation", key: "customer", header: "고객",
        fields: [{ key: "path", header: "분류", type: "tree", levels: ["a", "b"], options: load(() => [{ value: "a", label: "A" }]) }] },
    ]);
    const [inner] = relationColumnsOf(col!)!;
    expect(inner!.options).toBeUndefined();
    expect(await inner!.loadOptions!()).toEqual([{ value: "a", label: "A" }]);
  });

  it("관계 fields 의 고정 options 는 그대로, type: \"text\" 는 안쪽 \"string\" 이다", () => {
    const [col] = defineColumns<Line>([
      { type: "relation", key: "customer", header: "고객",
        fields: [{ key: "name", header: "이름", type: "text", options: [{ value: 1, label: "가" }] }] },
    ]);
    expect(relationColumnsOf(col!)).toEqual([{ key: "name", label: "이름", type: "string", options: [{ value: 1, label: "가" }] }]);
  });

  it("pin 은 열의 처음 고정 쪽으로 남는다", () => {
    const cols = defineColumns<Line>([
      { type: "text", key: "name", header: "이름", pin: "left" },
      { type: "number", key: "quantity", header: "수량" },
      { type: "display", id: "menu", header: "", cell: () => null, pin: "right" },
    ]);
    expect(cols.map(columnPin)).toEqual(["left", undefined, "right"]);
  });

  it("필터로만 쓰는 구조 값 열은 key · value 없이 id 로 쓴다 — 표에는 없고 필터에는 남는다", () => {
    const [col] = defineColumns<Line>([
      { type: "relation", id: "estate", header: "단지", hidden: "always", fields: [{ key: "name", header: "단지명", type: "text" }] },
    ]);
    expect(col!.id).toBe("estate");
    expect(isNeverVisible(col!)).toBe(true);
    expect(isFilterHidden(col!)).toBe(false);
    expect(relationColumnsOf(col!)).toEqual([{ key: "name", label: "단지명", type: "string" }]);
  });

  it("footerTotal 은 캐스트 없이 열의 footer 에 들어간다", () => {
    const [col] = defineColumns<Line>([
      { type: "number", key: "quantity", header: "수량", agg: "sum", props: { footer: footerTotal("quantity", "sum", (v) => String(v)) } },
    ]);
    expect(typeof col!.footer).toBe("function");
  });

  it("구조 값 열의 options 는 셀 값이 아니라 고르는 값(글자 · 숫자 · 참거짓)의 목록이다", () => {
    const [col] = defineColumns<Line>([
      { type: "relation", key: "customer", header: "고객", fields: [{ key: "name", header: "이름" }],
        options: load(async () => [{ value: 7, label: "칠" }]) },
    ]);
    expect(col!.meta).toHaveProperty("optionsLoad");
  });

  it("filter.apply 는 안쪽 applyOnChange 로 — instant 는 켬, button 은 끔", () => {
    const [instant, button, plain] = defineColumns<Line>([
      { type: "text", key: "name", header: "이름", filter: { apply: "instant", debounceMs: 0 } },
      { type: "text", key: "customer.name", header: "고객", filter: { apply: "button" } },
      { type: "number", key: "quantity", header: "수량", filter: { layout: "inline" } },
    ]);
    expect(instant!.filter).toMatchObject({ applyOnChange: true, debounceMs: 0 });
    expect(instant!.filter).not.toHaveProperty("apply");
    expect(button!.filter).toMatchObject({ applyOnChange: false });
    expect(plain!.filter).not.toHaveProperty("applyOnChange");
  });

  it("cascade 의 items 는 값 배열도 받는다 — options 처럼 { value, label } 로 편다", () => {
    const spec = cascade({ dependsOn: "region", items: ["서울", 7] });
    expect(spec.items).toEqual([{ value: "서울", label: "서울" }, { value: 7, label: "7" }]);
    const kept = [{ value: "a", label: "A", parent: "x" }];
    expect(cascade({ levels: ["l1"], items: kept }).items).toEqual(kept);
  });

  it("operators: \"all\" 은 고르기 필터에서 고르기 연산자 전부다", () => {
    const [col] = defineColumns<Line>([{ type: "text", key: "name", header: "이름", options: ["가"], filter: { operators: "all" } }]);
    expect(JSON.stringify(col)).toContain(JSON.stringify(OPERATORS_BY_VARIANT.select));
  });

  it("계산 열은 id 가 열 id, value 가 값이다 — props 의 다른 칸과 함께 실린다", () => {
    const [total] = defineColumns<Line>([
      { type: "number", id: "lineTotal", header: "품목 금액", value: (r) => r.unit_price * r.quantity, props: { enableResizing: false } },
    ]);
    expect(total!.id).toBe("lineTotal");
    expect((total as { accessorFn: (r: Line, i: number) => unknown }).accessorFn(row, 0)).toBe(600);
    expect(total!.enableResizing).toBe(false);
  });

  it("display 열은 값을 읽지 않는다", () => {
    const [fromObject] = defineColumns<Line>([{ type: "display", id: "actions", header: "작업", cell: () => "x" }]);
    expect(shape(fromObject)).toEqual({
      id: "actions", header: "작업", cell: "fn", meta: { dataType: "text", enableAgg: false }, enableSorting: false, enableGrouping: false,
      filter: { kind: "text", variant: "text", operators: ["fuzzy", "equals", "empty"], hidden: true },
    });
    expect("accessorFn" in fromObject!).toBe(false);
  });

  it("직접 쓴 TanStack 열 정의는 그대로 지나간다", () => {
    const raw = { id: "raw", header: "날것", accessorFn: (r: Line) => r.name };
    expect(defineColumns<Line>([raw])[0]).toBe(raw);
  });

  it("모르는 종류는 고를 수 있는 종류를 알려 주며 던진다", () => {
    expect(() => defineColumns<Line>([{ type: "money", key: "idx", header: "x" } as never]))
      .toThrow(/열 종류 "money" 를 모릅니다 — text · number · date/);
  });
});

describe("defineColumns — 켜고 끄는 값", () => {
  it("filter: true 는 기본 그대로, 숫자는 묶기가 기본으로 꺼져 있다", () => {
    const isAdmin = true as boolean;
    const [amount] = defineColumns<{ amount: number }>([{ type: "number", key: "amount", header: "금액", filter: isAdmin }]);
    const [plain] = defineColumns<{ amount: number }>([{ type: "number", key: "amount", header: "금액" }]);
    expect(shape(amount)).toEqual(shape(plain));
    expect(plain!.enableGrouping).toBeUndefined();
  });
});

describe("defineColumns — total", () => {
  it("total 은 바닥 합계 줄을 켜고 같은 함수를 집계에 더한다 — 점 경로 열도 값을 읽는다", () => {
    interface Order { amount: number; line: { qty: number } }
    const [amount, qty] = defineColumns<Order>([
      { type: "number", key: "amount", header: "금액", total: "sum" },
      { type: "number", key: "line.qty", header: "수량", agg: "avg", total: "sum" },
    ]);
    const rows = [{ amount: 1000, qty: 2 }, { amount: 2500, qty: 3 }];
    const ctx = (id: string) => ({ table: { getRowModel: () => ({ rows: rows.map((r) => ({ getValue: (c: string) => (c === id ? (id === "amount" ? r.amount : r.qty) : undefined) })) }), options: { meta: {} } } });
    const footer = (col: unknown) => (col as { footer: (c: unknown) => string }).footer;
    const idOf = (col: unknown) => String((col as { id?: string; accessorKey?: string }).id ?? (col as { accessorKey?: string }).accessorKey);
    expect(footer(amount)(ctx(idOf(amount)))).toBe("3,500");
    expect(footer(qty)(ctx(idOf(qty)))).toBe("5");
    expect(aggregationOf(amount as never).functions).toEqual(["sum"]);
    expect(aggregationOf(qty as never).functions).toEqual(["avg", "sum"]);
    const [off] = defineColumns<Order>([{ type: "number", key: "amount", header: "금액", agg: false }]);
    expect(aggregationOf(off as never).disabled).toBe(true);
    expect(() => defineColumns<Order>([{ type: "number", key: "amount", header: "금액", agg: false, total: "sum" }]))
      .toThrow(/agg: false 와 total 을 함께 줄 수 없습니다/);
  });
});

