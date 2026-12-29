import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { defineColumns, useKokoTable, usePagedPivot, usePivot, type PivotSpec } from "kokotable";
import { PivotChart, PivotTable, PivotView } from "kokotable/table";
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

const sales = [{ item: "2025-01-01", amount: 40 }, { item: "2025-02-01", amount: 60 }];
const monthly: PivotSpec = {
  axes: [[{ source: "item", transform: "year_month" }], []],
  values: [{ source: "amount", agg: "sum", format: { unit: "원" } }],
  compare: { period: "month", mode: "pct" },
};

it("월별 증감률을 연도까지 접으면 금액으로, 다시 펼치면 증감률로 표시한다", () => {
  const { result } = renderHook(() => usePivot(useKokoTable({ columns, rows: sales }), monthly));
  const february = () => {
    const pivot = result.current.result!;
    const amount = pivot.rows[0]!.children![1]!.total.amount_SUM;
    expect(pivot.formatValue?.("amount_SUM", amount, "ko-KR")).toBe("50%");
  };
  february();
  act(() => result.current.setDepth({ rows: 1 }));
  const annual = result.current.result!;
  expect(annual.rows[0]!.total.amount_SUM).toBe(100);
  expect(annual.formatValue?.("amount_SUM", annual.rows[0]!.total.amount_SUM, "ko-KR")).toBe("100원");
  act(() => result.current.setDepth({ rows: 2 }));
  february();
});

it("월별 증감률을 접은 페이지와 전체 내보내기 모두 연도 금액을 표시한다", async () => {
  const getPage = async ({ spec }: { spec: PivotSpec }) => ({ result: runClientPivot(sales, spec), groupCount: 1 });
  const { result } = renderHook(() => usePagedPivot({ key: "year", spec: { ...monthly, depth: { rows: 1 } },
    onSpecChange: vi.fn(), getPage, getAll: getPage,
  }));
  await waitFor(() => expect(result.current.pivot.status).toBe("ready"));
  const all = await result.current.pivot.paging!.fetchAll!(new AbortController().signal);
  for (const pivot of [result.current.pivot.result!, all]) {
    expect(pivot.grandTotal.amount_SUM).toBe(100);
    expect(pivot.formatValue?.("amount_SUM", pivot.grandTotal.amount_SUM, "ko-KR")).toBe("100원");
  }
});

it("같은 별칭의 개수를 기다리거나 조회에 실패해도 앞 매출 합계는 금액으로 남는다", async () => {
  const sum: PivotSpec = { ...code, values: [{ source: "amount", agg: "sum", alias: "metric", format: { scale: 10000, unit: "만원" } }] };
  const count: PivotSpec = { ...base, values: [{ source: "amount", agg: "count", alias: "metric", format: { unit: "건" } }] };
  let fail!: (reason: Error) => void;
  const pending = new Promise<never>((_, reject) => { fail = reject; });
  const getPivot = vi.fn().mockResolvedValueOnce(response).mockReturnValueOnce(pending).mockResolvedValueOnce({
    ...response, facts: rows.map(r => ({ dim_values: { item: r.item }, values: { "amount@@COUNT": 1 } })),
  });
  const { result, rerender } = renderHook((spec: PivotSpec) => usePivot(useKokoTable({ columns, getRows }), spec, { fields, getPivot }), { initialProps: sum });
  await waitFor(() => expect(result.current.status).toBe("ready"));
  const expectSales = () => {
    const pivot = result.current.result!;
    expect(pivot.grandTotal.metric).toBe(96000);
    expect(pivot.formatValue?.("metric", pivot.grandTotal.metric, "ko-KR")).toBe("9.6만원");
    expect(pivot.rows[0]!.label).toBe("S-1");
  };
  expectSales();
  rerender(count);
  await waitFor(() => expect(getPivot).toHaveBeenCalledTimes(2));
  expect(result.current.status).toBe("refreshing");
  expectSales();
  fail(new Error("조회 실패"));
  await waitFor(() => expect(result.current.status).toBe("error"));
  expectSales();
  act(() => result.current.refetch());
  await waitFor(() => expect(result.current.status).toBe("ready"));
  const pivot = result.current.result!;
  expect(pivot.formatValue?.("metric", pivot.grandTotal.metric, "ko-KR")).toBe("2건");
  expect(pivot.rows[0]!.label).toBe("동명");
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

it("비교할 연도를 지나 상품으로 들어가면 일반·페이지·전체 내보내기 모두 금액을 표시한다", async () => {
  const spec: PivotSpec = { ...monthly, axes: [[{ source: "item", transform: "year" }, { source: "product" }], []],
    compare: { period: "year", mode: "pct" }, path: { rows: [2025] } };
  const items = sales.map(row => ({ ...row, product: "선반" }));
  const getPage = async ({ spec }: { spec: PivotSpec }) => JSON.parse(JSON.stringify({ result: runClientPivot(items, spec), groupCount: 1 }));
  const { result } = renderHook(() => ({
    local: usePivot(useKokoTable({ columns, rows: items }), spec),
    paged: usePagedPivot({ key: "year-path", spec, onSpecChange: vi.fn(), getPage, getAll: getPage }).pivot,
  }));
  await waitFor(() => expect(result.current.paged.status).toBe("ready"));
  const all = await result.current.paged.paging!.fetchAll!(new AbortController().signal);
  for (const pivot of [runClientPivot(items, spec), result.current.local.result!, result.current.paged.result!, all]) {
    expect(pivot.rows[0]!.total.amount_SUM).toBe(100);
    expect(pivot.formatValue?.("amount_SUM", 100, "ko-KR")).toBe("100원");
  }
});

it("같은 별칭을 재사용하는 중에는 이전 합계의 제목을 유지하고 CSV를 내보내지 않는다", async () => {
  const sum: PivotSpec = { ...base, values: [{ source: "amount", agg: "sum", alias: "metric", format: { scale: 10000, unit: "만원" } }] };
  const count: PivotSpec = { ...base, values: [{ source: "amount", agg: "count", alias: "metric", format: { unit: "건" } }] };
  let fail!: (reason: Error) => void;
  const pending = new Promise<never>((_, reject) => { fail = reject; });
  const getPivot = vi.fn().mockResolvedValueOnce(response).mockReturnValueOnce(pending);
  const onSpecChange = vi.fn();
  function Report({ spec }: { spec: PivotSpec }) {
    const table = useKokoTable({ columns, getRows });
    const pivot = usePivot(table, spec, { fields, getPivot });
    return <PivotView table={table} fields={fields} spec={spec} pivot={pivot} exportable resultConditions tableProps={{ spec, onSpecChange, sortable: true, columnDrag: true }} />;
  }
  const view = render(<Report spec={sum} />);
  await screen.findByRole("button", { name: "CSV 내보내기" });
  view.rerender(<Report spec={{ ...count, topN: { valueKey: "metric", count: 1 } }} />);
  await waitFor(() => expect(getPivot).toHaveBeenCalledTimes(2));
  const previous = () => {
    expect(screen.getByRole("heading", { name: "매출액 합계" })).toBeTruthy();
    expect(screen.getByText("9.6만원")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "CSV 내보내기" })).toBeNull();
    expect(screen.getByRole("button", { name: /상위 1개 빼기$/ })).toBeTruthy();
    const table = view.container.querySelector("table")!;
    expect(table.closest("[inert]")).toBeTruthy();
    expect(table.querySelector(".koko-header-sort, [draggable=true]")).toBeNull();
    fireEvent.click(table.querySelector("th")!);
    expect(onSpecChange).not.toHaveBeenCalled();
  };
  previous();
  fail(new Error("조회 실패"));
  await screen.findByRole("alert");
  previous();
  fireEvent.click(screen.getByRole("button", { name: /상위 1개 빼기$/ }));
  expect(onSpecChange).toHaveBeenCalledWith(count);
});

it("원본 조건만 바뀌어도 앞 결과의 CSV · 복사를 막고 새 조건으로 조회한다", async () => {
  let fail!: (reason: Error) => void;
  const pending = new Promise<never>((_, reject) => { fail = reject; });
  const getPivot = vi.fn().mockResolvedValueOnce(response).mockReturnValueOnce(pending);
  function Report() {
    const table = useKokoTable({ columns, getRows });
    const pivot = usePivot(table, base, { fields, getPivot });
    return <><button onClick={() => { table.filters.set("item", "2", "equals"); table.apply(); }}>품목 변경</button>
      <PivotView table={table} fields={fields} pivot={pivot} exportable /></>;
  }
  const view = render(<Report />);
  await screen.findByRole("button", { name: "CSV 내보내기" });
  fireEvent.click(screen.getByRole("button", { name: "품목 변경" }));
  await waitFor(() => expect(getPivot).toHaveBeenCalledTimes(2));
  const locked = () => {
    expect(view.container.querySelector("table")?.closest("[inert]")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /CSV 내보내기|셀 선택/ })).toBeNull();
  };
  locked();
  fail(new Error("조회 실패"));
  await screen.findByRole("alert");
  locked();
});

it("새 축을 기다리는 동안 앞 표의 축과 깊이는 유지하고 편집 대상만 바꾼다", async () => {
  const getPivot = vi.fn().mockResolvedValueOnce(response).mockReturnValueOnce(new Promise<never>(() => {}));
  const { result, rerender } = renderHook((spec: PivotSpec) => usePivot(useKokoTable({ columns, getRows }), spec, { fields, getPivot }), { initialProps: base });
  await waitFor(() => expect(result.current.status).toBe("ready"));
  const first = result.current.levels;
  rerender({ ...base, axes: [[{ source: "region" }, { source: "category" }], []] });
  await waitFor(() => expect(getPivot).toHaveBeenCalledTimes(2));
  expect(result.current.levels).toEqual(first);
  expect(result.current.depth.rows).toBe(1);
  expect(result.current.requestedPosition?.depth?.rows).toBe(2);
  expect(result.current.spec?.axes[0][0]?.source).toBe("region");
});

it.each(["깊이", "갈래"])("단독 표에서 %s 조회가 실패하면 이전에 조회한 위치로 복구한다", async kind => {
  const spec: PivotSpec = { ...base, axes: [[{ source: "item" }, { source: "amount" }], []], depth: { rows: 1 } };
  const getPivot = vi.fn(async ({ spec }: { spec: PivotSpec }) => {
    if (spec.axes[0].length === 2) throw new Error("소계 한도");
    return response;
  });
  function Report() {
    const pivot = usePivot(useKokoTable({ columns, getRows }), spec, { fields, getPivot });
    return <><button onClick={() => kind === "깊이" ? pivot.setDepth({ rows: 2 })
      : pivot.setPath("rows", [{ value: "1", label: "동명" }])}>이동</button><PivotTable pivot={pivot} /></>;
  }
  const view = render(<Report />);
  await screen.findByText("96,000");
  fireEvent.click(screen.getByText("이동"));
  const restore = await screen.findByRole("button", { name: "이전 조회 위치로 복구" });
  expect(restore.closest("[inert]")).toBeNull();
  expect(view.container.querySelector("table")?.closest("[inert]")).toBeTruthy();
  fireEvent.click(restore);
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  await waitFor(() => expect(view.container.querySelector("table")!.closest("[inert]")).toBeNull());
  expect(screen.getByText("96,000")).toBeTruthy();
  expect(getPivot.mock.calls.filter(([body]) => body.spec.axes[0].length === 2)).toHaveLength(1);
});

it.each([false, true])("원본 조회 중 편집한 조건은 같은 위치의 응답 뒤에도 적용된다 (행 갈래: %s)", async drilled => {
  const spec: PivotSpec = drilled ? { ...base, axes: [[{ source: "item" }, { source: "amount" }], []], path: { rows: ["1"] } } : base;
  const data = drilled ? { ...response, dimensions: [...response.dimensions, { source: "amount", label: "매출액", values: [{ raw: 34000, label: "34000" }] }],
    facts: [{ dim_values: { item: "1", amount: 34000 }, values: { "amount@@SUM": 34000 } }] } : response;
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const getPivot = vi.fn().mockResolvedValueOnce(data).mockImplementationOnce(async () => { await pending; return data; });
  const onSpecChange = vi.fn();
  function Report() {
    const table = useKokoTable({ columns, getRows });
    const pivot = usePivot(table, spec, { fields, getPivot, onSpecChange });
    return <><button onClick={() => { table.filters.set("item", "1", "equals"); table.apply(); }}>원본 변경</button>
      <PivotView table={table} fields={fields} pivot={pivot} exportable resultConditions /></>;
  }
  render(<Report />);
  await screen.findByRole("button", { name: "CSV 내보내기" });
  fireEvent.click(screen.getByText("원본 변경"));
  await waitFor(() => expect(getPivot).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByRole("button", { name: "조건 추가" }));
  await act(async () => release());
  await screen.findByRole("button", { name: "CSV 내보내기" });
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  expect(onSpecChange).toHaveBeenCalledTimes(1);
  expect(onSpecChange.mock.calls[0]![0].path).toEqual(spec.path);
});

it("다음 페이지를 기다리는 가공 히트맵은 이전 셀과 정렬 콜백을 차단한다", async () => {
  const spec: PivotSpec = { ...base, axes: [[{ source: "item" }], [{ source: "amount" }]] };
  const all = runClientPivot(rows, spec);
  const onSpecChange = vi.fn(), onCellClick = vi.fn();
  const getPage = vi.fn().mockResolvedValueOnce({ result: { ...all, rows: [all.rows[0]] }, groupCount: 2 })
    .mockReturnValueOnce(new Promise<never>(() => {}));
  function Report() {
    const { pivot, setPage } = usePagedPivot({ key: "heatmap", spec, pageSize: 1, onSpecChange, getPage });
    return <><button onClick={() => setPage(1)}>다음 쪽</button>
      <PivotChart pivot={pivot} mark="heatmap" heatmapProps={{ onSpecChange, spec, onCellClick, formatValue: value => `$${(Number(value) / 100).toFixed(2)}` }} /></>;
  }
  const view = render(<Report />);
  await screen.findByRole("table");
  expect(screen.getByText("$340.00")).toBeTruthy();
  fireEvent.click(screen.getByText("다음 쪽"));
  await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2));
  const table = view.container.querySelector("table")!;
  expect(table.closest("[inert]")).toBeTruthy();
  expect(screen.getByText("$340.00")).toBeTruthy();
  fireEvent.click(table.querySelector("td")!);
  fireEvent.click(table.querySelector("th")!);
  expect(onSpecChange).not.toHaveBeenCalled();
  expect(onCellClick).not.toHaveBeenCalled();
});
