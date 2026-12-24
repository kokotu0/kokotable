import { useSyncExternalStore } from "react";
import type { TableColumnDefs, TableRequest, TableResponse } from "kokotable";
import type { DemoRead } from "../_shared/contract";
import type { SearchState } from "kokotable/engine";
import type { DemoResource } from "../_shared/contract";
import { answerInBrowser, fetchMeasured, isWakeError, retryWake, type BytesSource } from "./api";
import { STATIC_SITE } from "../../siteMode";

/** 서버 모드에서 나간 요청 하나 — 패널(요청 · SQL · 응답)과 숫자 줄이 이것을 본다 */
export interface RequestRecord {
  seq: number;
  request: TableRequest;
  state: "pending" | "ok" | "error" | "aborted";
  startedAt: number;
  response?: TableResponse<unknown>;
  sql?: string;
  bytes?: number;
  bytesSource?: BytesSource;
  /** 푼 본문 크기 — 압축돼 왔으면 bytes 보다 크다 */
  decodedBytes?: number;
  ms?: number;
  error?: string;
  /** 서버가 깨는 중일 때 나는 실패인가(닿지 않음 · 5xx) — 틀이 그동안 '깨우는 중' 을 띄운다 */
  wake?: boolean;
}

/** 표가 알려 주는 지금 상태 — 검색 상태 패널과 클라이언트 모드의 요청 패널이 본다 */
export interface LiveState {
  params: SearchState;
  resetTo?: SearchState;
  draft: SearchState;
  pending?: boolean;
  request: TableRequest;
  response?: TableResponse<unknown>;
  /** 표 옵션에 `urlSync` 가 있을 때 — 주소창의 어느 파라미터에 무엇이 실렸나 */
  url?: { paramKey: string; shareUrl: string };
  /** 표의 조회 실패(깨우는 재시도를 다 하고 난 뒤) — 틀이 '깨우는 중' · 실패 알림을 고른다 */
  error?: Error;
  /** 무한 스크롤로 이어 받는 표인가 — 마지막 요청은 표의 조건에서 `pageIndex` 만 다르다 */
  infinite?: boolean;
  /** 표의 요청이 나가 있는가 */
  fetching?: boolean;
  /** 표를 다시 조회한다 */
  refetch?: () => void;
}

function sqlOf(response: TableResponse<unknown>) {
  const debug = response.meta?.debug as { sql?: unknown } | undefined;
  if (typeof debug?.sql === "string") return debug.sql;
  if (Array.isArray(debug?.sql)) return debug.sql.join(";\n\n");
}

/** 객체 키 순서와 무관하게 같은 요청인가 */
const sorted = (_: string, v: unknown) => (v && typeof v === "object" && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
  : v);
const sameKey = (a: unknown, b: unknown) => JSON.stringify(a, sorted) === JSON.stringify(b, sorted);

/** 캐시 적중은 새 요청이 아니다. 마지막으로 받은 표와 지금 표가 다르면 현재 쿼리의 응답을 본다. */
export function cachedResult(records: RequestRecord[], live: Pick<LiveState, "request" | "response" | "infinite"> | null) {
  if (!live?.response) return;
  const last = records.find((r) => !r.request.groupExpansion?.path.length);
  const asked = live.infinite && last ? { ...live.request, pagination: last.request.pagination } : live.request;
  if (last?.state === "ok" && sameKey(last.request, asked)) return;
  return { seq: null, state: "ok" as const, request: live.request, response: live.response, sql: sqlOf(live.response) };
}

export interface Recorder {
  readonly endpoint: string;
  readonly records: RequestRecord[];
  readonly live: LiveState | null;
  subscribe(listener: () => void): () => void;
  setLive(live: LiveState): void;
  /** 서버 모드의 `getRows` — 데모 백엔드로 보내며 이 저장소에 적는다. 서버가 깨는 중이면 다시 보낸다(시도마다 한 줄) */
  getRows: DemoRead<any>;
}

const MAX_RECORDS = 20;

/**
 * 예제 한 개(모드 하나)의 기록 저장소. 렌더 밖에 두어 패널이 표를 다시 그리지 않고 따라온다.
 * `getRows` 는 데모 백엔드로 보내며 요청 · 응답 · SQL · 받은 크기 · 시간을 여기에 적는다.
 */
export function createRecorder(resource: DemoResource, api: string): Recorder {
  const endpoint = `${api}/${resource}/query`;
  let records: RequestRecord[] = [];
  let live: LiveState | null = null;
  let seq = 0;
  const listeners = new Set<() => void>();
  const emit = () => { for (const listener of listeners) listener(); };
  const update = (n: number, patch: Partial<RequestRecord>) => {
    records = records.map((r) => (r.seq === n ? { ...r, ...patch } : r));
    emit();
  };

  const send = async (request: TableRequest, signal: AbortSignal, columns: TableColumnDefs<object> = []): Promise<TableResponse<any>> => {
    const n = ++seq;
    // 본문으로 나가는 모양 그대로 적는다(`undefined` 칸은 JSON 에 없다)
    const sent = JSON.parse(JSON.stringify(request)) as TableRequest;
    records = [{ seq: n, request: sent, state: "pending" as const, startedAt: performance.now() }, ...records].slice(0, MAX_RECORDS);
    emit();
    try {
      const m = STATIC_SITE ? await answerInBrowser(resource, api, request, columns, signal) : await fetchMeasured<TableResponse<unknown>>(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        signal,
      });
      update(n, { state: "ok", response: m.body, sql: sqlOf(m.body), bytes: m.bytes, bytesSource: m.bytesSource, decodedBytes: m.decodedBytes, ms: m.ms });
      return m.body;
    } catch (error) {
      const aborted = (error as Error)?.name === "AbortError";
      update(n, aborted ? { state: "aborted" } : { state: "error", error: (error as Error).message, wake: isWakeError(error) });
      throw error;
    }
  };
  // 열 정의는 서버에 가지 않는다 — 서버 없는 사이트에서 브라우저가 대신 답할 때 조건을 읽는 데만 쓴다(`table.tsx` 의 adapt 가 싣는다)
  const getRows: DemoRead<any> = (request, ctx) =>
    retryWake(() => send(request, ctx.signal, (ctx as { columns?: TableColumnDefs<object> }).columns), ctx.signal);

  return {
    endpoint,
    get records() {
      return records;
    },
    get live() {
      return live;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setLive(next) {
      live = next;
      emit();
    },
    getRows,
  };
}

export function useRecords(recorder: Recorder): RequestRecord[] {
  return useSyncExternalStore(recorder.subscribe, () => recorder.records);
}

export function useLive(recorder: Recorder): LiveState | null {
  return useSyncExternalStore(recorder.subscribe, () => recorder.live);
}
