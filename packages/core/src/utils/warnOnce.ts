/** 번들러가 `process.env.NODE_ENV` 를 치환한다 — 치환되지 않은 브라우저에서는 참조가 throw 하므로 감싼다 */
declare const process: { env: Record<string, string | undefined> };

export function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}

const warned = new Set<string>();

/** 개발 화면의 콘솔에만, 같은 문구는 한 번만 알린다 */
export function warnOnce(message: string): void {
  if (warned.has(message) || typeof console === "undefined" || !isDevelopment()) return;
  warned.add(message);
  console.warn(`[kokotable] ${message}`);
}
