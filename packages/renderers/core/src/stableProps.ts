'use client';
import { useRef } from "react";

/** 설정 객체는 이보다 얕다 — 서로 가리키는 객체에서 멈추게만 한다 */
const MAX_DEPTH = 5;

/** 내용으로 견줄 배열 · 순수 객체인가. React 요소 · 부품과 ref 는 내용이 같아도 다른 것이라 참조로 견준다 */
function isPlain(value: unknown): value is Record<PropertyKey, unknown> {
  if (typeof value !== "object" || value === null) return false;
  if (Array.isArray(value)) return true;
  const proto: unknown = Object.getPrototypeOf(value);
  return (proto === Object.prototype || proto === null) && !("$$typeof" in value) && !("current" in value);
}

function same(a: unknown, b: unknown, depth = MAX_DEPTH): boolean {
  if (Object.is(a, b)) return true;
  if (depth === 0 || !isPlain(a) || !isPlain(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Reflect.ownKeys(a);
  return keys.length === Reflect.ownKeys(b).length && keys.every((key) => Object.hasOwn(b, key) && same(a[key], b[key], depth - 1));
}

function share<V>(prev: V, next: V): V {
  if (same(prev, next)) return prev;
  if (!isPlain(prev) || !isPlain(next) || Array.isArray(next)) return next;
  const out: Record<PropertyKey, unknown> = { ...next };
  for (const key of Object.keys(out)) if (same(prev[key], out[key])) out[key] = prev[key];
  return out as V;
}

/**
 * 내용이 같은 설정 객체면 앞의 객체를 돌려준다. `classNames={{ cell: "x" }}` 처럼 렌더링 때 새로 만든 것도 같다.
 * 일부만 달라지면 그대로인 칸은 앞의 값을 둔다.
 * 문맥으로 내리는 설정에 쓴다 — 새 객체가 내려가면 그것을 읽는 칸이 모두 다시 그려진다. 함수와 부품은 참조가 같아야 같다.
 * @param value - 앱이 준 설정.
 */
export function useStableProps<V>(value: V): V {
  const kept = useRef(value);
  if (kept.current !== value) kept.current = share(kept.current, value);
  return kept.current;
}
