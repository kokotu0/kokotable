import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { RequestCache, stableKey, useCachedRequest } from "./requestCache";

/** 손으로 정착시키는 요청 — 받은 signal 도 들고 있다 */
function deferredFetcher() {
  const calls: Array<{ request: unknown; signal: AbortSignal; resolve: (v: string) => void; reject: (e: unknown) => void }> = [];
  const make = (request: unknown) => (signal: AbortSignal) =>
    new Promise<string>((resolve, reject) => { calls.push({ request, signal, resolve, reject }); });
  return { calls, make };
}

afterEach(() => vi.useRealTimers());

describe("stableKey", () => {
  it("객체 키 순서와 무관하다", () => {
    expect(stableKey({ a: 1, b: { c: 2, d: [1, { e: 3, f: 4 }] } })).toBe(stableKey({ b: { d: [1, { f: 4, e: 3 }], c: 2 }, a: 1 }));
  });
});

describe("RequestCache", () => {
  it("같은 키가 받는 중이면 Promise 를 같이 쓴다 — 한 번만 부른다", async () => {
    const cache = new RequestCache();
    const fn = vi.fn(async () => "rows");
    const [a, b] = [cache.fetch("k", fn), cache.fetch("k", fn)];
    expect(a).toBe(b);
    expect(await a).toBe("rows");
    expect(fn).toHaveBeenCalledTimes(1);
    expect(cache.peek("k")?.data).toBe("rows");
  });

  it("아무도 안 보는 키의 요청은 마이크로태스크 뒤 끊는다 — 같은 틱에 다시 보면 잇는다", async () => {
    const cache = new RequestCache();
    const { calls, make } = deferredFetcher();
    void cache.fetch("k", make("k")).catch(() => {});
    cache.retain("k");
    cache.release("k");
    cache.retain("k");                       // StrictMode 의 해제 → 재구독
    await Promise.resolve();
    expect(calls[0]!.signal.aborted).toBe(false);
    cache.release("k");
    await Promise.resolve();
    expect(calls[0]!.signal.aborted).toBe(true);
    expect(cache.peek("k")).toBeUndefined();
  });

  it("끊긴 요청의 결과는 기억에 넣지 않는다", async () => {
    const cache = new RequestCache();
    const { calls, make } = deferredFetcher();
    const promise = cache.fetch("k", make("k"));
    cache.abort("k");
    calls[0]!.resolve("late");
    await promise;
    expect(cache.peek("k")).toBeUndefined();
  });

  it("실패해도 앞서 받은 결과는 남기고 오류만 싣는다", async () => {
    const cache = new RequestCache();
    await cache.fetch("k", async () => "first");
    await expect(cache.fetch("k", async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(cache.peek("k")).toMatchObject({ data: "first", error: expect.any(Error) });
  });

  it("최근 50개만 기억한다", async () => {
    const cache = new RequestCache();
    for (let i = 0; i < 55; i += 1) await cache.fetch(`k${i}`, async () => i);
    expect(cache.peek("k0")).toBeUndefined();
    expect(cache.peek("k54")?.data).toBe(54);
  });

  it("보고 있는 키는 50개가 넘어도 버리지 않는다", async () => {
    const cache = new RequestCache();
    await cache.fetch("root", async () => "rows");
    cache.retain("root");
    for (let i = 0; i < 55; i += 1) await cache.fetch(`k${i}`, async () => i);
    expect(cache.peek("root")?.data).toBe("rows");
    cache.release("root");
    await cache.fetch("next", async () => 0);
    await cache.fetch("last", async () => 0);
    expect(cache.peek("root")).toBeUndefined();
  });
});

describe("useCachedRequest", () => {
  function setup(initial: { scope: string; request: unknown }, cache = new RequestCache()) {
    const { calls, make } = deferredFetcher();
    const view = renderHook(
      (props: { scope: string; request: unknown }) => useCachedRequest<string>({ cache, ...props, fetcher: make(props.request) }),
      { initialProps: initial },
    );
    return { ...view, calls, cache };
  }

  it("키가 바뀌면 정착 전의 앞 요청을 끊는다", async () => {
    const { calls, rerender } = setup({ scope: "t", request: 1 });
    await waitFor(() => expect(calls).toHaveLength(1));
    rerender({ scope: "t", request: 2 });
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[0]!.signal.aborted).toBe(true);
    expect(calls[1]!.signal.aborted).toBe(false);
  });

  it("언마운트하면 받는 중인 요청을 끊는다", async () => {
    const { calls, unmount } = setup({ scope: "t", request: 1 });
    await waitFor(() => expect(calls).toHaveLength(1));
    unmount();
    await waitFor(() => expect(calls[0]!.signal.aborted).toBe(true));
  });

  it("같은 범위에서는 새 키를 받는 동안 앞 결과를 보이고, 범위가 바뀌면 보이지 않는다", async () => {
    const { calls, result, rerender } = setup({ scope: "t", request: 1 });
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => calls[0]!.resolve("one"));
    expect(result.current).toMatchObject({ data: "one", isLoading: false, isFetching: false });

    rerender({ scope: "t", request: 2 });
    expect(result.current).toMatchObject({ data: "one", isLoading: false, isFetching: true, updatedAt: 0 });
    await act(async () => calls[1]!.resolve("two"));
    expect(result.current.data).toBe("two");

    rerender({ scope: "other", request: 2 });
    expect(result.current).toMatchObject({ data: undefined, isLoading: true });
  });

  it("돌아간 키는 5분 안이면 바로 보이고 부르지 않는다. 5분이 지나면 보인 채 다시 부른다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { calls, result, rerender } = setup({ scope: "t", request: 1 });
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => calls[0]!.resolve("one"));
    rerender({ scope: "t", request: 2 });
    await waitFor(() => expect(calls).toHaveLength(2));
    await act(async () => calls[1]!.resolve("two"));

    rerender({ scope: "t", request: 1 });
    expect(result.current).toMatchObject({ data: "one", isFetching: false });
    await act(async () => {});
    expect(calls).toHaveLength(2);

    rerender({ scope: "t", request: 2 });
    vi.setSystemTime(Date.now() + 5 * 60_000 + 1);
    rerender({ scope: "t", request: 1 });
    expect(result.current.data).toBe("one");
    await waitFor(() => expect(calls).toHaveLength(3));
    expect(result.current.isFetching).toBe(true);
  });

  it("invalidate 는 기억을 비우고 지금 키를 다시 부른다 — 받는 동안 앞 결과를 보인다", async () => {
    const { calls, result, cache } = setup({ scope: "t", request: 1 });
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => calls[0]!.resolve("one"));

    act(() => cache.invalidate());
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(result.current).toMatchObject({ data: "one", isLoading: false, isFetching: true });
    await act(async () => calls[1]!.resolve("fresh"));
    expect(result.current.data).toBe("fresh");
  });

  it("오류는 던지지 않고 결과에 싣는다. refetch 가 다시 부른다", async () => {
    const { calls, result } = setup({ scope: "t", request: 1 });
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => calls[0]!.reject(new Error("boom")));
    expect(result.current).toMatchObject({ data: undefined, isLoading: false, isFetching: false });
    expect((result.current.error as Error).message).toBe("boom");

    act(() => result.current.refetch());
    await waitFor(() => expect(calls).toHaveLength(2));
    await act(async () => calls[1]!.resolve("ok"));
    expect(result.current).toMatchObject({ data: "ok", error: undefined });
  });
});
