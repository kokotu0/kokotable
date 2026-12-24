import type { TableMore } from "../pagination/infinite";
import type { UrlSearchStateFallback } from "../state/useUrlSync";
import type { SanitizeSearchStateOptions } from "../state/sanitizeSearchState";
import type { SearchMode } from "../defaults";
import type { ReactNode } from "react";
import type { RowData, TableOptions } from "@tanstack/react-table";
import type { TableColumnDefs } from "../types/column";
import type { FieldErrors, TableData, TableMode, TableQueryFn } from "../types/data";
import type { ClientTableStatus } from "../hooks/useTableData";
import type { FilterOperator } from "../filters/operators";
import type { TableRequest, TableResponse } from "../contract";
import type { SearchState, TableSearch } from "../state/search";
import type { DataTable } from "../types/table";
import type { ExpandState, FlatItem, GroupPath } from "../grouping/grouping";
import type { AggregationSpec } from "../grouping/aggregate";
import type { UrlSync } from "../state/useUrlSync";
import type { SearchHistory } from "../state/useSearchHistory";
import type { TableEdit, TableEmbed } from "../options/types";
import { columnKey } from "../columnFilters/deriveOperators";
import { flattenColumnDefs } from "../columns/read";

/**
 * 표 옵션 — `useKokoTable(옵션)` 에 넘기는 객체.
 *
 * 필요한 것만 채운다: 열 · 기본값 · 서버 연결(`server`) 또는 자료(`data`) · 기능(`features`) · 그룹핑 · URL 동기화.
 * `data` 를 주면 클라이언트 모드, `server` 를 주면 서버 모드다. 화면은 `<KokoTable table={…} />`(`kokotable/table`)가
 * 옵션의 `row` · `features` 대로 그린다.
 *
 * 옵션 객체는 컴포넌트 안에서 렌더마다 새로 만들어도 된다. 열 배열만 모듈 상수로 두거나 메모한다.
 * 여러 화면이 같은 옵션을 쓰면 `tableOptions({ … })` 로 모아 두고 펼쳐 넘긴다.
 */
export interface TableDefinition<T extends RowData> {
  /** 화면 식별자 — 서버 캐시 키 접두·URL·프리셋 저장 키의 기준 */
  key: string;
  /**
   * 열 빌더를 buildColumns로 만든 열 정의. 필터·정렬·그룹·셀 표시가 같은 정의를 읽는다.
   */
  columns: TableColumnDefs<T>;
  /**
   * 미지정이면 `server` 유무로 판단한다
   * @default server가 있으면 "server", 없으면 "client"
   */
  mode?: TableMode;
  /**
   * 클라이언트 모드 원본 배열
   * @default [] (클라이언트 모드)
   */
  data?: T[];
  /**
   * 서버 모드 — `queryFn` 이 있어야 한다
   * @default 없음
   */
  server?: TableServerOptions<T>;

  // ── 검색 기본값 ──
  /**
   * 검색 상태 초기값. grouping.initial·aggregation이 빈 항목을 채우고 URL 동기화 값이 마지막에 덮는다.
   * @default 첫 페이지·앱 pageSize·열의 기본 필터와 연산자
   */
  initial?: Partial<SearchState>;
  /**
   * 컬럼 기본 연산자를 덮어쓸 초기값
   * @default 열의 기본 연산자
   */
  initialOperators?: Record<string, FilterOperator>;
  /**
   * 검색 방식. 미지정이면 앱 기본값(`<KokoProvider defaults={{ apply }}>`, 내장 "button").
   * `{ mode: "auto", debounceMs: 300 }` 이면 입력하면 debounce 뒤 자동 조회(검색 버튼 없음).
   * @default 앱 searchMode (내장 "button"); auto 지연은 앱 debounceMs (내장 300), button 즉시조회 지연은 0
   */
  search?: { mode?: SearchMode; debounceMs?: number; alwaysSendAggregation?: boolean };
  /**
   * @deprecated 현재 동작함. `search.debounceMs` 를 쓰세요. 둘 다 있으면 search.debounceMs가 우선합니다.
   * @default search.debounceMs → auto는 앱 debounceMs (내장 300), button 즉시조회는 0
   */
  debounceMs?: number;
  /**
   * 클라이언트 모드 전역검색 대상 경로. 미지정이면 선언된 텍스트 계열 컬럼 전부
   * @default 선언된 텍스트 계열 열 경로
   */
  globalFilterFields?: string[];
  /**
   * `inPeriod` 기준 시각 (클라이언트 모드)
   * @default 조회 시각 (new Date())
   */
  now?: Date;
  /**
   * 원본 배열(`data`)의 조회 상태 — **클라이언트 모드에서 배열을 비동기로 받는 화면용**.
   *
   * 미지정이면 지금과 같다(조회 중이 아님). 넘기면 `bundle.data` 에 그대로 실려
   * 스켈레톤·진행 막대·`dimWhileLoading`·에러 UI 가 살아난다.
   * @default 조회 중 아님·오류 없음
   */
  status?: ClientTableStatus;

  // ── 애드온 ──
  /**
   * URL 동기화(`tp=`). `true` 면 기본 키, 객체면 키·구 스킴 키 지정
   * @default false
   */
  urlSync?: boolean | TableUrlSyncOptions;
  /**
   * 사용자 설정 기억 — 컬럼 폭·순서·표시·고정·페이지 크기·그룹 컬럼 배치를 표 `key` 별로
   * 클라이언트(localStorage)에 남겨 다음 방문 때 되살린다.
   * 프리셋(검색 조건 저장)과는 별개다. `include` 로 항목을 고른다.
   *
   * `urlSync` 옆에 있는 이유: 이건 **상태를 어디에 남기나** 축이지 렌더 기능 토글이 아니다.
   * `features.remember` 는 과도기 호환으로 계속 받지만, **둘 다 있으면 이쪽이 이긴다.**
   * @default features.remember → 앱 remember → 없음
   */
  remember?: TableRememberOption;
  /**
   * 검색 조건 이력(뒤로/앞으로)
   * @default false
   */
  history?: boolean | { limit?: number };
  /**
   * 그룹핑 활성화·초기 그룹 열·배치 크기·집계와 펼침 옵션.
   * @default 없음 (그룹핑 끔)
   */
  grouping?: TableGroupingOptions;

  // ── 행 ──
  /**
   * 행의 칸 — 행 id · 선택 · 펼침(상세 패널) · 행 작업 · 행 번호. 열의 칸이 열 정의에 모이듯 행의 칸은 여기 모인다.
   * 렌더러(`KokoTableScreen`)가 이것으로 표시 전용 열(선택·펼침·작업·번호)을 만든다. 자세한 규칙은 `demo-site/docs/guides/rows.md`.
   * @default 앱 getRowId → 자료의 id → 행 순번; 선택/상세/작업/번호 열 없음
   */
  row?: TableRowDefinition<T>;

  // ── 렌더 기능 토글 (렌더러가 읽는다) ──
  /**
   * 표 전체의 것 — 밀도·가상화·열 메뉴·열 끌기 …. 행의 칸은 `row` 에 둔다
   * @default 각 기능의 내장값·Provider defaults
   */
  features?: TableFeatures<T>;
  /**
   * 편집 조정(표 옵션 `edit`) — 편집은 열의 `edit` 가 켠다
   * @default 없음 (편집 열이 있으면 칸 편집)
   */
  edit?: TableEdit<T>;
  /** 임베드 모양(표 옵션 `embed`) — "원본에서 열기" 링크, 임베드가 접은(앱은 켠) 조건 칸 */
  embed?: TableEmbed & { folded?: { filters: boolean; search: boolean } };

  // ── 3층 ──
  /**
   * 칸 오류 — 행 id → 열 id → `{ message, type }`. 정렬·쪽 넘김 뒤에도 그 행에 붙는다.
   * @default 없음
   */
  fieldErrors?: FieldErrors;
  /**
   * TanStack 원본 옵션 통과구 — `row`·`features` 가 만든 값 위에 덮인다(`row.id` 만은 이것보다 우선)
   * @default 정의·앱 기본값에서 파생
   */
  tableOptions?: Partial<TableOptions<T>>;
}

/**
 * 표 정의의 `server` 묶음 — 서버 모드의 조회 함수 `queryFn` 과 범위 · 신선도 · 응답 가공을 담는다.
 * 이것이 있고 `mode` 가 없으면 서버 모드가 된다.
 */
export interface TableServerOptions<T extends RowData> {
  /**
   * TableRequest와 취소 signal을 받아 TableResponse를 반환하는 조회 함수.
   */
  queryFn: TableQueryFn<T>;
  /**
   * 범위 — `definition.key` 뒤에 붙는다: 최종 키는 `[key, ...queryKey, request]`. 범위가 바뀌면 앞 행을 보이지 않는다.
   * @default []
   */
  queryKey?: readonly unknown[];
  /**
   * 응답 가공 — 기억에 들어가기 전에 한 번 적용된다 (`select` 와 달리 렌더마다 돌지 않는다)
   * @default 없음
   */
  transformResponse?: (response: TableResponse<T>, request: TableRequest) => TableResponse<T>;
  /**
   * 조건이 바뀌어 재조회하는 동안 이전 행을 유지한다 (기본 true)
   * @default true
   */
  keepPreviousData?: boolean;
}

/** 표 정의의 `urlSync` 객체 꼴 — 주소창 키(기본 `tp`), 다른 스킴의 폴백 디코더, 공유 링크 값 정규화 옵션을 정한다. */
export interface TableUrlSyncOptions {
  /** 기본 `tp` */
  paramKey?: string;
  /** koko 인코딩으로 읽히지 않을 때의 폴백 디코더 */
  fallback?: UrlSearchStateFallback;
  /**
   * 주소창 값 정규화 옵션 — 공유 링크는 남이 만든 값이라 늘 `sanitizeSearchState` 를 거친다(끌 수 없다).
   * 페이지 크기 상한(`maxPageSize`, 기본 1000)·"전체"(`allowAll`)·식 열이 참조할 수 있는 필드(`virtualColumnFields`)를 여기서 연다.
   *
   * ```ts
   * useKokoTable({ …, urlSync: { sanitize: { maxPageSize: 5000, allowAll: true } } })
   * ```
   */
  sanitize?: SanitizeSearchStateOptions;
}

/** 표 정의의 `grouping` 묶음 — 그룹핑을 켜고 첫 그룹 컬럼, 서버 배치 크기, 집계, 처음 펼칠 깊이를 정한다. */
export interface TableGroupingOptions {
  /** 표에서 그룹핑을 사용할지 여부. */
  enabled: boolean;
  /** 마운트 시 그룹 컬럼 (상위 → 하위). `initial.grouping` 이 있으면 그쪽이 우선 */
  initial?: string[];
  /**
   * 그룹 "더 보기" 배치 크기 — 펼친 그룹의 하위를 한 번에 이만큼 보인다(서버는 이만큼 받아 온다, 클라이언트는 가진 행을 이만큼씩 그린다).
   * **미지정이면 현재 페이지 크기(`pagination.pageSize`)를 따른다** — 목록에서 한 번에 보던 만큼 그룹도 보인다. 명시하면 그 값으로 고정되고,
   * 그때만 그룹 설정 팝오버에 배치 크기 선택이 보인다.
   */
  batchSize?: number;
  /** 집계 명세. 미지정이면 컬럼 `meta.enableAgg/aggregations` 에서 파생한다 */
  aggregation?: AggregationSpec;
  /**
   * 마운트 시 펼친 채 시작한다.
   *
   * 클라이언트 그룹핑은 전부 펼친다. **서버 그룹핑은 첫 응답의 노드를 1단계까지 펼쳐 받아 온다** —
   * 깊이를 정하려면 `initialExpandDepth` 를 쓴다(두 모드 같은 뜻).
   */
  initialExpanded?: boolean;
  /**
   * 마운트 시 이 깊이까지 펼친다(1 = 맨 위 묶음만) — 두 모드 같은 뜻. 서버 그룹핑에서 `initialExpanded: true` 는 1 과 같다.
   *
   * 서버는 단계 펼치기(`expandToDepth`)와 같은 경로라 동시 요청 수 제한도 같다. 클라이언트는 주면 `initialExpanded` 보다 우선한다.
   */
  initialExpandDepth?: number;
}

/** 기억할 화면 설정 항목 — 표의 `remember: { include }` 에 적는 이름이다 */
export type TableRememberField =
  | "columnSizing" | "columnOrder" | "columnVisibility" | "columnPinning" | "pageSize" | "groupedColumnMode"
  /** 그룹 행 집계 명세 — 그룹핑 설정(톱니)에서 바꾼 값 */
  | "aggregation";

/** 표 정의의 `remember` — `true` 면 화면 설정을 모두, `{ include }` 면 고른 항목만 표 `key` 별로 localStorage 에 기억한다. */
export type TableRememberOption = boolean | { include?: ReadonlyArray<TableRememberField> };

// ── 행 ──

/**
 * 행 쪽 콜백이 행 자료와 함께 받는 것. 칸 렌더러가 TanStack 인스턴스가 아니라 값을 받듯,
 * 정의에 적는 행의 판정·그리기 콜백도 `row.original` 을 꺼내지 않게 행 자료 `T` 와 이것을 받는다.
 */
export interface TableRowContext {
  /** 행 id (표의 `rowId` → 앱 기본 → 자료의 `id` 칸 → `idx` 칸 → 쪽 안 순번) */
  id: string;
  /** 쪽 안의 순번 (0부터) */
  index: number;
  /** 행이 선택되어 있는지 여부. */
  selected: boolean;
  /** 이 행이나 그룹이 펼쳐져 있는지 여부. */
  expanded: boolean;
}

/** `row.select` 의 객체 꼴 — 다중 · 단일 선택, 행 클릭 토글, 모두 고르기, 고를 수 있는 행 판정, 앱이 쥐는 선택을 정한다. */
export interface TableRowSelect<T extends RowData> {
  /** 고른 행이 있을 때 일괄 작업 막대에 놓을 것 (`select.actions`) */
  actions?: (rows: T[]) => ReactNode;
  /** 다중 선택 (기본 true). false 면 라디오 */
  multi?: boolean;
  /** 행 아무 곳을 눌러도 토글 */
  onRowClick?: boolean;
  /** 머리글의 '모두 고르기' (기본 true). 보이는 쪽의 행만 고른다 */
  selectAll?: boolean;
  /** 고를 수 있는 행 판정 */
  can?: (row: T, ctx: TableRowContext) => boolean;
  /** 고른 행 id 목록 — 주면 앱이 선택을 쥔다(`onSelectedChange` 와 짝) */
  selected?: string[];
  /** 선택이 바뀔 때 고른 행 id 목록. `selected` 없이 주면 표가 선택을 들고 알려만 준다 */
  onSelectedChange?: (ids: string[]) => void;
  /** 선택 열의 폭 */
  size?: number;
  /** 선택 열 id. 기본 `koko-row-select`. 렌더러는 `koko-row-` 로 시작하는 열만 표시 전용 열로 다루므로 그 접두를 지킨다 */
  id?: string;
}

/** `row.detail` — 펼친 행 아래 그릴 상세 패널(`render`)과 펼칠 수 있는 행 판정, 모두 펼치기 단추, 펼침 열 모양을 정한다. */
export interface TableRowDetail<T extends RowData> {
  /** 펼친 행 아래 패널 */
  render: (row: T, ctx: TableRowContext) => ReactNode;
  /** 펼칠 수 있는 행 판정 */
  can?: (row: T, ctx: TableRowContext) => boolean;
  /**
   * 머리글 "모두 펼치기" 버튼 (기본 true). 좌클릭은 토글, 우클릭은 메뉴 — 모두 펼치기 / 현재 페이지만 펼치기(페이지가
   * 둘 이상일 때) / 모두 접기. 문구는 `labels.ui.expandAll` · `expandPage` · `collapseAll`
   */
  expandAll?: boolean;
  /** 펼침 열의 폭 */
  size?: number;
  /** 펼침 단추 아이콘 크기(px). 없으면 렌더러의 작은 아이콘 */
  iconSize?: number;
  /** 펼침 열 id. 기본 `koko-row-expand`. 렌더러는 `koko-row-` 로 시작하는 열만 표시 전용 열로 다루므로 그 접두를 지킨다 */
  id?: string;
}

/** 행 작업 하나 — 작업 열의 단추와 오른쪽 클릭 메뉴 항목으로 함께 그려진다 */
export interface TableRowAction<T extends RowData> {
  /** 행 작업을 구분하는 ID. */
  id: string;
  /** 단추의 툴팁·접근명이자 메뉴 항목 문구 */
  label: string;
  /** 행 작업 버튼의 아이콘. */
  icon?: ReactNode;
  /** 원본 행과 선택·펼침 문맥을 받아 작업을 실행한다. */
  onClick: (row: T, ctx: TableRowContext) => void;
  /** 이 행에 보일지 (기본 보임) */
  show?: (row: T, ctx: TableRowContext) => boolean;
  /** 지우기처럼 되돌릴 수 없는 작업 — 빨강으로 그린다 */
  danger?: boolean;
}

/** 작업 열의 자리·머리글·폭 — 목록 꼴과 그리기 꼴이 같이 쓴다 */
export interface TableRowActionsColumn {
  /** 기본 `"last"` */
  position?: "first" | "last";
  /** 행 작업 열의 머리글.
   * @default ""
   */
  header?: ReactNode;
  /** 행 작업 열의 폭(px).
   * @default 96
   */
  size?: number;
  /** 열 id. 기본 `koko-row-actions` */
  id?: string;
}

/**
 * 행 작업 — 작업 목록 하나가 기본 꼴이다. 열의 자리를 바꾸려면 `{ items, position, … }`,
 * 작업 열을 자유롭게 그려야 하면 `{ render }`(이때는 오른쪽 클릭 메뉴에 항목이 생기지 않는다).
 */
export type TableRowActions<T extends RowData> =
  | ReadonlyArray<TableRowAction<T>>
  | (TableRowActionsColumn & { items: ReadonlyArray<TableRowAction<T>>; render?: never })
  | (TableRowActionsColumn & { render: (row: T, ctx: TableRowContext) => ReactNode; items?: never });

/** `row.numbers` 의 객체 꼴 — 행 번호 열의 머리글 · 폭 · 열 id 를 정한다. 기본 열 id 는 `koko-row-number` */
export interface TableRowNumbers {
  /** 행 번호 열의 머리글.
   * @default "#"
   */
  header?: ReactNode;
  /** 행 번호 열의 폭(px).
   * @default 56
   */
  size?: number;
  /** 행 번호 열의 ID.
   * @default "koko-row-number"
   */
  id?: string;
}

/** 표 정의의 `row` 묶음 — 행의 칸이 모이는 곳 */
export interface TableRowDefinition<T extends RowData> {
  /**
   * 행 id. 선택·펼침 상태와 편집 중인 행의 키다.
   * 없으면 `tableOptions.getRowId` → 앱 기본 `<KokoProvider defaults={{ rowId }}>` → 행 자료의 `id` 칸(글자·숫자) → 쪽 안 순번.
   * 순번이 되면 선택·펼침·편집을 켠 표는 한 번 경고하고, 쪽을 넘길 때 선택과 저장하지 않은 편집을 버린다. 편집은 그 줄의 내용이 바뀌어도 버린다.
   */
  id?: (row: T, index: number) => string;
  /** 행 선택 열 + 선택 바. `true` 면 기본값 */
  select?: boolean | TableRowSelect<T>;
  /** 펼침 열 + 상세 패널 */
  detail?: TableRowDetail<T>;
  /** 행 작업 열 + 오른쪽 클릭 메뉴 항목 */
  actions?: TableRowActions<T>;
  /** 행 번호 열 */
  numbers?: boolean | TableRowNumbers;
}

/** `row.actions` 를 열 옵션과 작업 목록 / 그리기로 푼다 */
export function resolveRowActions<T extends RowData>(actions: TableRowActions<T> | undefined): {
  column: TableRowActionsColumn;
  items?: ReadonlyArray<TableRowAction<T>>;
  render?: (row: T, ctx: TableRowContext) => ReactNode;
} | undefined {
  if (!actions) return undefined;
  if (isRowActionList(actions)) return { column: {}, items: actions };
  const { items, render, ...column } = actions;
  return { column, items, render };
}

function isRowActionList<T extends RowData>(actions: TableRowActions<T>): actions is ReadonlyArray<TableRowAction<T>> {
  return Array.isArray(actions);
}

/** `row.select` 를 객체로 — 꺼져 있으면 undefined */
export function resolveRowSelect<T extends RowData>(definition: TableDefinition<T>): TableRowSelect<T> | undefined {
  const select = definition.row?.select;
  if (!select) return undefined;
  return select === true ? {} : select;
}

// ── 기능 토글 ──

/** `features.virtualColumns` 의 객체 꼴 — 식 열 섹션의 슬롯 상한, 즉시 조회 여부, 카드의 필터 입력을 정한다. */
export interface TableVirtualColumnsFeature {
  /** 슬롯 상한 (기본 10) */
  maxSlots?: number;
  /** true(기본) — 카드 변경이 즉시 조회된다. false — 검색 버튼으로 적용 */
  applyImmediately?: boolean;
  /** 카드에 필터 입력을 붙인다 (기본 true) */
  enableFilter?: boolean;
}

/** 표 정의의 `features` — 밀도 · 가상화 · 셀 정렬 · 열 메뉴 · 열 끌기 · 전역검색처럼 렌더러가 읽는 표 전체의 기능 토글이다. */
export interface TableFeatures<T extends RowData> {
  /** 필터 구역을 그릴지 (`features.filters`, 기본 true) — 끄면 도구만 사라지고 처음 필터는 걸린다 */
  filters?: boolean;
  /** 쪽 막대를 그릴지 (`features.page`, 기본 true) */
  page?: boolean;
  /** 쪽 대신 이어 받기 (표 옵션 `infinite`) */
  infinite?: boolean;
  /** 묶기 도구(묶기 막대 · 열 메뉴의 묶기)를 그릴지 (`features.group`, 공개 표 옵션 기본 false) — 끄면 처음 묶기만 걸린다 */
  group?: boolean;
  /**
   * 표 전체 셀 정렬 (기본 center, 컬럼 meta.align 이 우선)
   * @default "center" (Provider defaults.cellAlign)
   */
  cellAlign?: "left" | "center" | "right";
  /**
   * 헤더 컬럼 메뉴 (기본 true)
   * @default true (Provider defaults.enableColumnMenu)
   */
  columnMenu?: boolean;
  /**
   * 헤더 드래그로 컬럼 순서 변경 (기본 true)
   * @default true (Provider defaults.enableColumnDrag)
   */
  columnDrag?: boolean;
  /**
   * 폭 조절 스필 — `"right"` 면 끄는 열의 오른쪽 열만 내주고 왼쪽은 움직이지 않는다 (기본 Provider `defaults.columnResizeSpill` = none)
   * @default "none" (Provider defaults.columnResizeSpill)
   */
  columnResizeSpill?: "right" | "none";
  /**
   * 이 표만 폭 조절 방식을 바꾼다 — 기본은 앱 기본값(`<KokoProvider defaults={{ columnResizeMode }}>`).
   * `"guide"` 면 끄는 동안 안내선만 움직이고 놓을 때 한 번 쓴다. 켜면 `columnResizeSpill` 은 안 쓰인다.
   * @default 앱 columnResizeMode → TanStack columnResizeMode
   */
  columnResizeMode?: "onChange" | "onEnd" | "guide";
  /**
   * 위쪽 검색창. 기본 true — false 면 없다(`features.search`). 자리는 화면의 `KokoTable searchPlacement` 가 정한다.
   * @default true
   */
  globalFilter?: boolean;
  /**
   * @deprecated 현재 동작함. 정의 **최상위** `remember` 를 쓰세요 (`urlSync` 옆). 여기도 계속 동작하지만,
   * 둘 다 있으면 최상위가 이깁니다. `features` 는 렌더 기능 토글이고 이건 지속성 축입니다.
   * @default 앱 remember → 없음
   */
  remember?: TableRememberOption;
  /**
   * 툴바 오른쪽 "적용 조건" 버튼(필터 상태 모달)
   * @default false
   */
  filterStatus?: boolean;
  /**
   * 툴바 오른쪽 컬럼 표시 토글
   * @default false
   */
  columnVisibilityMenu?: boolean;
  /**
   * 필터 구역 끝의 식 열 섹션 — 서버 모드는 서버가, 클라이언트 모드는 표 엔진이 식을 평가해 행에 값을 싣는다
   * @default false
   */
  virtualColumns?: boolean | TableVirtualColumnsFeature;
}

// ── 검증 ──

/** `mode` 미지정 시의 판정 — `server` 가 있으면 서버 모드 */
export function resolveDefinitionMode<T extends RowData>(definition: TableDefinition<T>): TableMode {
  if (definition.mode) return definition.mode;
  return definition.server ? "server" : "client";
}

/**
 * 정의 검증 — 잘못된 정의는 **마운트 전에** 던진다.
 *
 * - 중복 컬럼 id: 필터·정렬 상태가 한 키에 두 컬럼을 매달아 조용히 어긋난다
 * - 서버 모드인데 `queryFn` 없음
 *
 * 선택/펼침인데 행 id 가 순번이 된다는 경고는 여기가 아니라 **조립할 때** 낸다 —
 * 앱 기본 행 id(`<KokoProvider defaults={{ rowId }}>`)는 렌더 때에야 알기 때문이다.
 */
export function validateTableDefinition<T extends RowData>(definition: TableDefinition<T>): void {
  if (!definition.key || typeof definition.key !== "string") {
    throw new Error("[koko-table] 표 옵션: `key` 는 비어 있지 않은 문자열이어야 합니다.");
  }
  if (!Array.isArray(definition.columns)) {
    throw new Error(`[koko-table] 표 옵션("${definition.key}"): \`columns\` 배열이 필요합니다.`);
  }

  const seen = new Set<string>();
  // 다단 머리글 안쪽 열까지 — 안쪽과 바깥에 같은 id 가 있으면 id 로 찾는 곳이 조용히 하나만 본다
  for (const column of flattenColumnDefs(definition.columns)) {
    const id = columnKey(column);
    if (!id) continue;
    if (seen.has(id)) {
      throw new Error(`[koko-table] 표 옵션("${definition.key}"): 컬럼 id "${id}" 가 중복됩니다.`);
    }
    seen.add(id);
  }

  const mode = resolveDefinitionMode(definition);
  if (mode === "server" && typeof definition.server?.queryFn !== "function") {
    throw new Error(
      `[koko-table] 표 옵션("${definition.key}"): 서버 모드는 \`server.queryFn\` 이 필요합니다.`,
    );
  }
  if (mode === "client" && definition.server) {
    throw new Error(
      `[koko-table] 표 옵션("${definition.key}"): mode "client" 인데 \`server\` 가 있습니다 — 하나만 두세요.`,
    );
  }
}

/**
 * 여러 화면이 같이 쓰는 옵션을 모아 둔다 — 타입 추론 + 검증만 하고 그대로 돌려준다. 잘못된 옵션은 여기서 던진다.
 *
 * ```ts
 * export const salesOptions = tableOptions<SalesRow>({ key: "sales", columns, row: { id: (r) => String(r.idx) } });
 * const table = useKokoTable({ ...salesOptions, rows });   // 실행 값(rows · getRows · cellErrors)은 화면에서
 * ```
 * @param options - 모아 둘 표 옵션.
 */
export function tableOptions<T extends RowData>(options: TableDefinition<T>): TableDefinition<T> {
  validateTableDefinition(options);
  return options;
}

/** 옮기는 동안만 — 저장소 예제를 `tableOptions` · `useKokoTable` 로 옮기면 지운다 */
export const defineTable = tableOptions;

// ── 조립 결과 ──

/** 조립 결과의 `grouping` — 지금 그룹 컬럼과 바꾸는 함수, 화면 순서로 펴 놓은 항목, 펼침 상태, 서버 그룹핑의 더 보기 · 재시도를 담는다. */
export interface TableBundleGrouping<T extends RowData> {
  /** 그룹 컬럼이 하나라도 있는가 */
  readonly enabled: boolean;
  /** 현재 그룹 컬럼 (상위 → 하위) = `search.params.grouping` */
  grouping: string[];
  /** 그룹 기준 열 ID 목록을 바꾼다. */
  setGrouping: (grouping: string[]) => void;
  /** 화면 순서대로 평탄화된 항목 — `TableContent groupItems` */
  items: Array<FlatItem<T>>;
  /** 그룹 펼침 상태와 단계별 펼침 API. */
  expand: ExpandState;
  /** 서버 그룹핑 "더 보기" */
  loadMore?: (path: GroupPath) => void;
  /** 서버 그룹핑 — 하위를 받지 못한 그룹(`FlatItem` 의 `"failed"` 줄)을 다시 부른다 */
  retry?: (path: GroupPath) => void;
  /** 3층에 실린 말단 행 (서버 헤더 우선 모드에서는 펼쳐서 받은 행) */
  rows: T[];
  /** 서버 그룹핑 배치 크기 */
  batchSize?: number;
  /** 그룹별 다음 로드의 행 수를 바꾼다. */
  setBatchSize?: (size: number) => void;
}

/** `setTableColumns` 에 넣는 변환 — 정의의 컬럼(`base`)을 받아 3층에 실을 최종 목록을 돌려준다 */
export type TableColumnsTransform<T extends RowData> = (base: TableColumnDefs<T>) => TableColumnDefs<T>;

/**
 * 조립 결과 — 클라이언트(`useClientTable`)·서버(`useServerTable`)·둘을 고르는 `useTable` 모두 이 모양이다.
 * 렌더러(`KokoTableScreen`)는 어느 쪽에서 왔는지 몰라도 된다.
 */
export interface TableBundle<T extends RowData> {
  /** 표를 만든 열·행·기능 정의. */
  definition: TableDefinition<T>;
  /** 현재 클라이언트·서버 모드. */
  readonly mode: TableMode;
  /** 검색 상태와 조건 변경 API. */
  search: TableSearch<T>;
  /** 3층에 실린 데이터 — 서버 헤더 우선 그룹핑에서는 `rows` 가 펼쳐서 받은 말단 행이다 */
  data: TableData<T>;
  /** TanStack 표 인스턴스(검색 상태 · 자료를 얹은 것). 엔진이라 직접 그리거나 TanStack API 를 쓸 때만 꺼낸다 */
  tanstack: DataTable<T>;
  /** `definition.grouping.enabled` 일 때만 */
  grouping?: TableBundleGrouping<T>;
  /** 무한 스크롤일 때만 — 묶은 동안에는 없다 */
  more?: TableMore;
  /** `definition.urlSync` 일 때만 */
  urlSync?: UrlSync;
  /** `definition.history` 일 때만 */
  history?: SearchHistory;
  /** = `search.request` */
  request: TableRequest;
  /**
   * 3층(TanStack)에 실린 컬럼. 기본은 `definition.columns` 이고, 렌더러가 `setTableColumns` 로
   * 표시 전용 열·식 열을 끼운 목록(또는 그 변환)을 등록하면 그것이 된다.
   */
  tableColumns: TableColumnDefs<T>;
  /**
   * 3층 컬럼 등록 — `null` 이면 `definition.columns` 로 되돌린다.
   *
   * - **목록**을 넣으면 그 목록이 그대로 3층 컬럼이 된다.
   * - **변환 함수** `(base) => columns` 를 넣으면 렌더마다 `definition.columns` 에 적용한 결과가 3층 컬럼이 된다.
   *   정의의 컬럼이 렌더마다 새로 만들어져도(인라인 정의) 상태를 다시 쓰지 않으므로 무한 렌더에 빠지지 않고,
   *   셀 렌더러는 늘 최신 클로저를 쓴다. `KokoTableScreen` 이 이쪽을 쓴다. 함수 참조가 바뀔 때만 다시 등록된다.
   */
  setTableColumns: (columns: TableColumnDefs<T> | TableColumnsTransform<T> | null) => void;
  /**
   * 현재 조건의 **전체 행**(페이지 무시). 내보내기용 — 클라이언트 모드는 필터·정렬 결과,
   * 서버 모드는 첫 쪽·쪽 크기 `PAGE_SIZE_ALL`(999999)로, 묶음·집계를 빼고 한 번 더 조회한 응답이다.
   * 50,000건이 넘거나 묶은 표면 50,000건씩 차례로 받아 잇고, 받는 사이 자료가 바뀌면 한 번에 다시 받는다.
   * 서버가 알려 준 전체 건수보다 적게 오면 오류를 던진다.
   */
  fetchAllRows: () => Promise<T[]>;
}
