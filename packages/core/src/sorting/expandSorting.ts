import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../types/column";
import type { SortEntry } from "./types";
import { columnKey } from "../columnFilters/deriveOperators";
import { sortExpandsToOf } from "./sortMeta";
import { flattenColumnDefs } from "../columns/read";

/**
 * 통합 컬럼의 정렬을 실제 필드로 펼친다.
 *
 * cascade 통합 컬럼은 행에 없는 가상 열이라 그 id 를 그대로
 * 서버에 보내면 정렬이 먹지 않거나 400 이 난다. `setSort({ expandsTo })`(`sortExpandsToOf`) 에 적힌
 * 실제 필드 순서(상위 → 하위)로, 원래 항목과 **같은 방향**의 정렬 항목들로 바꾼다.
 *
 * - UI 상태(`SearchState.sorting`)는 통합 컬럼 id 를 유지한다 — 헤더의 정렬 화살표는
 *   통합 컬럼에 그려져야 한다. 펼치는 곳은 요청(`TableSearch.request`) 조립부다.
 * - 같은 id 가 두 번 나오면 앞의 것만 남긴다 (두 통합 컬럼이 같은 필드를 공유할 때
 *   뒤쪽은 어차피 순서에 영향이 없다).
 * - 펼친 항목은 `key` 를 갖지 않는다 — 통합 컬럼의 `key` 는 통합 컬럼용이다.
 *
 * 클라이언트 `applySorting` 은 `key ?? id` 를 읽으므로 펼친 요청이 그대로 동작한다.
 */
export function expandSorting<T extends RowData>(
  sorting: SortEntry[] | undefined,
  columns: TableColumnDefs<T>,
): SortEntry[] {
  if (!sorting || sorting.length === 0) return sorting ?? [];

  const aliases = new Map<string, string[]>();
  for (const column of flattenColumnDefs(columns)) {
    const id = columnKey(column);
    const targets = sortExpandsToOf(column);
    if (id && targets && targets.length > 0) aliases.set(id, targets);
  }
  if (aliases.size === 0) return sorting;

  const seen = new Set<string>();
  const expanded: SortEntry[] = [];
  let changed = false;

  for (const entry of sorting) {
    const targets = aliases.get(entry.id);
    if (!targets) {
      if (seen.has(entry.id)) {
        changed = true;
        continue;
      }
      seen.add(entry.id);
      expanded.push(entry);
      continue;
    }
    changed = true;
    for (const id of targets) {
      if (seen.has(id)) continue;
      seen.add(id);
      expanded.push({ id, desc: entry.desc });
    }
  }

  return changed ? expanded : sorting;
}
