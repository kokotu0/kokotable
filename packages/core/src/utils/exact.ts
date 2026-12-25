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

function sumDigits(values: readonly unknown[]): number | string {
  let [total, scale, rounded] = [0n, 0, false];
  for (const value of values) {
    const number = Number(value);
    if (!number) continue;
    if (!Number.isFinite(number)) return values.reduce<number>((sum, each) => sum + (Number(each) || 0), 0);
    const [, sign, whole, fraction = "", exponent = "0"] = DECIMAL.exec(String(value).trim()) ?? DECIMAL.exec(String(number))!;
    const written = `${whole}${fraction}`;
    const places = fraction.length - Number(exponent);
    // 계산해서 나온 number(1 / 3)와 2^53 을 넘는 number 는 끝자리가 이미 어긋나 있다. 소수 여섯 자리까지는 적힌 수로 본다
    if (typeof value === "number" && (Number.isInteger(value) ? !Number.isSafeInteger(value) : places > 6 && written.replace(/^0+/, "").length > 15)) rounded = true;
    let digits = BigInt(`${sign === "-" ? "-" : ""}${written}`);
    if (places < scale) digits *= 10n ** BigInt(scale - places);
    else [total, scale] = [total * 10n ** BigInt(places - scale), places];
    total += digits;
  }
  const digits = String(total < 0n ? -total : total).padStart(scale + 1, "0");
  const fraction = digits.slice(digits.length - scale).replace(/0+$/, "");
  const text = `${total < 0n ? "-" : ""}${digits.slice(0, digits.length - scale)}${scale > 0 && fraction ? `.${fraction}` : ""}`;
  const number = Number(text);
  // 어긋난 수가 섞였으면 서버처럼 열다섯 자리로 맞춘다
  if (rounded) return Number.isInteger(number) ? number : Number(number.toPrecision(15));
  return String(number) === text ? number : text;
}

/**
 * 적힌 자리를 모두 지켜 더한다 — 0.1 + 0.2 는 0.3 이다. 빈 값과 숫자가 아닌 것은 건너뛴다.
 * number 가 담지 못하는 합계(`"9007199254740993"`)는 글자다.
 */
export function sumExact(values: readonly unknown[]): number | string {
  return sumScaled(values, 1) ?? sumScaled(values, 100) ?? sumScaled(values, 1e6) ?? sumDigits(values);
}

/** 두 숫자의 앞뒤 — number 로 읽으면 같아지는 글자와 `bigint` 도 적힌 자리까지 견준다 */
export function compareNumbers(a: unknown, b: unknown): number {
  const [x, y] = [Number(a), Number(b)];
  if (x !== y || (typeof a === "number" && typeof b === "number")) return x - y;
  const [p, q] = [sumExact([a]), sumExact([b])];
  if (p === q) return 0;
  return Number(sumExact([p, String(q).startsWith("-") ? String(q).slice(1) : `-${q}`]));
}

/** `Intl` 에 넘길 수 — number 로 읽으면 끝자리가 바뀌는 글자는 그대로 둔다 */
export function numberForFormat(value: unknown): number | string {
  const number = Number(value);
  return (typeof value === "string" ? value.length > 15 : typeof value === "bigint") && number && Number.isFinite(number) ? String(value) : number;
}
