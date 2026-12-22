import type { RowData } from "@tanstack/react-table";
import type { TableRequest } from "../contract";
import type { RowValueReader } from "../client/rowValue";
import { compareSortKeys, sortKeyOf } from "./compare";
import { getValue } from "../utils/getValue";

/**
 * 정렬 — 빈 값은 방향과 상관없이 맨 뒤다. 서버(`sorting.py`)가 같은 규칙을 쓴다:
 * 내림차순에서 빈 값이 앞이면 '최신순' 첫 쪽이 빈 행으로 찬다.
 * `sorting[].key` 가 있으면 그 필드로 정렬한다 (가상/통합 컬럼).
 * 계산 열(앱이 `accessorFn` 으로 값을 만드는 열)은 `read` 가 그 함수로 값을 얻는다 — `createRowValueReader(columns)`.
 *
 * @param rows - 처리할 원본 행 목록.
 * @param read - 행에서 열 값을 읽는 함수. 기본은 경로 읽기(`getValue`).
 */
export function applySorting<T extends RowData>(rows: T[], request: TableRequest, read: RowValueReader = getValue): T[] {
  const sorting = request.sorting ?? [];
  if (sorting.length === 0) return rows;

  // 행마다 정렬 키를 한 번만 만든다 — 비교마다 값을 읽고 변환하면 10만 행 글자 정렬이 수백 ms 였다
  const keys = sorting.map((sort) => {
    const path = sort.key ?? sort.id;
    return rows.map((row) => sortKeyOf(read(row, path)));
  });
  const order = rows.map((_, index) => index);
  order.sort((a, b) => {
    for (let level = 0; level < sorting.length; level++) {
      const column = keys[level]!;
      const ak = column[a]!;
      const bk = column[b]!;
      if (ak.empty || bk.empty) {
        if (ak.empty && bk.empty) continue;
        return ak.empty ? 1 : -1;
      }
      const cmp = compareSortKeys(ak, bk);
      if (cmp !== 0) return sorting[level]!.desc ? -cmp : cmp;
    }
    return 0;
  });
  return order.map((index) => rows[index]!);
}
