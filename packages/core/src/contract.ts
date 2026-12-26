import type { ColumnFilterEntry } from "./filters/filter";
import type { FilterOperator } from "./filters/operators";
import type { GroupingTransforms } from "./grouping/transforms";
import type { Pagination } from "./pagination/types";
import type { SortEntry } from "./sorting/types";
import type { VirtualColumnSpec } from "./formulaColumns/types";

export type { ColumnFilterEntry, Pagination, SortEntry, VirtualColumnSpec };

/**
 * 백엔드 계약 버전.
 *
 * 프론트는 백엔드 코드를 직접 쓰지 않는다. 서버 모드를 켰을 때 wire 계약
 * (`TableRequest`/`TableResponse`)으로만 호환을 보증하며, 그 계약은 이 패키지에 실린
 * `contract/table-request.schema.json`(백엔드 pydantic `TableRequest` 에서 생성, `kokotable/contract/table-request.schema.json`) 이다.
 * 백엔드 패키지 `kokotable-server` 의 `CONTRACT_VERSION` 과 같은 값이어야 하고,
 * 계약이 바뀔 때만 가운데 수를 올린다. 패키지의 릴리스 번호와는 따로 간다(기준은 CHANGELOG.md 의 "버전 번호의 뜻").
 */
export const CONTRACT_VERSION = "0.102.0";

/** 같은 입력에서 모든 조건을 계산하고 모두 만족한 행만 다음 단계에 넘긴다. */
export interface FilterStage {
  /** 요청 형식의 열 조건. 같은 단계에서 열 ID는 중복될 수 없다. */
  columnFilters: ColumnFilterEntry[];
  /** 이 단계에서만 쓰는 열별 연산자. 생략한 열은 fuzzy로 비교한다. */
  columnFilterFns?: Record<string, FilterOperator>;
}

/** 표 조회 요청. 식 열의 표시 이름(`virtualColumnNames`)은 앱의 검색 상태에만 둔다. */
export interface TableRequest {
  /** 기존 필터를 통과한 행에 순서대로 적용할 1~8단계. 사용하지 않으면 생략한다. */
  filterStages?: FilterStage[];
  /** 컬럼별 연산자. **클라이언트에서는 상태가 아니라 파생값이다** — `TableSearch.operators` 참조 */
  columnFilterFns?: Record<string, FilterOperator>;
  /** 열 ID별 필터 값 목록. */
  columnFilters?: ColumnFilterEntry[];
  /** 현재 쪽 번호와 쪽당 행 수. */
  pagination?: Pagination;
  /** 우선순위 순서의 열 정렬 조건. */
  sorting?: SortEntry[];
  /** 전체 검색 대상 열에서 찾을 검색어. */
  globalFilter?: string;
  /**
   * 전체 검색 대상 열 — **검색어가 있을 때만** 싣는다(정의의 `globalFilterFields`, 없으면 선언한 글자 열).
   * 서버는 자기가 허용한 열과 겹치는 것만 보고, 실제로 본 열을 응답 `meta.globalFilterFields` 로 돌려준다.
   * 클라이언트 엔진도 같은 목록으로 찾는다 — 두 모드의 검색 범위가 같다.
   */
  globalFilterFields?: string[];
  /** 서버 전역 검색 연산자. 스키마 기본값은 `contains`다. 기본 표는 보내지 않고 클라이언트 검색은 기존 공백 무시 규칙을 쓴다. */
  globalfilterFns?: FilterOperator;
  /** 그룹을 묶는 열 ID 목록. 앞의 열부터 바깥 그룹이 된다. */
  grouping?: string[];
  /**
   * 그룹 확장 요청 (백엔드 `GroupExpansion`).
   * - `path` 깊이 < `grouping` 깊이 → 다음 레벨 그룹 노드(`groups.nodes`)
   * - `path` 깊이 = `grouping` 깊이 → 말단 행(`data`)
   * - `path: []` 가 최상위 헤더 페이지다. 없으면 서버가 `pagination` 으로 같은 값을 만든다.
   */
  groupExpansion?: GroupExpansionRequest;
  /** 열 id → 묶는 단위. 날짜 · 숫자처럼 이어진 값을 구간으로 묶는다 — 키는 `grouping` 에 있는 열 (`grouping/transforms`) */
  groupingTransforms?: GroupingTransforms;
  /** 식 열 키별 표현식과 결과 타입. */
  virtualColumns?: Record<string, VirtualColumnSpec>;
  /** `{ "quantity": ["sum", "avg"] }` — 미지정 시 집계 없음 */
  aggregation?: Record<string, string[]>;
}

/**
 * 서버 응답 봉투 — 백엔드 `TableResponse` 의 `data`·`meta`·`groups`.
 *
 * 그룹 노드 조회(`grouping` 있고 `groupExpansion.path` 깊이 < `grouping` 깊이)면
 * `data` 는 비고 `groups.nodes` 가 차며 `meta.total_count` 는 **그 레벨의 전체 그룹 수**다.
 * 말단 행 조회·일반 조회면 `groups` 가 없고 `data` 가 찬다.
 */
export interface TableResponse<T> {
  /** 이 쪽의 행. 그룹 노드 조회면 빈 배열 */
  data: T[];
  /** 전체 건수(`total_count`) 등 — 그룹 노드 조회면 그 레벨의 전체 그룹 수 */
  meta?: TableResponseMeta | null;
  /** 그룹 노드 조회일 때만 — 다음 레벨 그룹 노드 */
  groups?: GroupsResult | null;
}

/** 서버 응답의 `meta` — 전체 건수 `total_count`(묶은 요청이면 그 레벨의 그룹 수)와 성공 · 실패 건수, 그 밖에 서버가 더 싣는 키를 담는다. */
export interface TableResponseMeta {
  /** 조건에 맞는 전체 행 수. 모르면 null 또는 생략한다. */
  total_count?: number | null;
  /** 처리에 실패한 행 수. */
  failed_count?: number | null;
  /** 처리에 성공한 행 수. */
  success_count?: number | null;
  /** 요청이 `globalFilterFields` 를 보냈을 때 서버 전역 검색이 실제로 본 열. */
  globalFilterFields?: string[];
  [key: string]: unknown;
}

/** 백엔드 `GroupPathItem` — 그룹 경로의 한 단계 */
export interface GroupPathItem {
  /** 그룹 컬럼명 (요청 `grouping` 의 키, dot-notation 가능) */
  key: string;
  /** 경로의 이 단계에서 일치시킬 그룹 값. */
  value: unknown;
}

/** 백엔드 `GroupExpansion` 과 1:1 */
export interface GroupExpansionRequest {
  /** 펼칠 그룹까지의 열·값 경로. */
  path: GroupPathItem[];
  /** 이미 받은 행 다음의 시작 위치. */
  offset: number;
  /** 추가로 받을 행 수. */
  limit: number;
}

/**
 * 백엔드 `servers/python/src/kokotable_server/serialize.py` 의 `GroupsResult` 와 1:1.
 */
export interface GroupsResult {
  /** 요청한 경로의 다음 레벨 그룹 노드 (한 레벨, 페이지 단위) */
  nodes?: GroupNode[] | null;
}

/** 백엔드 `GroupNode` 와 1:1 — 한 레벨의 그룹 하나 */
export interface GroupNode {
  /** 이 노드를 만든 그룹 컬럼 (요청 `grouping` 의 키) */
  group_key: string;
  /** 서버가 반환한 그룹 기준 값. */
  group_value: unknown;
  /** 하위 말단 행 수 */
  count: number;
  /** `{ 컬럼: { 함수: 값 } }` — 서버는 항상 싣는다(기본 `{}`) */
  aggregates?: Record<string, Record<string, unknown>>;
}
