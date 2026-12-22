/** 프로토타입을 건드리는 키 — 어떤 맵에서도 받지 않는다 */
export const DANGEROUS_KEYS: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);
export type Dict = Record<string, unknown>;

export function isRecord(value: unknown): value is Dict {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.prototype.toString.call(value) === "[object Object]";
}

/** 자기 속성만 읽는다 — 오염된 `Object.prototype` 에서 값을 줍지 않게 */
export function own(obj: Dict, key: string): unknown {
  return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

/** 전부 버려졌으면 undefined(키째 뺀다), 원래 비었거나 하나라도 남았으면 그 값 */
export function keepIf<V>(value: V, kept: number, total: number): V | undefined {
  return kept > 0 || total === 0 ? value : undefined;
}
