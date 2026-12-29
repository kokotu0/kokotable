import { describe, expect, it } from "vitest";
import { toServerSpec } from "./usePivot";

describe("usePivot — 서버로 보내는 명세", () => {
  it("열 상한은 백엔드가 읽는 max_pivot_values 로 보낸다", () => {
    const spec = { axes: [[{ source: "region" }], [{ source: "status" }]], values: [{ source: "amount", agg: "sum" }], maxPivotValues: 7 } as never;
    expect(toServerSpec(spec)).toEqual({ axes: [[{ source: "region" }], [{ source: "status" }]], values: [{ source: "amount", agg: "SUM" }], max_pivot_values: 7 });
    const plain = { axes: [[], []], values: [] } as never;
    expect(toServerSpec(plain)).toEqual(plain);
  });

  it("집계는 소문자(sum) · 대문자(SUM) 어느 쪽이든 계약 이름(대문자)으로 같은 요청이 된다", () => {
    const spec = (agg: string) => ({
      axes: [[{ source: "region" }], [{ source: "status" }]],
      values: [{ source: "amount", agg }],
      having: [{ source: "amount", agg, operator: "gt", value: 0 }],
    }) as never;
    expect(toServerSpec(spec("count_distinct"))).toEqual(toServerSpec(spec("COUNT_DISTINCT")));
    expect(toServerSpec(spec("sum"))).toEqual(spec("SUM"));
  });

  it("값에 고유 개수가 있으면 소계 · 총계 꼭짓점을 함께 받도록 subtotals: true 를 싣는다", () => {
    const spec = (agg: string) => ({ axes: [[{ source: "region" }], [{ source: "status" }]], values: [{ source: "amount", agg }] }) as never;
    expect(toServerSpec(spec("count_distinct"))).toMatchObject({ subtotals: true });
    expect(toServerSpec(spec("COUNT_DISTINCT"))).toMatchObject({ subtotals: true });
    expect(toServerSpec(spec("sum"))).not.toHaveProperty("subtotals");
  });

  it("관계 축의 소계는 서버에서 결정하되 명시한 소계와 고유 개수는 반드시 요청한다", () => {
    const axis = (key: string, n: number) => Array.from({ length: n }, (_, i) => ({ source: "customer.region", alias: key + i }));
    const spec = { axes: [axis("r", 6), axis("c", 5)] as [ReturnType<typeof axis>, ReturnType<typeof axis>],
      values: [{ source: "amount", agg: "sum" as const }] };
    const wire = toServerSpec(spec);
    expect(wire).toMatchObject({ subtotals: true, subtotals_if_many: true });
    expect(toServerSpec(wire)).toEqual(wire);
    const disabled = { ...spec, subtotals: false };
    expect(toServerSpec(disabled)).toEqual(wire);
    const avg = { ...spec, values: [{ source: "amount", agg: "avg" as const, aggs: ["AVG"] }] };
    expect(toServerSpec(avg).values).toEqual([{ source: "amount", agg: "AVG", aggs: ["AVG", "SUM", "COUNT"] }]);
    const strict = { ...spec, subtotals: true };
    expect(toServerSpec(strict)).toEqual({ ...strict, values: [{ source: "amount", agg: "SUM" }] });
    const distinct = toServerSpec({ ...wire, values: [{ source: "amount", agg: "count_distinct" }] });
    expect(distinct).toMatchObject({ subtotals: true });
    expect(distinct).not.toHaveProperty("subtotals_if_many");
  });

  it("같은 원본의 선언마다 다른 aggs 와 having 이 쓰는 집계를 합쳐 첫 선언부터 싣는다", () => {
    const value = (agg: string, aggs?: string[]) => ({ source: "amount", agg, ...(aggs && { aggs }) });
    const wire = (values: object[], having?: object[]) => {
      const spec = toServerSpec({ axes: [[{ source: "region" }], []], values: [...values, { source: "idx", agg: "COUNT" }], ...(having && { having }) } as never);
      expect(toServerSpec(spec)).toEqual(spec);
      expect(spec.values).toContainEqual({ source: "idx", agg: "COUNT" });
      return spec.values.filter(v => v.source === "amount");
    };
    const all = ["SUM", "AVG", "COUNT"];
    expect(wire([value("sum", ["SUM", "AVG"]), value("avg", ["AVG"])])).toEqual([value("SUM", all), value("AVG", all)]);
    const having = [{ source: "amount", agg: "avg", operator: "gt", value: 0 }];
    expect(wire([value("sum", ["SUM"])], having)).toEqual([value("SUM", all), value("AVG", all)]);
    // aggs 를 생략한 값이 있으면 첫 선언만 읽는 서버도 모든 집계를 돌려준다
    expect(wire([value("sum"), value("avg", ["AVG"])])).toEqual([value("SUM"), value("AVG", all)]);
    expect(wire([value("sum", ["SUM", "COUNT_DISTINCT"]), value("max")])).toEqual([value("SUM"), value("MAX", ["SUM", "COUNT_DISTINCT", "MAX"])]);
    expect(wire([value("sum")], having)).toEqual([value("SUM"), value("AVG")]);
  });

  it("having 이 고유 개수면 subtotals 를 싣고, having 만 쓰는 원본은 값으로 함께 묻는다", () => {
    const wire = toServerSpec({
      axes: [[{ source: "region" }], [{ source: "status" }]],
      values: [{ source: "amount", agg: "sum" }],
      having: [{ source: "customer", agg: "count_distinct", operator: "gte", value: 3 }],
    }) as unknown as { values: unknown[]; subtotals?: boolean };
    expect(wire.subtotals).toBe(true);
    expect(wire.values).toEqual([{ source: "amount", agg: "SUM" }, { source: "customer", agg: "COUNT_DISTINCT" }]);
  });
});

it("서버에는 펼친 축만 보내고 화면의 계층 옵션은 보내지 않는다", () => {
  const wire = toServerSpec({
    axes: [[{ source: "at", transform: "year_quarter", hierarchy: true }], [{ source: "day", transform: "date", hierarchy: false }]],
    values: [{ source: "amount", agg: "sum" }],
  });
  expect(wire.axes).toEqual([
    [{ source: "at", transform: "year" }, { source: "at", transform: "year_quarter" }],
    [{ source: "day", transform: "date" }],
  ]);
});

it("앱 전용 조건·표시 순서·비교를 공통 서버에 전송하지 않는다", () => {
  const wire = toServerSpec({
    axes: [[{ source: "team" }], [{ source: "item" }]], values: [{ source: "cost", agg: "avg" }],
    valueFilters: [{ valueKey: "cost_AVG", operator: "top_pct", value: 5 }],
    prioritySort: [{ direction: "desc", valueKey: "cost_AVG" }],
    compare: { period: "year", mode: "pct" }, columnOrder: [{ item: "Y" }],
  });
  expect(Object.keys(wire).sort()).toEqual(["axes", "values"]);
});

it("접은 자식 열의 정렬은 부모의 서버 정렬로 바꾸지 않는다", () => {
  const rowSort = { valueKey: "amount_SUM", direction: "desc" as const, column: { zone: "east" } };
  const wire = (leafKey?: string) => toServerSpec({ axes: [[{ source: "region" }], [{ source: "zone" }]],
    values: [{ source: "amount", agg: "sum" }], rowSort: { ...rowSort, leafKey } });
  expect(wire("east|undefined")).not.toHaveProperty("sort");
  expect(wire("east")).toMatchObject({ sort: { column: rowSort.column } });
  expect(wire()).toMatchObject({ sort: { column: rowSort.column } });
});
