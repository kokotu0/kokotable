import type { RowData } from "@tanstack/react-table";
import type { FilterOperator } from "../filters/operators";
import type { FilterSource } from "../columnFilters/filter";
import type { TableColumnDefs } from "../types/column";
import type {
  ColumnFilterEntry, Pagination, SortEntry, TableRequest, VirtualColumnSpec,
} from "../contract";
import type { AggregationSpec } from "../grouping/aggregate";
import type { GroupingTransform } from "../grouping/transforms";
import type { CascadeGrouping } from "../grouping/cascade";
import type { LabelResolver } from "../columns/labels";
import type { SearchMode } from "../defaults";

/**
 * 사용자가 편집/적용하는 검색 상태.
 *
 * `columnFilterFns` 는 **여기 있어야 한다.** 연산자도 조회 조건의 일부라서,
 * 상태 밖에 두면 `fuzzy -> equals` 로 바꾸는 순간 검색 버튼을 누르지 않았는데
 * 결과가 바뀌고 `isDirty` 도 올라가지 않는다 (draft/params 계약 붕괴).
 *
 * 다만 **초기화는 effect 가 아니다.** `useState` 초기값에서
 * `deriveOperators(columns)` 로 동기 계산한다 — 원본의 `useFilterFnsInit` +
 * `filterFnsReady` 게이트가 사라지는 지점은 그대로다.
 */
export interface SearchState {
  /** 기존 검색 뒤에 적용할 단계. 값과 연산자는 요청 형식으로 직접 지정한다. */
  filterStages?: TableRequest["filterStages"];
  /** 열 ID별 필터 값 목록. */
  columnFilters: ColumnFilterEntry[];
  /** 컬럼별 연산자. 컬럼에서 파생된 기본값 위에 사용자 변경분이 얹힌 **완전한 맵** */
  columnFilterFns: Record<string, FilterOperator>;
  /** 전체 검색 대상 열에서 찾을 검색어. */
  globalFilter: string;
  /** 현재 쪽 번호와 쪽당 행 수. */
  pagination: Pagination;
  /** 우선순위 순서의 열 정렬 조건. */
  sorting: SortEntry[];
  /** 그룹을 묶는 열 ID 목록. 앞의 열부터 바깥 그룹이 된다. */
  grouping?: string[];
  /** 식 열 키별 계산식과 결과 타입. */
  virtualColumns?: Record<string, VirtualColumnSpec>;
  /**
   * 식 열 슬롯 → 사용자가 붙인 이름(헤더). 공유 링크·처음 상태로 되살려도 이름이 남게 검색 상태에 둔다.
   * **서버 요청에는 싣지 않는다** — 요청 계약 `VirtualColumnSpec` 에 이름 자리가 없다.
   */
  virtualColumnNames?: Record<string, string>;
  /**
   * 그룹 집계 명세. 미지정이면 컬럼 `meta.enableAgg`/`meta.aggregations` 에서 파생한
   * 값(`deriveAggregation`)이 그룹핑 요청에 실린다. 명시하면 그쪽이 우선한다.
   */
  aggregation?: AggregationSpec;
  /**
   * 사용자가 고른 묶는 단위 — 열 id → 단위, `null` 은 "원래 값으로". 없는 열은 열 정의의
   * `setGroup({ transform })` 기본값을 쓴다. 요청 `groupingTransforms` 에는 지금 묶은 열만 실린다.
   */
  groupingTransforms?: Record<string, GroupingTransform | null>;
  /**
   * 단계 필드를 가진 통합 열(`cascade({ levels })`)의 그룹 방식 — 열 id → `"levels"`(단계마다 한 겹, 기본) ·
   * `"leaf"`(가장 깊은 단계 하나). 요청 `grouping` 에서 그 열이 단계 필드로 펴진다(`grouping/cascade`).
   */
  groupingCascade?: Record<string, CascadeGrouping>;
}

/**
 * `patchImmediate` 에 주는 부분 상태 — `columnFilterFns` 의 값이 `undefined` 인 키는 그 컬럼의 연산자를 지운다
 * (컬럼 기본 연산자로 돌아간다).
 */
export type SearchStatePatch = Omit<Partial<SearchState>, "columnFilterFns"> & {
  columnFilterFns?: Record<string, FilterOperator | undefined>;
};

/** `useTableSearch` 의 옵션 — 열 정의, 초기 검색 상태 · 연산자, 검색 방식(버튼 · 자동)과 지연, 적용 직후 콜백을 받는다. */
export interface TableSearchOptions<T extends RowData> {
  /** 표의 열 정의 목록. */
  columns: TableColumnDefs<T>;
  /** 처음 적용할 검색 상태의 부분 값. */
  initial?: Partial<SearchState>;
  /** 컬럼 기본 연산자를 덮어쓸 초기값 */
  initialOperators?: Record<string, FilterOperator>;
  /** `apply()` 직후 호출 — URL 히스토리 push 등 */
  onApply?: (params: SearchState) => void;
  /**
   * 검색 방식. `"button"`(기본, 앱은 `<KokoProvider defaults={{ apply }}>` 로 바꾼다) 은 필터·전역검색이 draft 에만 쌓이고
   * `apply()`(검색 버튼·Enter) 를 눌러야 조회한다. `"auto"` 는 값이 바뀔 때마다 `debounceMs` 뒤 자동으로 조회한다.
   * 컬럼 단위 `filter.applyOnChange` 는 button 모드에서 특정 컬럼만 자동으로 두는 예외이며 보통 필요 없다.
   */
  searchMode?: SearchMode;
  /**
   * 즉시 조회(auto 모드 · `applyOnChange` 컬럼 · `globalFilterApplyOnChange`) 의 기본 지연(ms).
   * 미지정이면 auto 모드는 내장 300(앱은 `<KokoProvider defaults={{ debounceMs }}>`), button 모드의 `applyOnChange` 컬럼은 0(즉시).
   * 마지막 입력 뒤 이 시간이 지나야 `apply()` 가 나간다. 컬럼의 `filter.debounceMs` 가 우선한다.
   * 기본 0 = 즉시. 대기 중에는 `TableSearch.pendingApply` 가 true 다.
   */
  debounceMs?: number;
  /**
   * `setGlobalFilter` 도 값 변경 즉시(`debounceMs` 뒤) 조회한다. 기본은 `searchMode === "auto"` —
   * 전역검색은 Enter/검색 버튼으로 적용하는 것이 기본이다.
   */
  globalFilterApplyOnChange?: boolean;
  /**
   * 그룹핑이 없을 때도 `request.aggregation` 을 싣는다 (기본 false).
   *
   * 코어 기본은 "그룹핑할 때만" 이다 — 서버 `aggregation` 은 그룹 노드의 `aggregates` 를 만드는 값이라
   * 그룹이 없으면 쓸 곳이 없다. 그룹핑 없이도 집계 명세를 요구하는 서버에 연결할 때 사용한다.
   */
  alwaysSendAggregation?: boolean;
  /** 무한 스크롤 표인가 — 묶지 않은 동안 쪽 번호를 0 으로 둔다. */
  infinite?: boolean;
  /**
   * 전역 검색 대상 열. 검색어가 있을 때만 `request.globalFilterFields` 로 싣는다.
   * 미지정이면 선언한 글자 열(`defaultGlobalFilterFields`) — 클라이언트 엔진의 기본값과 같은 규칙.
   */
  globalFilterFields?: string[];
}

/**
 * 1층 — 검색 상태. **테이블 인스턴스가 없어도 동작한다.**
 *
 * `FilterSource` 를 직접 만족하므로 `<FilterArea source={search} />` 가
 * 테이블 없이 그대로 붙는다.
 *
 * `PaginationSource` 는 **만족하지 않는다** — 총 건수는 2층(`TableData`)만 안다.
 * 페이지네이션 UI 에는 `paginationSource(search, data)` 로 둘을 합쳐 넘긴다.
 */
export interface TableSearch<T extends RowData> extends FilterSource {
  /** 표의 열 정의 목록. */
  columns: TableColumnDefs<T>;

  /** 검색 방식 — 렌더러가 검색 버튼을 그릴지, 입력을 바로 조회에 잇는지 정한다 */
  readonly searchMode: SearchMode;
  /** 편집 중인 조건 (검색 버튼 누르기 전) */
  draft: SearchState;
  /** 적용된 조건 — 실제 조회에 쓰이는 값 */
  params: SearchState;
  /** 마운트 시점의 조건. `reset()` 의 목적지 */
  initialParams: SearchState;

  /**
   * 적용된 연산자 맵 (= `params.columnFilterFns` 에 컬럼 기본값을 덧댄 것).
   * 컬럼이 나중에 추가돼도 기본값이 비지 않도록 파생값을 밑에 깔아 둔다.
   */
  readonly operators: Readonly<Record<string, FilterOperator>>;
  /** 편집 중인 연산자 맵 — 필터 UI 는 이걸 본다 */
  readonly draftOperators: Readonly<Record<string, FilterOperator>>;

  /** 편집 중인 열 필터 값을 바꾼다. */
  setFilter<V = unknown>(id: string, value: V | undefined): void;
  /** 편집 중인 열의 필터 연산자를 바꾼다. */
  setOperator(id: string, operator: FilterOperator): void;
  /** 편집 중인 전체 검색어를 바꾼다. */
  setGlobalFilter(value: string): void;
  /** 정렬 조건을 바꾼다. */
  setSorting(sorting: SortEntry[]): void;
  /** 그룹 기준 열을 바꾼다. */
  setGrouping(grouping: string[]): void;
  /** 열의 묶는 단위를 바꾼다 — `null` 은 열의 기본으로 되돌리기(기본 단위가 없는 열은 원래 값으로 묶기) */
  setGroupingTransform(id: string, transform: GroupingTransform | null): void;
  /** 열마다 지금 쓰는 묶는 단위 — 사용자 선택 위에 열 기본값을 덧댄 것 */
  groupingTransforms: Readonly<Record<string, GroupingTransform>>;
  /** 통합 열의 그룹 방식을 바꾼다(`"levels"` · `"leaf"`). */
  setGroupingCascade?(id: string, mode: CascadeGrouping): void;
  /** 통합 열마다 지금 쓰는 그룹 방식 — 열 기본값(`group: { cascade }`) 위에 사용자 선택을 덧댄 것. 없는 열은 `"levels"` */
  groupingCascade?: Readonly<Record<string, CascadeGrouping>>;
  /** 그룹 값 → 라벨. 통합 열을 단계 필드로 펴 묶은 그룹도 선택지 라벨로("경상북도 / 안동시") 보인다. */
  groupLabelOf?: LabelResolver;
  /** 쪽 번호와 쪽당 행 수를 바꾼다. */
  setPagination(pagination: Pagination): void;
  /** 페이지 이동 — 검색 버튼을 거치지 않고 즉시 반영된다 */
  setPageIndex(pageIndex: number): void;
  /** 페이지 크기 변경 — 첫 페이지로 되돌린다 */
  setPageSize(pageSize: number): void;
  /** 검색 초안을 새 상태 또는 갱신 함수로 바꾼다. */
  setDraft(updater: SearchState | ((prev: SearchState) => SearchState)): void;
  /** draft 를 건너뛰고 즉시 적용 (정렬·페이지 이동처럼 버튼이 없는 조작). draft 도 같은 값이 된다 */
  setParams(params: SearchState): void;
  /**
   * 부분 상태를 **현재 params 와 병합**해 즉시 적용한다 (`setParams` 의 부분 버전).
   * `columnFilterFns` 는 얕게 병합한다 — 한 컬럼의 연산자만 바꿔도 나머지 맵이 살아 있다.
   * 표 트리 밖에서도 이 메서드로 적용 조건을 부분 변경할 수 있다.
   */
  patchParams(partial: Partial<SearchState>): void;
  /**
   * 준 칸만 **바로 적용**하고 나머지 draft(아직 검색하지 않은 필터 입력·전역 검색 글자)는 둔다 —
   * 정렬·페이지처럼 버튼 없는 조작(식 열 카드·집계)이 쓴다. `patchParams` 는 draft 까지 params 로 맞춘다.
   *
   * 준 칸은 params 와 draft 에 같이 들어간다(그래서 그 칸 때문에 `isDirty` 가 튀지 않는다). `columnFilterFns` 는
   * 얕게 병합하고 값이 `undefined` 인 키는 지운다. 함수를 주면 params 와 draft 에 **따로** 불러 각자의 값을 받는다 —
   * 한 컬럼의 필터만 지우는 것처럼, 미적용 입력을 그대로 두고 한 칸만 고칠 때 쓴다.
   */
  patchImmediate(partial: SearchStatePatch | ((state: SearchState) => SearchStatePatch)): void;
  /** 부분 상태를 현재 draft 와 병합한다 (`setDraft` 의 부분 버전). 적용은 `apply()` 가 한다 */
  patchDraft(partial: Partial<SearchState>): void;

  /**
   * draft → params. 대기 중인 debounce 타이머가 있으면 취소하고 **즉시** 적용한다.
   */
  apply(): void;
  /**
   * debounce 대기 중 (`applyOnChange` + `debounceMs`) — 입력 끝에 스피너를 그리는 용도.
   * `apply()` · `reset()` · 언마운트가 대기를 취소한다.
   */
  readonly pendingApply: boolean;
  /** initialParams 로 복원. 연산자 오버라이드도 함께 비운다 */
  reset(): void;
  /** draft ≠ params (미적용 변경 존재) */
  readonly isDirty: boolean;

  /** `params` + `operators` → 서버 요청 본문 */
  readonly request: TableRequest;
}
