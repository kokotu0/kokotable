// 피벗 머리의 정렬이 일반 표와 같은 차례로 돌고, 명세에 서버가 읽는 꼴로 적히는지 본다
import { describe, expect, it } from "vitest";
import type { PivotSpec } from "kokotable";
import { pivotSortPatch, pivotSortSource, type PivotSortTarget } from "../../../../table/pivot/pivotSort";

const done = { status: "완료" };
const targets = new Map<string, PivotSortTarget>([
  ["name", {}],
  ["완료", { valueKey: "amount_SUM", leafKey: "완료", column: done }],
  ["total", { valueKey: "amount_SUM" }],
]);
const base: PivotSpec = { axes: [[{ source: "channel" }], [{ source: "status" }]], values: [{ source: "amount", agg: "sum" }] };

function setup(multi = true) {
  let spec = base;
  const source = () => pivotSortSource({ spec, targets, refs: new Map([["완료", done]]), multi, write: entries => { spec = { ...spec, ...pivotSortPatch(entries) }; } });
  return { source, get spec() { return spec; } };
}

describe("pivotSortSource", () => {
  it("값은 큰 것부터, 이름은 앞 글자부터 시작해 반대 방향, 해제 순서로 돈다", () => {
    const table = setup();
    const press = (id: string) => { table.source().toggleSort(id); return table.source().getColumnSort(id)?.desc; };
    expect([press("완료"), press("완료"), press("완료")]).toEqual([true, false, undefined]);
    expect([press("name"), press("name"), press("name")]).toEqual([false, true, undefined]);
    expect(table.spec.rowSort).toBeUndefined();
  });

  it("한 기준은 rowSort 하나로 바꿔 적고, Shift 로 더하면 순서를 지켜 prioritySort 로 적는다", () => {
    const table = setup();
    table.source().toggleSort("total");
    table.source().toggleSort("완료");
    expect(table.spec.rowSort).toEqual({ valueKey: "amount_SUM", leafKey: "완료", column: done, direction: "desc" });
    table.source().toggleSort("name", { multi: true });
    expect(table.spec.rowSort).toBeUndefined();
    expect(table.spec.prioritySort).toEqual([{ valueKey: "amount_SUM", column: done, direction: "desc" }, { direction: "asc" }]);
    expect(table.source().getSort()).toEqual([{ id: "완료", desc: true }, { id: "name", desc: false }]);
    expect(table.source().getColumnSort("name")).toEqual({ desc: false, index: 1 });
    // 방향만 바꾸면 순서는 그대로다
    table.source().toggleSort("완료", { desc: false, multi: true });
    expect(table.source().getSort()).toEqual([{ id: "완료", desc: false }, { id: "name", desc: false }]);
    table.source().toggleSort("완료", { desc: true, multi: true });
    // 하나만 남아도 그 열을 계속 가리킨다
    table.source().clearSort("name");
    expect(table.source().getColumnSort("완료")?.desc).toBe(true);
    expect(table.source().getColumnSort("total")).toBeNull();
  });

  it("원본 경로를 모르는 열은 여러 기준으로 바꿀 때 행 합계로 바뀌지 않는다", () => {
    const patch = pivotSortPatch([{ valueKey: "amount_SUM", leafKey: "undefined", direction: "desc" }, { direction: "asc" }]);
    expect(patch.prioritySort).toEqual([{ direction: "asc" }]);
  });

  it("다중 정렬로 옮길 수 없는 기존 날짜 열은 Shift로 덮어쓰지 않고 일반 클릭으로 교체한다", () => {
    for (const column of [undefined, { day: "2026-01-01T00:00:00.000Z" }]) {
      const rowSort = { valueKey: "amount_SUM", direction: "desc" as const, leafKey: "저장된 날짜|undefined", column };
      let spec: PivotSpec = { ...base, rowSort };
      const source = pivotSortSource({ spec, targets, multi: true, write: entries => { spec = { ...spec, ...pivotSortPatch(entries) }; } });
      source.toggleSort("name", { multi: true });
      expect(spec.rowSort).toEqual(rowSort);
      expect(source.multi).toBe(false);
      source.toggleSort("name");
      expect(spec.rowSort).toEqual({ direction: "asc" });
    }
  });

  it("보이는 값을 금액에서 수량으로 바꾼 뒤에도 금액을 첫 정렬로 두고 수량을 추가한다", () => {
    const amount = { valueKey: "amount_SUM", direction: "desc" as const, column: done };
    let spec: PivotSpec = { ...base, values: [...base.values, { source: "quantity", agg: "sum" }], rowSort: { ...amount, leafKey: "완료" } };
    const quantity = { valueKey: "quantity_SUM", column: done };
    const source = pivotSortSource({ spec, targets: new Map([["수량", { ...quantity, leafKey: "완료" }]]),
      refs: new Map([["완료", done]]), multi: true, write: entries => { spec = { ...spec, ...pivotSortPatch(entries) }; } });
    source.toggleSort("수량", { multi: true });
    expect(spec.prioritySort).toEqual([amount, { ...quantity, direction: "desc" }]);
  });

  it("날짜 객체와 같은 ISO 문자열의 머리에는 정렬을 표시하거나 Shift로 넘기지 않는다", () => {
    const day = new Date("2026-01-01"), iso = day.toISOString(), column = { day: iso };
    const rowSort = { valueKey: "amount_SUM", direction: "desc" as const, leafKey: String(day), column };
    let spec: PivotSpec = { ...base, axes: [base.axes[0], [{ source: "day" }]], rowSort };
    const source = pivotSortSource({ spec, targets: new Map<string, PivotSortTarget>([["이름", {}],
      ["문자열", { valueKey: "amount_SUM", leafKey: iso, column }]]), refs: new Map([[iso, column]]), multi: true,
      write: entries => { spec = { ...spec, ...pivotSortPatch(entries) }; } });
    expect(source.getColumnSort("문자열")).toBeNull();
    source.toggleSort("이름", { multi: true });
    expect(spec.rowSort).toEqual(rowSort);
    source.toggleSort("문자열");
    expect(spec.rowSort).toEqual({ ...rowSort, leafKey: iso });
  });

  it("여러 기준을 끄면 Shift 도 한 기준으로 바꾼다", () => {
    const table = setup(false);
    table.source().toggleSort("total");
    table.source().toggleSort("name", { multi: true });
    expect(table.source().getSort()).toEqual([{ id: "name", desc: false }]);
  });
});
