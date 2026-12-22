import { describe, expect, it } from "vitest";
import { sanitizeSearchState } from "../state/sanitizeSearchState";
import { columns } from "../__tests__/restoreColumns";

describe("sanitizeSearchState — 가상 열", () => {
  it("컬럼(또는 virtualColumnFields)을 모르면 통째로 버린다", () => {
    const raw = { virtualColumns: { vc_1: { expr: "{amount} * 2" } } };
    expect(sanitizeSearchState(raw).virtualColumns).toBeUndefined();
    expect(sanitizeSearchState(raw, undefined, { virtualColumnFields: ["amount"] }).virtualColumns)
      .toEqual({ vc_1: { expr: "{amount} * 2" } });
  });

  it("문법·참조 검사를 통과한 식만 — 모르는 필드·내부 경로·나쁜 슬롯·실제 컬럼을 가리는 슬롯은 버린다", () => {
    const out = sanitizeSearchState({
      virtualColumns: {
        vc_1: { expr: "{amount} * {idx}" },
        vc_2: { expr: "{name} / {memo}", type: "string" },
        vc_3: { expr: "{password_hash}", type: "string" },
        vc_4: { expr: "__class__.__mro__ + 1" },
        vc_5: { expr: "amount +", type: "number" },
        vc_6: { expr: "{amount}", type: "date" },
        "vc-7": { expr: "{amount}" },
        amount: { expr: "{idx}" },
        vc_8: { expr: "EXTRACT('year', created_at)" },
      },
    }, columns());
    expect(out.virtualColumns).toEqual({
      vc_1: { expr: "{amount} * {idx}" },
      vc_2: { expr: "{name} / {memo}", type: "string" },
      vc_8: { expr: "EXTRACT('year', created_at)" },
    });
  });

  it("남은 슬롯은 필터·연산자·정렬·집계의 알려진 id 가 되고, 버려진 슬롯의 조건은 함께 빠진다", () => {
    const out = sanitizeSearchState({
      virtualColumns: { vc_1: { expr: "{amount} * 2" }, vc_2: { expr: "{password_hash}" } },
      columnFilters: [{ id: "vc_1", value: [1, 9] }, { id: "vc_2", value: 1 }],
      columnFilterFns: { vc_1: "greaterThanOrEqualTo", vc_2: "equals" },
      sorting: [{ id: "vc_1", desc: true }, { id: "vc_2", desc: false }],
      aggregation: { vc_1: ["sum"], vc_2: ["sum"] },
    }, columns());
    expect(out.virtualColumns).toEqual({ vc_1: { expr: "{amount} * 2" } });
    expect(out.columnFilters).toEqual([{ id: "vc_1", value: [1, 9] }]);
    expect(out.columnFilterFns).toEqual({ vc_1: "greaterThanOrEqualTo" });
    expect(out.sorting).toEqual([{ id: "vc_1", desc: true }]);
    expect(out.aggregation).toEqual({ vc_1: ["sum"] });
  });

  it("knownVirtualColumns 의 슬롯도 알려진 id 다 (프리셋을 현재 상태 위에 얹을 때)", () => {
    const out = sanitizeSearchState(
      { columnFilters: [{ id: "vc_1", value: 3 }] },
      columns(),
      { knownVirtualColumns: { vc_1: { expr: "{amount}" } } },
    );
    expect(out.columnFilters).toEqual([{ id: "vc_1", value: 3 }]);
  });
});
