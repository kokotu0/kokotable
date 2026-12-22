// 기억 스토어 — zustand persist 를 걷어낸 내장 스토어. 저장 형식 호환·손상 내성·비동기 저장소를 본다.
import { describe, expect, it, vi } from "vitest";
import { createTableMemoryStore, type TableMemoryStorage } from "kokotable/renderers/core";
import { sanitizeTableMemory } from "../../../packages/renderers/core/src/tableMemory";

function memoryStorage(initial: Record<string, string> = {}): TableMemoryStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v); },
    removeItem: (k) => { data.delete(k); },
  };
}

describe("createTableMemoryStore — 내장 persist", () => {
  it("zustand persist 가 남긴 저장값을 그대로 읽는다 (업그레이드해도 기억이 남는다)", () => {
    const zustandShaped = JSON.stringify({ state: { tables: { sales: { pageSize: 50, columnSizing: { customer: 240 } } } }, version: 0 });
    const store = createTableMemoryStore({ storage: memoryStorage({ "koko-table-memory": zustandShaped }) });
    expect(store.getState().tables.sales).toEqual({ pageSize: 50, columnSizing: { customer: 240 } });
  });

  it("쓰는 형식도 같다 — { state: { tables }, version: 0 }", () => {
    const storage = memoryStorage();
    const store = createTableMemoryStore({ storage, name: "m" });
    store.getState().patch("sales", { pageSize: 30 });
    expect(JSON.parse(storage.data.get("m")!)).toEqual({ state: { tables: { sales: { pageSize: 30 } } }, version: 0 });
    store.getState().clear("sales");
    expect(JSON.parse(storage.data.get("m")!).state.tables).toEqual({});
  });

  it("손상된 저장값·이상한 모양은 버리고 빈 기억으로 시작한다 — 표가 죽지 않는다", () => {
    for (const raw of ["{not json", "null", "[]", JSON.stringify({ state: { tables: "x" } }), JSON.stringify({ state: { tables: { a: 1, b: { pageSize: 10 } } } })]) {
      const store = createTableMemoryStore({ storage: memoryStorage({ k: raw }), name: "k" });
      const tables = store.getState().tables;
      expect(typeof tables).toBe("object");
      expect(tables.a).toBeUndefined();
    }
    const kept = createTableMemoryStore({ storage: memoryStorage({ k: JSON.stringify({ state: { tables: { a: 1, b: { pageSize: 10 } } } }) }), name: "k" });
    expect(kept.getState().tables.b).toEqual({ pageSize: 10 });
  });

  it("저장소가 던져도(용량 초과·사생활 모드) 상태는 갱신된다", () => {
    const storage: TableMemoryStorage = {
      getItem: () => { throw new Error("SecurityError"); },
      setItem: () => { throw new Error("QuotaExceededError"); },
      removeItem: () => undefined,
    };
    const store = createTableMemoryStore({ storage, name: "x" });
    store.getState().patch("t", { pageSize: 20 });
    expect(store.getState().tables.t).toEqual({ pageSize: 20 });
  });

  it("비동기 저장소(getItem 이 Promise)도 끝나는 대로 복원하고 구독자에게 알린다", async () => {
    const raw = JSON.stringify({ state: { tables: { t: { pageSize: 99 } } }, version: 0 });
    const storage: TableMemoryStorage = { getItem: () => Promise.resolve(raw), setItem: () => undefined, removeItem: () => undefined };
    const store = createTableMemoryStore({ storage, name: "async" });
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.getState().tables.t).toBeUndefined();
    await Promise.resolve();
    await Promise.resolve();
    expect(store.getState().tables.t).toEqual({ pageSize: 99 });
    expect(listener).toHaveBeenCalled();
  });

  it("zustand StoreApi 와 같은 모양 — getState · getInitialState · setState · subscribe", () => {
    const store = createTableMemoryStore({ storage: memoryStorage(), name: "s" });
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.setState({ tables: { a: { pageSize: 1 } } });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getInitialState().tables).toEqual({});
    unsubscribe();
    store.getState().patch("a", { pageSize: 2 });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("sanitizeTableMemory — 저장값 항목별 검사", () => {
  it("모양이 틀린 항목만 버리고 나머지는 살린다", () => {
    const dirty = {
      columnSizing: { customer: 240, amount: "wide", memo: -5, __proto__x: 1 },
      columnOrder: "customer,amount",
      columnVisibility: { memo: false, amount: "no" },
      columnPinning: { left: ["customer", 3], right: "x" },
      pageSize: 1e12,
      groupedColumnMode: "sideways",
      aggregation: { amount: ["sum"], qty: "sum" },
    };
    expect(sanitizeTableMemory(dirty)).toEqual({
      columnSizing: { customer: 240, __proto__x: 1 },
      columnVisibility: { memo: false },
      columnPinning: { left: ["customer"] },
      aggregation: { amount: ["sum"] },
    });
  });

  it("프로토타입 키는 표 key·항목 key 어디에서도 받지 않는다", () => {
    const raw = '{"state":{"tables":{"__proto__":{"pageSize":5},"t":{"columnVisibility":{"__proto__":true,"a":true}}}},"version":0}';
    const store = createTableMemoryStore({ storage: memoryStorage({ m: raw }), name: "m" });
    expect(Object.keys(store.getState().tables)).toEqual(["t"]);
    expect(store.getState().tables.t).toEqual({ columnVisibility: { a: true } });
    expect(({} as Record<string, unknown>).pageSize).toBeUndefined();
  });
});

