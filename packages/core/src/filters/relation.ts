import { compareBound } from "../utils/compare";
import { valuesThrough } from "../utils/getValue";
import { parseBound } from "./date";
import { matchText, matchTextTerm } from "./text";

/** 1:N 관계 필터 연산자 */
export type RelationOperatorName = "hasAny" | "hasAll" | "hasChild" | "hasNotChild";

/** 관계 필터 조건 하나 — 자식 행의 컬럼 경로에 비교 연산자와 값을 건다. */
export interface RelationCondition {
  /** 자식 행의 컬럼 경로 (`"item.name"` 등) */
  column: string;
  /**
   * 하위 필드 값에 적용할 비교 연산자 — 크기 비교는 열 필터와 같은 `greaterThanOrEqualTo` · `lessThanOrEqualTo` 다.
   * 계약 이름 `greaterThanOrEqual` · `lessThanOrEqual` 도 받는다(요청에는 늘 계약 이름으로 실린다).
   */
  operator:
    | "equals" | "notEquals" | "contains" | "notContains" | "startsWith" | "endsWith" | "empty" | "notEmpty"
    | "greaterThan" | "lessThan" | "greaterThanOrEqualTo" | "lessThanOrEqualTo"
    | "greaterThanOrEqual" | "lessThanOrEqual"
    | "isNull" | "isNotNull";
  /** 비교에 사용할 값 또는 값 목록. */
  value: string | number | boolean | Array<string | number>;
}

/** 관계 필터 조건 묶음 — 같은 자식 행 하나가 묶음 안 조건을 모두(AND) 만족해야 한다. */
export interface RelationConditionGroup {
  /** 같은 자식 행에서 모두 만족해야 하는 조건들 (AND) */
  conditions: RelationCondition[];
}

/** 관계(1:N) 필터 값 — 조건 묶음 목록, 묶음끼리는 `hasAny` 면 OR · `hasAll` 이면 AND 로 묶인다. */
export interface RelationFilterValue {
  /** 관계 행에 적용할 조건 그룹 목록. */
  groups: RelationConditionGroup[];
}

const asNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "" || typeof value === "boolean") return null;
  if (typeof value === "object") return null;
  const num = Number(value);
  return Number.isNaN(num) ? null : num;
};

const isDate = (value: unknown) => value instanceof Date || (typeof value === "string" && /^\d{4}-\d{2}-\d{2}(?:$|[T ]\d{2}:)/.test(value));

/**
 * 칸과 조건 값의 앞뒤 — 서버는 칸의 타입으로, 여기서는 칸에 든 값의 꼴로 견준다: 날짜는 시각(날짜만 적은 조건은 그 날 0시), 숫자(글자로 적은 숫자도)는 크기, 그 밖의 글자는 대소문자까지 그대로의 글자 순서.
 * 조건이 비었거나 그 꼴로 읽을 수 없으면 NaN 이라 어느 비교도 참이 아니다.
 */
function compareItem(itemValue: unknown, value: unknown): number {
  if (isDate(itemValue)) {
    const bound = parseBound(value);
    return bound ? compareBound(itemValue, bound.date) : NaN;
  }
  if (value == null || (typeof itemValue === "number" && asNumber(value) === null)) return NaN;
  if (typeof itemValue === "string" && (asNumber(itemValue) === null || asNumber(value) === null)) {
    const text = String(value);
    return itemValue < text ? -1 : itemValue > text ? 1 : 0;
  }
  return compareBound(itemValue, value);
}

/** 날짜 칸이 조건과 같은 시각인가 — 적은 꼴이 달라도 같다(`2026-06-01` 과 `2026-06-01T00:00:00`) */
export const sameMoment = (itemValue: unknown, value: unknown) => isDate(itemValue) && compareItem(itemValue, value) === 0;

const sameItem = (itemValue: unknown, value: unknown) => looseEquals(itemValue, value) || sameMoment(itemValue, value);

/**
 * 느슨한 동등 — 서버는 `inner_column == value` 를 컬럼 타입으로 바인딩하므로
 * 정수 컬럼에 문자열 `'2'` 를 주면 PG 가 캐스팅해 `2` 와 일치한다.
 * 양쪽이 숫자로 읽히면 숫자로, 아니면 문자열로 비교한다.
 *
 * @param a - 타입을 느슨하게 비교할 왼쪽 값.
 * @param b - 타입을 느슨하게 비교할 오른쪽 값.
 */
export function looseEquals(a: unknown, b: unknown): boolean {
  const an = asNumber(a);
  const bn = asNumber(b);
  if (an !== null && bn !== null) return an === bn;
  return String(a) === String(b);
}

/** 목록 자체를 읽는 이름인가 — 번호, 그리고 안의 행에 같은 이름의 칸이 없는 `length`. */
function readsListItself(list: unknown[], key: string): boolean {
  if (key !== "length") return /^\d+$/.test(key);
  return !list.some((entry) => typeof entry === "object" && entry !== null && !Array.isArray(entry) && "length" in entry);
}

/** 경로가 닿는 값들 — 목록을 지나면 그 안의 것마다 하나다(서버는 이어진 행 하나만 맞아도 맞다고 본다). */
function valuesAt(current: unknown, keys: string[]): unknown[] {
  if (keys.length === 0 || current == null) return [current];
  if (Array.isArray(current) && !readsListItself(current, keys[0]!)) return current.flatMap((entry) => valuesAt(entry, keys));
  return valuesAt((current as Record<string, unknown>)[keys[0]!], keys.slice(1));
}

function evaluateCondition(itemValue: unknown, condition: RelationCondition): boolean {
  // isNull · empty 계열을 제외하면 NULL 셀은 SQL 3값 논리상 어떤 비교도 참이 되지 않는다
  // (`NULL != 'x'` 도 NULL 이라 notEquals/notContains 로도 살아나지 않는다)
  if (condition.operator === "isNull") {
    return condition.value === true ? itemValue == null : itemValue != null;
  }
  if (condition.operator === "isNotNull") return itemValue != null;
  if (condition.operator === "empty" || condition.operator === "notEmpty") return matchText(itemValue, condition.value, condition.operator);
  if (itemValue === null || itemValue === undefined) return false;

  switch (condition.operator) {
    case "equals": return sameItem(itemValue, condition.value);
    case "notEquals": return !sameItem(itemValue, condition.value);
    case "contains":
    case "notContains":
    case "startsWith":
    case "endsWith": return matchTextTerm(itemValue, String(condition.value), condition.operator);
    case "greaterThan": return compareItem(itemValue, condition.value) > 0;
    case "lessThan": return compareItem(itemValue, condition.value) < 0;
    case "greaterThanOrEqualTo":
    case "greaterThanOrEqual": return compareItem(itemValue, condition.value) >= 0;
    case "lessThanOrEqualTo":
    case "lessThanOrEqual": return compareItem(itemValue, condition.value) <= 0;
    default: return true;
  }
}

/** 앱 이름(열 필터와 같은 `…OrEqualTo`, 「값 있음」 `isNotNull`) → 계약의 조건. 네 백엔드가 모두 받는 것은 계약 이름뿐이다 */
const CONTRACT_CONDITION = new Map<string, Partial<RelationCondition>>([
  ["greaterThanOrEqualTo", { operator: "greaterThanOrEqual" }],
  ["lessThanOrEqualTo", { operator: "lessThanOrEqual" }],
  ["isNotNull", { operator: "isNull", value: false }],
]);

/**
 * 요청에 실을 관계 필터 값 — 조건 연산자를 계약 이름으로 바꾼다. 바꿀 것이 없으면 같은 참조.
 * @param value - 관계 필터 값(`{ groups }` 나 자식 유무 boolean).
 */
export function toContractRelationValue<V>(value: V): V {
  const groups = (value as RelationFilterValue | null)?.groups;
  if (!Array.isArray(groups) || !groups.some((g) => g.conditions?.some((c) => CONTRACT_CONDITION.has(c?.operator)))) return value;
  return {
    ...value,
    groups: groups.map((group) => Array.isArray(group.conditions) ? {
      ...group,
      conditions: group.conditions.map((c) => {
        const contract = CONTRACT_CONDITION.get(c?.operator);
        return contract ? { ...c, ...contract } : c;
      }),
    } : group),
  };
}

/** 그룹 하나를 만족하는 자식이 하나라도 있는가 (그룹 내 조건은 AND) */
function groupMatches(items: unknown[], group: RelationConditionGroup): boolean {
  return items.some((item) =>
    group.conditions.every((c) => valuesAt(item, c.column.split(".")).some((value) => evaluateCondition(value, c))));
}

/**
 * 관계 필터 — 그룹 내 조건은 AND, 그룹 간은 연산자에 따라 OR(`hasAny`) / AND(`hasAll`).
 * `hasChild` / `hasNotChild` 는 자식 존재 여부만 본다.
 * 자식은 `columnId` 경로 끝의 행들이다 — 목록 안의 목록(`"details.parts"`)이면 모든 줄의 것을 모으고, 하나만 이어진 관계면 그 행 하나다.
 *
 * @param row - 대상 행.
 * @param columnId - 대상 열의 ID.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 */
export function matchRelation(
  row: unknown,
  columnId: string,
  filterValue: unknown,
  operator: RelationOperatorName,
): boolean {
  const items = valuesThrough(row, columnId.split("."));

  if (operator === "hasChild") return items.length > 0;
  if (operator === "hasNotChild") return items.length === 0;

  if (items.length === 0) return false;

  // 조건이 빈 묶음은 없는 것과 같다. 남는 묶음이 없으면 자식이 있는지만 본다
  const groups = (filterValue as RelationFilterValue | undefined)?.groups?.filter((g) => g.conditions?.length) ?? [];
  if (groups.length === 0) return true;

  return operator === "hasAll"
    ? groups.every((g) => groupMatches(items, g))
    : groups.some((g) => groupMatches(items, g));
}
