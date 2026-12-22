import { isListValueOperator, type FilterOperator } from "./operators";

/**
 * 연산자를 바꿀 때 필터 값을 새 연산자의 모양으로 옮긴다 — 옮길 수 없으면 `undefined`(조건을 지운다).
 *
 * 값의 모양은 연산자가 정한다: 쌍(`between` 등 `[lo, hi]`), 목록(`inArray` 등), 상대 기간 토큰(`inPeriod`),
 * 그 밖의 스칼라. 옛 모양이 남으면 클라이언트는 조건을 건너뛰고
 * 서버는 400 이나 엉뚱한 SQL 이 됐다(예: 날짜 범위 `[a, b]` 를 `inPeriod` 로). 그래서
 * - 모양이 같으면 그대로,
 * - 뜻이 같은 것은 옮긴다 — 스칼라 v ↔ 목록 `[v]`,
 * - 나머지는 지운다. 관계·선형·cascade 처럼 kind 가 값을 정하는 연산자는 건드리지 않는다.
 */
type Shape = "scalar" | "pair" | "list" | "period" | "other";

const PAIR = new Set<string>(["between", "betweenInclusive", "dateBetween", "outsideRange"]);
const SCALAR = new Set<string>([
  "equals", "notEquals", "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo",
  "contains", "notContains", "startsWith", "endsWith", "fuzzy",
]);

function shapeOf(operator: FilterOperator): Shape {
  if (PAIR.has(operator)) return "pair";
  if (isListValueOperator(operator)) return "list";
  if (operator === "inPeriod") return "period";
  if (SCALAR.has(operator)) return "scalar";
  return "other";
}

const isPrimitive = (value: unknown) => value != null && typeof value !== "object";

export function reshapeForOperator(value: unknown, from: FilterOperator, to: FilterOperator): unknown {
  const a = shapeOf(from);
  const b = shapeOf(to);
  if (a === b || a === "other" || b === "other") return value;

  // 값이 이미 새 모양이면 그대로 — 값을 먼저 넣고 연산자를 나중에 바꾸는 편집기, 스칼라를 inArray 로 두는 단일 선택
  if (b === "list" && Array.isArray(value)) return value;
  if (b === "pair" && Array.isArray(value) && value.length === 2) return value;
  if (b === "scalar" && isPrimitive(value) && a !== "period") return value;

  if (a === "scalar" && b === "list" && (isPrimitive(value) || value == null)) return isPrimitive(value) && value !== "" ? [value] : undefined;
  if (a === "list" && b === "scalar") return Array.isArray(value) ? (value.length === 1 ? value[0] : undefined) : value ?? undefined;

  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    // 객체는 kind 가 정한 값이다 — 모르는 모양은 건드리지 않는다
    return value;
  }
  return undefined;
}
