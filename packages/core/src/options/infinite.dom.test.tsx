/** 무한 스크롤(`infinite: true`) — 두 모드가 같은 뜻인지, 이어 받는 사이 자료가 바뀌어도 행이 겹치거나 빠지지 않는지 */
import { describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { defineColumns } from "../columns/defineColumns";
import type { TableRequest } from "../contract";
import { runClientQuery } from "../client/runClientQuery";
import { useKokoTable } from "./useKokoTable";
import type { GetRows, KokoTableOptions } from "./types";

type Item = { id: number; name: string; kind: string };
const columns = defineColumns<Item>([
  { type: "number", key: "id", header: "번호" },
  { type: "text", key: "name", header: "이름" },
  { type: "text", key: "kind", header: "종류", group: true },
]);
const make = (count: number, from = 1): Item[] =>
  Array.from({ length: count }, (_, i) => ({ id: from + i, name: `행 ${from + i}`, kind: (from + i) % 2 ? "홀" : "짝" }));
const ids = (rows: readonly Item[]) => rows.map((row) => row.id);

/** 자료를 바꿀 수 있는 가짜 서버 */
function server(rows: Item[], { total = true }: { total?: boolean } = {}) {
  const state = { rows, log: [] as TableRequest[], fail: false };
  const getRows: GetRows<Item> = async (request) => {
    state.log.push(request);
    await Promise.resolve();
    if (state.fail) throw new Error("끊김");
    if (request.grouping?.length) return { groups: [{ key: "kind", value: "홀", count: 1 }], total: 1 };
    const result = runClientQuery(state.rows, columns, request);
    return total ? { rows: result.rows, total: result.total } : { rows: result.rows };
  };
  const pages = () => state.log.map((request) => request.pagination?.pageIndex);
  return { state, getRows, pages };
}

const base = { columns, infinite: true, initial: { pageSize: 10 } } satisfies Partial<KokoTableOptions<Item>>;
const ready = (result: { current: { status: string; more?: { loading: boolean } } }) =>
  waitFor(() => { expect(result.current.status).toBe("ready"); expect(result.current.more?.loading).toBe(false); });

describe.each(["client", "server"] as const)("무한 스크롤 — %s", (mode) => {
  const source = (rows: Item[]) => (mode === "client" ? { rows } : { getRows: server(rows).getRows });

  it("load() 마다 쪽 크기만큼 이어지고 끝에서 멈춘다", async () => {
    const options = { ...base, ...source(make(25)) } as KokoTableOptions<Item>;
    const { result } = renderHook(() => useKokoTable(options));
    await ready(result);
    expect(ids(result.current.rows)).toEqual(ids(make(10)));
    expect(result.current.more).toMatchObject({ loaded: 10, hasMore: true, totalKnown: true, error: undefined });
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(20));
    await ready(result);
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(25));
    await ready(result);
    expect(ids(result.current.rows)).toEqual(ids(make(25)));
    expect(result.current.more!.hasMore).toBe(false);
    expect(result.current.total).toBe(25);
    act(() => result.current.more!.load());
    expect(result.current.rows).toHaveLength(25);
  });

  it("조건이 바뀌면 처음부터, 앞 조건으로 돌아와도 처음부터다", async () => {
    const options = { ...base, ...source(make(40)), apply: "instant" } as KokoTableOptions<Item>;
    const { result } = renderHook(() => useKokoTable(options));
    await ready(result);
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(20));
    const before = result.current.more!.key;
    act(() => result.current.sort.set("-id"));
    await waitFor(() => expect(result.current.rows[0]!.id).toBe(40));
    await ready(result);
    expect(result.current.rows).toHaveLength(10);
    expect(result.current.more!.key).not.toBe(before);
    act(() => result.current.sort.set([]));
    await waitFor(() => expect(result.current.rows[0]!.id).toBe(1));
    await ready(result);
    expect(result.current.rows).toHaveLength(10);
    // 돌아온 뒤에도 이어 받을 수 있다
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(20));
  });

  it("쪽 번호는 받지 않고, 묶으면 쪽 나누기로 돌아간다. 이어 받아도 선택은 남는다", async () => {
    const options = {
      ...base, ...source(make(30)), select: true, features: { group: true }, initial: { pageSize: 10, page: 2 },
    } as KokoTableOptions<Item>;
    const { result } = renderHook(() => useKokoTable(options));
    await ready(result);
    expect(result.current.page.index).toBe(0);
    expect(result.current.rows[0]!.id).toBe(1);
    act(() => result.current.page.set({ index: 2 }));
    expect(result.current.page.index).toBe(0);
    act(() => result.current.selection.set(["3"]));
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(20));
    expect(result.current.selection.ids).toEqual(["3"]);
    act(() => result.current.group.set(["kind"]));
    await waitFor(() => expect(result.current.more).toBeUndefined());
  });

  it("features.page 를 꺼도 전체를 한 번에 받지 않는다", async () => {
    const options = { ...base, ...source(make(30)), features: { page: false } } as KokoTableOptions<Item>;
    const { result } = renderHook(() => useKokoTable(options));
    await ready(result);
    expect(result.current.rows).toHaveLength(10);
    expect(result.current.more!.hasMore).toBe(true);
  });
});

describe("무한 스크롤 — 서버에서 자료가 바뀔 때", () => {
  async function opened(fake: ReturnType<typeof server>, pages: number) {
    const hook = renderHook(() => useKokoTable<Item>({ ...base, getRows: fake.getRows }));
    await ready(hook.result);
    for (let i = 1; i < pages; i++) {
      act(() => hook.result.current.more!.load());
      await waitFor(() => expect(hook.result.current.more!.loaded).toBeGreaterThan(i * 10));
      await ready(hook.result);
    }
    return hook.result;
  }

  it("요청은 쪽 나누기와 같고 pageIndex 만 는다. 두 번 불러도 한 번만 나간다", async () => {
    const fake = server(make(40));
    const result = await opened(fake, 1);
    act(() => { result.current.more!.load(); result.current.more!.load(); });
    await waitFor(() => expect(result.current.rows).toHaveLength(20));
    expect(fake.pages()).toEqual([0, 1]);
    const [first, second] = fake.state.log;
    expect({ ...second, pagination: undefined }).toEqual({ ...first, pagination: undefined });
  });

  it("위에 행이 끼면 겹쳐 온 행을 뺀다", async () => {
    const fake = server(make(40));
    const result = await opened(fake, 1);
    fake.state.rows = [{ id: 100, name: "새 행", kind: "짝" }, ...fake.state.rows];
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(19));
    expect(ids(result.current.rows)).toEqual(ids(make(19)));
    expect(result.current.total).toBe(41);
  });

  it("받은 행이 지워져 전체가 줄면 받은 곳까지 다시 받아 빠진 행이 없다", async () => {
    const fake = server(make(40));
    const result = await opened(fake, 2);
    fake.state.rows = fake.state.rows.filter((row) => row.id > 3);
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(30));
    await ready(result);
    expect(ids(result.current.rows)).toEqual(ids(make(30, 4)));
    expect(result.current.total).toBe(37);
    // 다시 받은 뒤에도 끝까지 이어진다
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(37));
    await ready(result);
    expect(result.current.more!.hasMore).toBe(false);
  });

  it("refetch() 는 받은 곳까지 다시 받고, 그동안 앞 행을 둔다", async () => {
    const fake = server(make(40));
    const result = await opened(fake, 3);
    fake.state.rows = fake.state.rows.map((row) => ({ ...row, name: "고침" }));
    fake.state.log.length = 0;
    const seen: number[] = [];
    act(() => result.current.refetch());
    await waitFor(() => { seen.push(result.current.rows.length); expect(result.current.rows[29]!.name).toBe("고침"); });
    await ready(result);
    expect(Math.min(...seen)).toBe(30);
    expect(fake.pages()).toEqual([0, 1, 2]);
    expect(result.current.rows.every((row) => row.name === "고침")).toBe(true);
  });

  /** 첫 쪽만 새로 온 순간을 붙잡는 서버 — 뒤쪽 요청은 `release()` 나 `break()` 까지 기다린다 */
  function held() {
    const state = { version: "옛", hold: false, waiting: [] as Array<{ ok: () => void; no: (e: Error) => void }> };
    const getRows = (async ({ pagination }: TableRequest) => {
      const { pageIndex, pageSize } = pagination!;
      const rows = make(40).slice(pageIndex * pageSize, (pageIndex + 1) * pageSize).map((row) => ({ ...row, name: state.version }));
      if (state.hold && pageIndex > 0) await new Promise<void>((ok, no) => { state.waiting.push({ ok, no }); });
      return { rows, total: 40 };
    }) as GetRows<Item>;
    return { state, getRows };
  }
  async function heldAt20() {
    const { state, getRows } = held();
    const { result } = renderHook(() => useKokoTable({ ...base, getRows } as KokoTableOptions<Item>));
    await ready(result);
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(20));
    await ready(result);
    state.version = "새";
    state.hold = true;
    act(() => { result.current.refetch(); });
    await waitFor(() => expect(state.waiting).toHaveLength(1));
    return { state, result, names: () => [...new Set(result.current.rows.map((row) => row.name))] };
  }

  it("다시 받는 동안 새 첫 쪽과 옛 뒤쪽을 섞지 않고, 다 받으면 한 번에 바꾼다", async () => {
    const { state, result, names } = await heldAt20();
    expect(names()).toEqual(["옛"]);
    expect(result.current.rows).toHaveLength(20);
    expect(result.current.more!.loading).toBe(true);
    await act(async () => { state.waiting[0]!.ok(); });
    await ready(result);
    expect(names()).toEqual(["새"]);
    expect(result.current.rows).toHaveLength(20);
  });

  it("다시 받다가 뒤쪽에서 막혀도 앞 행을 통째로 두고, load() 가 처음부터 다시 잇는다", async () => {
    const { state, result, names } = await heldAt20();
    await act(async () => { state.waiting[0]!.no(new Error("끊김")); });
    await waitFor(() => expect(result.current.more!.error?.message).toBe("끊김"));
    expect(names()).toEqual(["옛"]);
    expect(result.current.rows).toHaveLength(20);
    state.hold = false;
    act(() => result.current.more!.load());
    await waitFor(() => expect(names()).toEqual(["새"]));
    await ready(result);
    expect(result.current.more!.error).toBeUndefined();
    expect(ids(result.current.rows)).toEqual(ids(make(20)));
  });

  it.each([["id 가 있는 행", true], ["id 가 없는 행", false]] as const)("건수를 모르고 같은 쪽만 오면 멈춘다 — %s", async (_, withId) => {
    let calls = 0;
    const page = make(10).map(({ id, ...rest }) => (withId ? { id, ...rest } : rest));
    const getRows = (async () => { calls += 1; return { rows: page.map((row) => ({ ...row })) }; }) as unknown as GetRows<Item>;
    const { result } = renderHook(() => useKokoTable({ ...base, getRows } as KokoTableOptions<Item>));
    await ready(result);
    for (let i = 0; i < 10; i++) {
      await act(async () => { result.current.more!.load(); });
      await ready(result);
    }
    expect(result.current.more!.hasMore).toBe(false);
    expect(calls).toBe(4);
    if (withId) expect(result.current.rows).toHaveLength(10);
  });

  it("건수를 모를 때 한 쪽이 통째로 겹쳐 와도 뒤의 행까지 이어 받는다", async () => {
    const fake = server(make(35), { total: false });
    const result = await opened(fake, 1);
    fake.state.rows = [...make(10, 101), ...fake.state.rows];
    for (let i = 0; i < 6; i++) {
      await act(async () => { result.current.more!.load(); });
      await ready(result);
    }
    expect(ids(result.current.rows)).toEqual(ids(make(35)));
    expect(result.current.more!.hasMore).toBe(false);
  });

  it("다음 행을 못 받으면 받은 행을 두고, load() 로 다시 시도한다", async () => {
    const fake = server(make(40));
    const result = await opened(fake, 2);
    fake.state.fail = true;
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.more!.error?.message).toBe("끊김"));
    expect(result.current.rows).toHaveLength(20);
    expect(result.current.status).toBe("ready");
    fake.state.fail = false;
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(30));
    expect(result.current.more!.error).toBeUndefined();
  });

  it("전체 건수를 주지 않는 서버는 덜 찬 쪽이 올 때까지 받는다", async () => {
    const fake = server(make(25), { total: false });
    const result = await opened(fake, 1);
    expect(result.current.more).toMatchObject({ totalKnown: false, hasMore: true });
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(20));
    await ready(result);
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(25));
    await ready(result);
    expect(result.current.more!.hasMore).toBe(false);
    expect(result.current.total).toBe(25);
  });
});

describe("무한 스크롤 — 되살린 상태와 실패", () => {
  it.each(["client", "server"] as const)("%s: 쪽 번호가 든 상태를 되살려도 처음부터 센다", async (mode) => {
    const options = { ...base, ...(mode === "client" ? { rows: make(40) } : { getRows: server(make(40)).getRows }) } as KokoTableOptions<Item>;
    const { result } = renderHook(() => useKokoTable(options));
    await ready(result);
    act(() => result.current.restore({ ...result.current.state, pagination: { pageIndex: 2, pageSize: 10 } } as never));
    await waitFor(() => expect(result.current.page.index).toBe(0));
    await ready(result);
    expect(ids(result.current.rows)).toEqual(ids(make(10)));
  });

  it("묶은 표의 링크는 쪽 번호와 쪽 크기를 지키고, 묶지 않은 표의 링크는 처음부터 연다", async () => {
    const named = defineColumns<Item>([{ type: "text", key: "name", header: "이름", group: true }]);
    const options = { ...base, columns: named, rows: make(40), urlSync: true, features: { group: true } } as KokoTableOptions<Item>;
    const first = renderHook(() => useKokoTable(options));
    await ready(first.result);
    act(() => first.result.current.group.set(["name"]));
    act(() => first.result.current.page.set({ index: 2 }));
    await waitFor(() => expect(first.result.current.page.index).toBe(2));
    await waitFor(() => expect(location.search).toContain("tp="));
    first.unmount();
    const again = renderHook(() => useKokoTable(options));
    expect(again.result.current.page.index).toBe(2);
    act(() => again.result.current.group.set([]));
    act(() => again.result.current.page.set({ index: 2 }));
    await waitFor(() => expect(again.result.current.page.index).toBe(0));
    again.unmount();
    history.replaceState(null, "", "/");
  });

  it("쪽 번호가 든 상태를 되살려도 되돌리기 이력이 막히지 않는다", async () => {
    const { result } = renderHook(() => useKokoTable({ ...base, rows: make(40), history: true } as KokoTableOptions<Item>));
    await ready(result);
    act(() => result.current.sort.set("-id"));
    act(() => result.current.restore({ ...result.current.state, sorting: [], pagination: { pageIndex: 2, pageSize: 10 } } as never));
    await waitFor(() => expect(result.current.rows[0]!.id).toBe(1));
    act(() => result.current.history!.back());
    await waitFor(() => expect(result.current.rows[0]!.id).toBe(40));
    act(() => result.current.history!.back());
    await waitFor(() => expect(result.current.rows[0]!.id).toBe(1));
    expect(result.current.history!.canGoBack).toBe(false);
  });

  it("다시 받는 사이 행이 지워져도 빠지는 행이 없다", async () => {
    let all = make(40);
    let deleting = false;
    const getRows = (async ({ pagination }: TableRequest) => {
      const { pageIndex, pageSize } = pagination!;
      await Promise.resolve();
      if (deleting && pageIndex === 1) { deleting = false; all = all.filter((row) => row.id !== 3); }
      return { rows: all.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize), total: all.length };
    }) as GetRows<Item>;
    const { result } = renderHook(() => useKokoTable({ ...base, getRows } as KokoTableOptions<Item>));
    await ready(result);
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(20));
    await ready(result);
    deleting = true;
    await act(async () => { await result.current.refetch(); });
    await waitFor(() => expect(result.current.total).toBe(39));
    await ready(result);
    expect(ids(result.current.rows)).toEqual(ids(make(21)).filter((id) => id !== 3));
  });

  it("요청마다 건수가 달라도 끝없이 다시 받지 않는다", async () => {
    let calls = 0;
    const getRows = (async ({ pagination }: TableRequest) => {
      const { pageIndex, pageSize } = pagination!;
      calls += 1;
      return { rows: make(40).slice(pageIndex * pageSize, (pageIndex + 1) * pageSize), total: pageIndex === 0 ? 40 : 35 };
    }) as GetRows<Item>;
    const { result } = renderHook(() => useKokoTable({ ...base, getRows } as KokoTableOptions<Item>));
    await ready(result);
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows).toHaveLength(20));
    await ready(result);
    expect(calls).toBeLessThan(12);
  });

  it("total 이 null 이면 모르는 것으로 치고 이어 받는다", async () => {
    const all = make(25);
    const getRows = (async ({ pagination }: TableRequest) => {
      const { pageIndex, pageSize } = pagination!;
      return { rows: all.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize), total: null };
    }) as unknown as GetRows<Item>;
    const { result } = renderHook(() => useKokoTable({ ...base, getRows } as KokoTableOptions<Item>));
    await ready(result);
    expect(result.current.more).toMatchObject({ hasMore: true, totalKnown: false });
  });

  it("total 을 첫 쪽에만 주는 서버에서도 끝까지 받는다", async () => {
    const all = make(25);
    const pages: number[] = [];
    const getRows = (async ({ pagination }: TableRequest) => {
      const { pageIndex, pageSize } = pagination!;
      pages.push(pageIndex);
      return { rows: all.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize), ...(pageIndex === 0 && { total: 25 }) };
    }) as GetRows<Item>;
    const { result } = renderHook(() => useKokoTable({ ...base, getRows } as KokoTableOptions<Item>));
    await ready(result);
    for (const count of [20, 25]) {
      act(() => result.current.more!.load());
      await waitFor(() => expect(result.current.rows).toHaveLength(count));
      await ready(result);
    }
    expect(result.current.total).toBe(25);
    expect(pages).toEqual([0, 1, 2]);
  });

  it("새 조건의 첫 쪽이 실패하면 다 받은 것으로 치지 않고, load() 가 첫 쪽부터 다시 받는다", async () => {
    const { state, getRows } = server(make(40));
    const { result } = renderHook(() => useKokoTable({ ...base, getRows, apply: "instant" } as KokoTableOptions<Item>));
    await ready(result);
    state.fail = true;
    act(() => result.current.sort.set("-id"));
    await waitFor(() => expect(result.current.more!.error).toBeTruthy());
    expect(result.current.more).toMatchObject({ loaded: 0, loading: false });
    state.fail = false;
    act(() => result.current.more!.load());
    await waitFor(() => expect(result.current.rows[0]!.id).toBe(40));
    await ready(result);
    expect(result.current.more).toMatchObject({ loaded: 10, hasMore: true, error: undefined });
  });

  it("둘째 쪽을 받는 중에 refetch 하면 그 요청의 옛 행을 붙이지 않는다", async () => {
    let version = "옛";
    let release: (() => void) | undefined;
    const getRows = (async ({ pagination }: TableRequest) => {
      const { pageIndex, pageSize } = pagination!;
      const rows = make(25).slice(pageIndex * pageSize, (pageIndex + 1) * pageSize).map((row) => ({ ...row, name: version }));
      if (pageIndex === 1 && version === "옛") await new Promise<void>((resolve) => { release = resolve; });
      return { rows, total: 25 };
    }) as GetRows<Item>;
    const { result } = renderHook(() => useKokoTable({ ...base, getRows } as KokoTableOptions<Item>));
    await ready(result);
    act(() => result.current.more!.load());
    await waitFor(() => expect(release).toBeTruthy());
    version = "새";
    await act(async () => { await result.current.refetch(); });
    await waitFor(() => expect(result.current.rows).toHaveLength(20));
    await act(async () => { release!(); });
    await ready(result);
    expect(new Set(result.current.rows.map((row) => row.name))).toEqual(new Set(["새"]));
  });
});
