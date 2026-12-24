'use client';
import { createContext, useContext } from "react";
import type { RowData } from "@tanstack/react-table";
import type { KokoTableInstance } from "kokotable";
import { contentSource, sortSource, type TableBundle } from "kokotable/engine";
import { editingOf } from "kokotable/renderers/core";

/** 표 객체가 안쪽 묶음을 싣는 기호 — 코어의 `TABLE_BUNDLE` 과 같은 등록 기호 */
const TABLE_BUNDLE = Symbol.for("kokotable.bundle");

/** `TableRoot` 이 부품에 나눠 주는 값 — 표와, 부품 이름별 기본 props */
export interface TableRootValue<T extends RowData = RowData> {
  table: KokoTableInstance<T>;
  /** 부품 이름(`replaceable` 의 이름) → 그 부품이 prop 을 받지 않았을 때 깔 기본 props */
  parts: Readonly<Record<string, object | undefined>>;
}

/**
 * `TableRoot` 이 기본 props 를 주는 부품 → 그 부품이 꼭 받아야 하는 prop(가운데 하나). 이 이름의 부품만 Root context 를 읽는다.
 * 행 · 칸 같은 memo 부품까지 읽으면 Root 값이 바뀔 때마다 memo 를 건너뛰고 모두 다시 그린다.
 */
export const ROOT_PARTS: ReadonlyMap<string, readonly string[]> = new Map<string, readonly string[]>([
  ["FilterArea", ["source", "search"]], ["TableContent", ["table"]], ["Pagination", ["source"]], ["SelectionBar", ["source"]],
  ["GroupingBar", ["grouping"]], ["GroupingSettingsButton", ["columns"]], ["FormulaColumnSection", ["virtualColumns"]], ["ColumnVisibilityMenu", ["table"]], ["AppliedFiltersButton", ["search"]], ["FilterModalButton", ["search"]], ["SortControl", ["source"]],
  ["CardContent", ["source"]], ["ExportButtons", ["table"]], ["ShareMenu", ["urlSync"]], ["SearchField", ["search"]],
  // search 대신 onSearch · onReset 만 받아도 된다
  ["SearchBar", []],
]);

/**
 * 부품 이름 → `TableRoot` 이 채워 주는 필수 prop. 공개 타입에서 이 prop 은 생략할 수 있다(`RootPart`) —
 * Root 밖에서 빠뜨리면 `replaceable` 이 TableRoot 를 대며 던진다.
 */
export interface RootFilledProps {
  FilterArea: "source" | "search";
  TableContent: "table";
  Pagination: "source";
  SelectionBar: "source";
  GroupingBar: "grouping" | "onChange" | "columns";
  GroupingSettingsButton: "columns";
  FormulaColumnSection: "virtualColumns";
  ColumnVisibilityMenu: "table";
  AppliedFiltersButton: "search";
  FilterModalButton: "search";
  SortControl: "source" | "columns";
  CardContent: "source";
  ExportButtons: "table";
  ShareMenu: "urlSync";
  SearchField: "search";
}

/**
 * 부품 타입 `C` 에, `K` 를 생략한 꼴과 표 객체를 `table` 로 받는 꼴을 더한다 — 넘긴 prop 이 있으면 원래 (제네릭) 모양이 먼저 맞는다
 */
export type RootPart<C, K extends PropertyKey> = C & (
  C extends (props: infer P) => infer R
    ? ((props: Omit<P, K> & Partial<Pick<P, K & keyof P>>) => R)
      & ((props: Omit<P, K | "table"> & Partial<Pick<P, Exclude<K, "table"> & keyof P>> & { /** `useKokoTable` 이 준 표 */ table: KokoTableInstance<any> }) => R) // eslint-disable-line @typescript-eslint/no-explicit-any
    : unknown
);

/** `null` 은 'Root 밖' — 완성 화면(`KokoTable`)은 바깥 Root 대신 자기 표로 이 문맥을 다시 깐다 */
export const TableRootContext = createContext<TableRootValue | null>(null);

/** 완성 화면(`KokoTable`)이 받은 표 객체 — 화면 안에서 `useTableRoot()` 가 같은 객체를 돌려주게 한다 */
export const ScreenInstanceContext = createContext<KokoTableInstance<RowData> | null>(null);

/**
 * 가장 가까운 `TableRoot` 의 표 — `KokoTable` 안(바꾼 부품 등)에서는 그 화면의 표. 둘 다 밖이면 던진다.
 *
 * ```tsx
 * function SelectedCount() {
 *   const table = useTableRoot();
 *   return <span>{table.selection.ids.length}</span>;
 * }
 * ```
 */
export function useTableRoot<T extends RowData = RowData>(): KokoTableInstance<T> {
  const table = useOptionalTableRoot<T>();
  if (!table) {
    throw new Error("[koko-table] useTableRoot(): <TableRoot> 이나 <KokoTable> 안에서만 쓸 수 있습니다 — 밖이면 useKokoTable 이 준 표를 직접 넘기세요.");
  }
  return table;
}

/** `useTableRoot` 의 던지지 않는 꼴 — Root 밖이면 `null`. props 로 대신 받을 수 있는 부품이 쓴다 */
export function useOptionalTableRoot<T extends RowData = RowData>(): KokoTableInstance<T> | null {
  return (useContext(TableRootContext)?.table ?? null) as KokoTableInstance<T> | null;
}

/** 표 객체인가 — 안쪽 묶음 기호(`TABLE_BUNDLE`)를 실었는지 본다 */
export function isTableInstance(value: unknown): value is KokoTableInstance<RowData> {
  return typeof value === "object" && value !== null && (value as Record<symbol, unknown>)[TABLE_BUNDLE] !== undefined;
}

/**
 * 묶음만으로 정해지는 부품 기본 props — 완성 화면(`KokoTable`) 안에서 바꾼 부품이, 또는 표 객체를 `table` 로 받은 부품이 쓴다.
 * 화면 계산(`useTableScreen`)을 두 번 하지 않으려고 TableRoot 보다 적게 준다(묶기 막대 · 설정 단추는 없음).
 */
export function screenRootParts<T extends RowData>(bundle: TableBundle<T>): TableRootValue["parts"] {
  const { definition, search, tanstack: table, urlSync, data, more } = bundle;
  return {
    FilterArea: { source: search },
    // 표 옵션의 features(열 메뉴 · 머리 끌기)는 완성 화면(useTableScreen)처럼 본문에도 싣는다
    TableContent: {
      table, content: contentSource(data), sort: sortSource(search, { multi: table.options.enableMultiSort }), editing: editingOf(definition),
      enableColumnMenu: definition.features?.columnMenu, enableColumnDrag: definition.features?.columnDrag, more,
    },
    Pagination: { source: table, more },
    SelectionBar: { source: table },
    ColumnVisibilityMenu: { table },
    AppliedFiltersButton: { search, onApply: search.apply },
    FilterModalButton: { search },
    SortControl: { source: table, columns: definition.columns },
    CardContent: { source: table, more },
    ExportButtons: { table, fetchAll: bundle.fetchAllRows },
    ShareMenu: urlSync && { urlSync },
    SearchField: { search },
    SearchBar: { search },
  };
}
