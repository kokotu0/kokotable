/**
 * 리스트 연산자 표 — enum · cascade 가 공유한다.
 *
 * 판정은 `filters/registry.ts` 의 List 분기(`matchColumnFilter` 8단계)와 같은 함수를 부른다.
 * `equals`/`notEquals` 는 텍스트 경로(백엔드는 enum 컬럼도 TextFilter 로 받는다).
 */
import type { ListOperator } from "../operators";
import { LIST_OPERATORS } from "../operators";
import type { FilterOperatorDef } from "../filterKind";
import { matchList, matchListBetween, toListFilterValue } from "../list";
import { matchText } from "../text";
import { describeList, describeRange } from "../describe";

/** 목록 필터 값 — 선택지 값 하나(문자열·숫자)나 그 배열, 스칼라는 보낼 때 `[value]` 로 감싼다. */
export type EnumFilterValue = string | number | Array<string | number>;
/** enum · cascade 필터가 받는 연산자 — 리스트 연산자(`in`·`notIn`·`between` …)에 텍스트 `equals`/`notEquals` 를 더한 것이다. */
export type EnumOperator = ListOperator | "equals" | "notEquals";

/** `EnumOperator` 의 전체 목록 — 리스트 연산자 뒤에 `equals`·`notEquals` 가 붙는다. */
export const ENUM_OPERATORS: readonly EnumOperator[] = [...LIST_OPERATORS, "equals", "notEquals"];

/** 리스트 연산자 하나로 셀 값을 판정한다 — `between` 은 닫힌 구간, `notIn`/`notInArray` 는 제외, 나머지는 포함 판정이다.
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 */
export function matchListOperator(cellValue: unknown, filterValue: unknown, operator: ListOperator): boolean {
  switch (operator) {
    case "between":
      return matchListBetween(cellValue, filterValue);
    case "notIn":
    case "notInArray":
      return matchList(cellValue, filterValue, true);
    default:
      return matchList(cellValue, filterValue, false);
  }
}

export function listOperatorDef(op: EnumOperator): FilterOperatorDef<EnumFilterValue> {
  if (op === "equals" || op === "notEquals") {
    return {
      client: (cell, value) => matchText(cell, value, op),
      describe: (value, ctx) => describeList(value, ctx),
    };
  }
  if (op === "between") {
    return {
      client: (cell, value) => matchListOperator(cell, value, op),
      describe: (value, ctx) => describeRange(value, ctx),
    };
  }
  return {
    client: (cell, value) => matchListOperator(cell, value, op),
    // 스칼라는 `[value]` 로 — 서버 `ListFilter.apply` 가 문자열을 글자 단위로 쪼개는 것을 막는다
    serialize: (value) => toListFilterValue(value),
    describe: (value, ctx) => describeList(value, ctx),
  };
}
