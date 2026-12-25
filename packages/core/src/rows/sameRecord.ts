/** 두 값이 같은가 — 객체와 목록은 내용으로 본다 */
export function sameField(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  const text = (value: unknown) => JSON.stringify(value, (_, inner: unknown) => (typeof inner === "bigint" ? `${inner}n` : inner));
  try {
    return text(a) === text(b);
  } catch {
    // 글로 바꿀 수 없는 값(순환 참조)
    return false;
  }
}

/** 두 기록의 내용이 같은가 — `except` 의 경로(`customer.name`)는 보지 않는다 */
export function sameContent(a: object, b: object, except: ReadonlyArray<string> = []): boolean {
  if (a === b) return true;
  const [x, y] = [a, b] as [Record<string, unknown>, Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((key) => {
    if (except.includes(key) || sameField(x[key], y[key])) return true;
    const inner = except.filter((path) => path.startsWith(`${key}.`)).map((path) => path.slice(key.length + 1));
    return inner.length > 0 && sameContent(Object(x[key] ?? {}), Object(y[key] ?? {}), inner);
  });
}
