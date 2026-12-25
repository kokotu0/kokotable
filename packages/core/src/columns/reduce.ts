/**
 * 목록을 지나는 열(`key: "details.quantity", reduce: "sum"`) — 행 하나에 값이 여럿이라 하나로 줄여 읽는다.
 *
 * 열 id 는 `"details.quantity:sum"` 이고 요청에도 이 이름 그대로 실린다. 서버는 마지막 `:` 앞을 경로로 읽어 같은 규칙으로 셈한다:
 * 빈 값은 건너뛰고, 값이 하나도 없으면 `sum` · `count` 는 0, `max` · `min` 은 `null` 이다.
 * 행이 그 목록을 받지 못했으면 어느 것이나 `null` 이다.
 */
import { valuesThrough } from "../utils/getValue";
import { compareNumbers, sumExact } from "../utils/exact";
import { warnOnce } from "../utils/warnOnce";

/** 줄이는 법 — 합계 · 최대 · 최소 · 빈 값이 아닌 것의 수 */
export type Reducer = "sum" | "max" | "min" | "count";

/** 줄인 열의 id 인가 — 식과 검색 기본 대상은 행의 필드 이름만 받아 이런 열을 뺀다 */
export const isReducedId = (id: string) => /:(?:sum|max|min|count)$/.test(id);

/** 행에 그 목록이 아예 없는가 — 응답 모델에서 빠진 것이다. 빈 목록과 `null` 은 받은 값이고, 줄은 있는데 칸만 없으면 빈 값이다(`null` 을 빼고 보내는 서버) */
function missing(current: unknown, keys: string[], inLine = false): boolean {
  if (keys.length === 0 || current === null) return false;
  if (Array.isArray(current)) return current.length > 0 && current.every((entry) => missing(entry, keys, true));
  if (typeof current !== "object" || !(keys[0]! in current)) return !(inLine && keys.length === 1);
  return missing((current as Record<string, unknown>)[keys[0]!], keys.slice(1), inLine);
}

/**
 * 줄인 값을 읽는 accessor — `pathAccessor` 처럼 표시하지 않으므로 조회 단계가 계산 열로 보고 칸과 같은 값을 쓴다.
 *
 * @param numeric - 숫자 열인가. 글자로 온 숫자(`"10.25"`)도 크기로 견준다. 아니면 글자 순서다.
 */
export function reducedAccessor(path: string, reduce: Reducer, numeric: boolean): (row: unknown) => unknown {
  const keys = path.split(".");
  /** 줄이 없으면 빈 배열, 목록을 받지 못했으면 `null` — 셈하면 틀린 0 이 나온다 */
  const read = (row: unknown): unknown[] | null => {
    const values = valuesThrough(row, keys);
    if (values.length > 0 || !missing(row, keys)) return values;
    warnOnce(`"${path}:${reduce}" 열이 읽을 "${path}" 의 목록이 행에 없어 칸을 비웁니다. 서버의 응답 모델에 그 목록을 넣으세요.`);
    return null;
  };
  if (reduce === "count") return (row) => read(row)?.length ?? null;
  if (reduce === "sum") {
    return (row) => {
      const values = read(row);
      if (values === null) return null;
      // 0.1 + 0.2 는 0.30000000000000004 다 — 그대로 두면 "0.3 과 같다" 에 안 걸리고 내보낸 파일에도 그렇게 적힌다
      const total = sumExact(values);
      // 필드가 number 뿐인 열은 값의 타입도 number 다
      return typeof total === "string" && values.every((value) => typeof value === "number") ? Number(total) : total;
    };
  }
  const order = numeric ? compareNumbers : (a: unknown, b: unknown) => ((a as string) > (b as string) ? 1 : (a as string) < (b as string) ? -1 : 0);
  const wins = (a: unknown, b: unknown) => (reduce === "max" ? order(a, b) > 0 : order(a, b) < 0);
  return (row) => (read(row) ?? []).reduce((best, value) => (best === null || wins(value, best) ? value : best), null);
}
