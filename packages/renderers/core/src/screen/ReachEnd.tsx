'use client';
import { useEffect, useRef } from "react";
import type { TableMore } from "../../../../core/src/pagination/infinite";

/** 끝에서 이만큼(px) 앞에 오면 미리 받는다 */
const AHEAD = 320;

/**
 * 목록의 끝 — 화면에 들어오면 다음 행을 받는다. 스크롤 상자가 표인지 페이지인지 몰라도 된다(보이는지만 본다).
 * 받은 뒤에도 끝이 보이면 이어서 받아, 첫 행들이 화면보다 짧아도 채워진다.
 * `position: relative` 인 자리 안에 둔다.
 * @param more - `table.more`.
 */
export function ReachEnd({ more }: { more: TableMore }) {
  const ref = useRef<HTMLDivElement>(null);
  const { load, loaded, key } = more;
  const ready = more.hasMore && !more.loading && !more.error;
  useEffect(() => {
    const node = ref.current;
    if (!ready || !node || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) load();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ready, load, loaded, key]);
  return (
    <div
      ref={ref} aria-hidden="true" data-koko-reach-end=""
      style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: AHEAD, maxHeight: "100vh", pointerEvents: "none" }}
    />
  );
}
