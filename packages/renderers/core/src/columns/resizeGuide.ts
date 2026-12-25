'use client';
import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { RowData, Table } from "@tanstack/react-table";
import { isDisplayColumnId } from "./displayColumnIds";

/** TanStack 의 기본 최소 폭 */
const DEFAULT_MIN_SIZE = 20;

export interface GuideStart {
  id: string;
  /** 끄는 열의 시작 폭·최소 폭 (선언 폭 단위) */
  start: number;
  min: number;
  /** 바로 오른쪽 열 — 끈 만큼 여기서만 내주거나 받는다. 없으면(마지막 열) 끄는 열만 바뀐다 */
  neighbor: { id: string; start: number; min: number } | null;
  /** 손잡이의 기준 상자 안 x — 끄는 동안 안내선을 그리는 자리 */
  guideLeft: number;
  /** 누른 순간의 마우스 x */
  mouseX: number;
  /** 화면 px ÷ 선언 폭 — 남는 폭이 비례 배분돼 선언 폭보다 넓게 그려지는 배율 */
  scale: number;
}

/**
 * 마우스 이동(px)을 선언 폭 단위로 바꾸고, 두 열이 감당할 수 있는 범위로 자른다 —
 * 이웃이 내줄 수 있는 만큼, 끄는 열의 최소 폭까지.
 */
export function clampGuideDelta(s: GuideStart, deltaPx: number): number {
  const delta = deltaPx / s.scale;
  if (delta > 0) return s.neighbor ? Math.min(delta, s.neighbor.start - s.neighbor.min) : delta;
  return Math.max(delta, s.min - s.start);
}

/**
 * 끌기 시작 — 끄는 열과 바로 오른쪽 열의 폭을 기억하고, 자동 폭이던 열만 지금 그려진 폭으로 못 박는다.
 *
 * 고정 표 레이아웃에서 남는 폭은 폭을 선언한 열들에 **비례 배분**된다. 끄는 열이 +d 면 오른쪽 이웃이 −d 를
 * 내줘 선언 폭의 합이 그대로여서, 배분 비율이 안 바뀌어 **왼쪽 열이 안 움직인다**.
 * 표시 전용 열(펼침·선택)은 최소=최대 폭이라 건드리지 않는다.
 *
 * 순서는 DOM(잎 머리 줄) 에서 읽는다 — 고정(pinning)된 열은 `getVisibleLeafColumns()` 가 선언 순서를 주지만
 * 실제로 그려지는 순서는 왼쪽·가운데·오른쪽이라, "바로 오른쪽 이웃" 은 눈에 보이는 순서여야 한다.
 */
function beginGuide<T extends RowData>(
  table: Table<T>, handle: Element, container: HTMLElement | null, mouseX: number,
): GuideStart | null {
  const th = handle.closest("th[data-column-id]");
  const row = th?.parentElement;
  const id = th?.getAttribute("data-column-id");
  const column = id ? table.getColumn(id) : undefined;
  if (!th || !row || !id || !column) return null;

  const sizing = { ...table.getState().columnSizing };
  let neighbor: GuideStart["neighbor"] = null;
  let passed = false;
  let changed = false;
  for (const cell of Array.from(row.children)) {
    const cid = cell.getAttribute("data-column-id");
    const col = cid ? table.getColumn(cid) : undefined;
    if (!cid || !col) continue;
    if (isDisplayColumnId(cid)) {
      if (cell === th) passed = true;
      continue;
    }
    // 폭을 선언하지 않은(남는 폭을 나누던) 열만 지금 폭으로 못 박는다 — 선언한 열은 그대로 둔다
    if (sizing[cid] === undefined && col.columnDef.size === undefined) {
      sizing[cid] = Math.round(cell.getBoundingClientRect().width);
      changed = true;
    }
    if (passed && neighbor === null) {
      neighbor = { id: cid, start: sizing[cid] ?? col.getSize(), min: col.columnDef.minSize ?? DEFAULT_MIN_SIZE };
    }
    if (cell === th) passed = true;
  }
  if (changed) table.setColumnSizing(sizing);

  const handleRect = handle.getBoundingClientRect();
  const containerLeft = container?.getBoundingClientRect().left ?? 0;
  const start = sizing[id] ?? column.getSize();
  const rendered = th.getBoundingClientRect().width;
  return {
    id,
    start,
    min: column.columnDef.minSize ?? DEFAULT_MIN_SIZE,
    neighbor,
    guideLeft: handleRect.left + handleRect.width / 2 - containerLeft,
    mouseX,
    scale: rendered > 0 && start > 0 ? rendered / start : 1,
  };
}

/**
 * `columnResizeMode: "guide"` — 폭 조절을 **React 밖에서** 끈다.
 *
 * TanStack 의 `onChange` 는 mousemove 마다 `columnSizingInfo` 를 바꾸므로 표 전체가 다시 그려진다.
 * 여기서는 끄는 동안 **안내선 DOM 하나의 `left` 만** 바꾸고(렌더 0회), 놓는 순간 끄는 열과 바로 오른쪽
 * 이웃을 **한 번의 `setColumnSizing`** 으로 쓴다(렌더 1회).
 *
 * 손잡이의 `mousedown` 을 **캡처 단계에서** 가로채므로 TanStack 의 리사이즈 핸들러도, 헤더의 컬럼 순서
 * 드래그(HTML5 drag)도 시작되지 않는다 — 네이티브 드래그를 끊는 것은 `mousedown` 의 `preventDefault()`
 * 하나뿐이다.
 *
 * 터치는 그대로 TanStack 이 받는다 — 안내선은 마우스 위치를 따라가는 조작이라 touch 로 옮길 이유가 없다.
 */
export function useColumnResizeGuide<T extends RowData>(
  table: Table<T>,
  containerRef: RefObject<HTMLElement | null>,
  guideRef: RefObject<HTMLElement | null>,
  enabled: boolean,
): (event: { target: EventTarget | null; button: number; clientX: number; preventDefault: () => void; stopPropagation: () => void }) => void {
  const active = useRef<GuideStart | null>(null);
  const listeners = useRef<{ move: (e: MouseEvent) => void; up: (e: MouseEvent) => void } | null>(null);

  const teardown = useCallback(() => {
    active.current = null;
    if (guideRef.current) guideRef.current.style.display = "none";
    document.body.style.removeProperty("cursor");
    document.body.style.removeProperty("user-select");
    if (listeners.current) {
      window.removeEventListener("mousemove", listeners.current.move);
      window.removeEventListener("mouseup", listeners.current.up);
      window.removeEventListener("blur", teardown);
      listeners.current = null;
    }
  }, [guideRef]);

  // 끄는 중에 언마운트되면 리스너가 남는다
  useEffect(() => teardown, [teardown]);

  return useCallback((event) => {
    if (!enabled || event.button !== 0) return;
    const handle = event.target instanceof Element
      ? event.target.closest('[role="separator"][aria-orientation="vertical"]')
      : null;
    if (!handle) return;
    const s = beginGuide(table, handle, containerRef.current, event.clientX);
    if (!s) return;
    // TanStack 의 리사이즈 핸들러도, 헤더의 컬럼 순서 드래그도 여기서 끊는다
    event.preventDefault();
    event.stopPropagation();
    active.current = s;
    if (guideRef.current) {
      guideRef.current.style.left = `${s.guideLeft}px`;
      guideRef.current.style.display = "block";
    }
    // 손잡이를 벗어나도 끄는 중임이 보여야 한다
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const move = (e: MouseEvent) => {
      // 창 밖에서 손을 떼 mouseup 을 놓쳤으면 끝난 것이다
      if (e.buttons !== undefined && (e.buttons & 1) === 0) { teardown(); return; }
      if (!guideRef.current) return;
      // 안내선은 화면 px — 잘린 선언 폭 변화량을 다시 배율로 곱해 그린다
      guideRef.current.style.left = `${s.guideLeft + clampGuideDelta(s, e.clientX - s.mouseX) * s.scale}px`;
    };
    const up = (e: MouseEvent) => {
      teardown();
      const delta = Math.round(clampGuideDelta(s, e.clientX - s.mouseX));
      if (delta === 0) return;
      const next = { ...table.getState().columnSizing, [s.id]: s.start + delta };
      if (s.neighbor) next[s.neighbor.id] = s.neighbor.start - delta;
      table.setColumnSizing(next);
    };
    listeners.current = { move, up };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    window.addEventListener("blur", teardown);
  }, [enabled, table, containerRef, guideRef, teardown]);
}
