import type { RowData, Table, TableOptions } from "@tanstack/react-table";
import type { TableColumnDefs } from "./column";
import type {
  ContentSource, FilterSource, PaginationSource, SelectionSource, SortSource,
} from "./sources";
import type { TableSearch } from "../state/search";
import type { FieldErrors, TableData } from "./data";

/**
 * `useDataTable` 이 받는 옵션 — 열 정의, 검색 상태(1층), 데이터(2층)를 TanStack 인스턴스(3층)에 잇는다.
 * `tableOptions` 로 TanStack 원본 옵션을 그대로 넘길 수 있다.
 */
export interface DataTableOptions<T extends RowData> {
  /** 표의 열 정의 목록. */
  columns: TableColumnDefs<T>;
  /** 검색 상태와 조건 변경 API. */
  search: TableSearch<T>;
  /** 현재 조회 결과와 로딩 상태. */
  data: TableData<T>;
  /** 행 ID·열 ID별 셀 오류. */
  fieldErrors?: FieldErrors;
  /** TanStack 원본 옵션 통과구 — 이 패키지가 감싸지 않은 기능을 그대로 쓴다 */
  tableOptions?: Partial<TableOptions<T>>;
}

/**
 * 3층 — TanStack 인스턴스에 1·2층을 연결한 것. **선택 사항이다.**
 *
 * 1·2층만으로 필터·페이지네이션·데이터가 전부 성립하므로, 결과를 카드나 차트로
 * 그리는 화면은 이 층을 만들지 않아도 된다.
 *
 * `search`(1층) / `data`(2층) 를 프로퍼티로 얹기만 하고 `getState()` 는 TanStack 그대로다.
 * `useDataTable` 이 만들고, `useClientTable`·`useServerTable` 번들의 `table` 이 이것이다.
 *
 * @see demo-site/docs/guides/headless.md
 */
// 기존 `extendTableInstance` 는 렌더마다 `getState` 를 다시 감쌌는데, TanStack
// 인스턴스는 `useState(() => createTable(...))` 로 생애 내내 같은 객체라서
// 래퍼가 렌더 수만큼 중첩됐다 (`getState()` 한 번에 스프레드 N회).
export type DataTable<T extends RowData> = Table<T> & {
  search: TableSearch<T>;
  data: TableData<T>;
  fieldErrors?: FieldErrors;
};

/**
 * `FilterArea` 등이 받는 값. 테이블 인스턴스든 검색 상태든 상관없다.
 *
 * 표 화면은 `table={table}`, 카드 화면은 `source={search}` 로 넘길 수 있다.
 */
export type AnyFilterSource<T extends RowData> = FilterSource | Table<T> | DataTable<T>;
/** 페이지 영역(`Pagination`)이 받는 값 — 페이지 소스, TanStack 인스턴스, `DataTable` 가운데 무엇이든 된다. */
export type AnyPaginationSource<T extends RowData> = PaginationSource | Table<T> | DataTable<T>;
/** 선택 영역(`SelectionBar`)이 받는 값 — 선택 소스, TanStack 인스턴스, `DataTable` 가운데 무엇이든 된다. */
export type AnySelectionSource<T extends RowData> = SelectionSource<T> | Table<T> | DataTable<T>;
/** 본문 영역(`CardContent` 등)이 받는 값 — 내용 소스, TanStack 인스턴스, `DataTable` 가운데 무엇이든 된다. */
export type AnyContentSource<T extends RowData> = ContentSource<T> | Table<T> | DataTable<T>;
/** 정렬 조작(`SortControl`)이 받는 값 — 정렬 소스, TanStack 인스턴스, `DataTable` 가운데 무엇이든 된다. */
export type AnySortSource<T extends RowData> = SortSource | Table<T> | DataTable<T>;
