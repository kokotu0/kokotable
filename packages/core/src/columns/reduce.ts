/**
 * 목록을 지나는 열(`key: "details.quantity", reduce: "sum"`) — 행 하나에 값이 여럿이라 하나로 줄여 읽는다.
 *
 * 열 id 는 `"details.quantity:sum"` 이고 요청에도 이 이름 그대로 실린다. 서버는 마지막 `:` 앞을 경로로 읽어 같은 규칙으로 셈한다:
 * 빈 값은 건너뛰고, 값이 하나도 없으면 `sum` · `count` 는 0, `max` · `min` 은 `null` 이다.
 */
import { valuesThrough } from "../utils/getValue";

/** 줄이는 법 — 합계 · 최대 · 최소 · 빈 값이 아닌 것의 수 */
export type Reducer = "sum" | "max" | "min" | "count";

/** 줄인 열의 id 인가 — 식과 검색 기본 대상은 행의 필드 이름만 받아 이런 열을 뺀다 */
export const isReducedId = (id: string) => /:(?:sum|max|min|count)$/.test(id);

/**
 * 줄인 값을 읽는 accessor — `pathAccessor` 처럼 표시하지 않으므로 조회 단계가 계산 열로 보고 칸과 같은 값을 쓴다.
 *
 * @param numeric - 숫자 열인가. 글자로 온 숫자(`"10.25"`)도 크기로 견준다. 아니면 글자 순서다.
 */
export function reducedAccessor(path: string, reduce: Reducer, numeric: boolean): (row: unknown) => unknown {
  const keys = path.split(".");
  if (reduce === "count") return (row) => valuesThrough(row, keys).length;
  if (reduce === "sum") {
    return (row) => {
      const total = valuesThrough(row, keys).reduce<number>((sum, value) => sum + (Number(value) || 0), 0);
      // 0.1 + 0.2 는 0.30000000000000004 다 — 그대로 두면 "0.3 과 같다" 에 안 걸리고 내보낸 파일에도 그렇게 적힌다
      return Number.isInteger(total) ? total : Number(total.toPrecision(15));
    };
  }
  const order = (value: unknown) => (numeric ? Number(value) : value as string);
  const wins = reduce === "max" ? (a: unknown, b: unknown) => order(a) > order(b) : (a: unknown, b: unknown) => order(a) < order(b);
  return (row) => valuesThrough(row, keys).reduce((best, value) => (best === null || wins(value, best) ? value : best), null);
}
