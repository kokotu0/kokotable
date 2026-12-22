'use client';
import { useState, type ReactNode } from "react";
import type { UrlSync } from "../../../../core/src/state/useUrlSync";
import { useTableLabels } from "../provider";

/** 공유 메뉴에 덧붙이는 앱 액션 하나 — URL 복사 아래에 놓이고, 누르면 지금 공유 URL 을 받는다. */
export interface ShareAction {
  /** 공유 메뉴 안에서 작업을 구분하는 키. */
  key: string;
  /** 공유 작업의 표시 이름. */
  label: ReactNode;
  /** 이름 옆에 표시할 아이콘. */
  icon?: ReactNode;
  /** 현재 공유 URL 을 받는다 — 알림 공유 API 등 소비 앱 몫 */
  onClick: (shareUrl: string) => void | Promise<void>;
  /** 입력이나 실행을 비활성화한다. */
  disabled?: boolean;
}

/** `ShareMenu` 의 문구 묶음 — 복사 성공 알림과 복사 실패 다이얼로그의 문구다. 주지 않은 칸은 Provider `labels.ui` 에서 온다. */
export interface ShareDropdownMessages {
  /** URL 복사 성공 알림 문구. */
  copied: string;
  /** 복사 실패 창 제목. */
  copyFailedTitle: string;
  /** 복사 실패 시 직접 복사하도록 안내하는 문구. */
  copyFailedHint: string;
}

/** `useShareDropdown` 의 입력 — `ShareMenu` 의 props 중 그리는 모양과 무관한 것. */
export interface UseShareDropdownOptions {
  /** `useUrlSync(search)` 결과 — `shareUrl` 과 `copyShareUrl` 만 쓴다. */
  urlSync: Pick<UrlSync, "shareUrl" | "copyShareUrl">;
  /** URL 복사 아래에 놓일 앱 액션. */
  extraActions?: ShareAction[];
  /** 단추 툴팁 — 없으면 "공유". */
  tooltip?: string;
  /** URL 복사 항목 문구 — 없으면 "URL 복사". */
  copyLabel?: ReactNode;
  /** 복사 성공 · 실패 문구 재정의. */
  messages?: Partial<ShareDropdownMessages>;
  /** 복사 뒤 — 성공 여부와 URL. */
  onCopy?: (ok: boolean, shareUrl: string) => void;
  /** 복사 성공 알림을 띄우나. @default true */
  showSnackbar?: boolean;
}

/** `useShareDropdown` 이 돌려주는 것 — 메뉴 · 복사 알림 · 실패 시 URL 창의 상태. */
export interface UseShareDropdownReturn {
  /** 메뉴가 열렸나. */
  open: boolean;
  /** 메뉴 기준 요소. */
  anchor: HTMLElement | null;
  /** 메뉴를 연다. */
  openMenu: (anchor: HTMLElement | null) => void;
  /** 메뉴를 닫는다. */
  close: () => void;
  /** URL 을 복사한다 — 실패하면 URL 창을 연다. */
  copy: () => Promise<void>;
  /** 앱 액션을 부른다 — 지금 공유 URL 을 넘긴다. */
  run: (action: ShareAction) => Promise<void>;
  /** 앱 액션 목록. */
  actions: ShareAction[];
  /** 복사 성공 알림 문구 — 닫혔으면 null. */
  toast: string | null;
  /** 알림을 닫는다. */
  closeToast: () => void;
  /** 복사 실패 시 보일 URL — 창이 닫혔으면 null. */
  fallbackUrl: string | null;
  /** URL 창을 닫는다. */
  closeFallback: () => void;
  /** 문구 — 복사 성공 · 실패. */
  messages: ShareDropdownMessages;
  /** 단추 툴팁 · 접근명. */
  tooltip: string;
  /** URL 복사 항목 문구. */
  copyLabel: ReactNode;
  /** URL 칸 접근명 · 닫기 문구. */
  labels: { shareUrl: string; close: string };
}

/** 공유할 URL — 동기화된 URL 이 이 페이지 것이면 누를 때의 주소(피벗 보기 `pv` 는 표 조건보다 늦게 쓰인다) */
function currentShareUrl(urlSync: Pick<UrlSync, "shareUrl">): string {
  if (typeof window === "undefined") return urlSync.shareUrl;
  if (!urlSync.shareUrl) return window.location.href;
  const synced = new URL(urlSync.shareUrl, window.location.href);
  const samePage = synced.origin === window.location.origin && synced.pathname === window.location.pathname;
  return samePage ? window.location.href : urlSync.shareUrl;
}

/**
 * 공유 드롭다운의 상태 — URL 복사(`copyShareUrl`)와 실패 시 URL 을 보여 주는 창, 앱 액션.
 * @param options - `useUrlSync` 결과 · 앱 액션 · 문구 · 복사 콜백.
 */
export function useShareDropdown(options: UseShareDropdownOptions): UseShareDropdownReturn {
  const { urlSync, extraActions = [], onCopy, showSnackbar = true } = options;
  const ui = useTableLabels().ui;
  const messages: ShareDropdownMessages = {
    copied: ui.shareCopied, copyFailedTitle: ui.shareCopyFailedTitle, copyFailedHint: ui.shareCopyFailedHint,
    ...options.messages,
  };
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  const close = () => setAnchor(null);

  const copy = async () => {
    close();
    const url = currentShareUrl(urlSync);
    const ok = await urlSync.copyShareUrl();
    onCopy?.(ok, url);
    if (ok) {
      if (showSnackbar) setToast(messages.copied);
    } else {
      setFallbackUrl(url);
    }
  };

  const run = async (action: ShareAction) => {
    close();
    await action.onClick(currentShareUrl(urlSync));
  };

  return {
    open: !!anchor,
    anchor,
    openMenu: setAnchor,
    close,
    copy,
    run,
    actions: extraActions,
    toast,
    closeToast: () => setToast(null),
    fallbackUrl,
    closeFallback: () => setFallbackUrl(null),
    messages,
    tooltip: options.tooltip ?? ui.share,
    copyLabel: options.copyLabel ?? ui.shareCopyUrl,
    labels: { shareUrl: ui.shareUrl, close: ui.close },
  };
}
