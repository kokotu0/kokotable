import { isRetiredOperator } from "./operators";
import { compareValues, isEmptyBound } from "../utils/compare";

/** 문자열 값을 숫자로 (실패 시 원본 유지 — 백엔드 `_to_number` 와 같다)
 * @param value - 숫자로 변환할 값.
 */
export function toNumber(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    const parsed = trimmed.includes(".") ? Number.parseFloat(trimmed) : Number.parseInt(trimmed, 10);
    return Number.isNaN(parsed) ? value : parsed;
  }
  return value;
}

/**
 * 범위 필터 — `between`(열림) / `betweenInclusive`(닫힘) / `outsideRange`.
 *
 * 백엔드 `NumberFilter.apply` 의 한쪽-경계 규칙을 따른다:
 * 하한만 있으면 `>= lo`, 상한만 있으면 `<= hi` (열림/닫힘 무관).
 * `outsideRange` 는 그 여집합이다 — 두 경계면 `< lo` 또는 `> hi`, 하한만 있으면 `< lo`, 상한만 있으면 `> hi`.
 * 두 경계가 다 비면 조건이 없어 전행 통과(NULL 셀 포함). 경계가 하나라도 있으면 NULL 셀은 걸리지 않는다.
 *
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 * @param operator - 필터 값을 비교할 연산자.
 */
export function matchRange(
  cellValue: unknown,
  filterValue: unknown,
  operator: "between" | "betweenInclusive" | "outsideRange",
): boolean {
  if (!Array.isArray(filterValue)) return true;
  const [rawLo, rawHi] = filterValue as [unknown, unknown];
  const loEmpty = isEmptyBound(rawLo);
  const hiEmpty = isEmptyBound(rawHi);
  if (loEmpty && hiEmpty) return true;

  if (cellValue === null || cellValue === undefined || cellValue === "") return false;

  const outside = operator === "outsideRange";
  // 한쪽만 있으면 열림/닫힘 구분 없이 포함 비교, 범위 밖은 그 여집합 (백엔드와 동일)
  if (hiEmpty) {
    const cmp = compareValues(cellValue, rawLo);
    return outside ? cmp < 0 : cmp >= 0;
  }
  if (loEmpty) {
    const cmp = compareValues(cellValue, rawHi);
    return outside ? cmp > 0 : cmp <= 0;
  }

  if (outside) {
    return compareValues(cellValue, rawLo) < 0 || compareValues(cellValue, rawHi) > 0;
  }
  if (operator === "between") {
    return compareValues(cellValue, rawLo) > 0 && compareValues(cellValue, rawHi) < 0;
  }
  return compareValues(cellValue, rawLo) >= 0 && compareValues(cellValue, rawHi) <= 0;
}

/**
 * 숫자 NULL 필터. 값이 `false` 면 방향이 뒤집힌다
 * (텍스트 `empty` 와 같은 boolean 방향 규약).
 *
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 */
export function matchIsEmpty(cellValue: unknown, filterValue: unknown): boolean {
  const isNull = cellValue === null || cellValue === undefined;
  return filterValue === false ? !isNull : isNull;
}

/**
 * 단일 값 비교 — 백엔드 `NumberFilter` 의 스칼라 분기.
 *
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 * @param operator - 필터 값을 비교할 연산자.
 */
export function matchNumber(cellValue: unknown, filterValue: unknown, operator: string): boolean {
  if (isRetiredOperator(operator)) throw new Error(`지원하지 않는 필터 연산자: ${operator}`);
  if (operator === "isEmpty") return matchIsEmpty(cellValue, filterValue);
  if (operator === "between" || operator === "betweenInclusive" || operator === "outsideRange") {
    return matchRange(cellValue, filterValue, operator);
  }

  // 리스트가 오면 첫 값을 쓴다 (백엔드와 동일)
  const raw = Array.isArray(filterValue) ? filterValue[0] : filterValue;
  if (cellValue === null || cellValue === undefined) return false;

  const cmp = compareValues(cellValue, raw);
  switch (operator) {
    case "notEquals": return cmp !== 0;
    case "lessThan": return cmp < 0;
    case "lessThanOrEqualTo": return cmp <= 0;
    case "greaterThan": return cmp > 0;
    case "greaterThanOrEqualTo": return cmp >= 0;
    case "equals":
    default: return cmp === 0;
  }
}
