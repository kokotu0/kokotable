/**
 * 표 옵션 · 표 객체의 공개 모양.
 *
 * 필수는 자료 자리(`rows` · `getRows` 중 하나)와 `columns` 둘이다. 안쪽 엔진은 이 옵션을 `TableDefinition` 으로 바꿔(`normalize.ts`) 읽는다.
 */
import type { TableMore } from "../pagination/infinite";
import type { ReactNode } from "react";
import type { RowData, TableOptions } from "@tanstack/react-table";
import type { TableRequest, TableResponse } from "../contract";
import type { GroupingTransform } from "../grouping/transforms";
import type { CascadeGrouping } from "../grouping/cascade";
import type { ExpandState, FlatItem, GroupPath } from "../grouping/grouping";
import type { FilterOperator } from "../filters/operators";
import type { EditActivate } from "../defaults";
import type { TableMode } from "../types/data";
import type { VirtualColumnSpec } from "../formulaColumns/types";
import type { Path, TableColumnDefs } from "../types/column";
import type { DataTable } from "../types/table";
import type { UrlSync } from "../state/useUrlSync";
import type { SearchHistory } from "../state/useSearchHistory";
import type {
  TableRememberOption, TableRowActions, TableRowDetail, TableRowNumbers, TableRowSelect, TableUrlSyncOptions,
} from "../definition/types";

/** 표 기능 — 기본으로 묶기만 꺼져 있다 */
export type TableFeature =
  | "sort" | "multiSort" | "filters" | "search" | "page" | "group"
  | "columnMenu" | "columnDrag" | "columnResize" | "columnVisibility" | "appliedFilters";

/** 표 옵션 `embed` 의 객체 꼴 */
export interface TableEmbed {
  /** "원본에서 열기" 링크 — 없으면 지금 주소에서 `embed` 파라미터를 뺀 것. `false` 면 링크를 두지 않는다 */
  href?: string | false;
}

/** 필터를 입력 즉시 걸지, '검색' 버튼으로 걸지 */
export type ApplyMode = "instant" | "button";

/** 정렬 열 — `"price"` 는 오름차순, `"-price"` 는 내림차순 */
export type SortKey<T> = Path<T> | `-${Path<T>}` | (string & {});

/** 묶음 한 줄 — `getRows` 가 묶음 단계(path 깊이 < 묶은 열 수)에서 돌려준다 */
export interface GroupRow {
  /** 묶은 열 id */
  key: string;
  /** 그 묶음의 값 */
  value: unknown;
  /** 묶음 안의 행 수 */
  count: number;
  /** 열 id → 집계 이름 → 값 (`{ amount: { sum: 1200 } }`) */
  aggregates?: Record<string, Record<string, unknown>>;
}

/**
 * `getRows` 의 결과 — 셋 중 하나.
 * - `{ rows, total? }` 행 단계. `total` 이 없으면 받은 수
 * - `{ groups, total? }` 묶음 단계. `total` = 그 단계의 묶음 수
 * - `TableResponse` koko 계약 응답 본문 그대로 (`{ data, meta, groups }`)
 */
export type GetRowsResult<T> =
  | { rows: T[]; total?: number }
  | { groups: GroupRow[]; total?: number }
  | TableResponse<T>;

/**
 * 서버에 조건마다 묻는 함수 — 걸린 조건(`TableRequest`)과 취소 신호를 받아 `GetRowsResult` 를 돌려준다.
 * 보내는 도구는 앱 것 그대로 — fetch · axios · 생성된 SDK 무엇이든. 400 을 따로 보이려면 오류에 `status` 를 싣는다(axios 오류는 그대로 된다).
 * 재시도가 필요하면 함수 안에서 한다.
 */
export type GetRows<T> = (request: TableRequest, ctx: { signal: AbortSignal }) => Promise<GetRowsResult<T>>;

/**
 * 자료 자리 — 둘 중 하나만. `rows` 면 클라이언트(브라우저가 거르고 정렬), `getRows` 면 서버(조건마다 부른다).
 * 마운트 뒤에는 바꿀 수 없다 — 바꾸려면 React key 로 새로 마운트한다.
 *
 * 감싸는 훅이 자료 자리만 받을 때 쓴다: `function useOrdersTable(source: TableSource<Order>)`.
 */
export type TableSource<T> =
  | { /** 이미 있는 행. `undefined` 는 받는 중 */ rows: T[] | undefined; getRows?: never }
  | { /** 조건마다 부르는 함수 — `(request, { signal }) => api.orders(request, signal)` */ getRows: GetRows<T>; rows?: never };

/** 묶기 기준 하나 — 열 id, 또는 묶는 단위 · 단계 방식을 함께 */
export type GroupByEntry<T> = Path<T> | (string & {}) | { id: Path<T> | (string & {}); transform?: GroupingTransform; cascade?: CascadeGrouping };

/** 처음 상태 — 말하듯 적는다. 엔진 모양은 안에서 만든다 */
export interface TableInitial<T> {
  /** 처음 쪽(0부터) */
  page?: number;
  /** 쪽 크기 — 없으면 앱 기본값 */
  pageSize?: number;
  /** 정렬 — `"-idx"` · `["district", "-price"]` */
  sort?: SortKey<T> | ReadonlyArray<SortKey<T>>;
  /** 열 id → 필터 값 */
  filters?: Record<string, unknown>;
  /** 열 id → 연산자 */
  operators?: Record<string, FilterOperator>;
  /** 같은 열을 한 번 더 거르는 단계 필터 — 계약 모양 그대로(드묾) */
  filterStages?: TableRequest["filterStages"];
  /** 위쪽 검색창의 처음 값 */
  search?: string;
  /** 처음 묶기 */
  groupBy?: ReadonlyArray<GroupByEntry<T>>;
  /** 묶음을 몇 단계까지 펼쳐 둘지 — 두 모드 같은 뜻(1 = 맨 위 묶음만 펼침) */
  expand?: number | "all";
  /** 처음 식 열 — 순서대로 `vc_1` · `vc_2` … 자리에 놓인다. 두 모드 같은 뜻(`formulaColumns` 와 같다) */
  formulaColumns?: ReadonlyArray<{ name: string; expr: string; type?: VirtualColumnSpec["type"] }>;
}

/** 선택 — 켜면 앞에 고르기 칸, 고른 행이 있으면 일괄 작업 막대 */
export type TableSelectOption<T extends RowData> = boolean | (Omit<TableRowSelect<T>, "actions"> & {
  /** 고른 행이 있을 때 막대에 놓을 일괄 작업 — 고른 행과 표 객체를 받는다(내보내기 · 선택 지우기에 쓴다) */
  actions?: (rows: T[], table: KokoTableInstance<T>) => ReactNode;
});

/** 칸 오류 — 행 id → 열 id → 문구. 키가 행 id 라 정렬하거나 쪽을 넘겨도 오류가 그 행에 붙는다 */
export type CellErrors = Readonly<Record<string, Readonly<Record<string, string>>>>;

/** 사용자가 화면에서 식을 적어 더하는 열 — 서버 모드는 서버가, 클라이언트 모드는 표 엔진이 같은 뜻으로 계산한다 */
export type TableFormulaColumns = boolean | {
  /** 한 번에 둘 수 있는 식 열 수 (기본 10) */
  max?: number;
  /** 식 열 카드에 필터 입력을 붙인다 (기본 true) */
  filter?: boolean;
  /** 식을 바꾸면 바로 조회할지, '검색' 버튼으로 걸지 (기본 instant) */
  apply?: ApplyMode;
};

/**
 * 편집 조정 — 열에 `edit` 가 하나라도 있으면 편집이 켜진다(기본 칸 편집). 이 옵션은 방식 · 몸짓 · 확정만 바꾼다.
 */
export interface TableEdit<T> {
  /** `"cell"` 칸 하나(기본) · `"row"` 행 전체를 입력으로 · `"modal"` 행 두 번 누름으로 편집 창 */
  mode?: "cell" | "row" | "modal";
  /** 칸 편집으로 들어가는 몸짓 — 없으면 앱 기본값(`defaults.editActivate`), 그것도 없으면 `"doubleClick"` */
  activate?: EditActivate;
  /**
   * 값 확정 — 자기 `edit.onCommit` 이 없는 열에서 불린다(열의 것이 이긴다). Promise 면 기다리는 동안 칸을 흐리게, 거부되면 되돌리고 오류를 보인다.
   * 칸 편집에서 이것 없이 `onSave` 만 주면 고친 칸 하나를 담은 `onSave(patch, row)` 를 대신 부른다.
   */
  onCommit?(value: unknown, row: T, columnId: string): void | Promise<unknown>;
  /** 편집 취소 — 칸 · 행 편집을 그만두거나, 기본 편집 창을 저장하지 않고 닫을 때 */
  onCancel?(row: T): void;
  /** row · modal 방식에서 편집에 들어갈 때 */
  onEditRow?(row: T): void;
  /** row 방식에서 편집 중인 행 id (제어형). 없으면 행 두 번 누름이 정한다 */
  rowId?: string | null;
  /**
   * 행마다 편집을 허락할지 — `false` 인 행은 칸이 입력으로 바뀌지 않고(늘 입력 · 스위치 칸도 보기로), 행 · 편집 창 편집에도 들어가지 않는다.
   * 없으면 모든 행. 예: `enabled: (row) => row.status !== "완료"`
   */
  enabled?(row: T): boolean;
  /**
   * 행 저장 — row 방식의 '저장' 단추와 편집 창의 '저장'이 부른다. 칸 편집은 `onCommit` 이 없을 때 고친 칸마다 부른다.
   * `patch` 에는 **바뀐 칸만** 담긴다(점 경로 열은 그 모양대로 중첩).
   * 이것을 주면 row 방식은 칸마다 확정하지 않고 모았다가 저장 때 한 번에 넘긴다. Promise 면 기다리는 동안 단추를 막고, 거부되면 편집을 닫지 않고 오류를 보인다.
   * 없으면 편집 창은 바뀐 칸마다 `onCommit`(없으면 원본에 직접 쓰기)을 부른다.
   */
  onSave?(patch: Partial<T>, row: T): void | Promise<unknown>;
  /**
   * 새 행 — 주면 표 위에 '추가' 단추가 생기고, 같은 편집 창을 빈 값으로 연다. `values` 는 입력한 칸만 담는다.
   * 행을 실제로 넣는 것(자료 배열 · 서버 요청 뒤 다시 조회)은 앱 몫이다. Promise 규칙은 `onSave` 와 같다.
   */
  onCreate?(values: Partial<T>): void | Promise<unknown>;
  /** 행 삭제 — 주면 행 끝에 '삭제' 단추가 생기고, 확인 창을 거쳐 부른다. 지우는 것은 앱 몫이다 */
  onDelete?(row: T): void | Promise<unknown>;
  /**
   * 행 끝 글자 단추('수정' · '삭제', 편집 중 '저장' · '취소') — 기본은 `onSave` · `onCreate` · `onDelete` 가운데 하나라도 있으면 켠다.
   * '수정'은 row · modal 방식에서만, '삭제'는 `onDelete` 가 있을 때만 보인다. 행 작업 열(`rowActions`)이 있으면 그 앞에 놓인다.
   */
  actions?: boolean;
}

/** 표 옵션의 자료 자리를 뺀 나머지 */
export interface TableSettings<T extends RowData> {
  /** 열 — `defineColumns` 로 만든 배열. 모듈 상수로 두거나 메모한다 */
  columns: TableColumnDefs<T>;
  /** 이름 — 설정 기억(`remember`) · 프리셋. 없으면 이 화면 안에서만 산다 */
  key?: string;
  /** 위쪽 검색창이 뒤지는 열. 기본: 선언한 글자 열 전부 */
  searchIn?: ReadonlyArray<Path<T> | (string & {})>;
  /** 필터를 거는 때. 기본: 앱 기본값(내장 `"button"`) */
  apply?: ApplyMode;
  /** 처음 상태 */
  initial?: TableInitial<T>;
  /** 표 기능 — 앱 기본값보다 우선. 내장값은 group만 false */
  features?: Partial<Record<TableFeature, boolean>>;
  /**
   * 무한 스크롤 — 표 끝까지 내리면 다음 행(`initial.pageSize` 만큼)을 이어 받는다. 쪽 번호 대신 받은 건수를 보인다.
   * 묶은 동안에는 맨 위 그룹을 쪽으로 나눈다. 상태는 `table.more`.
   */
  infinite?: boolean;
  /** 개별 열에서 group을 생략했을 때의 묶기 허용 여부. 내장값은 false */
  columnDefaults?: { group?: boolean };
  /** 행 id. 기본: 앱 기본값 → 자료의 `id` → `idx` → 순번 */
  rowId?: (row: T, index: number) => string;
  /** 행 펼침 — 펼친 행 아래 그릴 내용 */
  detail?: ((row: T) => ReactNode) | TableRowDetail<T>;
  /** 행 선택 · 일괄 작업 */
  select?: TableSelectOption<T>;
  /** 행 끝의 작업 메뉴 */
  rowActions?: TableRowActions<T>;
  /** 행 번호 칸 */
  rowNumbers?: boolean | TableRowNumbers;
  /** 편집 조정 — 열의 `edit` 가 편집을 켜고, 이것은 방식 · 확정을 바꾼다 */
  edit?: TableEdit<T>;
  /**
   * 다른 페이지 안(노션 `/embed` · iframe)에 띄우는 모양 — 조건 칸 · 검색창 · 열 도구 · 묶기 막대를 접고, 편집 · 선택 · 행 작업을 끄고,
   * 맨 아래에 "원본에서 열기" 링크를 둔다. 걸린 조건(링크의 `tp` · `initial`)과 정렬 · 쪽은 그대로다.
   * `features` 에 직접 켠 것은 이긴다. 링크로 켜려면 `embed: new URLSearchParams(location.search).has("embed")`.
   */
  embed?: boolean | TableEmbed;
  /** 사용자가 식을 적어 더하는 열 — 두 모드 같은 뜻으로 계산한다 */
  formulaColumns?: TableFormulaColumns;
  /** 열 폭 · 순서 기억 (`key` 필요) */
  remember?: TableRememberOption;
  /** 조건을 주소에 — 파라미터 이름은 `paramKey`(기본 `tp`) */
  urlSync?: boolean | TableUrlSyncOptions;
  /** 조건 되돌리기 */
  history?: boolean | { limit?: number };
  /** 칸 오류 — 그 칸에 빨간 테두리와 문구 툴팁을 붙인다(서버 검증 결과 등) */
  cellErrors?: CellErrors;
  /** TanStack 표 옵션 — 엔진 탈출구 */
  tanstack?: Partial<TableOptions<T>>;
}

/**
 * `useKokoTable` 의 옵션 — 자료 자리(`rows` · `getRows` 중 하나)와 나머지.
 *
 * ```tsx
 * const table = useKokoTable({ getRows: fetchOrders, columns, initial: { pageSize: 50, sort: "-ordered_at" } });
 * ```
 * @see demo-site/docs/guides/data-modes.md#같은-선언-두-모드
 */
export type KokoTableOptions<T extends RowData> = TableSource<T> & TableSettings<T>;

/** 조회 상태 */
export type TableStatus = "loading" | "refreshing" | "error" | "ready";

/** 지금 조건 스냅숏 — 속을 들여다보지 않고 저장했다가 `restore` 에 돌려준다 */
export type TableState = { readonly __kokoTableState: true } & Record<string, unknown>;

/** 필터 — 입력칸이 보이는 값 */
export interface TableFilters {
  /** 열 id → 값 */
  readonly values: Readonly<Record<string, unknown>>;
  /** 열 id → 연산자 — 열의 기본 연산자와 다른 것만(`initial.operators` 와 같은 모양) */
  readonly operators: Readonly<Record<string, FilterOperator>>;
  /**
   * 하나: `set("district", ["강남구"])`, 여럿: `set({ built: 2015, households: 1000 })`.
   * 입력칸의 값을 바꾼다 — `apply: "button"`(기본)이면 `table.apply()` 를 불러야 조회에 걸린다.
   */
  set(id: string, value: unknown, operator?: FilterOperator): void;
  set(values: Record<string, unknown>): void;
  /** 하나 또는 전부 지우기 — `set` 처럼 `apply: "button"` 이면 `table.apply()` 가 필요하다 */
  clear(id?: string): void;
}

/** 묶기 */
export interface TableGroup<T> {
  /** 묶은 열 (위 → 아래) */
  readonly by: readonly string[];
  /** 묶을 열을 바꾼다. 위 단계부터 적고, 빈 배열이면 묶기를 푼다. */
  set(by: ReadonlyArray<GroupByEntry<T>>): void;
  /** 화면 순서로 편 묶음 · 행 */
  readonly items: ReadonlyArray<FlatItem<T>>;
  /** 펼침 상태 */
  readonly expand: ExpandState | undefined;
  /** 묶음 안의 '더 보기' — 다음 행이나 하위 묶음을 이어 보인다. 두 모드 모두 있다 */
  loadMore?: (path: GroupPath) => void;
  /** 서버 묶기 — 받지 못한 묶음 다시 부르기 */
  retry?: (path: GroupPath) => void;
}

/** `useKokoTable` 이 돌려주는 표 — `<KokoTable table={table} />` 에 넘긴다 */
export interface KokoTableInstance<T extends RowData> {
  /** 지금 쪽의 행 — 무한 스크롤(`infinite`)이면 지금까지 받은 행 전부 */
  readonly rows: T[];
  /** 조건에 맞는 전체 건수 — 묶은 표면 맨 위 그룹의 수 */
  readonly total: number;
  /** `"loading"` 첫 로드 · `"refreshing"` 행을 둔 채 재조회 · `"error"` (행이 있으면 그대로 둔다) · `"ready"` */
  readonly status: TableStatus;
  /** 조회가 실패한 까닭. 성공하면 `undefined`. */
  readonly error: Error | undefined;
  /** 요청이 나가 있는가 — 조건이 그대로인 배경 재조회도 참 */
  readonly fetching: boolean;
  /** 다시 부른다 — 서버 모드는 기억해 둔 결과를 비우고 지금 조건을 다시 받는다 */
  refetch(): void;
  /** `"client"`(`rows` 를 준 표) 또는 `"server"`(`getRows` 를 준 표). */
  readonly mode: TableMode;

  /** 필터 값을 읽고 바꾼다. */
  readonly filters: TableFilters;
  /** 위쪽 검색창 — `set` 은 검색어 칸을 바꾼다. `apply: "button"`(기본)이면 `table.apply()` 를 불러야 조회에 걸린다 */
  readonly search: { readonly text: string; set(text: string): void };
  /** 정렬 — `by` 는 `["status", "-amount"]` 꼴이고, `set` 은 바로 조회에 걸린다. */
  readonly sort: { readonly by: readonly string[]; set(by: SortKey<T> | ReadonlyArray<SortKey<T>>): void };
  /** 쪽 — `index` 는 0부터. `set` 에 `size` 만 주면 첫 쪽으로 간다. */
  readonly page: { readonly index: number; readonly size: number; set(page: { index?: number; size?: number }): void };
  /** 전체 쪽 수. 행이 없어도 1이다. */
  readonly pageCount: number;
  /** 무한 스크롤(`infinite`)의 상태와 `load()` — 켜지 않았거나 묶은 동안에는 없다 */
  readonly more?: TableMore;
  /** 묶기 — 묶은 열, 펼침 상태, 화면 순서로 편 줄. */
  readonly group: TableGroup<T>;
  /** 선택 — `ids` 가 기준, `rows` 는 불러온(지금 쪽) 행만 */
  readonly selection: { readonly ids: readonly string[]; readonly rows: T[]; set(ids: readonly string[]): void; clear(): void };
  /** `apply: "button"` — 입력을 건다 */
  apply(): void;
  /** `apply: "button"` — 아직 걸지 않은 입력이 있는가 */
  readonly unapplied: boolean;
  /** 처음 상태로 */
  reset(): void;
  /** 지금 조건 스냅숏 */
  readonly state: TableState;
  /** 스냅숏으로 되돌린다 */
  restore(state: TableState): void;

  /** 걸려 있는 조건 — 피벗 · 서버 호출이 읽는다 */
  readonly request: TableRequest;
  /** 조건에 맞는 전체 행 (내보내기 · 피벗). 서버가 알려 준 전체 건수보다 적게 오면 오류를 던진다 */
  fetchAll(): Promise<T[]>;

  /** `urlSync` 를 켰을 때 주소와 이어진 상태. 공유 주소를 만든다. */
  readonly urlSync: UrlSync | undefined;
  /** `history` 를 켰을 때 조건 되돌리기 · 다시 하기. */
  readonly history: SearchHistory | undefined;
  /** TanStack 표 인스턴스 — 엔진을 직접 쓸 때 */
  readonly tanstack: DataTable<T>;
}
