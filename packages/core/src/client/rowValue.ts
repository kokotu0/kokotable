/**
 * 조회 단계(필터 · 전역 검색 · 정렬 · 묶기 · 집계 · 내보내기)가 행에서 열 값을 읽는 길.
 *
 * 열은 보통 key 경로를 그대로 읽는다(`getValue(row, key)`). 그런데 앱이 `accessorFn` 으로 값을 계산하는
 * **계산 열**(단가 × 수량, 이름 + 등급 …)은 행에 그 경로가 없다. 셀만 함수 결과를 보이고 조회는 빈 경로를
 * 읽으면, 보이는 값과 거르고 정렬한 결과가 갈린다. 그래서 조회도 그 열의 `accessorFn` 으로 값을 얻는다.
 *
 * 서버 모드는 함수를 보낼 수 없으므로 같은 id 의 필드를 서버가 계산해야 한다(응답 모델의 계산 필드 · SQL 식).
 * 같은 뜻을 두 곳에 두는 것은 앱의 몫이고, 이 모듈은 클라이언트 쪽이 셀과 같은 값을 쓰게 할 뿐이다.
 */
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../types/column";
import type { SortEntry } from "../contract";
import { columnKey } from "../columnFilters/deriveOperators";
import { flattenColumnDefs } from "../columns/read";
import { getValue, isPathAccessor, pathAccessor } from "../utils/getValue";
import { computedAccessorOf } from "../filters/registry";

export { computedAccessorOf };

/** 행과 열 경로를 받아 값을 돌려준다 — 계산 열이면 그 accessor, 아니면 경로 */
export type RowValueReader = (row: unknown, path: string) => unknown;

/**
 * 열 정의에서 `RowValueReader` 를 만든다. 계산 열이 하나도 없으면 `getValue` 그대로다.
 *
 * @param columns - 표의 열 정의 목록.
 */
export function createRowValueReader<T extends RowData>(columns: TableColumnDefs<T> | undefined): RowValueReader {
  return createQueryReader(columns);
}

export function createQueryReader<T extends RowData>(
  columns: TableColumnDefs<T> | undefined, sorting?: SortEntry[],
): RowValueReader {
  if (!columns) return getValue;
  const readers = new Map<string, (row: unknown) => unknown>();
  // 비교마다 경로를 다시 나누지 않는다. 같은 키의 계산 열이 있으면 아래에서 덮어쓴다.
  for (const sort of sorting ?? []) {
    const path = sort.key ?? sort.id;
    if (path.includes(".")) readers.set(path, pathAccessor(path));
  }
  for (const column of flattenColumnDefs(columns)) {
    const key = columnKey(column);
    const accessor = (column as { accessorFn?: (row: unknown, index: number) => unknown }).accessorFn;
    // 거를 때와 달리 관계 열도 자기 accessor 로 읽는다 — 목록 안의 목록은 경로로 읽히지 않아 내보낸 칸이 빈다
    if (key && typeof accessor === "function" && !isPathAccessor(accessor)) readers.set(key, (row) => accessor(row, -1));
  }
  if (readers.size === 0) return getValue;
  return (row, path) => {
    const accessor = readers.get(path);
    return accessor ? accessor(row) : getValue(row, path);
  };
}
