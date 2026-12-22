'use client';
import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { toContentSource } from "../../../../core/src/adapters/sources";
import type { ContentStatus } from "../../../../core/src/types/sources";
import type { AnyContentSource } from "../../../../core/src/types/table";
import { useTableLabels } from "../provider";

/** axios(`response.status`)·fetch 래퍼(`status`) 양쪽에서 HTTP 상태를 읽는다
 * @param error - 실패 원인을 담은 오류.
 */
export function errorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const e = error as { status?: unknown; response?: { status?: unknown } };
  const status = e.status ?? e.response?.status;
  return typeof status === "number" ? status : undefined;
}

/** 오류가 HTTP 400(서버가 필터·요청을 해석하지 못함)인지 본다 — `errorStatus` 로 상태를 읽는다.
 * @param error - 실패 원인을 담은 오류.
 */
export function isBadRequestError(error: unknown): boolean {
  return errorStatus(error) === 400;
}

/** `useErrorState` 가 돌려주는 것 — 조회 실패 UI 의 제목 · 원인 글 · 단추 문구. */
export interface UseErrorStateReturn {
  /** HTTP 400 인가 — 서버가 필터·요청을 해석하지 못했다. */
  badRequest: boolean;
  /** 제목 — 400 이면 `labels.ui.badRequest`, 아니면 준 제목 또는 `labels.ui.loadFailed`. */
  title: ReactNode;
  /** 오류의 글 — 없으면 `undefined`. */
  message: string | undefined;
  /** "다시 시도" 단추 글. */
  retryText: string;
  /** "필터 초기화" 단추 글. */
  resetFiltersText: string;
}

/**
 * 조회 실패 UI 의 상태 — 400 이면 "필터를 해석할 수 없습니다" 로 가르고, 단추 문구를 준다.
 * @param error - 실패 원인을 담은 오류.
 * @param title - 400 이 아닐 때의 제목(기본 `labels.ui.loadFailed`).
 */
export function useErrorState(error: unknown, title?: ReactNode): UseErrorStateReturn {
  const labels = useTableLabels();
  const badRequest = isBadRequestError(error);
  const message = (error as { message?: unknown } | null | undefined)?.message;
  return {
    badRequest,
    title: badRequest ? labels.ui.badRequest : (title ?? labels.ui.loadFailed),
    message: typeof message === "string" && message ? message : undefined,
    retryText: labels.ui.retry,
    resetFiltersText: labels.ui.resetFilters,
  };
}

/** `useContentState` 가 돌려주는 것 — 표 없는 화면(카드 그리드)의 행 · 상태 · 문구. */
export interface UseContentStateReturn<T> {
  /** 그릴 원본 행. */
  rows: T[];
  /** 조회 상태. */
  status: ContentStatus;
  /** 지금 그릴 것 — 오류 · 첫 로딩 · 0건 · 행. */
  view: "error" | "loading" | "empty" | "rows";
  /** 같은 조건으로 다시 조회. */
  retry: () => void;
  /** 0건 문구 — 준 것, 없으면 `labels.ui.empty`. */
  emptyMessage: ReactNode;
  /** 오류 글 — 오류의 글, 없으면 `labels.ui.loadFailed`. */
  errorText: string;
  /** "불러오는 중…" 글. */
  loadingText: string;
  /** "다시 시도" 단추 글. */
  retryText: string;
}

/**
 * 콘텐츠 구역(카드 그리드처럼 표 인스턴스가 없는 화면)의 상태 — 오류 · 첫 로딩 · 0건 · 행과 그 문구.
 * @param source - 콘텐츠 소스 또는 테이블 인스턴스.
 * @param emptyMessage - 0건 문구(기본 `labels.ui.empty`).
 */
export function useContentState<T extends RowData>(
  source: AnyContentSource<T>, emptyMessage?: ReactNode,
): UseContentStateReturn<T> {
  const ui = useTableLabels().ui;
  const content = toContentSource(source);
  const status = content.getStatus();
  return {
    rows: content.getRows(),
    status,
    view: status.isError ? "error" : status.isInitialLoading ? "loading" : status.isEmpty ? "empty" : "rows",
    retry: () => content.refetch(),
    emptyMessage: emptyMessage ?? ui.empty,
    errorText: status.error?.message ?? ui.loadFailed,
    loadingText: ui.loading,
    retryText: ui.retry,
  };
}
