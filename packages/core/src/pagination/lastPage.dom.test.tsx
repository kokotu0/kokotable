import { describe, expect, it, vi } from "vitest";
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { createElement, startTransition, useEffect, useLayoutEffect, useState } from "react";
import { defineColumns, type TableRequest } from "@koko-table/core";
import { runClientQuery } from "kokotable/engine";
import { useKokoTable } from "../options/useKokoTable";
import type { KokoTableInstance, KokoTableOptions } from "../options/types";

interface Row {
  idx: number;
  name: string;
}

const columns = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "name", header: "이름" },
]);

describe("useKokoTable — 마지막보다 뒤의 페이지", () => {
  const make = (count: number): Row[] => Array.from({ length: count }, (_, i) => ({ idx: i + 1, name: `행 ${i + 1}` }));
  /** 같은 표를 두 모드로 띄운다 — `resize(n)` 은 행을 n개로 바꾸고 다시 받는다 */
  function mount(mode: string, count: number, options: Pick<KokoTableOptions<Row>, "initial" | "history">) {
    let all = make(count);
    const getRows = async (request: TableRequest) => {
      const { rows, total } = runClientQuery(all, columns, request);
      return { rows, total };
    };
    const { result, rerender } = renderHook(() => useKokoTable<Row>(
      mode === "client" ? { rows: all, columns, ...options } : { getRows, columns, ...options },
    ));
    const resize = (next: number) => { all = make(next); rerender(); act(() => result.current.refetch()); };
    return { result, resize };
  }

  it.each(["client", "server"])("보던 마지막 페이지의 행이 모두 사라지면 남은 마지막 페이지로 옮긴다 — %s", async (mode) => {
    const { result, resize } = mount(mode, 21, { initial: { pageSize: 10, page: 2 } });
    await waitFor(() => expect(result.current.rows.map((r) => r.idx)).toEqual([21]));
    resize(20);
    await waitFor(() => expect(result.current.rows.map((r) => r.idx)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]));
    expect(result.current.page.index).toBe(1);
  });

  it("행을 받기 전에는 처음 페이지를 그대로 둔다", () => {
    const { result, rerender } = renderHook(
      ({ rows }: { rows: Row[] | undefined }) => useKokoTable<Row>({ rows, columns, initial: { pageSize: 10, page: 2 } }),
      { initialProps: { rows: undefined as Row[] | undefined } },
    );
    rerender({ rows: [] });
    rerender({ rows: make(21) });
    expect(result.current.page.index).toBe(2);
    expect(result.current.rows.map((r) => r.idx)).toEqual([21]);
  });

  it.each(["client", "server"])("옮긴 페이지는 이력에 쌓지 않는다 — 뒤로 가기가 사라진 페이지에 붙들리지 않는다 — %s", async (mode) => {
    const { result, resize } = mount(mode, 21, { history: true, initial: { pageSize: 10 } });
    await waitFor(() => expect(result.current.rows).toHaveLength(10));
    act(() => result.current.page.set({ index: 2 }));
    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    resize(20);
    await waitFor(() => expect(result.current.page.index).toBe(1));
    act(() => result.current.sort.set("-idx"));
    await waitFor(() => expect(result.current.rows[0]!.idx).toBe(10));
    act(() => result.current.history!.back());
    await waitFor(() => expect(result.current.rows[0]!.idx).toBe(11));
    act(() => result.current.history!.back());
    await waitFor(() => expect(result.current.rows[0]!.idx).toBe(1));
    expect(result.current.history!.canGoBack).toBe(false);
  });

  it("차례로 넘긴 뒤에 옮겨도 뒤로 가기 한 번이 앞 페이지로 간다", () => {
    const { result, resize } = mount("client", 21, { history: true, initial: { pageSize: 10 } });
    act(() => result.current.page.set({ index: 1 }));
    act(() => result.current.page.set({ index: 2 }));
    resize(20);
    expect(result.current.page.index).toBe(1);
    act(() => result.current.history!.back());
    expect(result.current.page.index).toBe(0);
    expect(result.current.history!.canGoBack).toBe(false);
  });

  it("뒤로 갔을 때 옮겨도 앞으로 갈 자리가 남고, 같은 자리를 두 번 지나지 않는다", () => {
    const { result, resize } = mount("client", 21, { history: true, initial: { pageSize: 10 } });
    act(() => result.current.page.set({ index: 1 }));
    act(() => result.current.page.set({ index: 2 }));
    act(() => result.current.sort.set("-idx"));
    act(() => result.current.history!.back());
    resize(20);
    act(() => result.current.page.set({ index: 1 }));
    resize(10);
    expect(result.current.history!.size).toBe(2);
    act(() => result.current.history!.forward());
    expect(result.current.sort.by).toEqual(["-idx"]);

    const other = mount("client", 21, { history: true, initial: { pageSize: 10, page: 2 } });
    act(() => other.result.current.page.set({ index: 1 }));
    act(() => other.result.current.history!.back());
    other.resize(20);
    expect(other.result.current.history!.canGoForward).toBe(false);
  });

  it("옮기면서 같이 바뀐 정렬은 이력에 따로 남는다", () => {
    const { result, rerender } = renderHook(({ rows }: { rows: Row[] }) => {
      const table = useKokoTable<Row>({ rows, columns, history: true, initial: { pageSize: 10, page: 2 } });
      useLayoutEffect(() => { if (table.total === 20) table.sort.set("-idx"); }, [table.total]);
      return table;
    }, { initialProps: { rows: make(21) } });
    rerender({ rows: make(20) });
    expect([result.current.page.index, result.current.sort.by]).toEqual([1, ["-idx"]]);
    act(() => result.current.history!.back());
    expect([result.current.page.index, result.current.sort.by]).toEqual([1, []]);
  });

  it("행이 사라질 때 뒤로 미룬 조작을 잃지 않는다", async () => {
    const { result } = renderHook(() => {
      const [rows, setRows] = useState(() => make(21));
      return { setRows, table: useKokoTable<Row>({ rows, columns, initial: { pageSize: 10, page: 2 } }) };
    });
    await act(async () => {
      result.current.setRows(make(20));
      startTransition(() => result.current.table.sort.set("-idx"));
    });
    expect(result.current.table.rows[0]!.idx).toBe(10);
    // 뒤로 미룬 자료에 그 페이지가 있으면 앱이 고른 대로 둔다
    await act(async () => {
      result.current.setRows(make(21));
      result.current.table.page.set({ index: 2 });
    });
    await act(async () => {
      result.current.setRows(make(20));
      startTransition(() => { result.current.setRows(make(21)); result.current.table.page.set({ index: 2 }); });
    });
    expect(result.current.table.rows.map((r) => r.idx)).toEqual([1]);
  });

  it("같은 때에 앱이 고른 페이지와 크기를 덮지 않는다", () => {
    let rows = make(21);
    let table!: KokoTableInstance<Row>;
    const Child = ({ total }: { total: number }) => {
      useLayoutEffect(() => { if (total === 20) table.page.set({ index: 3, size: 5 }); }, [total]);
      return null;
    };
    function App() {
      table = useKokoTable<Row>({ rows, columns, initial: { pageSize: 10, page: 2 } });
      return createElement(Child, { total: table.total });
    }
    const { rerender } = render(createElement(App));
    rows = make(20);
    rerender(createElement(App));
    expect(table.rows.map((r) => r.idx)).toEqual([16, 17, 18, 19, 20]);
  });

  it("마지막 페이지의 행을 지우는 일이 몇 번이고 되풀이돼도 옮긴다", () => {
    const { result, resize } = mount("client", 21, { initial: { pageSize: 10 } });
    for (let round = 0; round < 12; round += 1) {
      resize(21);
      act(() => result.current.page.set({ index: 2 }));
      resize(20);
      expect(result.current.page.index).toBe(1);
    }
    for (let round = 0; round < 12; round += 1) {
      act(() => result.current.page.set({ index: 0 }));
      act(() => result.current.page.set({ index: 2 }));
      expect(result.current.page.index).toBe(1);
    }
  });

  it("같은 건수에서 처음으로 되돌리기를 띄엄띄엄 몇 번이고 눌러도 옮긴다", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const { result, resize } = mount("client", 21, { initial: { pageSize: 10, page: 2 } });
      resize(20);
      for (let round = 0; round < 12; round += 1) {
        vi.setSystemTime(Date.now() + 2000);
        act(() => result.current.sort.set("-idx"));
        act(() => result.current.reset());
        expect(result.current.page.index).toBe(1);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("옮긴 상태를 앱이 간직했다가 되살리면 이력에 새로 쌓인다", () => {
    const { result, resize } = mount("client", 21, { history: true, initial: { pageSize: 10, page: 2 } });
    const first = result.current.state;
    resize(20);
    const moved = result.current.state;
    resize(21);
    act(() => result.current.restore(first));
    act(() => result.current.restore(moved));
    expect(result.current.page.index).toBe(1);
    act(() => result.current.history!.back());
    expect(result.current.page.index).toBe(2);
  });

  it("여러 쪽이 한꺼번에 사라져도 뒤로 가기 한 번이 다른 쪽으로 간다", () => {
    const { result, resize } = mount("client", 31, { history: true, initial: { pageSize: 10 } });
    for (const index of [1, 2, 3]) act(() => result.current.page.set({ index }));
    resize(11);
    expect(result.current.page.index).toBe(1);
    act(() => result.current.history!.back());
    expect(result.current.page.index).toBe(0);
    expect(result.current.history!.canGoBack).toBe(false);
  });

  it("앱이 없는 페이지를 계속 되돌려 놓아도 다시 그리기가 끝난다", () => {
    let renders = 0;
    const { rerender } = renderHook(({ rows }: { rows: Row[] }) => {
      if (++renders > 60) throw new Error("다시 그리기가 끝나지 않습니다");
      const table = useKokoTable<Row>({ rows, columns, initial: { pageSize: 10, page: 2 } });
      const { index } = table.page;
      useEffect(() => { if (index !== 2) table.page.set({ index: 2 }); }, [index]);
    }, { initialProps: { rows: make(21) } });
    rerender({ rows: make(20) });
    expect(renders).toBeGreaterThan(2);
  });
});
