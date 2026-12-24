// JSON 꼴 표 옵션의 주소 전송. fetch 는 `<KokoProvider fetch>` 가 바꿀 수 있다.
import type { TableRequest, TableResponse } from "../contract";
import type { GetRows } from "../options/types";

async function readJson<R>(response: Response, url: string): Promise<R> {
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    // 화면이 `status` 로 400(조건을 해석하지 못함)과 다른 실패를 가른다 — errorStatus()
    throw Object.assign(
      new Error(`[koko-table] ${url} 이 ${response.status} 로 답했습니다${body ? ": " + body.slice(0, 300) : ""}`),
      { status: response.status },
    );
  }
  return response.json() as Promise<R>;
}

/** JSON 본문을 `POST` 하고 JSON 답을 읽는다 */
function postJson<R>(url: string, body: unknown, signal: AbortSignal, fetchImpl: typeof fetch): Promise<R> {
  return fetchImpl(url, {
    method: "POST", signal, headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body),
  }).then((response) => readJson<R>(response, url));
}

/**
 * JSON 꼴 `<KokoTable options={{ endpoint: "/api/…" }}>` 의 전송 — 함수를 못 싣는 직렬화 옵션만 주소를 받는다.
 * 계약대로 `POST` 에 `TableRequest` 를 싣는다.
 */
export function postRequest<T>(url: string, fetchImpl: typeof fetch): GetRows<T> {
  return (request: TableRequest, { signal }: { signal: AbortSignal }) => postJson<TableResponse<T>>(url, request, signal, fetchImpl);
}

/** axios(`response.status`)·fetch 래퍼(`status`) 양쪽에서 HTTP 상태를 읽는다
 * @param error - 실패 원인을 담은 오류.
 */
export function errorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const e = error as { status?: unknown; response?: { status?: unknown } };
  const status = e.status ?? e.response?.status;
  return typeof status === "number" ? status : undefined;
}
