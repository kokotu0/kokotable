/**
 * 요청 오류 — 상태(대개 400)와 사용자에게 그대로 보일 문구(`detail`).
 *
 * 프론트는 서버 400 의 detail 을 화면에 그대로 띄운다. 그래서 문구는 Python 서버(`koko-table-server`)와
 * 앞부분까지 같게 짓는다(tests/conformance/README.md '비교').
 */
export class TableQueryError extends Error {
  readonly status: number;
  readonly detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "TableQueryError";
    this.status = status;
    this.detail = detail;
  }
}

export const badRequest = (detail: string) => new TableQueryError(400, detail);

/**
 * 경로 · 값 해석 실패 — 곧바로 끊지 않고 모아 두었다가 끝에 한 번에 400 으로 낸다(Python `invalid_paths`).
 * 다른 오류(허용되지 않은 경로 · 논리식)가 먼저 끊으면 그쪽 문구가 나가야 Python 과 같은 답이 된다.
 */
export class PathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PathError";
  }
}

/** 파이썬 `repr()` 꼴 — 오류 문구가 Python 서버와 같은 글자가 되게(`'yes'`, `True`, `None`). */
export function pyRepr(value: unknown): string {
  if (value === null || value === undefined) return "None";
  if (typeof value === "boolean") return value ? "True" : "False";
  if (typeof value === "string") {
    const quote = value.includes("'") && !value.includes('"') ? '"' : "'";
    const body = value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n");
    return quote + (quote === "'" ? body.replace(/'/g, "\\'") : body) + quote;
  }
  if (Array.isArray(value)) return `[${value.map(pyRepr).join(", ")}]`;
  if (typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>).map(([k, v]) => `${pyRepr(k)}: ${pyRepr(v)}`).join(", ")}}`;
  }
  return String(value);
}

/** 파이썬 `str()` 꼴 — 텍스트 필터가 글자가 아닌 값을 글자로 바꿀 때(`True`). */
export function pyStr(value: unknown): string {
  if (value === null || value === undefined) return "None";
  if (typeof value === "boolean") return value ? "True" : "False";
  if (typeof value === "string") return value;
  return typeof value === "object" ? pyRepr(value) : String(value);
}

/** 파이썬 타입 이름 — 문구에 '받은 값: str' 처럼 싣는다. */
export function pyTypeName(value: unknown): string {
  if (value === null || value === undefined) return "NoneType";
  if (typeof value === "boolean") return "bool";
  if (typeof value === "string") return "str";
  if (typeof value === "number") return Number.isInteger(value) ? "int" : "float";
  if (Array.isArray(value)) return "list";
  return "dict";
}
