/**
 * kind codec 연결 — URL·프리셋에 실리는 필터 값의 encode/decode.
 *
 * kind 가 `codec` 을 선언한 컬럼만 바꾸고 나머지는 그대로 둔다. 바뀐 것이 없으면
 * 같은 배열 참조를 돌려주므로 호출부가 메모이즈 근거로 써도 된다.
 */
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../types/column";
import type { ColumnFilterEntry } from "../contract";
import type { AnyFilterKind } from "./filterKind";
import { columnKey } from "../columnFilters/deriveOperators";
import { flattenColumnDefs } from "../columns/read";
import { resolveFilterKind, type FilterKindStore } from "./kind";

/** 컬럼 id → 해석된 kind (kind 없는 컬럼은 빠진다) */
export function filterKindMap<T extends RowData>(
  columns: TableColumnDefs<T> | undefined,
  store?: FilterKindStore,
): Map<string, AnyFilterKind> {
  const map = new Map<string, AnyFilterKind>();
  for (const column of flattenColumnDefs(columns ?? [])) {
    const id = columnKey(column);
    const kind = resolveFilterKind(column, store);
    if (id && kind) map.set(id, kind);
  }
  return map;
}

/** 저장용(JSON 안전) 값으로 — `kind.codec.encode` */
export function encodeFilterValues<T extends RowData>(
  columns: TableColumnDefs<T> | undefined,
  filters: ColumnFilterEntry[],
  store?: FilterKindStore,
): ColumnFilterEntry[] {
  const kinds = filterKindMap(columns, store);
  if (kinds.size === 0) return filters;
  let changed = false;
  const result = filters.map((entry) => {
    const codec = entry ? kinds.get(entry.id)?.codec : undefined;
    if (!codec) return entry;
    const value = codec.encode(entry.value);
    if (value === entry.value) return entry;
    changed = true;
    return { id: entry.id, value };
  });
  return changed ? result : filters;
}

/**
 * 저장된 값 → 필터 값 — `kind.codec.decode`. decode 가 `undefined` 를 돌려주면(읽을 수 없는 값)
 * 그 항목을 뺀다 — 잘못된 값이 조건으로 남아 조용히 0건이 되는 것보다 낫다.
 */
export function decodeFilterValues<T extends RowData>(
  columns: TableColumnDefs<T> | undefined,
  filters: ColumnFilterEntry[],
  store?: FilterKindStore,
): ColumnFilterEntry[] {
  const kinds = filterKindMap(columns, store);
  if (kinds.size === 0) return filters;
  let changed = false;
  const result: ColumnFilterEntry[] = [];
  for (const entry of filters) {
    const codec = entry ? kinds.get(entry.id)?.codec : undefined;
    if (!codec) {
      result.push(entry);
      continue;
    }
    const value = codec.decode(entry.value);
    if (value === undefined) {
      changed = true;
      continue;
    }
    if (value === entry.value) {
      result.push(entry);
      continue;
    }
    changed = true;
    result.push({ id: entry.id, value });
  }
  return changed ? result : filters;
}
