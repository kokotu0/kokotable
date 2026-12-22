'use client';
import { useLayoutEffect, useState, type RefObject } from "react";

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((v, i) => v === b[i]);
const zeros = (n: number) => Array.from({ length: n }, () => 0);

/**
 * 다단 헤더의 sticky `top` — 줄마다 **위 줄 높이의 누적합**을 준다.
 *
 * MUI `stickyHeader` 는 모든 `th` 를 `top: 0` 에 붙이므로 열 축이 두 단이면 둘째 줄이 첫째 줄을 덮는다.
 * `thead` 의 각 `tr` 높이를 재서(`getBoundingClientRect`) 누적하고, `ResizeObserver` 가 있으면 줄 높이가 바뀔 때 다시 잰다.
 * 줄이 하나면 잴 것이 없어 `[0]` 이다. 레이아웃이 없는 환경(jsdom)에서는 전부 0 이라 지금과 같다.
 *
 * @param theadRef - 행 높이를 측정할 thead의 ref.
 * @param rowCount - 고정 머리글의 행 수.
 * @param enabled - 고정 머리글 오프셋 측정을 사용할지 여부.
 */
export function useStickyHeadOffsets(
  theadRef: RefObject<HTMLTableSectionElement | null>, rowCount: number, enabled: boolean,
): number[] {
  const [offsets, setOffsets] = useState<number[]>(() => zeros(rowCount));

  useLayoutEffect(() => {
    const thead = theadRef.current;
    if (!enabled || rowCount <= 1 || !thead) {
      setOffsets((prev) => (same(prev, zeros(rowCount)) ? prev : zeros(rowCount)));
      return;
    }
    const measure = () => {
      const rows = Array.from(thead.rows);
      const next: number[] = [];
      let acc = 0;
      for (let i = 0; i < rowCount; i += 1) {
        next.push(acc);
        acc += rows[i]?.getBoundingClientRect().height ?? 0;
      }
      setOffsets((prev) => (same(prev, next) ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure());
    for (const row of Array.from(thead.rows)) observer.observe(row);
    return () => observer.disconnect();
  }, [theadRef, rowCount, enabled]);

  return offsets;
}
