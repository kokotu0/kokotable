/**
 * 타입 레벨 검증 — `useKokoTable` 의 자료 칸은 `rows` · `getRows` 둘 중 하나만 받는다.
 */
import { defineColumns, useKokoTable, type GetRows } from "../src";

interface Row { id: number; name: string }
const columns = defineColumns<Row>([{ type: "text", key: "name", header: "이름" }]);
const getRows: GetRows<Row> = async () => ({ rows: [], total: 0 });

export function Rows(rows: Row[]) {
  return useKokoTable({ rows, columns });
}

export function Loading() {
  return useKokoTable<Row>({ rows: undefined, columns });
}

export function Server() {
  return useKokoTable<Row>({ getRows, columns });
}

export function ShortForms() {
  useKokoTable<Row>({ getRows: async () => ({ groups: [{ key: "name", value: "a", count: 1 }], total: 1 }), columns });
  return useKokoTable<Row>({ getRows: async () => ({ data: [], meta: { total_count: 0 } }), columns });
}

export function Both(rows: Row[]) {
  // @ts-expect-error — 둘 다 줄 수 없다
  return useKokoTable<Row>({ rows, getRows, columns });
}

export function Neither() {
  // @ts-expect-error — 자료 칸이 하나는 있어야 한다
  return useKokoTable<Row>({ columns });
}

export function OldData(rows: Row[]) {
  // @ts-expect-error — 옛 data 칸은 없다
  return useKokoTable<Row>({ data: rows, columns });
}
