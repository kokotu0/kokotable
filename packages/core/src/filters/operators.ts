/**
 * 필터 연산자 — 백엔드 `servers/python/src/kokotable_server/request.py` 와 1:1 대응한다.
 *
 * 새 연산자는 프론트와 서버에 함께 추가한다.
 */

export type TextOperator =
  | "equals" | "notEquals"
  | "contains" | "notContains" | "startsWith" | "endsWith"
  | "fuzzy" | "empty" | "notEmpty";

/** 숫자 필터 연산자 — 비교, 범위(`between` · `betweenInclusive` · `outsideRange`), 비어 있음(`isEmpty`). */
export type NumberOperator =
  | "equals" | "notEquals"
  | "lessThan" | "lessThanOrEqualTo" | "greaterThan" | "greaterThanOrEqualTo"
  | "between" | "betweenInclusive" | "outsideRange" | "isEmpty";

/** 날짜 필터 연산자 — 비교, 범위(`between` · `betweenInclusive` · `dateBetween`), 상대 기간(`inPeriod`), 비어 있음(`isEmpty`). */
export type DateOperator =
  | "equals" | "notEquals"
  | "lessThan" | "lessThanOrEqualTo" | "greaterThan" | "greaterThanOrEqualTo"
  | "between" | "betweenInclusive" | "dateBetween" | "inPeriod" | "isEmpty";

/** 목록 필터 연산자 — 선택지 고르기(`inArray` · `notInArray`)와 `in` · `notIn` · `between` 등. */
export type ListOperator =
  | "in" | "notIn" | "between"
  | "inArray" | "inArrayFilter" | "notInArray";

/** 참거짓 필터 연산자 — `equals` 하나뿐이다. */
export type BooleanOperator = "equals";
/** 관계(1:N 자식 행) 필터 연산자 — 조건에 맞는 자식이 하나라도 / 모두(`hasAny` · `hasAll`), 자식 있음 / 없음(`hasChild` · `hasNotChild`). */
export type RelationOperator = "hasAny" | "hasAll" | "hasChild" | "hasNotChild";
/** 선형(수량 조건) 필터 연산자 — `linearExact` · `linearContains` · `linearExists`. */
export type LinearOperator = "linearExact" | "linearContains" | "linearExists";

/** 서버가 필터를 건너뛰는 연산자 — 값 해석을 호출부가 전담한다 */
export type PassOperator = "auto" | "custom";

/** 필터 연산자 이름 전부의 유니온 — 요청 `columnFilters[].operator` 에 실리는 값이며 백엔드 연산자와 1:1 대응한다. */
export type FilterOperator =
  | TextOperator | NumberOperator | DateOperator | ListOperator
  | BooleanOperator | RelationOperator | LinearOperator
  | PassOperator;

/** 필터 입력 UI 의 종류. 연산자 기본 후보를 고르는 기준이기도 하다. */
export type FilterVariant =
  | "text" | "number" | "date" | "datetime" | "boolean"
  | "select" | "multiSelect" | "relation" | "linear"
  | "custom";

/** 백엔드가 받는 글자 연산자 목록 — 검증용이며 순서는 UI 노출 순서가 아니다(그것은 `OPERATORS_BY_VARIANT`). */
export const TEXT_OPERATORS = [
  "equals", "notEquals", "contains", "notContains",
  "startsWith", "endsWith", "fuzzy", "empty", "notEmpty",
] as const satisfies readonly TextOperator[];

/** 백엔드가 받는 숫자 연산자 목록 — 검증용이며 순서는 UI 노출 순서가 아니다. */
export const NUMBER_OPERATORS = [
  "equals", "notEquals", "lessThan", "lessThanOrEqualTo",
  "greaterThan", "greaterThanOrEqualTo", "between", "betweenInclusive",
  "outsideRange", "isEmpty",
] as const satisfies readonly NumberOperator[];

/** 크기 비교인가 — 숫자와 날짜 열에서만 뜻이 있다. 다른 열에 걸면 서버는 400 이다. */
export function isSizeOperator(op: string): boolean {
  return op === "lessThan" || op === "lessThanOrEqualTo" || op === "greaterThan" || op === "greaterThanOrEqualTo";
}

/** 저장된 검색 조건에서 없어진 연산자의 값을 다른 조건으로 해석하지 않는다. */
export function isRetiredOperator(op: unknown): boolean {
  return op === "topPercent" || op === "bottomPercent";
}

/** 백엔드의 날짜 필터가 받는 연산자 목록 — 검증용이며 순서는 UI 노출 순서가 아니다. `isEmpty` 는 백엔드가 열 종류와 상관없이 먼저 처리해 여기 없다. */
export const DATE_OPERATORS = [
  "equals", "notEquals", "lessThan", "lessThanOrEqualTo",
  "greaterThan", "greaterThanOrEqualTo", "between", "betweenInclusive",
  "dateBetween", "inPeriod",
] as const satisfies readonly DateOperator[];

/** 백엔드가 받는 목록 연산자 목록 — 검증용이다. 값이 목록인 것만은 `LIST_VALUE_OPERATORS`. */
export const LIST_OPERATORS = [
  "in", "notIn", "between", "inArray", "inArrayFilter", "notInArray",
] as const satisfies readonly ListOperator[];

/** 참거짓 연산자 목록 — `equals` 하나다. */
export const BOOLEAN_OPERATORS = ["equals"] as const satisfies readonly BooleanOperator[];
/** 관계 연산자 목록 — `hasAny` · `hasAll` · `hasChild` · `hasNotChild`. 관계 variant 의 연산자 후보이기도 하다. */
export const RELATION_OPERATORS = ["hasAny", "hasAll", "hasChild", "hasNotChild"] as const satisfies readonly RelationOperator[];
/** 선형 연산자 목록 — 백엔드 검증 순서다(UI 후보 순서는 `OPERATORS_BY_VARIANT.linear`). */
export const LINEAR_OPERATORS = ["linearExact", "linearContains", "linearExists"] as const satisfies readonly LinearOperator[];

/**
 * variant → 연산자 후보. `FilterSpec.operators` 미지정 시의 기본값이다.
 *
 * 위의 `*_OPERATORS` 는 **백엔드 검증 목록**(`servers/python/src/kokotable_server/request.py` 와 같은 순서)이고,
 * 이 표는 **UI 노출 순서**다. 둘을 같은 배열로 쓰면 안 된다 —
 * 검증 목록의 첫 항목은 아무 의미가 없는데, 이 표는 **첫 항목이 기본 연산자**이기
 * 때문이다. 텍스트의 기본 연산자는 공백을 무시하는 `fuzzy` 다.
 */
export const OPERATORS_BY_VARIANT: Record<FilterVariant, readonly FilterOperator[]> = {
  text: [
    "fuzzy", "contains", "notContains", "equals", "notEquals",
    "startsWith", "endsWith", "empty", "notEmpty",
  ],
  number: [
    "betweenInclusive", "between", "outsideRange", "equals", "notEquals",
    "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo", "isEmpty",
  ],
  date: [
    "betweenInclusive", "between", "inPeriod", "equals", "notEquals",
    "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo", "isEmpty",
  ],
  datetime: [
    "betweenInclusive", "between", "inPeriod", "equals", "notEquals",
    "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo", "isEmpty",
  ],
  boolean: BOOLEAN_OPERATORS,
  select: ["inArray", "notInArray", "equals"],
  multiSelect: ["inArray", "notInArray"],
  relation: RELATION_OPERATORS,
  linear: ["linearContains", "linearExists", "linearExact"],
  custom: ["custom"],
};

/**
 * variant 별 **노출 연산자** — 컬럼을 만들 때 드롭다운에 실제로 띄우는 축약본.
 * `OPERATORS_BY_VARIANT` 는 그 variant 가 지원하는 전체 목록(첫 항목 = 기본값)이고,
 * 이 목록은 입력 UI용 축약본이다. 없는 variant 는 전체 목록을 그대로 쓴다.
 */
export const OFFERED_OPERATORS: Partial<Record<FilterVariant, readonly FilterOperator[]>> = {
  text: ["fuzzy", "equals", "empty"],
  number: ["betweenInclusive", "outsideRange", "isEmpty"],
  date: ["betweenInclusive", "inPeriod", "isEmpty"],
  datetime: ["betweenInclusive", "inPeriod", "isEmpty"],
  boolean: ["equals"],
  select: ["inArray", "notInArray"],
  multiSelect: ["inArray", "notInArray"],
};

/** variant 의 드롭다운에 띄울 연산자 후보를 돌려준다 — `OFFERED_OPERATORS` 에 없으면 `OPERATORS_BY_VARIANT` 전체다. */
export function offeredOperators(variant: FilterVariant): readonly FilterOperator[] {
  return OFFERED_OPERATORS[variant] ?? OPERATORS_BY_VARIANT[variant];
}

/**
 * 값을 소비하지 않는 연산자 — 입력창을 그리지 않는다 (백엔드 VALUELESS_OPERATORS 대응).
 *
 * `hasChild`/`hasNotChild` 도 여기 든다. 서버는 `value None` 인 필터를 통째로
 * 건너뛰므로 항목은 있어야 하고 값은 `true` 로 실린다 — 목록에서 빠져 있으면
 * `useTableSearch.normalizeFilters` 가 "미입력" 으로 지워 훅 경로에서 걸리지 않았다.
 */
export const VALUELESS_OPERATORS = [
  "empty", "notEmpty", "isEmpty", "hasChild", "hasNotChild",
] as const;

/** 값을 받지 않는 연산자 — `empty` · `notEmpty` · `isEmpty` · `hasChild` · `hasNotChild`. 값은 `true` 로 실린다 */
export type ValuelessOperator = (typeof VALUELESS_OPERATORS)[number];

/** 값을 받지 않는 연산자(`VALUELESS_OPERATORS`)인지 알려 준다 — 참이면 입력창을 그리지 않는다. */
export function isValuelessOperator(op: FilterOperator): op is ValuelessOperator {
  return (VALUELESS_OPERATORS as readonly string[]).includes(op);
}

/**
 * 값이 **목록**인 리스트 연산자 — `between` 은 `[lo, hi]` 쌍이라 제외한다.
 * 이 연산자의 값이 스칼라로 실리면 서버가 문자열을 글자 단위로 쪼개므로
 * (`ListFilter.apply` 의 `if "" in value`), 요청 조립 시 `[value]` 로 감싼다.
 */
export const LIST_VALUE_OPERATORS = [
  "in", "notIn", "inArray", "inArrayFilter", "notInArray",
] as const satisfies readonly ListOperator[];

/** 값이 목록인 연산자(`LIST_VALUE_OPERATORS`)인지 알려 준다 — 참이면 요청을 조립할 때 스칼라 값을 `[value]` 로 감싼다. */
export function isListValueOperator(op: FilterOperator): boolean {
  return (LIST_VALUE_OPERATORS as readonly string[]).includes(op);
}
