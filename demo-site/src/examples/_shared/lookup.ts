import { DEMO_API, type DemoLookupParams, type DemoLookupPath, type DemoLookups } from "./contract";

// 같은 주소는 쪽에서 한 번만 받는다 — 종속 필터가 부모를 바꿀 때마다 같은 목록을 다시 부르지 않게
const cache = new Map<string, Promise<unknown>>();

/**
 * 데모 백엔드의 선택지 조회 — 예제의 `load(() => lookup(...))` · `cascade({ items })` 에서 부른다.
 *
 * ```ts
 * options: load(async () => (await lookup("/lookups/regions")).map((r) => ({ value: r, label: r })))
 * items: load(async () => (await lookup("/lookups/products")).map((p) => ({ value: p.idx, label: p.name, parent: p.category })))
 * ```
 * 실패하면 캐시에서 빼고 던진다 — 다시 부르면 다시 받는다.
 */
export function lookup<P extends DemoLookupPath>(path: P, params?: DemoLookupParams[P]): Promise<DemoLookups[P]> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const url = `${DEMO_API}${path}${query.size ? `?${query}` : ""}`;
  let pending = cache.get(url);
  if (!pending) {
    pending = fetch(url).then((res) => {
      if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
      return res.json();
    });
    pending.catch(() => cache.delete(url));
    cache.set(url, pending);
  }
  return pending as Promise<DemoLookups[P]>;
}
