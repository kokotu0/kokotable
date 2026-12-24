import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RowData } from "@tanstack/react-table";
import type { SearchState, TableSearch } from "./search";
import type { TableColumnDefs } from "../types/column";
import type { ColumnFilterEntry } from "../contract";
import { sanitizeSearchState, type SanitizeSearchStateOptions } from "./sanitizeSearchState";
import { columnKey } from "../columnFilters/deriveOperators";
import { flattenColumnDefs } from "../columns/read";
import { decodeFilterValues, encodeFilterValues, filterKindMap } from "../filters/codec";

/** 검색 조건을 싣는 URL 파라미터의 기본 이름(`tp`)이다 — `readUrlSearchState`·`useUrlSync` 의 `paramKey` 기본값이다. */
export const DEFAULT_URL_PARAM_KEY = "tp";

/**
 * 필터 값이 kind 의 `codec.encode` 를 거친 링크라는 표시. 이 표시가 없는 링크(이전에 나간 것)는 값이 그냥 JSON 이라
 * `codec.decode` 를 거치지 않고 그대로 읽는다 — 옛 꼴의 값을 decode 에 넣으면 사용자 정의 kind 가 못 읽고 버릴 수 있다
 */
const CODEC_MARK = "codec";

/**
 * 검색 상태 → URL-safe base64 (`tp=` 값).
 *
 * `useUrlSync` 가 URL 에 쓰는 것과 같은 인코딩이다. 공개하는 이유: 공유 링크를
 * 현재 창의 URL 이 아니라 **다른 경로**로 만들어야 하는 호출부(알림 공유, 서버
 * 렌더 링크 등)가 `window.location` 을 거치지 않고 값을 만들 수 있어야 한다.
 * `columns` 를 주면 필터 값이 컬럼 kind 의 `codec.encode` 를 거친다(`useUrlSync` 가 쓰는 꼴) — 읽는 쪽도 `columns` 를 줘야 되돌린다.
 * 실패(순환 참조 등)하면 빈 문자열.
 *
 * @param state - URL에 인코딩할 검색 상태.
 */
export function encodeUrlSearchState(state: Partial<SearchState>, columns?: TableColumnDefs<any>): string {
  return encode(state, columns);
}

/** 필터 값을 kind codec 으로 — codec 이 throw 하면 그 링크는 옛 꼴(그냥 JSON)로 만든다 */
function withCodec(state: Partial<SearchState>, columns: TableColumnDefs<any> | undefined): Record<string, unknown> {
  if (!columns || !Array.isArray(state.columnFilters)) return state;
  try {
    return { ...state, columnFilters: encodeFilterValues(columns, state.columnFilters), [CODEC_MARK]: 1 };
  } catch {
    return state;
  }
}

/** kind codec 이 이상한 값에 throw 해도 — 그 kind 의 항목만 빼고 나머지는 살린다 */
function decodeFilters(columns: TableColumnDefs<any>, filters: ColumnFilterEntry[]): ColumnFilterEntry[] {
  try {
    return decodeFilterValues(columns, filters);
  } catch {
    const kinds = filterKindMap(columns);
    return filters.filter((entry) => !kinds.get(entry.id)?.codec);
  }
}

/** 읽은 객체 → 정규화한 상태. codec 표시가 있는 링크만 필터 값을 `codec.decode` 로 되돌린다 */
function sanitizeDecoded(
  raw: Record<string, unknown>,
  columns: TableColumnDefs<any> | undefined,
  options: SanitizeSearchStateOptions | undefined,
): Partial<SearchState> {
  const safe = sanitizeSearchState(raw, columns, options);
  if (columns && raw[CODEC_MARK] === 1 && safe.columnFilters) {
    return { ...safe, columnFilters: decodeFilters(columns, safe.columnFilters) };
  }
  return safe;
}

/** URL-safe base64 */
function encode(state: Partial<SearchState>, columns?: TableColumnDefs<any>): string {
  try {
    const json = JSON.stringify(withCodec(state, columns));
    const bytes = new TextEncoder().encode(json);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  } catch {
    return "";
  }
}

/**
 * `encodeUrlSearchState` 의 역 — koko 인코딩만 읽는다. 구 포맷 폴백은 `readUrlSearchState` 가 한다.
 * `columns` 를 주면 kind codec 으로 만든 링크의 필터 값을 `codec.decode` 로 되돌린다(codec 표시가 없는 링크는 값 그대로).
 *
 * 읽은 값은 남이 만든 링크일 수 있으므로 `sanitizeSearchState(값, columns, options)` 를 거친다 —
 * 모양이 틀린 부분·정의에 없는 컬럼·허용하지 않는 연산자를 버린다. `columns` 가 없으면 모양만 고치고
 * **식 열은 버린다**(무엇을 참조해도 되는지 모른다). JSON 객체가 아니면 undefined.
 *
 * @param text - URL에서 읽은 인코딩된 검색 상태 문자열.
 */
export function decodeUrlSearchState(
  text: string,
  columns?: TableColumnDefs<any>,
  options?: SanitizeSearchStateOptions,
): Partial<SearchState> | undefined {
  const raw = decode(text);
  return raw ? sanitizeDecoded(raw, columns, options) : undefined;
}

/** base64url → JSON **객체**. 못 읽거나 객체가 아니면 undefined. 모양 검사는 `sanitizeSearchState` 몫 */
function decode(text: string): Record<string, unknown> | undefined {
  try {
    const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    // fatal: 잘못된 UTF-8 바이트열(기존 btoa(JSON) 의 Latin1 문자)은 조용히 U+FFFD 로
    // 바꾸지 말고 실패시켜, readUrlSearchState 가 구 포맷 디코더로 폴백하게 한다
    const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const parsed: unknown = JSON.parse(json);
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * koko 인코딩으로 읽히지 않는 값의 폴백 디코더 — 다른 포맷(옛 URL 스킴 등)을 `SearchState` 로 바꾼다.
 * 라이브러리는 폴백을 갖지 않는다. 옛 포맷을 읽어야 하는 앱이 자기 디코더를 끼운다.
 *
 * 결과는 `readUrlSearchState` 가 다시 `sanitizeSearchState` 로 거른다 — 폴백이 무엇을 돌려주든 그대로 믿지 않는다.
 * 폴백이 throw 해도 "못 읽음" 으로 본다.
 */
export interface UrlSearchStateFallback {
  /** `paramKey` 가 없을 때 차례로 훑을 다른 파라미터 키 */
  paramKeys?: readonly string[];
  /** 디코드 + 정규화. 못 읽으면 undefined. `options` 는 `readUrlSearchState({ sanitize })` 그대로 */
  decode: (
    encoded: string,
    columns?: TableColumnDefs<any>,
    options?: SanitizeSearchStateOptions,
  ) => Partial<SearchState> | undefined;
}

/** `readUrlSearchState` 의 옵션이다 — 읽을 파라미터 이름·폴백 디코더·검사에 쓸 컬럼·정규화 옵션을 정한다. */
export interface ReadUrlSearchStateOptions {
  /** 기본 `tp` */
  paramKey?: string;
  /** 폴백 디코더 — 없으면 koko 인코딩만 읽는다 */
  fallback?: UrlSearchStateFallback;
  /**
   * 표의 컬럼 — 폴백 디코더의 날짜 정규화와 `sanitizeSearchState` 의 컬럼 검사에 쓴다.
   * **주는 것을 권한다** — 없으면 모양만 고치고 정의에 없는 컬럼의 조건을 거르지 못하며, 식 열은 버린다.
   */
  columns?: TableColumnDefs<any>;
  /** 정규화 옵션 — `pageSize` 상한(`maxPageSize`)·`PAGE_SIZE_ALL` 허용(`allowAll`) 등. 정규화 자체는 끌 수 없다 */
  sanitize?: SanitizeSearchStateOptions;
}

/** 폴백 디코더 호출 — throw 하면 못 읽은 것으로 본다 */
function decodeWithFallback(
  fallback: UrlSearchStateFallback,
  encoded: string,
  columns: TableColumnDefs<any> | undefined,
  sanitize: SanitizeSearchStateOptions | undefined,
): Partial<SearchState> | undefined {
  try {
    const decoded: unknown = fallback.decode(encoded, columns, sanitize);
    return decoded !== null && typeof decoded === "object" && !Array.isArray(decoded)
      ? sanitizeSearchState(decoded, columns, sanitize)
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * URL 에서 검색 조건을 읽는다 — `useTableSearch({ initial })` 에 그대로 넘긴다.
 *
 * 순수 함수이므로 훅을 호출하기 전에 검색 초기값을 읽을 수 있다.
 *
 * 다른 포맷: koko 인코딩(UTF-8 base64) 으로 읽히지 않으면 `fallback.decode` 를 부르고,
 * `paramKey` 가 없으면 `fallback.paramKeys` 를 차례로 읽는다. 첫 인자는 문자열(paramKey) 도 받는다.
 *
 * 주소창은 남이 만든 링크다 — 읽은 값(폴백 결과 포함)은 항상 `sanitizeSearchState(값, columns, sanitize)` 를
 * 거친다. 모양이 틀린 링크도 throw 하지 않고, 못 쓰는 부분만 버린다.
 *
 * @param paramKeyOrOptions - URL 검색 매개변수 키 또는 디코더·정제 옵션.
 */
export function readUrlSearchState(
  paramKeyOrOptions: string | ReadUrlSearchStateOptions = DEFAULT_URL_PARAM_KEY,
): Partial<SearchState> | undefined {
  if (typeof window === "undefined") return undefined;
  const options: ReadUrlSearchStateOptions =
    typeof paramKeyOrOptions === "string" ? { paramKey: paramKeyOrOptions } : (paramKeyOrOptions ?? {});
  const { paramKey = DEFAULT_URL_PARAM_KEY, fallback, columns, sanitize } = options;

  let searchParams: URLSearchParams;
  try {
    searchParams = new URLSearchParams(window.location.search);
  } catch {
    return undefined;
  }
  const encoded = searchParams.get(paramKey);
  if (encoded) {
    const own = decode(encoded);
    if (own) return sanitizeDecoded(own, columns, sanitize);
    return fallback ? decodeWithFallback(fallback, encoded, columns, sanitize) : undefined;
  }

  for (const key of fallback?.paramKeys ?? []) {
    if (key === paramKey) continue;
    const value = searchParams.get(key);
    if (!value) continue;
    const parsed = decodeWithFallback(fallback!, value, columns, sanitize);
    if (parsed) return parsed;
  }
  return undefined;
}

function writeUrl(state: SearchState, paramKey: string, push: boolean, columns?: TableColumnDefs<any>): void {
  const encoded = encode(state, columns);
  if (!encoded) return;
  const url = new URL(window.location.href);
  url.searchParams.set(paramKey, encoded);
  const method = push ? "pushState" : "replaceState";
  window.history[method](window.history.state, "", url.toString());
}

/** `useUrlSync` 의 옵션이다 — 켜고 끄기·파라미터 이름·popstate 복원의 폴백 디코더와 정규화 옵션을 정한다. */
export interface UseUrlSyncOptions {
  /** URL 동기화를 켠다 — false 면 URL 을 쓰지도 읽지도 않는다
   * @default true
   */
  enabled?: boolean;
  /** 검색 조건을 싣는 URL 파라미터 이름
   * @default "tp"
   */
  paramKey?: string;
  /** popstate 복원 시 koko 인코딩으로 안 읽히면 쓰는 폴백 디코더. 쓰기는 항상 `paramKey` 로만 */
  fallback?: UrlSearchStateFallback;
  /** popstate 복원 값의 정규화 옵션 (`readUrlSearchState({ sanitize })` 와 같다). 컬럼은 `search.columns` 를 쓴다 */
  sanitize?: SanitizeSearchStateOptions;
}

/** `useUrlSync` 가 돌려주는 값이다 — 지금 조건이 담긴 공유 URL 과 그것을 클립보드에 복사하는 함수. */
export interface UrlSync {
  /** 현재 조건이 담긴 공유용 URL */
  shareUrl: string;
  /** 클립보드 복사 — 실패하면 false */
  copyShareUrl: () => Promise<boolean>;
}

/**
 * URL 동기화 애드온 — 1층이 독립했으므로 바깥에서 얹는 훅이 된다.
 *
 * - `params` 가 바뀌면 URL 을 갱신한다 (`replaceState`)
 * - 뒤로/앞으로 가면 URL 을 읽어 `setParams` 한다
 *
 * @see demo-site/docs/guides/presets-url.md#url-동기화--urlsync
 */
export function useUrlSync<T extends RowData>(
  search: TableSearch<T>,
  options: UseUrlSyncOptions = {},
): UrlSync {
  const { enabled = true, paramKey = DEFAULT_URL_PARAM_KEY, fallback } = options;
  const [shareUrl, setShareUrl] = useState("");

  // popstate 로 들어온 변경을 다시 URL 에 쓰지 않기 위한 가드
  const fromUrlRef = useRef(false);
  const searchRef = useRef(search);
  searchRef.current = search;
  // 인라인 객체로 넘겨도 popstate 구독을 다시 걸지 않게 ref 로 읽는다
  const sanitizeRef = useRef(options.sanitize);
  sanitizeRef.current = options.sanitize;

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    if (fromUrlRef.current) {
      // 주소는 이미 뒤로/앞으로 간 그 주소다 — 다시 쓰지 않되 공유 주소는 새것으로 (안 그러면 `onCopy` 가 앞 검색의 주소를 받는다)
      fromUrlRef.current = false;
      setShareUrl(window.location.href);
      return;
    }
    // 필터 값은 kind codec 을 거쳐 싣는다 — 날짜 같은 값이 링크를 돌아도 같은 꼴로 온다
    writeUrl(search.params, paramKey, false, searchRef.current.columns);
    setShareUrl(window.location.href);
  }, [enabled, paramKey, search.params]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const onPopState = () => {
      // 뒤로/앞으로 온 주소도 남이 만든 링크일 수 있다 — 초기 읽기와 같은 정규화를 거친다
      const restored = readUrlSearchState({
        paramKey,
        fallback,
        columns: searchRef.current.columns,
        sanitize: sanitizeRef.current,
      });
      if (!restored) return;
      fromUrlRef.current = true;
      // 주소가 상태 전체다 — 주소에 없는 선택 키(그룹·식 열·집계·단계 …)는 방금 보던 값을 남기지 않고 지운다.
      // 필수 키만 지금 값으로 메운다(정규화가 버린 경우)
      const { columnFilters, columnFilterFns, globalFilter, pagination, sorting } = searchRef.current.params;
      // 앱이 필터를 끈 열의 조건은 주소에서 읽지 않는다 — 지금 걸린 것을 잇는다
      const locked = new Set(flattenColumnDefs(searchRef.current.columns ?? [])
        .filter((column) => (column as { enableColumnFilter?: boolean }).enableColumnFilter === false).map(columnKey));
      if (restored.columnFilters && locked.size > 0) {
        const given = new Set(restored.columnFilters.map((filter) => filter.id));
        restored.columnFilters = [...restored.columnFilters, ...columnFilters.filter(({ id }) => locked.has(id) && !given.has(id))];
      }
      searchRef.current.setParams({ columnFilters, columnFilterFns, globalFilter, pagination, sorting, ...restored });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [enabled, paramKey, fallback]);

  const copyShareUrl = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      return true;
    } catch {
      return false;
    }
  }, []);

  return useMemo(() => ({ shareUrl, copyShareUrl }), [shareUrl, copyShareUrl]);
}
