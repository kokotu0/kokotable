// invalidateTables — 저장 뒤 같은 key 의 서버 표를 어디서든 다시 받게 한다. 클라이언트 표 · 언마운트한 표는 대상이 아니다
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { defineColumns } from "@koko-table/core";
import { useKokoTable } from "../options/useKokoTable";
import { invalidateTables } from "./invalidate";

interface Row { idx: number; name: string }
const columns = defineColumns<Row>([{ type: "number", key: "idx", header: "번호" }, { type: "text", key: "name", header: "이름" }]);
const rows: Row[] = [{ idx: 1, name: "a" }];

describe("invalidateTables", () => {
  it("key 가 같거나 key: 로 시작하는 서버 표만 다시 받고, 다시 받게 한 수를 돌려준다", async () => {
    const orders = vi.fn(async () => ({ rows, total: 1 }));
    const list = vi.fn(async () => ({ rows, total: 1 }));
    const items = vi.fn(async () => ({ rows, total: 1 }));
    renderHook(() => useKokoTable({ key: "orders", getRows: orders, columns }));
    renderHook(() => useKokoTable({ key: "orders:list", getRows: list, columns }));
    renderHook(() => useKokoTable({ key: "items", getRows: items, columns }));
    renderHook(() => useKokoTable({ key: "orders", rows, columns }));
    await waitFor(() => expect(orders).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(items).toHaveBeenCalledTimes(1));

    let count = 0;
    act(() => { count = invalidateTables("orders"); });
    expect(count).toBe(2);
    await waitFor(() => expect(orders).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(items).toHaveBeenCalledTimes(1);

    act(() => { invalidateTables((key) => key === "items"); });
    await waitFor(() => expect(items).toHaveBeenCalledTimes(2));
  });

  it("언마운트한 표는 대상에서 빠진다", async () => {
    const getRows = vi.fn(async () => ({ rows, total: 1 }));
    const view = renderHook(() => useKokoTable({ key: "gone", getRows, columns }));
    await waitFor(() => expect(getRows).toHaveBeenCalledTimes(1));
    view.unmount();
    expect(invalidateTables("gone")).toBe(0);
  });
});
