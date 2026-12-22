import { useEffect, useRef } from "react";

/** 마운트된 표 하나 — 이름(`key`)과 다시 받는 함수 */
interface Target {
  key: string | undefined;
  refetch: () => void;
}

const targets = new Set<Target>();

/**
 * 마운트된 표를 다시 받게 한다 — 저장 · 삭제 뒤, 그 자료를 보여 주는 다른 화면의 표까지 새로 받을 때.
 *
 * - 인자가 없으면 마운트된 표 전부.
 * - 글자면 표 옵션 `key` 가 그와 같거나 `그 글자:` · `그 글자/` 로 시작하는 표(`"orders"` → `orders` · `orders:list`).
 * - 함수면 그 함수가 `true` 를 돌려주는 `key` 의 표. `key` 가 없는 표는 인자 없이 부를 때만 다시 받는다.
 *
 * 클라이언트 모드(`rows`) 표는 앱이 행을 넘기므로 아무 일도 하지 않는다 — 앱이 자기 자료를 새로 받는다.
 * react-query 를 쓰는 앱은 `invalidateQueries` 옆에서 같이 부른다.
 *
 * @param match - 표 key, key 앞부분, 또는 key 를 받는 판별 함수.
 * @returns 다시 받게 한 표 수.
 */
export function invalidateTables(match?: string | ((key: string) => boolean)): number {
  let count = 0;
  for (const target of [...targets]) {
    const { key } = target;
    const hit = match === undefined ? true
      : key === undefined ? false
        : typeof match === "function" ? match(key)
          : key === match || key.startsWith(`${match}:`) || key.startsWith(`${match}/`);
    if (!hit) continue;
    target.refetch();
    count += 1;
  }
  return count;
}

/** 표가 마운트된 동안 `invalidateTables` 의 대상이 된다 */
export function useInvalidationTarget(key: string | undefined, refetch: () => void, enabled = true): void {
  const latest = useRef(refetch);
  latest.current = refetch;
  useEffect(() => {
    if (!enabled) return;
    const target: Target = { key, refetch: () => latest.current() };
    targets.add(target);
    return () => { targets.delete(target); };
  }, [key, enabled]);
}
