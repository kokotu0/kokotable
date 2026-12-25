/**
 * dot-path 값 추출 (lodash `get` 대체 — 코어는 의존성 0 을 유지한다).
 * `"supplier.name"` 처럼 중첩 경로를 지원한다.
 *
 * @param obj - 점 경로를 따라 읽을 원본 객체.
 * @param path - 값을 읽을 점 구분 필드 경로.
 */
export function getValue(obj: unknown, path: string): unknown {
  if (obj == null) return undefined;
  if (!path.includes(".")) return (obj as Record<string, unknown>)[path];
  return readKeys(obj, path.split("."));
}

function readKeys(current: unknown, keys: string[]): unknown {
  for (const key of keys) {
    if (current == null) return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/**
 * 경로가 닿는 값을 모두 모은다 — 목록을 지나면 그 안의 것마다 하나씩이고, 끝이 목록이면 그 안의 것들이다. 빈 값(null · undefined)은 뺀다.
 *
 * @param current - 읽기 시작할 값.
 * @param keys - 점으로 나눈 경로.
 */
export function valuesThrough(current: unknown, keys: string[]): unknown[] {
  if (current == null) return [];
  if (Array.isArray(current)) return current.flatMap((entry) => valuesThrough(entry, keys));
  return keys.length === 0 ? [current] : valuesThrough((current as Record<string, unknown>)[keys[0]!], keys.slice(1));
}

// `defineColumns` 가 key 로 만든 '경로를 읽기만 하는' accessor. 조회 단계는 이것을 행 경로 읽기와 같다고 보고,
// 이 표시가 없는 accessorFn(앱이 넣은 계산)만 따로 불러 값을 얻는다
const PATH_ACCESSORS = new WeakSet<object>();

/**
 * `key` 경로를 그대로 읽는 accessor 를 만든다 — 조회 단계가 '계산 열이 아니다' 라고 알아보도록 표시해 둔다.
 *
 * @param path - 값을 읽을 점 구분 필드 경로.
 */
export function pathAccessor<T>(path: string): (row: T) => unknown {
  const keys = path.includes(".") ? path.split(".") : undefined;
  const fn = (row: T) => keys ? readKeys(row, keys) : getValue(row, path);
  PATH_ACCESSORS.add(fn);
  return fn;
}

/** `pathAccessor` 가 만든 함수인가 — 아니면 앱이 넣은 계산 accessor 다
 * @param fn - 검사할 accessor 함수.
 */
export function isPathAccessor(fn: unknown): boolean {
  return typeof fn === "function" && PATH_ACCESSORS.has(fn);
}

/**
 * dot-path 자리에 값을 넣는다 — `getValue` 의 짝. 객체를 **제자리에서** 고친다.
 * `"customer.name"` 은 `obj.customer.name` 을 고친다(`obj["customer.name"]` 이라는 새 칸을 만들지 않는다).
 * 중간 객체가 없거나 객체가 아니면 빈 객체를 만들어 잇는다.
 */
export function setValue(obj: object, path: string, value: unknown): void {
  const keys = path.split(".");
  let current = obj as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) {
    const next = current[key];
    if (next === null || typeof next !== "object") current[key] = {};
    current = current[key] as Record<string, unknown>;
  }
  current[keys[keys.length - 1]!] = value;
}

/** 값이 "비어 있음"인가 — NULL/undefined/빈 문자열/공백만
 * @param value - null·undefined·빈 문자열인지 검사할 값.
 */
export function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  return typeof value === "string" && value.trim() === "";
}

/** 필터 값이 미입력인가 — 미입력 필터는 적용하지 않는다
 * @param value - 미설정 필터 값인지 검사할 값.
 */
export function isUnsetFilterValue(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true;
  if (Array.isArray(value)) {
    return !value.some((v) => v !== null && v !== undefined && v !== "");
  }
  return false;
}
