import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, renderHook, screen, waitFor, act } from "@testing-library/react";
import { usePagedPivot, type PagedPivotOptions, type PivotSpec } from "kokotable";
import { runClientPivot } from "kokotable/engine";
import { PivotView, type PivotDocument, type PivotOutputOptions } from "kokotable/table";

afterEach(cleanup);
const spec: PivotSpec = {
  axes: [[{ source: "team" }], [{ source: "item" }]],
  values: [{ source: "cost", agg: "avg" }, { source: "item", agg: "count_distinct" }],
  columnOrder: [{ item: "Y" }, { item: "X" }],
};
const all = runClientPivot([
  { team: "가", item: "X", cost: 10 },
  { team: "가", item: "Y", cost: 20 },
  { team: "나", item: "Y", cost: 90 },
], spec);
const getPage: PagedPivotOptions["getPage"] = async ({ page }) =>
  ({ result: { ...all, rows: [all.rows[page]!] }, groupCount: 2 });
const getAll = async () => ({ result: all, groupCount: 2 });

function App({ options, output }: { options: Partial<PagedPivotOptions>; output: PivotOutputOptions }) {
  const [active, set] = useState(spec);
  const { pivot, importSpec } = usePagedPivot({ key: "a", spec: active, pageSize: 1, getPage, onSpecChange: set, ...options });
  return <>
    <button onClick={() => importSpec({ ...spec, prioritySort: [{ direction: "asc" }] })}>가져오기</button>
    <PivotView pivot={pivot} spec={active} output={output} exportable fullscreen tableProps={{ showAllValues: true }} />
  </>;
}

/** 「내보내기」 메뉴에서 형식을 고른다 */
const exportAs = async (name: string) => {
  fireEvent.keyDown(await screen.findByRole("button", { name: "내보내기" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name }));
};

it("쪽을 바꿔도 평균과 고유 개수는 서버 값이고 파일과 인쇄는 두 그룹을 표시 순서로 받는다", async () => {
  const write = vi.fn((_doc: PivotDocument) => {});
  const fetch = vi.fn(getAll);
  render(<App options={{ getAll: fetch }} output={{ csv: write, xlsx: write, print: write }} />);
  // 일반 표와 같은 페이지 넘김 — 범위 · 전체 그룹 수 · 번호 · 크기
  expect(await screen.findByText("1–1 / 2개 그룹")).toBeTruthy();
  fireEvent.click(screen.getAllByRole("button", { name: "페이지로 이동 2" })[0]!);
  await screen.findByText("나");
  expect(screen.queryByText("가")).toBeNull();
  expect(screen.getAllByText("40").length).toBeGreaterThan(0);
  for (const [i, action] of ["CSV", "Excel", "인쇄"].entries()) {
    await exportAs(action);
    await waitFor(() => expect(write).toHaveBeenCalledTimes(i + 1));
    const { csv, rows } = write.mock.calls[i]![0];
    expect(csv).toContain("가");
    expect(csv).toContain("나");
    expect(rows[0]!.slice(1, 5)).toEqual(["Y", "Y", "X", "X"]);
    expect(rows.at(-1)!.slice(-2)).toEqual([40, 2]);
  }
  fireEvent.click(screen.getByText("가져오기"));
  await screen.findByText("가");
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("전체 조회가 없거나 일부 그룹만 오면 저장하지 않는다", async () => {
  const csv = vi.fn();
  const { rerender } = render(<App options={{}} output={{ csv }} />);
  await exportAs("CSV");
  await screen.findByText(/전체 결과 조회 함수/);
  rerender(<App options={{ getAll: async () => ({ result: { ...all, rows: [] }, groupCount: 2 }) }} output={{ csv }} />);
  await exportAs("CSV");
  await screen.findByText(/전체 그룹 수와 결과/);
  expect(csv).not.toHaveBeenCalled();
});

it("취소와 권한 변경은 대기 중인 저장을 막는다", async () => {
  const csv = vi.fn();
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  const options = { getAll: async () => { await pending; return getAll(); } };
  const { rerender } = render(<App options={options} output={{ csv }} />);
  await exportAs("CSV");
  fireEvent.click(screen.getByText("내보내기 취소"));
  await exportAs("CSV");
  rerender(<App options={{ ...options, can: action => action === "query" }} output={{ csv }} />);
  await act(async () => finish());
  expect(screen.queryByText("내보내기")).toBeNull();
  expect(screen.queryByText("전체 화면")).toBeNull();
  expect(csv).not.toHaveBeenCalled();
});

it("표시 순서는 조회하지 않고 조건은 첫 쪽 밖의 최고 그룹까지 서버에 맡긴다", async () => {
  const fetch = vi.fn<PagedPivotOptions["getPage"]>(async ({ page, spec }) => {
    const winner = spec.valueFilters?.[0]?.operator === "top_pct";
    const result = { ...all, rows: [all.rows[winner ? 1 : page]!] };
    return { result, groupCount: winner ? 1 : 2 };
  });
  const { result } = renderHook(() => {
    const [active, set] = useState(spec);
    return usePagedPivot({ spec: active, onSpecChange: set, key: "주문", pageSize: 1, getPage: fetch,
      can: (_, next) => !next.prioritySort });
  });
  await waitFor(() => expect(result.current.groupCount).toBe(2));
  expect(result.current.pivot.result?.rows[0]?.label).toBe("가");
  act(() => result.current.setPage(1));
  await waitFor(() => expect(result.current.pivot.result?.rows[0]?.label).toBe("나"));
  act(() => { result.current.importSpec({ ...spec, columnOrder: [{ item: "X" }] }); });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(result.current.page).toBe(1);
  expect(result.current.importSpec({ ...spec, prioritySort: [{ direction: "asc" }] })).toBe(false);
  act(() => { result.current.importSpec({ ...spec, valueFilters: [{ valueKey: "cost_AVG", operator: "top_pct", value: 10 }] }); });
  await waitFor(() => expect(result.current.groupCount).toBe(1));
  expect(result.current.page).toBe(0);
  expect(result.current.pivot.result?.rows[0]?.label).toBe("나");
  expect(result.current.pivot.result?.grandTotal).toEqual(all.grandTotal);
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("갈래를 들어간 뒤 보일 깊이를 줄이면 상위 축으로 돌아간다", () => {
  const onSpecChange = vi.fn();
  const { result } = renderHook(() => usePagedPivot({
    spec: { ...spec, axes: [[{ source: "team" }, { source: "item" }], []], path: { rows: ["가"] } },
    key: "주문", pageSize: 1, onSpecChange, getPage, can: (_, next) => !next.path?.rows?.length,
  }));
  result.current.pivot.setDepth({ rows: 1 });
  expect(onSpecChange.mock.calls[0]![0].path.rows).toEqual([]);
});

it("페이지 크기는 처음 값에서 시작해 사용자가 바꾸고, 다음 페이지를 받는 동안 앞 페이지와 넘김을 그대로 둔다", async () => {
  const sizes: Array<[number, number]> = [];
  let release = () => {};
  const { result, rerender } = renderHook(({ pageSize }: { pageSize: number }) => usePagedPivot({
    spec, onSpecChange: () => {}, key: "주문", pageSize,
    getPage: async ({ page, pageSize }) => {
      sizes.push([page, pageSize]);
      if (page) await new Promise<void>(resolve => { release = resolve; });
      return { result: { ...all, rows: all.rows.slice(page * pageSize, (page + 1) * pageSize) }, groupCount: 2 };
    },
  }), { initialProps: { pageSize: 1 } });
  await waitFor(() => expect(result.current.pivot.status).toBe("ready"));
  act(() => result.current.setPage(1));
  expect(result.current.pivot.status).toBe("refreshing");
  expect(result.current.pivot.retainedSpec?.values).toEqual(spec.values);
  expect(result.current.pivot.cellFilter("가", null)).toBeNull();
  expect(result.current.pivot.paging!.can("copy")).toBe(false);
  expect(result.current.pivot.result?.rows[0]?.label).toBe("가");
  expect(result.current.pageCount).toBe(2);
  await act(async () => release());
  expect(result.current.pivot.retainedSpec).toBeUndefined();
  expect(result.current.pivot.paging!.can("copy")).toBe(true);
  expect(result.current.pivot.result?.rows[0]?.label).toBe("나");
  act(() => result.current.pivot.paging!.setPageSize(2));
  await waitFor(() => expect(result.current.pivot.result?.rows).toHaveLength(2));
  expect([result.current.page, result.current.pageSize, result.current.pageCount]).toEqual([0, 2, 1]);
  rerender({ pageSize: 5 });
  await waitFor(() => expect(sizes.at(-1)).toEqual([0, 5]));
});

it("결과 조건으로 다시 조회할 때 이전 페이지는 읽기만 허용하고 권한이 바뀌면 숨긴다", async () => {
  const fetch = vi.fn().mockResolvedValueOnce({ result: all, groupCount: 2 }).mockReturnValue(new Promise<never>(() => {}));
  const { result, rerender } = renderHook(({ key, active }) => usePagedPivot({ key, spec: active, getPage: fetch, onSpecChange: vi.fn() }),
    { initialProps: { key: "자료", active: spec } });
  await waitFor(() => expect(result.current.pivot.status).toBe("ready"));
  const first = result.current.pivot.result;
  const next: PivotSpec = { ...spec, topN: { valueKey: "cost_AVG", count: 1 } };
  rerender({ key: "자료", active: next });
  expect(result.current.pivot.result).toBe(first);
  expect(result.current.pivot.retainedSpec?.topN).toBeUndefined();
  expect(result.current.pivot.spec?.topN).toEqual(next.topN);
  expect(result.current.pivot.paging!.can("copy")).toBe(false);
  rerender({ key: "다른 권한", active: next });
  expect(result.current.pivot.result).toBeUndefined();
});

it("쪽 조회에서 실패한 깊이는 마지막으로 성공한 위치만 복구한다", async () => {
  const initial: PivotSpec = { ...spec, axes: [[{ source: "team" }, { source: "item" }], []], depth: { rows: 1 } };
  const fetch = vi.fn().mockResolvedValueOnce({ result: all, groupCount: 2 }).mockRejectedValueOnce(new Error("소계 한도"))
    .mockResolvedValueOnce({ result: all, groupCount: 2 });
  const { result } = renderHook(() => {
    const [active, set] = useState(initial);
    return usePagedPivot({ key: "주문", spec: active, onSpecChange: set, getPage: fetch });
  });
  await waitFor(() => expect(result.current.pivot.status).toBe("ready"));
  act(() => result.current.pivot.setDepth({ rows: 2 }));
  await waitFor(() => expect(result.current.pivot.status).toBe("error"));
  expect(result.current.pivot.result).toBeUndefined();
  act(() => { result.current.pivot.restorePosition!(); });
  await waitFor(() => expect(result.current.pivot.status).toBe("ready"));
  expect(result.current.activeSpec.depth?.rows).toBe(1);
  expect(result.current.pivot.restorePosition).toBeUndefined();
});

it("쪽과 크기 변경이 실패해도 표시 범위와 재시도 좌표를 구분한다", async () => {
  const data = Array.from({ length: 60 }, (_, i) => ({ team: `팀${String(i + 1).padStart(2, "0")}`, item: "X", cost: i }));
  const full = runClientPivot(data, spec);
  let fail = true;
  const fetch = vi.fn<PagedPivotOptions["getPage"]>(async ({ page, pageSize }) => {
    if (fail && (page || pageSize !== 20)) throw new Error(`실패 ${page}/${pageSize}`);
    return { result: { ...full, rows: full.rows.slice(page * pageSize, (page + 1) * pageSize) }, groupCount: 60 };
  });
  function Report() {
    const state = usePagedPivot({ key: "주문", spec, onSpecChange: vi.fn(), pageSize: 20, getPage: fetch });
    return <><span>{`표시 ${state.page}/${state.pageSize}/${state.pageCount}`}</span>
      <button onClick={() => state.setPageSize(50)}>50개씩</button><PivotView pivot={state.pivot} /></>;
  }
  render(<Report />);
  const first = async () => {
    expect(await screen.findByText("1–20 / 60개 그룹")).toBeTruthy();
    expect(screen.getByText("표시 0/20/3")).toBeTruthy();
    expect(screen.getByText("팀01")).toBeTruthy();
    expect(screen.queryByText("팀21")).toBeNull();
  };
  await first();
  fireEvent.click(screen.getAllByRole("button", { name: "페이지로 이동 2" })[0]!);
  await screen.findByText(/실패 1\/20/);
  await first();
  fireEvent.click(screen.getByText("50개씩"));
  await screen.findByText(/실패 0\/50/);
  await first();
  fail = false;
  fireEvent.click(screen.getByText("다시 시도"));
  await screen.findByText("1–50 / 60개 그룹");
  expect(screen.getByText("표시 0/50/2")).toBeTruthy();
  expect(screen.getByText("팀50")).toBeTruthy();
  expect(fetch.mock.calls.map(([r]) => [r.page, r.pageSize])).toEqual([[0, 20], [1, 20], [0, 50], [0, 50]]);
});

it("실패한 깊이에서 조건을 고친 뒤에도 같은 축의 복구 위치를 유지한다", async () => {
  const initial: PivotSpec = { ...spec, axes: [[{ source: "team" }, { source: "item" }], []], depth: { rows: 1 } };
  const fetch: PagedPivotOptions["getPage"] = async ({ spec }) => {
    if (spec.depth?.rows === 2) throw new Error("소계 한도");
    return { result: all, groupCount: 2 };
  };
  const { result, rerender } = renderHook(({ key }) => {
    const [active, set] = useState(initial);
    return usePagedPivot({ key, spec: active, onSpecChange: set, getPage: fetch });
  }, { initialProps: { key: "주문" } });
  await waitFor(() => expect(result.current.pivot.status).toBe("ready"));
  const failed = async () => { await waitFor(() => expect(result.current.pivot.status).toBe("error")); };
  act(() => result.current.pivot.setDepth({ rows: 2 }));
  await failed();
  const topN = { valueKey: "cost_AVG", count: 1 };
  for (const condition of [topN, undefined, topN]) {
    act(() => { result.current.pivot.setSpec!({ ...result.current.activeSpec, topN: condition }); });
    await failed();
    expect(result.current.pivot.restorePosition).toBeTypeOf("function");
  }
  act(() => { result.current.pivot.restorePosition!(); });
  await waitFor(() => expect(result.current.pivot.status).toBe("ready"));
  expect(result.current.activeSpec.topN).toEqual(topN);
  expect(result.current.activeSpec.depth?.rows).toBe(1);
  act(() => result.current.pivot.setDepth({ rows: 2 }));
  await failed();
  rerender({ key: "다른 권한" });
  await failed();
  expect(result.current.pivot.restorePosition).toBeUndefined();
});
