import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../types/column";
import { columnKey } from "../filters/deriveOperators";
import { filterLabelOf } from "./headerMeta";
import { flattenColumnDefs, leafColumnDefs, selectOptionsOf, type ColumnMetaSource } from "./read";

/** 검색 상태에 실린 묶음 안 열의 필터 이름표 — 필터 칸과 적용 조건 창이 같은 이름을 쓴다. 공개하지 않는다 */
export const FILTER_LABELS: unique symbol = Symbol.for("kokotable.filterLabels") as never;

/**
 * 묶음 안 열의 필터 이름표(열 id → "분기별 / 1분기 / 수량"). 묶이지 않은 열은 넣지 않는다.
 *
 * @param columns - 검색 상태의 열 선언. 평탄해도 된다.
 * @param declared - 머리만 묶은 선언(`tableOptions.columns`). 표에 보이는 머리글이므로 `columns` 의 묶음보다 앞선다.
 */
export function groupedFilterLabels<T extends RowData>(
  columns: TableColumnDefs<T>,
  declared?: TableColumnDefs<T>,
): ReadonlyMap<string, ReactNode> {
  const labels = new Map<string, ReactNode>();
  const own = new Map(flattenColumnDefs(columns).map((column) => [columnKey(column), column]));
  for (const { column: leaf, parents } of [...leafColumnDefs(columns), ...leafColumnDefs(declared ?? [])]) {
    const id = columnKey(leaf);
    const column = own.get(id);
    if (!id || !column || parents.length === 0) continue;
    labels.set(id, filterLabelOf({
      filterLabel: column.filterLabel ?? leaf.filterLabel,
      header: typeof leaf.header === "string" ? leaf.header : column.header,
    }, parents));
  }
  return labels;
}

/** 컬럼 값 → 표시 라벨. 못 찾으면 undefined */
export type LabelResolver = (columnId: string, value: unknown) => string | undefined;

/**
 * 컬럼 하나의 저장값 → 선택지 라벨. 선택지가 없거나 값이 목록에 없으면 undefined.
 *
 * 셀·그룹 행·피벗 축이 **같은 규칙**을 쓰도록 여기 하나만 둔다 — 한쪽만 해석하면
 * 같은 값이 그룹 헤더에서는 "완료", 셀에서는 "3" 으로 보인다.
 *
 * @param value - 표시 이름을 구할 선택지 값.
 */
export function selectOptionLabel(column: ColumnMetaSource, value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  const options = selectOptionsOf(column);
  if (!options) return undefined;
  const key = String(value);
  return options.find((option) => option.value === key)?.label;
}

/**
 * 컬럼의 `selectOptions` 에서 라벨을 찾는 해석기.
 *
 * 선택지 열은 셀에 idx 를 담고 화면에는 이름을 보여준다. 그룹 헤더나
 * 피벗 축이 이걸 해석하지 않으면 "완료" 대신 "3" 이 뜬다.
 * **그룹핑과 피벗이 같은 해석기를 쓰도록** 여기 한 곳에 둔다.
 */
export function createLabelResolver<T extends RowData>(
  columns: TableColumnDefs<T> | undefined,
  override?: LabelResolver,
): LabelResolver {
  if (override) return override;

  const byId = new Map<string, TableColumnDefs<T>[number]>();
  for (const column of flattenColumnDefs(columns ?? [])) {
    const id = columnKey(column);
    if (id) byId.set(id, column);
  }
  // 선택지는 부를 때 읽는다 — `load(fn)` 선택지는 해석기를 만든 뒤에 올 수 있다. 같은 목록이면 같은 표를 쓴다
  const tables = new WeakMap<object, Map<string, string>>();
  return (columnId, value) => {
    // 글자로 바꾸면 빈 값이 값 "null" 인 선택지의 이름을 가져간다
    if (value === null || value === undefined) return undefined;
    const options = selectOptionsOf(byId.get(columnId));
    if (!options) return undefined;
    let table = tables.get(options);
    if (!table) tables.set(options, (table = new Map(options.map((option) => [option.value, option.label]))));
    return table.get(String(value));
  };
}
