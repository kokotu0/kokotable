/**
 * 목록을 지나는 열(`key: "details.quantity", reduce: "sum"`) — 행 하나에 값이 여럿이라 하나로 줄여 읽는다.
 *
 * 열 id 는 `"details.quantity:sum"` 이고 요청에도 이 이름 그대로 실린다. 서버는 마지막 `:` 앞을 경로로 읽어 같은 규칙으로 셈한다:
 * 빈 값은 건너뛰고, 값이 하나도 없으면 `sum` · `count` 는 0, `max` · `min` 은 `null` 이다.
 * 행이 그 목록을 받지 못했으면 어느 것이나 `null` 이다.
 */
import { valuesThrough } from "../utils/getValue";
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

/** `1 / unit` 자리까지 정수로 바꿔 더한다 — 오차 없이 되지 않으면 `undefined` */
function sumScaled(values: readonly unknown[], unit: number): number | undefined {
  let total = 0;
  for (const value of values) {
    // 열다섯 자리까지는 글자를 number 로 읽어도 적힌 수가 남는다
    if (typeof value === "string" && value.length > 15) return undefined;
    const number = Number(value) || 0;
    const units = Math.round(number * unit);
    total += units;
    if (units / unit !== number || !Number.isSafeInteger(units) || !Number.isSafeInteger(total)) return undefined;
  }
  return total / unit;
}

const DECIMAL = /^([+-]?)(\d*)\.?(\d*)(?:e([+-]?\d+))?$/i;

/** 적힌 자리를 모두 지켜 더한다. number 가 담지 못하는 합계는 글자다 */
function sumExact(values: readonly unknown[]): number | string {
  let [total, scale, rounded] = [0n, 0, false];
  for (const value of values) {
    const number = Number(value);
    if (!number) continue;
    if (!Number.isFinite(number)) return values.reduce<number>((sum, each) => sum + (Number(each) || 0), 0);
    if (typeof value === "number" && !Number.isInteger(value)) rounded = true;
    const [, sign, whole, fraction = "", exponent = "0"] = DECIMAL.exec(String(value).trim()) ?? DECIMAL.exec(String(number))!;
    let digits = BigInt(`${sign === "-" ? "-" : ""}${whole}${fraction}`);
    const places = fraction.length - Number(exponent);
    if (places < scale) digits *= 10n ** BigInt(scale - places);
    else [total, scale] = [total * 10n ** BigInt(places - scale), places];
    total += digits;
  }
  const digits = String(total < 0n ? -total : total).padStart(scale + 1, "0");
  const fraction = digits.slice(digits.length - scale).replace(/0+$/, "");
  const text = `${total < 0n ? "-" : ""}${digits.slice(0, digits.length - scale)}${scale > 0 && fraction ? `.${fraction}` : ""}`;
  const number = Number(text);
  // 나눠서 나온 number(1 / 3)는 끝자리가 이미 어긋나 있다 — 서버처럼 열다섯 자리로 맞춘다
  if (rounded && !Number.isInteger(number)) return Number(number.toPrecision(15));
  return String(number) === text || values.every((value) => typeof value === "number") ? number : text;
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
      return sumScaled(values, 1) ?? sumScaled(values, 1e6) ?? sumExact(values);
    };
  }
  const order = (value: unknown) => (numeric ? Number(value) : value as string);
  const wins = reduce === "max" ? (a: unknown, b: unknown) => order(a) > order(b) : (a: unknown, b: unknown) => order(a) < order(b);
  return (row) => (read(row) ?? []).reduce((best, value) => (best === null || wins(value, best) ? value : best), null);
}
