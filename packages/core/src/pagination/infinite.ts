import { useCallback, useMemo, useState } from "react";
import type { TableRequest } from "../contract";
import { PAGE_SIZE_ALL } from "../defaults";
import { stableKey } from "../server/requestCache";

/** 무한 스크롤(`infinite: true`)의 상태 — `table.more`. 묶은 동안에는 쪽으로 나누므로 없다 */
export interface TableMore {
  /** 지금까지 받은 행 수 */
  readonly loaded: number;
  /** 아직 받지 않은 행이 있는가 */
  readonly hasMore: boolean;
  /** 요청이 나가 있어 지금은 더 받지 않는가 */
  readonly loading: boolean;
  /** 다음 행을 받지 못한 까닭. 이미 받은 행은 그대로 있고 `load()` 가 다시 시도한다 */
  readonly error: Error | undefined;
  /** 다음 행을 이어 받는다. 받는 중이거나 끝까지 받았으면 아무 일도 하지 않는다 */
  load(): void;
  /** `table.total` 이 전체 건수인가 — 서버가 `total` 을 주지 않으면 거짓이고 `table.total` 은 받은 수다 */
  readonly totalKnown: boolean;
  /** 조건의 이름 — 바뀌면 처음부터 다시 받은 것이라 화면이 스크롤을 맨 위로 되돌린다 */
  readonly key: string;
}

/** 무한 스크롤은 늘 첫 쪽에서 시작한다 — 링크 · 프리셋에서 온 쪽 번호를 버린다 */
export function firstPageRequest(request: TableRequest): TableRequest {
  const { pagination } = request;
  return !pagination || pagination.pageIndex === 0 ? request : { ...request, pagination: { ...pagination, pageIndex: 0 } };
}

/**
 * 클라이언트 모드의 무한 스크롤 — 거른 행을 쪽 크기만큼씩 더 보인다. 조건 · 쪽 크기가 바뀌면 처음부터.
 * @param enabled - 켰고 묶지 않았는가.
 * @param request - 지금 조건.
 */
export function useClientInfinite(enabled: boolean, request: TableRequest) {
  const base = useMemo(() => (enabled ? firstPageRequest(request) : request), [enabled, request]);
  const key = useMemo(() => (enabled ? stableKey(base) : ""), [enabled, base]);
  const [opened, setOpened] = useState({ key, count: 1 });
  // 조건이 바뀌면 센 것을 버린다 — 앞 조건으로 돌아와도 처음부터다
  if (opened.key !== key) setOpened({ key, count: 1 });
  const count = opened.key === key ? opened.count : 1;
  const pageSize = base.pagination?.pageSize ?? PAGE_SIZE_ALL;
  const effective = useMemo(
    () => (count > 1 && pageSize < PAGE_SIZE_ALL ? { ...base, pagination: { pageIndex: 0, pageSize: pageSize * count } } : base),
    [base, count, pageSize],
  );
  const open = useCallback(() => {
    setOpened((prev) => (prev.key === key ? { key, count: prev.count + 1 } : prev));
  }, [key]);
  return { effective, key, open };
}

/** 클라이언트 모드의 `table.more` */
export function useClientMore(enabled: boolean, loaded: number, total: number, key: string, open: () => void): TableMore | undefined {
  return useMemo(() => {
    if (!enabled) return undefined;
    const hasMore = loaded < total;
    return { loaded, hasMore, loading: false, error: undefined, load: () => { if (hasMore) open(); }, totalKnown: true, key };
  }, [enabled, loaded, total, key, open]);
}
