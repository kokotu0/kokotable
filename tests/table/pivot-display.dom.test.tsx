import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { defineColumns, useKokoTable, usePagedPivot, usePivot, type PivotSpec } from "kokotable";
import { runClientPivot, sanitizePivotSpec } from "kokotable/engine";
import { pivotSpecKey, usePivotConfig, type PivotField } from "kokotable/renderers/core";

afterEach(cleanup);
const fields: PivotField[] = [
  { id: "item", type: "text", label: "품목", display: { customizable: true, attributes: value => ({ code: `P-${value}` }),
    options: [{ id: "code", label: "코드", template: "{code}" }] } },
  { id: "amount", type: "number", label: "매출액" },
];
const columns = defineColumns<{ item: string; amount: number }>([
  { key: "item", header: "품목", type: "text" }, { key: "amount", header: "매출액", type: "number" },
]);
const base: PivotSpec = { axes: [[{ source: "item" }], []], values: [{ source: "amount", agg: "sum" }] };
const code: PivotSpec = { ...base, axes: [[{ source: "item", display: { id: "code" } }], []] };
const rows = [{ item: "1", amount: 34000 }, { item: "2", amount: 62000 }];
const getRows = async () => ({ data: rows, meta: { total_count: 2 }, groups: null });
const response = {
  dimensions: [{ source: "item", label: "품목", values: rows.map(r => ({ raw: r.item, label: "동명", attributes: { code: `S-${r.item}` } })) }],
  values_meta: [{ source: "amount", label: "매출액" }], facts: rows.map(r => ({ dim_values: { item: r.item }, values: { "amount@@SUM": r.amount } })),
};

it("표시만 바꾸면 서버에 다시 묻지 않고 원래 셀과 합계를 보존한다", async () => {
  const requests: PivotSpec[] = [];
  const { result, rerender } = renderHook((spec: PivotSpec) => usePivot(useKokoTable({ columns, getRows }), spec, {
    fields, getPivot: async body => { requests.push(body.spec); return response; },
  }), { initialProps: code });
  await waitFor(() => expect(result.current.status).toBe("ready"));
  const before = result.current.result!;
  expect(before.rows.map(r => r.label)).toEqual(["S-1", "S-2"]);
  rerender(base);
  expect(result.current.result?.rows.map(r => r.label)).toEqual(["동명", "동명"]);
  expect(result.current.result?.rows[0]?.cells).toBe(before.rows[0]?.cells);
  expect(result.current.result?.grandTotal).toBe(before.grandTotal);
  rerender({ ...base, values: [{ ...base.values[0]!, format: { scale: 10000, decimals: 1, unit: "만원" } }] });
  expect(result.current.result?.formatValue?.("amount_SUM", 34000)).toBe("3.4만원");
  expect(result.current.result?.grandTotal).toBe(before.grandTotal);
  expect(requests.map(s => s.axes)).toEqual([base.axes]);
});

it("페이지 일부에만 상위 개수를 적용해 전체 결과인 것처럼 보여주지 않는다", async () => {
  const { result } = renderHook(() => usePivot(useKokoTable({ columns, getRows }), { ...code, topN: { valueKey: "amount_SUM", count: 1 } }, {
    fields, getPivot: async () => ({ ...response, total_row_groups: 20 }),
  }));
  await waitFor(() => expect(result.current.status).toBe("error"));
  expect(result.current.error?.message).toContain("usePagedPivot");
  expect(result.current.result).toBeUndefined();
});

it("표시만 바꾸면 그룹 페이지와 전체 내보내기 모두 새 표기를 사용한다", async () => {
  const full = runClientPivot(rows, base);
  const getPage = vi.fn(async ({ page }: { page: number }) => ({ result: { ...full, rows: [full.rows[page]!] }, groupCount: 2 }));
  const { result, rerender } = renderHook((spec: PivotSpec) => usePagedPivot({ key: "report", fields, spec, onSpecChange: vi.fn(), pageSize: 1,
    getPage, getAll: async () => ({ result: full, groupCount: 2 }),
  }), { initialProps: base });
  await waitFor(() => expect(result.current.pivot.status).toBe("ready"));
  act(() => result.current.setPage(1));
  await waitFor(() => expect(result.current.pivot.result?.rows[0]?.label).toBe("2"));
  rerender({ ...code, values: [{ ...base.values[0]!, format: { scale: 10000, unit: "만원", decimals: 1 } }] });
  expect(result.current.pivot.result?.formatValue?.("amount_SUM", 62000)).toBe("6.2만원");
  expect(result.current.page).toBe(1);
  expect(getPage).toHaveBeenCalledTimes(2);
  expect(result.current.pivot.result?.rows[0]?.label).toBe("P-2");
  const all = await result.current.pivot.paging?.fetchAll?.(new AbortController().signal);
  expect(all?.rows.map(r => r.label)).toEqual(["P-1", "P-2"]);
  expect(all?.grandTotal).toEqual({ amount_SUM: 96000 });
});

it("설정 변경과 프리셋 왕복에서 사용자 서식과 원 단위 배수를 잃지 않는다", () => {
  const change = vi.fn();
  const { result } = renderHook(() => usePivotConfig({ spec: base, fields, onChange: change }));
  result.current.setAxisDisplay("rows", 0, { id: "custom", template: "[{code}]" });
  const next: PivotSpec = change.mock.calls[0]![0];
  expect(pivotSpecKey(next)).not.toBe(pivotSpecKey(base));
  const scaled = { ...next, values: [{ ...base.values[0]!, format: { unit: "만원", scale: 10000 } }] };
  expect(pivotSpecKey(scaled)).not.toBe(pivotSpecKey(next));
  expect(sanitizePivotSpec(scaled)).toMatchObject(scaled);
});

it("금액을 수량이나 개수로 바꿀 때 만원 단위가 넘어가지 않는다", () => {
  const spec = { ...base, values: [{ ...base.values[0]!, format: { unit: "만원", scale: 10000 } }] };
  const change = vi.fn();
  const { result } = renderHook(() => usePivotConfig({ spec, fields: [...fields, { id: "quantity", label: "수량", type: "number" }], onChange: change }));
  result.current.setValueField(0, "quantity");
  result.current.setValueAgg(0, "count");
  expect(change.mock.calls.map(([next]) => next.values[0].format)).toEqual([undefined, undefined]);
});
