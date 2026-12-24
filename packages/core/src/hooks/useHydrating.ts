import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * 서버가 그린 화면을 이어받는 첫 렌더인가 — 서버 렌더도 참이다. 이 렌더는 서버와 똑같이 그려야 하므로 주소를 읽지 않고,
 * 효과도 요청 · 주소 쓰기 · 기록을 미룬다. 바로 뒤에 거짓으로 한 번 더 그린다. 브라우저에서 처음 뜬 화면은 늘 거짓이다.
 */
export function useHydrating(): boolean {
  return useSyncExternalStore(subscribe, () => false, () => true);
}
