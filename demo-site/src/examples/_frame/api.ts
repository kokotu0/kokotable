import { useEffect, useSyncExternalStore } from "react";
import type { TableColumnDefs, TableRequest, TableResponse } from "kokotable";
import { runClientQuery } from "kokotable/engine";
import type { DemoResource, DemoSchema } from "../_shared/contract";
import { DEMO_APIS, useDemoSettings } from "../../siteMode";

/** 백엔드에 닿지 못했다(네트워크 오류 · CORS · 서버 꺼짐) — 콜드 스타트 중에도 난다 */
export class DemoUnreachableError extends Error {
  readonly kind = "unreachable" as const;
}

/** 백엔드가 답했지만 실패 코드다 — 본문의 `detail` 을 그대로 싣는다 */
export class DemoHttpError extends Error {
  readonly kind = "http" as const;
  constructor(readonly status: number, readonly detail: string) {
    super(`HTTP ${status}${detail ? `: ${detail}` : ""}`);
  }
}

/** 다시 해 볼 만한 실패 — 서버가 깨는 중이면 닿지 않거나 5xx 를 낸다 */
export const isWakeError = (error: unknown): boolean =>
  error instanceof DemoUnreachableError || (error instanceof DemoHttpError && error.status >= 500);

/**
 * 데모 서버가 깨는 중이면(닿지 않음 · 5xx) 2초 쉬고 두 번까지 다시 보낸다. 4xx 와 끊음은 바로 던진다.
 * 표는 재시도하지 않으므로 데모의 조회 함수(`getRows` · `getPivot`)가 직접 감싼다.
 */
export async function retryWake<T>(send: () => Promise<T>, signal: AbortSignal, delayMs = 2000): Promise<T> {
  for (let failures = 0; ; failures++) {
    try {
      return await send();
    } catch (error) {
      if (failures >= 2 || signal.aborted || !isWakeError(error)) throw error;
      await new Promise<void>((resolve, reject) => {
        const stop = () => { clearTimeout(timer); reject(signal.reason); };
        const timer = setTimeout(() => { signal.removeEventListener("abort", stop); resolve(); }, delayMs);
        signal.addEventListener("abort", stop, { once: true });
      });
    }
  }
}

export type BytesSource = "전송" | "Content-Length" | "본문";

export interface Measured<T> {
  body: T;
  /** 받은 크기(바이트) */
  bytes: number;
  /** 크기를 어디서 쟀나 — 전송(압축된 실제 크기, Resource Timing) · 헤더 · 푼 본문 */
  bytesSource: BytesSource;
  /** 푼 본문의 UTF-8 크기 — 압축돼 왔으면 bytes 보다 크다 */
  decodedBytes: number;
  /** 요청을 보낸 때부터 본문을 다 받을 때까지 */
  ms: number;
}

/**
 * 받은 크기 — 정확한 순서로 고른다.
 * 1. Resource Timing 의 `encodedBodySize`: 실제로 선을 탄 크기(gzip 이면 압축된 크기). 다른 출처는
 *    서버가 `Timing-Allow-Origin` 을 줄 때만 0 이 아니다.
 * 2. `Content-Length` 헤더(CORS 에서도 읽힌다). 압축 응답이면 압축된 크기다.
 * 3. 푼 본문의 UTF-8 길이.
 */
function measureBytes(url: string, res: Response, text: string): { bytes: number; bytesSource: BytesSource; decodedBytes: number } {
  const decodedBytes = new TextEncoder().encode(text).length;
  const entries = performance.getEntriesByName(url, "resource") as PerformanceResourceTiming[];
  const encoded = entries.at(-1)?.encodedBodySize ?? 0;
  if (encoded > 0) return { bytes: encoded, bytesSource: "전송", decodedBytes };
  const header = Number(res.headers.get("content-length"));
  if (Number.isFinite(header) && header > 0) return { bytes: header, bytesSource: "Content-Length", decodedBytes };
  return { bytes: decodedBytes, bytesSource: "본문", decodedBytes };
}

// 요청마다 주소를 달리해 Resource Timing 항목을 그 요청 것으로 집는다(같은 주소로 동시에 나가는 묶음 요청이 섞이지 않게)
let requestSeq = 0;
performance.setResourceTimingBufferSize?.(2000);

export async function fetchMeasured<T>(endpoint: string, init?: RequestInit): Promise<Measured<T>> {
  const url = `${endpoint}${endpoint.includes("?") ? "&" : "?"}r=${++requestSeq}`;
  const started = performance.now();
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    throw new DemoUnreachableError(`${endpoint} 에 닿지 못했습니다`);
  }
  const text = await res.text();
  const ms = performance.now() - started;
  if (!res.ok) throw new DemoHttpError(res.status, detailOf(text));
  // 같은 주소의 Resource Timing 항목이 이번 응답 것이 되도록 본문을 다 읽은 뒤에 잰다
  const size = measureBytes(url, res, text);
  return { body: JSON.parse(text) as T, ms, ...size };
}

function detailOf(text: string): string {
  try {
    const parsed = JSON.parse(text) as { detail?: unknown };
    if (parsed.detail !== undefined) return typeof parsed.detail === "string" ? parsed.detail : JSON.stringify(parsed.detail);
  } catch {
    // JSON 이 아니면 글 그대로
  }
  return text.slice(0, 500);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

/** 받은 크기 — 압축돼 왔으면 푼 크기를 곁들인다 */
export function formatReceived(m: { bytes: number; decodedBytes?: number }): string {
  const decoded = m.decodedBytes ?? m.bytes;
  return decoded > m.bytes * 1.2 ? `${formatBytes(m.bytes)} (풀면 ${formatBytes(decoded)})` : formatBytes(m.bytes);
}

export const formatMs = (ms: number): string => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);

// ── 한 쪽(페이지)에서 함께 쓰는 받아 오기 ─────────────────────────────

export type Shared<V> =
  | { state: "idle" }
  | { state: "loading"; startedAt: number; attempt: number }
  | { state: "ok"; value: Measured<V> }
  | { state: "error"; error: Error };

/**
 * 키마다 한 번만 받아 같은 쪽의 모든 예제가 나눠 쓴다 — `/orders/all`(30,000행)을 예제마다 다시 받지 않게.
 * 깨우는 중인 실패(닿지 않음 · 5xx)는 두 번까지 저절로 다시 받는다.
 */
function createSharedLoader<K extends string, V>(fetcher: (key: K) => Promise<Measured<V>>) {
  const entries = new Map<K, Shared<V>>();
  const listeners = new Set<() => void>();
  const emit = () => { for (const listener of listeners) listener(); };
  const IDLE: Shared<V> = { state: "idle" };

  async function run(key: K) {
    for (let attempt = 1; ; attempt++) {
      entries.set(key, { state: "loading", startedAt: performance.now(), attempt });
      emit();
      try {
        entries.set(key, { state: "ok", value: await fetcher(key) });
        emit();
        return;
      } catch (error) {
        if (attempt < 3 && isWakeError(error)) {
          await new Promise((r) => setTimeout(r, 2000));
          continue;
        }
        entries.set(key, { state: "error", error: error as Error });
        emit();
        return;
      }
    }
  }

  return {
    /** 아직 안 받았으면 받기 시작한다 */
    ensure(key: K) {
      if (!entries.has(key)) void run(key);
    },
    retry(key: K) {
      const current = entries.get(key);
      if (current?.state !== "loading") void run(key);
    },
    get: (key: K): Shared<V> => entries.get(key) ?? IDLE,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const allRows = createSharedLoader<string, unknown[]>(fetchMeasured);
const schema = createSharedLoader<string, DemoSchema>(fetchMeasured);

function useShared<K extends string, V>(loader: ReturnType<typeof createSharedLoader<K, V>>, key: K, enabled: boolean) {
  useEffect(() => {
    if (enabled) loader.ensure(key);
  }, [loader, key, enabled]);
  const value = useSyncExternalStore(loader.subscribe, () => loader.get(key));
  return { value, retry: () => loader.retry(key) };
}

/** 클라이언트 모드 — `/<resource>/all` 을 쪽마다 한 번 받는다 */
export function useAllRows(resource: DemoResource, enabled: boolean) {
  const api = DEMO_APIS[useDemoSettings().backend];
  return useShared(allRows, `${api}/${resource}/all`, enabled && !!api);
}

/**
 * 서버 없이 올린 사이트의 서버 모드 예제 — 올려 둔 전체 행을 받아, 서버에 보낼 요청에 브라우저가 대신 답한다.
 * 클라이언트 모드와 같은 엔진이라 조건의 뜻이 서버와 같다. 묶은 요청의 그룹(`groups`)은 답하지 않는다.
 */
export async function answerInBrowser(resource: DemoResource, api: string, request: TableRequest, columns: TableColumnDefs<object>, signal: AbortSignal): Promise<Measured<TableResponse<unknown>>> {
  const key = `${api}/${resource}/all`;
  allRows.ensure(key);
  const rows = await new Promise<object[]>((resolve, reject) => {
    const settle = () => {
      const now = allRows.get(key);
      if (signal.aborted) reject(signal.reason);
      else if (now.state === "ok") resolve(now.value.body as object[]);
      else if (now.state === "error") reject(now.error);
      else return;
      stop();
    };
    const unsubscribe = allRows.subscribe(settle);
    const stop = () => { unsubscribe(); signal.removeEventListener("abort", settle); };
    signal.addEventListener("abort", settle, { once: true });
    settle();
  });
  const started = performance.now();
  const result = runClientQuery(rows, columns, request);
  const body: TableResponse<unknown> = { data: result.rows, meta: { total_count: result.total }, groups: null };
  return { body, bytes: 0, bytesSource: "본문", decodedBytes: 0, ms: performance.now() - started };
}

/** 데이터 모델 패널 — `/schema` 를 쪽마다 한 번 받는다 */
export function useDemoSchema(enabled: boolean) {
  const api = DEMO_APIS[useDemoSettings().backend];
  return useShared(schema, `${api}/schema`, enabled && !!api);
}
