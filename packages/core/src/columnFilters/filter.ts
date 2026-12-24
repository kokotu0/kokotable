import type { ReactNode } from "react";
import type { FilterOperator, FilterVariant } from "../filters/operators";
import type { ApplyMode } from "../options/types";
import type { ColumnMeta } from "../types/column";
import type {
  AnyFilterKind, CheckedFilterSpec, FilterKindRef, RegisteredFilterSpec, UnregisteredFilterSpec,
} from "../filters/filterKind";

export * from "../filters/filterKind";

/**
 * 필터 입력 하나가 그려지는 데 필요한 전부.
 *
 * 여기에 **table 도 column 인스턴스도 없다**. 그래서 이 계약으로 그린 필터는
 * 사이드패널·상단바·모달·카드 화면 어디서든 같은 코드로 동작한다.
 */
export interface FilterField<V = unknown> {
  /** 컬럼 id (= 서버 요청의 필터 키) */
  id: string;
  /** 필터 라벨. 컬럼 헤더에서 옴 */
  header: ReactNode;
  /** 입력 UI 종류. kind 가 있으면 `filter.variant ?? kind.variant` (editor 폴백 선택용) */
  variant: FilterVariant;
  /** 컬럼이 선언한 필터 kind (해석된 객체). 렌더러는 `kind.editor` 를 폴백으로 쓴다 */
  kind?: AnyFilterKind;
  /** 열의 필터·표시·편집 메타데이터. */
  meta?: ColumnMeta;

  /** 현재 필터 값. undefined이면 값 조건이 없다. */
  value: V | undefined;
  /** 필터 값을 변경한다. undefined이면 값을 지운다. */
  onChange: (value: V | undefined) => void;

  /** 필터 값을 비교할 연산자. */
  operator: FilterOperator;
  /** 이 필드의 연산자를 바꾼다. */
  onOperatorChange: (operator: FilterOperator) => void;
  /** 이 컬럼이 허용하는 연산자. 길이 1 이하면 연산자 선택 UI 를 숨긴다 */
  operatorOptions: readonly FilterOperator[];

  /**
   * 값을 즉시 조회에 반영한다 (검색 버튼을 거치지 않는 필터용).
   * 미지정이면 draft 에만 쌓이고 `TableSearch.apply()` 를 기다린다.
   */
  apply?: () => void;
  /** 입력칸에서 Enter로 확정하면 검색 단추 방식에서도 전체 초안을 바로 조회한다. */
  applyOnEnter?: () => void;

  /** 컬럼이 선언한 커스텀 렌더러 (`FilterSpec.render`) */
  render?: FilterRender<V>;
  /** "상세 조건" 접이식 그룹으로 내릴 필드인가 (`FilterSpec.detail`) */
  detail?: boolean;
  /** 배치 (`FilterSpec.layout`) — 렌더러가 그리드에서 요약 한 줄 + 팝오버로 접을지 정한다 */
  layout?: FilterLayout;
  /** "(비어 있음)" 선택지를 둘지 (`FilterSpec.allowEmpty`, 기본 false — 저장된 값이 빈 값이면 그 항목은 남는다) */
  allowEmpty?: boolean;
  /** 필터 입력을 비활성화한다. */
  disabled?: boolean;
}

/**
 * 필터 배치. `"compact"` 는 요약 한 줄(현재 조건 문구)만 자리에 두고 편집기는 팝오버로 연다 —
 * 조건 여러 줄을 갖는 필터가 그리드 한 줄을 밀어내지 않게. `"inline"` 은 편집기를 그 자리에 펼친다.
 * 미지정이면 렌더러 기본(내장 필터는 inline).
 */
export type FilterLayout = "inline" | "compact";

/** 필터 입력 렌더러 — 필드(`FilterField`: 값 · 연산자 · 바꾸는 함수)를 받아 입력 UI 를 그린다. `filter.render` 에 준다 */
export type FilterRender<V = unknown> = (field: FilterField<V>) => ReactNode;

/**
 * 필터 UI 를 그리는 컴포넌트가 의존하는 계약은 `../types/sources` 로 옮겼다.
 * 화면을 필터/콘텐츠/페이지네이션 세 구역으로 나누는 계약이 한자리에 모여 있어야
 * "어느 구역이 무엇에 의존하는가"가 한눈에 보인다.
 */
export type {
  FilterSource, ContentSource, ContentStatus,
  PaginationSource, PaginationInfo, SelectionSource,
} from "../types/sources";

/**
 * 컬럼 정의에 붙는 필터 선언.
 *
 * 비교 규칙·연산자 후보·입력 렌더러·표시 여부를 함께 지정한다.
 */
export interface FilterSpec<V = unknown> {
  /**
   * 필터 kind — 정의 객체(`defineFilterKind`) 또는 등록된 문자열 id.
   * 있으면 연산자 후보·판정·직렬화·문구·codec 을 kind 가 결정하고, 없으면 `variant` 경로다.
   * 이 타입은 **읽기용(느슨한)** 모양이다. 컬럼 정의(`TableColumnDef.filter`)는 `FilterSpecInput` 으로
   * kind 별로 좁혀진다.
   */
  kind?: FilterKindRef;
  /** 표시할 모양. */
  variant?: FilterVariant;
  /** 미지정 시 `OPERATORS_BY_VARIANT[variant]` */
  operators?: readonly FilterOperator[];
  /** 미지정 시 `operators[0]` */
  defaultOperator?: FilterOperator;
  /** 커스텀 입력. 지정하면 variant 기본 렌더러 대신 이것이 쓰인다 */
  render?: FilterRender<V>;
  /** 필터 UI 에서 완전히 제외 — 열의 `filter: false`. `hidden: "always"` 인 열은 false 로 남아 필터만 보인다 */
  hidden?: boolean;
  /** @deprecated 입력해도 무시됨. 배치는 `layout` 을 쓴다. */
  detail?: boolean;
  /** 배치 — `"compact"`(요약 한 줄 + 팝오버 편집) / `"inline"`. 미지정이면 렌더러 기본 */
  layout?: FilterLayout;
  /**
   * 선택·다중선택 입력에 **"(비어 있음)" 선택지**를 둘지 (기본 false — `true` 일 때만 나온다).
   *
   * NOT NULL 컬럼에는 뜻이 없는 선택지라 켜지 않는다. 컬럼이 nullable 인지는 코어가 알 수 없으므로
   * 자동 판정하지 않는다. 센티널(`EMPTY_FILTER_VALUE`) 의 의미는 그대로다 — 이 값이 정하는 것은 **선택지 노출**뿐이라,
   * URL·프리셋으로 복원된 EMPTY 값은 계속 동작한다.
   */
  allowEmpty?: boolean;
  /** 이 칸만 거는 때를 표의 `apply` 와 다르게 — `"instant"` 는 입력 즉시, `"button"` 은 '검색' 버튼으로 */
  apply?: ApplyMode;
  /**
   * 즉시 조회의 지연(ms). 마지막 입력 뒤 이 시간이 지나야 `apply()` 가 나간다.
   * 컬럼 단위 값이 `TableSearchOptions.debounceMs` 보다 우선한다. 미지정·0 이면 즉시.
   */
  debounceMs?: number;
  /** 초기값 */
  defaultValue?: V;
}

/**
 * 컬럼 정의의 `filter` 자리 — **쓰기용(좁혀진)** 모양.
 *
 * - kind 없음: 지금의 variant 경로(`FilterSpec<V>`, 연산자는 백엔드 목록 `FilterOperator`)
 * - 등록된 kind(내장·augmentation): `FilterSpecOf<K>` — 연산자·기본값이 kind 로 좁혀진다
 * - 등록되지 않은 kind 객체: 인라인이면 연산자·기본값 없이 kind 만 (`UnregisteredFilterSpec`),
 *   `filterSpec(kind, { … })` 를 거치면 제네릭 자리에서 검사된 뒤 들어간다 (`CheckedFilterSpec`)
 *
 * 필터 값 타입은 kind 가 정하고 셀 값 `V` 와 독립이다. `V` 는 variant 경로의 `render`/`defaultValue`
 * 편의 타입으로만 남는다.
 */
export type FilterSpecInput<V = unknown> =
  | (FilterSpec<V> & { kind?: undefined })
  | RegisteredFilterSpec
  | UnregisteredFilterSpec
  | CheckedFilterSpec;

/** 요청 `columnFilters` 의 항목 하나 — 열 id 와 필터 값. 연산자는 `columnFilterFns` 에 따로 실린다 */
export interface ColumnFilterEntry<V = unknown> {
  /** 필터를 적용할 열 ID. */
  id: string;
  /** 연산자에 전달할 필터 값. */
  value: V;
}
